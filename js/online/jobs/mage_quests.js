// BETA ONLINE JOBS, phase 7 (Roy's jobs spec 15.5 "mage, Circe and Iaso"; Circe is Damnameneus the Dactyl since Roy 06.11, 15.7 "the ultimate trial", 16 "shops", 6.6, 11 "switching
// path", 17.4): the mage's road from job 2 to job 5 on both paths, ONLINE ONLY (main.js installs it after jobs/mage.js, only
// online). Its quests join the table before the Quests are made (quests.js addQuests); their own steps are run here.
//   q_job_mag_2_hecate     (40, the Forgotten Library, ~50 min) Damnameneus' door of fire: 3 lost spell scrolls · 20 stoneborn · Lamia
//                          (a boosted elite) · back: Damnameneus raises her to Witch of Hecate
//   q_job_mag_2_asclepius  (40, Delphi / Naupaktos) Iaso's door of light: heal 5 wounded travellers on the roads · 6 sacred
//                          snake skins by Naupaktos · the healers' caravan (3 healers must live through 3 waves) · back
//   q_job_mag_3_hecate     (80) the three keys: Hecate's torches at Pella, Dion and Zakros · 40 snow creatures round Dion (Roy 11.11: was 25) · a
//                          typhonling elite on Olympus · back
//   q_job_mag_3_asclepius  (80) the plague in Pella: heal 10 sick villagers · 40 strixes (Roy 11.11: was 25) · Nosos, spirit of sickness (new: a
//                          sickly reskinned shade, an elite) · back
//   q_job_mag_4_hecate     (150) the herald of Hecate: down to the Acheron · 3 Keys of Hecate from elites · Kampe, boosted · back
//   q_job_mag_4_asclepius  (150) the Gorgon's blood: 6 vials from the creatures of the Island of No Return · Hades by the Acheron
//                          · lead a lost soul out (in time, under attack; she must live) · back
//   q_job_mag_5_hecate     (200) the voice of Chaos: Mytilene -> Hephaistia · 3 rift guardians (new elites) · the Shadow of
//                          Typhon (new: a boss) · back
//   q_job_mag_5_asclepius  (200) the herald of Elysium: 9 notes of the Muses round Mytilene and Thera · the gate of Elysium on
//                          Thera (5 waves; 3 shades who stand with her must live) · back
//   q_ult_mag_N_<path>     (15.7, at each ultimate's level, ~15-20 min) a champion of a region of that level (an elite) · back:
//                          then the path's master teaches the ultimate at the temples' price x1.5 (7.3); the Sibyl shows it only
// New step kinds, run here like jobquests.js runs its own (all `ext` to quests.js): heal (figures to heal: any heal of hers that
// reaches them counts), fight (an elite / a boss at a mark), guard (a trial whose figures must live), escort (a figure that walks
// behind her to a mark, in time); plus kill/collect steps with `feed` (their monsters kept coming round her while she is there).
// The masters: Damnameneus and Iaso take "Advance to job N" over for the mage (jobplaces.js g.jobMasterHooks): the road first; the
// first step of job 2 is the door she picks (the master she asks). "Change my path" (11): with the other master, for a Water of
// Lethe and 500 + 20 x her level in drachmas (switch_mage_path, 20261103150000_jobs_mage.sql; js/online/jobsdev.js on a dev start).
// (17.4's shortcut is gone, Roy 29.10: "no shortcut; the full quest can always be taken at any level": every road is walked whole.)
// SKILLS V2 (behind ?skillsv2, Roy 05.11 "the wizard splits"): whichever road to job 2 she walked, the master who raises her asks
// her to choose her calling FOR GOOD (War-Magus = hecate or Oracle-Hierophant = asclepius: js/skillsv2/catalog/wizard.js
// WIZ_CALLINGS); the server keeps it as her jobs.mage.path (job_advance p_path), and "Change my path" is gone.
import * as THREE from '../../three.module.min.js';
import * as T from '../../terrain.js';
import { L } from '../../text.js';
import { t, NAMES } from '../../i18n.js';
import { ITEMS, SKILLS, iconFor, itemLevel } from '../../weapons.js';
import { addQuests } from '../../quests.js';
import { Enemy, Ally, ETYPES } from '../../entities.js';
import { animateRig } from '../../models.js';
import { makeVillager } from '../../cast.js';
// (bosscaves.js is loaded on install, online only: a static import here would load it in the campaign too)
let BC = null;
import { Shops, markLevelReq } from '../../shops.js';
import { catPrice } from '../../skillcat.js';
import { resolve } from '../../catalog.js';
import { drachmaPrice } from '../../drops.js';
import { gradeIndex } from '../../progress.js';
import { audio } from '../../audio.js';
import { DEV_RPC } from '../jobsdev.js';
import { MT } from './magedata.js';
import { longTrial } from './ult_long.js';
import { priceOf } from '../skillecon.js';
import { installMageItems, MAGE_SETS } from './mage_items.js';
import { skillsV2On } from '../../skillsv2/flags.js';

const TAU = Math.PI * 2;
const sfx = (n, o) => { try { audio.sfxPlay?.(n, o); } catch { /* audio not started */ } };
const MASTER = { hecate: 'circe', asclepius: 'iaso' };
const giverOf = (path) => ({ place: 'hecate', role: MASTER[path] });
const back = (path) => ({ k: 'ext', id: 'back', path, text: path === 'hecate' ? L('חזרי לדמנמנאוס במקדש הקטה', 'Go back to Damnameneus at the Temple of Hecate') : L('חזרי ליאסו בגן המרפא שליד מקדש הקטה', "Go back to Iaso in the healer's garden by the Temple of Hecate") });
// the ultimates of each path and tier (magedata.js MT)
export const ULTS = { hecate: {}, asclepius: {} };
for (const [id, e] of Object.entries(MT)) if (e.ult && e.path) ULTS[e.path][e.tier] = id;
export const ULT_PRICE = (id) => priceOf(id); // the skill economy (Roy 30.10): an ultimate x2 after its ~2 h trial (skillecon.js; 7.3 was x1.5)
const nm = (id) => SKILLS[id]?.name || L(id, id);
const PL = (id) => T.PLACES[id]?.name || L(id, id);
NAMES.mag_hades ||= { n: L('האדס', 'Hades'), c: '#9a8ad0' };
NAMES.mag_traveller ||= { n: L('נוסע פצוע', 'A wounded traveller'), c: '#c07050' };

// ------------------------------------------------------------------------------------------- the quests
const H2 = 'hecate', A2 = 'asclepius';
export const MQ = [
  { id: 'q_job_mag_2_hecate', ext: true, giver: giverOf(H2), lvl: 40, noReturn: true, expMul: 1, jobs: true, tier: 2, path: H2,
    title: L('פרשת הדרכים: דלת האש', 'The Crossroads: the Door of Fire'),
    offer: L('"שלוש דרכים נפגשות כאן. אני שומר על זו שבוערת."', '"Three roads meet here. I keep the one that burns."'),
    said: [L('בחרת בדלת שלי. טוב. מכשפה של הקטה לא נולדת מהספרים, אבל מתחילה בהם.', 'You chose my door. Good. A witch of Hecate is not born of books, but she begins in them.'),
      L('בספרייה הנשכחת שמתחת למקדש אפולו אבדו שלוש מגילות כישוף. מצאי אותן. בני־האבן שומרים על המקום: עשרים מהם צריכים ללמוד לפחד מאש.', "In the Forgotten Library beneath Apollo's temple three spell scrolls were lost. Find them. The stoneborn guard the place: twenty of them must learn to fear fire."),
      L('ובסוף, למיה. היא אוכלת ילדים, ואת קוראת לה "מלכה". תראי לה מה שלמדת.', 'And last, Lamia. She eats children and calls herself a queen. Show her what you have learnt.')],
    hint: L('שלוש מגילות בספרייה, עשרים בני־אבן, ולמיה. אחר כך אליי.', 'Three scrolls in the library, twenty stoneborn, and Lamia. Then to me.'),
    won: L('למיה ברחה לחושך שלה. קומי, מכשפה של הקטה.', 'Lamia has fled into her dark. Rise, Witch of Hecate.'),
    steps: [
      { k: 'find', item: 'lost_scroll', at: 'library', r0: 25, r1: 110, msg: L('מגילה ראשונה, חרוכה בקצוות. האותיות עוד זזות.', 'A first scroll, singed at the edges. The letters still move.'), text: L('מצאי את המגילה הראשונה סביב הספרייה הנשכחת', 'Find the first scroll round the Forgotten Library') },
      { k: 'find', item: 'lost_scroll', at: 'library', r0: 60, r1: 160, msg: L('המגילה השנייה. היא חמה במגע.', 'The second scroll. It is warm to the touch.'), text: L('מצאי את המגילה השנייה סביב הספרייה הנשכחת', 'Find the second scroll round the Forgotten Library') },
      { k: 'find', item: 'lost_scroll', at: 'library', r0: 120, r1: 220, msg: L('המגילה השלישית. שלוש, כמו הפנים של הקטה.', 'The third scroll. Three, like the faces of Hecate.'), text: L('מצאי את המגילה השלישית, רחוק יותר מהספרייה הנשכחת', 'Find the third scroll, further out from the Forgotten Library') },
      { k: 'kill', type: ['stoneborn'], n: 20, at: 'library', r: 520, feed: true, text: L('הביסי 20 בני־אבן סביב הספרייה', 'Defeat 20 stoneborn round the library') },
      { k: 'ext', id: 'lamia', at: 'library', r0: 70, r1: 150, fight: { foe: { type: 'lamia', hp: 7, dl: 3, tint: '#a66bff', name: L('למיה, מלכת הצללים', 'Lamia, Queen of Shadows') } },
        start: L('"ילדה קטנה עם לפיד. כמה מתוק."', '"A little girl with a torch. How sweet."'), text: L('הביסי את למיה (עילית מוגברת) ליד הספרייה', 'Beat Lamia (a boosted elite) by the library') },
      back(H2),
    ],
    reward: { items: [['potion_hp', 4], ['potion_mp', 4], ['drachma', 1200]] } },
  { id: 'q_job_mag_2_asclepius', ext: true, giver: giverOf(A2), lvl: 40, noReturn: true, expMul: 1, jobs: true, tier: 2, path: A2,
    title: L('פרשת הדרכים: דלת האור', 'The Crossroads: the Door of Light'),
    offer: L('"מי שמרפאה, הולכת לאן שכואב."', '"She who heals goes where it hurts."'),
    said: [L('בחרת באור. אבי היה אומר: קודם כל, ידיים. אחר כך, סבלנות. ורק בסוף, אלים.', 'You chose the light. My father used to say: first, hands. Then, patience. And only last, gods.'),
      L('בדרכים שבין דלפי לנאופקטוס יש נוסעים פצועים. רפאי חמישה מהם בריפוי הקדוש שלך. ליד נאופקטוס חיים הנחשים הקדושים: אני צריכה שישה עורות.', 'On the roads between Delphi and Naupaktos lie wounded travellers. Heal five of them with your holy healing. By Naupaktos live the sacred snakes: I need six skins.'),
      L('ושיירת המרפאים שלנו יוצאת מדלפי. שמרי עליהם. אם אחד מהם נופל, לא שמרת.', 'And our healers\' caravan leaves Delphi. Keep them. If one of them falls, you did not.')],
    hint: L('חמישה נוסעים פצועים, שישה עורות נחש, ושיירת המרפאים ליד דלפי. אחר כך אליי.', "Five wounded travellers, six snake skins, and the healers' caravan by Delphi. Then to me."),
    won: L('המרפאים חזרו בשלום, וכולם מדברים עלייך. קומי, כוהנת של אסקלפיוס.', 'The healers came back safe, and they all speak of you. Rise, Priestess of Asclepius.'),
    steps: [
      { k: 'ext', id: 'travellers', at: 'delphoi', r0: 60, r1: 300, heal: { n: 5, who: 'traveller', hp: .3 }, text: L('רפאי 5 נוסעים פצועים בדרכים סביב דלפי (ריפוי קדוש)', 'Heal 5 wounded travellers on the roads round Delphi (Holy Heal)') },
      { k: 'collect', item: 'sacred_snakeskin', n: 6, hunt: ['pythonling'], at: 'naupaktos', r: 520, feed: true, text: L('אספי 6 עורות של נחשים קדושים ליד נאופקטוס', 'Collect 6 skins of the sacred snakes by Naupaktos') },
      { k: 'trial', id: 'caravan', at: 'delphoi', r0: 110, r1: 200, secs: 240, guard: { n: 3, who: 'healer', hp: 2.2 }, foe: L('שודד דרכים', 'Brigand'),
        waves: [['corax', 4, -1], ['maenad', 4, 0], ['stoneborn', 3, 1]],
        start: L('יאסו (מרחוק): "הם באים על השיירה! שמרי שהמרפאים יחיו!"', 'Iaso (from afar): "They are on the caravan! Keep the healers alive!"'), won: L('שלושת המרפאים עומדים, פצועים אבל חיים.', 'The three healers stand, hurt but alive.'),
        text: L('הגני על שיירת המרפאים ליד דלפי: 3 גלים, והמרפאים צריכים לחיות', "Defend the healers' caravan by Delphi: 3 waves, and the healers must live") },
      back(A2),
    ],
    reward: { items: [['potion_hp', 4], ['potion_mp', 4], ['drachma', 1200]] } },
  { id: 'q_job_mag_3_hecate', ext: true, giver: giverOf(H2), lvl: 80, noReturn: true, expMul: 1.3, jobs: true, tier: 3, path: H2,
    title: L('שלושת המפתחות', 'The Three Keys'),
    offer: L('"להקטה שלושה לפידים. הם כבו, ואת תדליקי אותם."', '"Hecate has three torches. They have gone out, and you will light them."'),
    said: [L('להקטה שלושה לפידים בשלוש פרשות דרכים רחוקות: בפלה, בדיון ובזקרוס שבכרתים. הם כבו. הדליקי אותם.', 'Hecate has three torches at three far crossroads: at Pella, at Dion and at Zakros on Crete. They have gone out. Light them.'),
      L('סביב דיון השלג חי: ארבעים מיצוריו. ועל האולימפוס מחכה בן של טיפון. כשהוא נופל, את אשפית.', 'Round Dion the snow is alive: forty of its creatures. And on Olympus waits a son of Typhon. When he falls, you are a Sorceress.')],
    hint: L('הלפידים בפלה, דיון וזקרוס; 25 יצורי שלג סביב דיון; בן טיפון על האולימפוס.', 'The torches at Pella, Dion and Zakros; 25 snow creatures round Dion; a son of Typhon on Olympus.'),
    won: L('שלושה לפידים בוערים, ובן טיפון שותק. קומי, אשפית.', 'Three torches burn, and the son of Typhon is silent. Rise, Sorceress.'),
    steps: [
      { k: 'use', at: 'pella', r0: 60, r1: 170, shrine: true, label: L('להדליק את הלפיד של הקטה', "Light Hecate's torch"), msg: L('להבה סגולה, גבוהה כמו אדם.', 'A violet flame, as tall as a man.'), text: L('הדליקי את הלפיד של הקטה בפרשת הדרכים ליד פלה', "Light Hecate's torch at the crossroads by Pella") },
      { k: 'use', at: 'dion', r0: 60, r1: 170, shrine: true, label: L('להדליק את הלפיד של הקטה', "Light Hecate's torch"), msg: L('הלפיד השני. השלג סביבו נמס.', 'The second torch. The snow round it melts.'), text: L('הדליקי את הלפיד השני ליד דיון', 'Light the second torch by Dion') },
      { k: 'use', at: 'zakros', r0: 50, r1: 150, shrine: true, label: L('להדליק את הלפיד של הקטה', "Light Hecate's torch"), msg: L('שלושה לפידים. בכל העולם מישהו מרים את הראש.', 'Three torches. Across the world someone raises her head.'), text: L('הדליקי את הלפיד השלישי ליד זקרוס שבכרתים', 'Light the third torch by Zakros on Crete') },
      { k: 'kill', type: ['khione', 'boread'], n: 40, at: 'dion', r: 600, feed: true, text: L('הביסי 40 יצורי שלג (כיונות ובוראדים) סביב דיון', 'Defeat 40 snow creatures (khiones and boreads) round Dion') },
      { k: 'ext', id: 'typhonling', at: 'olympus', r0: 80, r1: 200, fight: { foe: { type: 'typhonling', hp: 7, dl: 3, name: L('בן טיפון', 'Son of Typhon') } },
        start: L('הסלעים רועדים. משהו עם מאה ראשים מנסה להיזכר מי הוא.', 'The rocks shake. Something with a hundred heads tries to remember who it is.'), text: L('הביסי את בן טיפון (עילית) על האולימפוס', 'Beat the Son of Typhon (an elite) on Olympus') },
      back(H2),
    ],
    reward: { items: [['potion_hp', 6], ['potion_mp', 6], ['drachma', 4000]] } },
  { id: 'q_job_mag_3_asclepius', ext: true, giver: giverOf(A2), lvl: 80, noReturn: true, expMul: 1.3, jobs: true, tier: 3, path: A2,
    title: L('המגפה בפלה', 'The Plague in Pella'),
    offer: L('"בפלה אנשים לא מתים מחרב. הם מתים מנשימה."', '"In Pella people do not die by the sword. They die by a breath."'),
    said: [L('בפלה יש מגפה. עשרה כפריים שוכבים בבתים ולא קמים. רפאי אותם.', 'There is a plague in Pella. Ten villagers lie in their houses and do not rise. Heal them.'),
      L('הסטריגות, ציפורי הלילה, מפיצות אותה. ארבעים. ואז תפגשי את מי ששולח אותן: נוסוס, רוח המחלה.', 'The strixes, the night birds, spread it. Forty. Then you will meet the one who sends them: Nosos, the spirit of sickness.')],
    hint: L('עשרה כפריים חולים בפלה, 25 סטריגות, ונוסוס.', 'Ten sick villagers in Pella, 25 strixes, and Nosos.'),
    won: L('פלה נושמת. מהיום את קדושה של אסקלפיוס.', 'Pella breathes. From today you are a Saint of Asclepius.'),
    steps: [
      { k: 'ext', id: 'villagers', at: 'pella', r0: 15, r1: 120, heal: { n: 10, who: 'villager', hp: .25, sick: true }, text: L('רפאי 10 כפריים חולים בפלה', 'Heal 10 sick villagers in Pella') },
      { k: 'kill', type: ['strix'], n: 40, at: 'pella', r: 600, feed: true, text: L('הביסי 40 סטריגות סביב פלה', 'Defeat 40 strixes round Pella') },
      { k: 'ext', id: 'nosos', at: 'pella', r0: 130, r1: 260, fight: { foe: { type: 'shade', hp: 9, dl: 4, tint: '#8adf5a', name: L('נוסוס, רוח המחלה', 'Nosos, Spirit of Sickness'), sick: true } },
        start: L('אוויר ירוק ומתוק מדי. משהו נושם לך בעורף.', 'Green air, too sweet. Something breathes on the back of your neck.'), text: L('הביסי את נוסוס, רוח המחלה, ליד פלה', 'Beat Nosos, the Spirit of Sickness, by Pella') },
      back(A2),
    ],
    reward: { items: [['potion_hp', 6], ['potion_mp', 6], ['drachma', 4000]] } },
  { id: 'q_job_mag_4_hecate', ext: true, giver: giverOf(H2), lvl: 150, noReturn: true, expMul: 1.6, jobs: true, tier: 4, path: H2,
    title: L('כרוזת הקטה', 'Herald of Hecate'),
    offer: L('"הקטה שומרת על המפתחות של השאול. שלושה מהם נגנבו."', '"Hecate keeps the keys of the underworld. Three of them were stolen."'),
    said: [L('הקטה שומרת על המפתחות של השאול. שלושה מהם נגנבו, ועכשיו הם תלויים על צווארים של מתים.', 'Hecate keeps the keys of the underworld. Three of them were stolen, and now they hang on the necks of the dead.'),
      L('רדי לאכרון. קחי את המפתחות מהחזקים שבהם. וקמפה, השומרת של הטרטרוס, תנסה לעצור אותך. אל תתני לה.', 'Go down to the Acheron. Take the keys from the strongest of them. And Kampe, the keeper of Tartarus, will try to stop you. Do not let her.')],
    hint: L('לאכרון, שלושה מפתחות מהעילית, וקמפה.', 'To the Acheron, three keys from the elites, and Kampe.'),
    won: L('המפתחות חזרו. הקטה מכירה את הקול שלך עכשיו, כרוזה.', 'The keys are back. Hecate knows your voice now, Herald.'),
    steps: [
      { k: 'visit', at: 'acheron', r: 70, msg: L('המים של האכרון שחורים ושקטים. כאן מתחילה הירידה.', 'The waters of the Acheron are black and still. Here the descent begins.'), text: L('רדי אל האכרון', 'Go down to the Acheron') },
      { k: 'collect', item: 'hecate_key', n: 3, at: 'acheron', r: 600, elites: ['keres', 'vrykolakas', 'empusa'], text: L('קחי 3 מפתחות של הקטה מאויבי עילית סביב האכרון', 'Take 3 Keys of Hecate from elite foes round the Acheron') },
      { k: 'ext', id: 'kampe', at: 'acheron', r0: 90, r1: 200, fight: { boss: { id: 'mag_kampe', base: 'kampe', alt: 'lamia', theme: 'venom', tint: '#4a8a3a', hp: 1.3, name: L('קמפה, שומרת הטרטרוס', 'Kampe, Keeper of Tartarus'), title: L('גרסה מוגברת', 'Boosted') } },
        start: L('האדמה נפתחת, וזנב של עקרב עולה ממנה.', "The earth opens, and a scorpion's tail rises from it."), text: L('הביסי את קמפה (מוגברת) ליד האכרון', 'Beat Kampe (boosted) by the Acheron') },
      { ...back(H2), text: L('חזרי למקדש הקטה: הדו־קרב האחרון מחכה לך', 'Go back to the Temple of Hecate: the last duel waits for you', 'Vuelve al templo de Hécate: te espera el último duelo') }, // (the duel: masterboss.js)
    ],
    reward: { items: [['potion_hp', 8], ['potion_mp', 8], ['drachma', 12000]] } },
  { id: 'q_job_mag_4_asclepius', ext: true, giver: giverOf(A2), lvl: 150, noReturn: true, expMul: 1.6, jobs: true, tier: 4, path: A2,
    title: L('דם הגורגונה', "The Gorgon's Blood"),
    offer: L('"אתנה נתנה לאבי את דם הגורגונה. מצד אחד מרפא, מהשני הורג."', '"Athena gave my father the Gorgon\'s blood. From one side it heals, from the other it kills."'),
    said: [L('אתנה נתנה לאבי את דם הגורגונה: מהצד הימני מרפא, מהשמאלי הורג. ממנו הוא למד להחזיר מתים.', 'Athena gave my father the Gorgon\'s blood: from the right side it heals, from the left it kills. From it he learnt to bring back the dead.'),
      L('אספי שישה בקבוקונים מהיצורים של האי שאין ממנו חזרה. אחר כך לכי לאכרון ובקשי מהאדס נשמה אחת. ואם הוא נותן, הוציאי אותה משם בחיים.', 'Collect six vials from the creatures of the Island of No Return. Then go to the Acheron and ask Hades for one soul. And if he gives it, bring it out of there alive.')],
    hint: L('שישה בקבוקוני דם באי שאין ממנו חזרה, האדס ליד האכרון, והנשמה האבודה החוצה.', 'Six vials of blood on the Island of No Return, Hades by the Acheron, and the lost soul out.'),
    won: L('הנשמה הלכה הביתה. מהיום את מרפאה של אפולו.', 'The soul has gone home. From today you are a Healer of Apollo.'),
    steps: [
      { k: 'collect', item: 'gorgon_blood', n: 6, hunt: ['keres', 'vrykolakas', 'boneArcher', 'empusa', 'spiderling', 'nykteris'], at: 'noreturn', r: 600, feed: true, text: L('אספי 6 בקבוקוני דם מהיצורים של האי שאין ממנו חזרה', 'Collect 6 vials of blood from the creatures of the Island of No Return') },
      { k: 'ext', id: 'hades', at: 'acheron', r0: 20, r1: 60, talk: 'hades', text: L('דברי עם האדס ליד האכרון: בקשי להחזיר נשמה', 'Talk to Hades by the Acheron: ask for a soul back') },
      { k: 'ext', id: 'escort', at: 'acheron', r0: 20, r1: 60, escort: { dist: 150, secs: 240, hp: 3 }, text: L('הובילי את הנשמה האבודה החוצה, 150 מ׳ מהאכרון, בתוך 4 דקות ותחת התקפה', 'Lead the lost soul out, 150 m from the Acheron, within 4 minutes and under attack') },
      { ...back(A2), text: L('חזרי לגן המרפא: הדו־קרב האחרון מחכה לך', "Go back to the healer's garden: the last duel waits for you", 'Vuelve al jardín del sanador: te espera el último duelo') }, // (the duel: masterboss.js)
    ],
    reward: { items: [['potion_hp', 8], ['potion_mp', 8], ['drachma', 12000]] } },
  { id: 'q_job_mag_5_hecate', ext: true, giver: giverOf(H2), lvl: 200, noReturn: true, expMul: 2, jobs: true, tier: 5, path: H2,
    title: L('קול הכאוס', 'The Voice of Chaos'),
    offer: L('"מתחת לכל קסם יש כאוס. הגיע הזמן שתשמעי אותו."', '"Beneath every spell there is chaos. It is time you heard it."'),
    said: [L('מתחת לכל קסם יש כאוס, ומשהו שם התעורר. הסדקים נפתחים בים, בין מיטילנה להפייסטיה.', 'Beneath every spell there is chaos, and something there has woken. The rifts open in the sea, between Mytilene and Hephaistia.'),
      L('שלושה שומרים עומדים על הסדק. ומאחוריהם, הצל של טיפון עצמו. זה לא הוא, רק הצל שלו. זה מספיק.', 'Three guardians stand at the rift. And behind them, the shadow of Typhon himself. It is not he, only his shadow. It is enough.')],
    hint: L('מיטילנה, משם להפייסטיה: שלושה שומרי סדק, והצל של טיפון.', 'Mytilene, then Hephaistia: three rift guardians, and the Shadow of Typhon.'),
    won: L('הצל חזר לסדק, והסדק נסגר. את הכוהנת הגדולה של הקטה.', 'The shadow has gone back into the rift, and the rift is shut. You are the High Priestess of Hecate.'),
    steps: [
      { k: 'visit', at: 'mytilene', r: 70, msg: L('בנמל של מיטילנה הים רועד בלי רוח.', "In Mytilene's harbour the sea trembles with no wind."), text: L('בקרי במיטילנה', 'Visit Mytilene') },
      { k: 'ext', id: 'guardians', at: 'hephaistia', r0: 90, r1: 220, fight: { n: 3, foe: { type: 'typhonling', hp: 5, dl: 3, tint: '#6a2aa8', name: L('שומר הסדק', 'Rift Guardian') } },
        start: L('האוויר נקרע. שלוש צורות יוצאות מהסדק.', 'The air tears. Three shapes step out of the rift.'), text: L('הביסי 3 שומרי סדק (עילית) ליד הפייסטיה', 'Beat 3 rift guardians (elites) by Hephaistia') },
      { k: 'ext', id: 'typhon', at: 'hephaistia', r0: 90, r1: 220, fight: { boss: { id: 'mag_typhon_shadow', base: 'typhonling', theme: 'storm', tint: '#2a0a3a', hp: 1.6, name: L('הצל של טיפון', 'Shadow of Typhon'), title: L('מתוך הסדק', 'From the rift') } },
        start: L('הצל של טיפון ממלא את השמיים. מאה ראשים, ואף אחד מהם לא מוצק.', 'The Shadow of Typhon fills the sky. A hundred heads, and not one of them solid.'), text: L('הביסי את הצל של טיפון ליד הפייסטיה', 'Beat the Shadow of Typhon by Hephaistia') },
      back(H2),
    ],
    reward: { items: [['potion_hp', 10], ['potion_mp', 10], ['drachma', 30000]] } },
  { id: 'q_job_mag_5_asclepius', ext: true, giver: giverOf(A2), lvl: 200, noReturn: true, expMul: 2, jobs: true, tier: 5, path: A2,
    title: L('כרוזת האליסיון', 'Herald of Elysium'),
    offer: L('"שער האליסיון נפתח פעם במאה שנה. הפעם מישהו מנסה לשבור אותו."', '"The gate of Elysium opens once in a hundred years. This time someone is trying to break it."'),
    said: [L('המוזות שמרו את הדרך לאליסיון בשירים. תשעה צלילים פזורים סביב מיטילנה ותרה: אספי אותם.', 'The Muses kept the road to Elysium in songs. Nine notes lie scattered round Mytilene and Thera: gather them.'),
      L('ואז, בתרה, השער. הצללים של הצדיקים יעמדו לצידך. אם אחד מהם נופל, השער נסגר.', 'Then, on Thera, the gate. The shades of the just will stand beside you. If one of them falls, the gate shuts.')],
    hint: L('תשעה צלילים של המוזות סביב מיטילנה ותרה, ושער האליסיון בתרה.', 'Nine notes of the Muses round Mytilene and Thera, and the gate of Elysium on Thera.'),
    won: L('השער עמד. מהיום את יד אסקלפיוס.', 'The gate held. From today you are the Hand of Asclepius.'),
    steps: [
      { k: 'collect', item: 'muse_note', n: 5, at: 'mytilene', r: 260, scatter: [40, 200], text: L('אספי 5 צלילים של המוזות סביב מיטילנה', 'Gather 5 notes of the Muses round Mytilene') },
      { k: 'collect', item: 'muse_note', n: 9, at: 'thera', r: 240, scatter: [30, 160], text: L('אספי את 4 הצלילים האחרונים סביב תרה', 'Gather the last 4 notes round Thera') },
      { k: 'trial', id: 'elysium', at: 'thera', r0: 60, r1: 150, secs: 420, guard: { n: 3, who: 'shade', hp: 3 }, foe: L('פורץ השער', 'Gate-breaker'),
        waves: [['keres', 4, 0], ['vrykolakas', 4, 0], ['erinys', 3, 1], ['boneArcher', 4, 1], ['typhonling', 2, 2, { elite: true, hp: 2 }]],
        start: L('השער זוהר. הצללים של הצדיקים קמים לידך: "אנחנו איתך."', 'The gate glows. The shades of the just rise beside you: "We are with you."'), won: L('חמישה גלים נשברו על השער, ושלושת הצללים עוד עומדים.', 'Five waves broke on the gate, and the three shades still stand.'),
        text: L('הגני על שער האליסיון בתרה: 5 גלים, ושלושת הצללים צריכים לחיות', 'Defend the gate of Elysium on Thera: 5 waves, and the three shades must live') },
      back(A2),
    ],
    reward: { items: [['potion_hp', 10], ['potion_mp', 10], ['drachma', 30000]] } },
  // ---- 15.7: the ultimate trials (a champion of a region at the ultimate's level), per path
  ...[[2, 'larisa', 'centaurBrute', L('זקן הקנטאורים', 'Centaur Elder')], [3, 'olympus', 'gryphon', L('גריפון הפסגה', 'Gryphon of the Peak')], [4, 'samos', 'khalkotauros', L('שור הארד של סאמוס', 'Bronze Bull of Samos')], [5, 'hephaistia', 'typhonling', L('בן טיפון הבכור', 'Eldest Son of Typhon')]]
    .flatMap(([tier, at, type, name]) => [H2, A2].map((path) => ({
      id: `q_ult_mag_${tier}_${path}`, ext: true, giver: giverOf(path), lvl: MT[ULTS[path][tier]].lvl, noReturn: true, expMul: .5, jobs: true, ult: ULTS[path][tier], path, tier,
      get title() { return L(`ניסיון האולטימייט: ${nm(ULTS[path][tier]).he}`, `The Ultimate Trial: ${nm(ULTS[path][tier]).en}`); }, // read when shown: the job skills' names load after this module
      offer: L('"כוח כזה לא מלמדים. מוכיחים שמגיע לך."', '"Power like this is not taught. You prove you deserve it."'),
      hint: L(`האלוף מחכה ליד ${PL(at).he}.`, `The champion waits near ${PL(at).en}.`),
      steps: [
        { k: 'ext', id: 'champion', at, r0: 120, r1: 260, fight: { foe: { type, hp: 6, dl: 3, name } }, start: L('האלוף מרים את ראשו. הוא חיכה לך.', 'The champion raises its head. It was waiting for you.'), text: L(`הביסי את ${name.he} ליד ${PL(at).he}`, `Beat the ${name.en} near ${PL(at).en}`) },
        back(path),
      ],
      reward: { items: [['potion_mp', 3], ['drachma', 500 * tier]] } }))),
];
// the skill economy (Roy 30.10): each ultimate's trial ~2 h (ult_long.js); the master teaches it after, at x2 (skillecon.js)
for (const q of MQ) if (/^q_ult_mag_\d_/.test(q.id)) longTrial(q, { job: 'mage', tier: q.tier });
export const MQ_BY = Object.fromEntries(MQ.map((q) => [q.id, q]));
const ROAD = (tier, path) => MQ_BY[`q_job_mag_${tier}_${path}`];

function addItems() {
  const reg = (id, o) => { ITEMS[id] ||= { id, kind: 'quest', stack: true, ...o }; };
  reg('lost_scroll', { color: '#e8d8a8', name: L('מגילת כישוף אבודה', 'Lost Spell Scroll', 'Pergamino de hechizo perdido'), desc: L('מגילה חרוכה מהספרייה הנשכחת. האותיות זזות כשלא מסתכלים.', 'A singed scroll from the Forgotten Library. The letters move when no one is looking.', 'Un pergamino chamuscado de la Biblioteca Olvidada. Las letras se mueven cuando nadie mira.') });
  reg('sacred_snakeskin', { color: '#c8d890', name: L('עור של נחש קדוש', 'Sacred Snake Skin', 'Piel de serpiente sagrada'), desc: L('עור שנחש של אסקלפיוס השיל. יאסו ביקשה שישה.', 'A skin shed by a snake of Asclepius. Iaso asked for six.', 'Una piel que mudó una serpiente de Asclepio. Yaso pidió seis.') });
  reg('hecate_key', { color: '#b48aff', name: L('מפתח של הקטה', 'Key of Hecate', 'Llave de Hécate'), desc: L('מפתח ברונזה שחור, קר כמו מים של השאול.', 'A key of black bronze, cold as the waters of the underworld.', 'Una llave de bronce negro, fría como las aguas del inframundo.') });
  reg('gorgon_blood', { color: '#8a1a2a', name: L('בקבוקון דם גורגונה', "Vial of Gorgon's Blood", 'Frasco de sangre de gorgona'), desc: L('מהצד הימני מרפא, מהשמאלי הורג. אל תתבלבלי.', 'From the right side it heals, from the left it kills. Do not mix them up.', 'Del lado derecho cura, del izquierdo mata. No los confundas.') });
  reg('muse_note', { color: '#fff1b0', name: L('צליל של המוזות', 'Note of the Muses', 'Nota de las Musas'), desc: L('צליל שנשאר באוויר אחרי שהשיר נגמר. אפשר להחזיק אותו ביד.', 'A note left in the air after the song ended. You can hold it in your hand.', 'Una nota que quedó en el aire cuando acabó la canción. Puedes tenerla en la mano.') });
}

// ------------------------------------------------------------------------------------------- the figures she keeps alive
// A friendly figure of a quest (a wounded traveller, a sick villager, a healer of the caravan, a lost soul, a shade at the gate):
// in g.allies, so the monsters go for it (entities.js Enemy.target); its hurts and heals go through allies.js (A.hurtNpc, the
// heals' npc branch); it never fights. Lying (hurt), standing (healed), or walking behind her (escort).
class Ward extends Ally {
  constructor(g, rig, x, z, o) {
    super(g, rig, x, z); this.follow = false; this.power = 0; this.ward = true; this.name = o.name; this.id = o.id;
    this.maxHp = Math.max(1, o.maxHp); this.hp = this.maxHp * (o.hp ?? 1); this.mode = o.mode || 'stand'; this.speed = 5.4; this.facing = o.facing || 0; this.ghost = !!o.ghost;
    if (o.tint || o.ghost) rig.root.traverse((m) => { if (m.isMesh && m.material && !Array.isArray(m.material)) { m.material = m.material.clone(); if (o.tint) m.material.color?.lerp?.(new THREE.Color(o.tint), .55); if (o.ghost) { m.material.transparent = true; m.material.opacity = .6; } } });
  }
  damage(amount) { if (this.dead || this.gone) return false; this.g.mageAllies?.hurtNpc(this, amount); this.hitT = .25; return true; }
  update(dt) {
    const g = this.g; this.anim.moving = false; this.anim.attackT = -1; this.anim.sit = false;
    if (this.dead) { this.rig.root.rotation.z = Math.min(1.5, (this.rig.root.rotation.z || 0) + dt * 3); animateRig(this.rig, dt, this.anim); this.sync(); this.rig.root.rotation.z = Math.min(1.5, this.rig.root.rotation.z); return; }
    if (this.mode === 'lie') { this.anim.sit = true; }
    else if (this.mode === 'follow' && g.player) {
      const p = g.player.pos, d = Math.hypot(this.pos.x - p.x, this.pos.z - p.z);
      if (d > 2.6) { const a = Math.atan2(p.x - this.pos.x, p.z - this.pos.z), sp = Math.min(this.speed * (d > 7 ? 1.3 : 1), d * 2.5); this.moveBy(Math.sin(a) * sp * dt, Math.cos(a) * sp * dt); this.facing = a; this.anim.moving = true; }
      if (d > 45) { this.pos.set(p.x - Math.sin(g.player.facing) * 2, 0, p.z - Math.cos(g.player.facing) * 2); this.snapGround(); }
    }
    if (this.ghost) this.pos.y = g.world.ground(this.pos.x, this.pos.z) + .25 + Math.sin((g.time || 0) * 2 + this.pos.x) * .12;
    try { animateRig(this.rig, dt, this.anim); } catch { /* a rig without these poses */ }
    this.sync();
  }
}

// ------------------------------------------------------------------------------------------- the quest bosses
// A boss of the caves' kind (bosscaves.js CaveBoss: its bar, its rage at half, its quake), without the cave's flags and loot: a
// purse, draughts and the quest's step
const makeQuestBoss = (CaveBoss) => class QuestBoss extends CaveBoss {
  constructor(g, type, x, z, opts = {}) { super(g, type, x, z, opts); this.questBoss = true; }
  update(dt) { this.seen = -Infinity; super.update(dt); } // (no cave here: nothing of its health goes out to a cave's party)
  die() {
    if (this.dead) return;
    const g = this.g, lv = this.level;
    this.drop = [['drachma', Math.round(80 + lv * 16)], ['potion_mp', 2 + Math.floor(lv / 100)], ['relic', 1]];
    this.disengage?.(); this.qTele?.kill?.(); this.qTele = null; for (const r of this.rain || []) r.tele?.kill(); this.rain = null;
    sfx('boss_roar', { vol: 1 }); g.shake?.(.6);
    g.ui?.toast?.(t(L(`${this.B.name.he} נפל!`, `${this.B.name.en} has fallen!`)), 5000);
    const exp = this.exp; Enemy.prototype.die.call(this);
    if (exp) g.giveExp?.(exp, this.pos);
    this.aura?.removeFromParent();
  }
};
let QuestBoss = null;
function spawnBoss(g, B0, x, z) {
  if (!BC) return null;
  const lv = g.hero?.level || 100, base = ETYPES[B0.base] ? B0.base : (B0.alt || 'cyclops'), B = { party: 1, f: false, ...B0, base, lv };
  const key = BC.typeOf(g, B); g.enemyClass[key] = QuestBoss;
  const e = g.spawnEnemy(key, x, z, { level: lv, facing: Math.atan2(g.player.pos.x - x, g.player.pos.z - z) });
  if (e && B0.hp) { e.maxHp = e.hp = Math.round(e.maxHp * B0.hp); e.baseMaxHp = e.maxHp; }
  if (e) { e.lairGuard = true; e.noExp = true; e.engage?.(); }
  return e;
}
// a named foe (an elite, bigger, with more health): Lamia, the son of Typhon, Nosos, the rift guardians, the champions
function spawnNamed(g, f, x, z) {
  const type = ETYPES[f.type] ? f.type : 'shade';
  const e = g.spawnEnemy(type, x, z, { level: Math.max(1, (g.hero?.level || 40) + (f.dl || 0)), elite: f.elite !== false, spawnFx: true }); if (!e) return null;
  e.maxHp = e.hp = Math.round(e.maxHp * (f.hp || 3)); e.name = f.name; e.lairGuard = true; e.state = 'chase';
  const s = (e.rig?.root?.scale?.x || 1) * 1.25; e.rig?.root?.scale?.setScalar?.(s);
  if (f.tint && e.rig?.root) e.rig.root.traverse((o) => { if (o.isMesh && o.material?.color && !Array.isArray(o.material)) { o.material = o.material.clone(); o.material.color.lerp(new THREE.Color(f.tint), .5); } });
  if (f.sick) e.mgSick = true;
  return e;
}

// ------------------------------------------------------------------------------------------- install
export function installMageQuests(g, { ui } = {}) {
  if (g.mageQuests) return g.mageQuests;
  import('../bosscaves.js').then((m) => { BC = m; QuestBoss = makeQuestBoss(m.CaveBoss); }).catch((e) => console.warn('mage quest bosses', e));
  addItems(); addQuests(MQ);
  const MI = installMageItems(g), A = () => g.mageAllies;
  const Q = () => g.quests, jq = () => g.jobQuests, ctx = () => g.jobPlaces?.ctx;
  const act = (id) => !!Q()?.act?.[id], stepOf = (id) => Q()?.extStep(id), done = (id) => !!Q()?.done?.has(id);
  const toast = (x, ms = 4000) => (ui || g.ui)?.toast?.(t(x), ms);
  const F = () => (g.flags.mq ||= {});
  let hooked = null, acc = 0, trial = null, fight = null, heal = null, escort = null, elites = [], fed = [], feedT = 0, eliteT = 0, scat = {};
  const masterPos = (path) => ctx()?.npcPos(MASTER[path]) || ctx()?.hall('mage');
  const where = (q, s) => {
    if (s.id === 'back') return masterPos(s.path || q.path);
    if (s.heal) { const h = heal?.q === q && heal.list.find((w) => !w.healed); return h ? { x: h.pos.x, z: h.pos.z } : Q().spotFor(q, s); }
    if (s.escort && escort?.q === q && escort.go) return escort.goal;
    return Q().spotFor(q, s);
  };
  function hook(Qs) { if (hooked === Qs) return; hooked = Qs; for (const q of MQ) Qs.ext[q.id] = (s) => where(q, s); }
  const rigOf = (who, i) => { const seed = { traveller: 4100, villager: 4300, healer: 4500, shade: 4700, soul: 4900 }[who] + i * 7; try { return makeVillager(seed); } catch { return makeVillager(1); } };
  // a figure, in g.allies and allies.js (the heals find it there)
  function ward(who, i, x, z, o) {
    const W = new Ward(g, rigOf(who, i), x, z, { name: o.name, id: who + i, maxHp: (g.hero?.maxHp || 500) * (o.hp || 1), hp: o.start ?? 1, mode: o.mode, facing: o.facing, tint: o.tint, ghost: o.ghost });
    W.snapGround(); A()?.npcAdd(W);
    if (o.loose) loose.add(W); else g.allies.push(W); // (loose: no monster goes for it; updated here, not by main.js)
    return W;
  }
  function dropWard(W) { if (!W) return; W.gone = true; A()?.npcRemove(W); W.remove(); loose.delete(W); g.allies = g.allies.filter((x) => x !== W); }
  const loose = new Set();
  g.updaters.push({ fn: (dt) => { for (const W of loose) W.update(dt); } });
  const glow = (pos, colors, n = 14) => g.fx?.spawn?.(new THREE.Vector3(pos.x, (pos.y ?? g.world.ground(pos.x, pos.z)) + 1, pos.z), n, { colors, speed: 2.2, life: 1, gravity: -1.2, size: .16, spread: .7 });

  // ---- heal: figures lying at spots round the mark; any heal of hers that reaches one stands it up
  function tickHeal(q, s, p, dt) {
    const c = T.PLACES[s.at]; if (!c) return;
    const st = Q().act[q.id]; const near = Math.hypot(p.x - c.x, p.z - c.z) < s.r1 + 160;
    if (!heal || heal.q !== q) { endHeal(); if (!near) return; heal = { q, s, list: [], fx: 0 }; placeHeal(); }
    if (!near) { endHeal(); return; }
    if ((heal.fx -= dt) <= 0) { heal.fx = .9; for (const w of heal.list) if (!w.healed) glow(w.pos, s.heal.sick ? ['#8adf5a', '#4a8a2a', '#c8ff9a'] : ['#e05a4a', '#ffffff'], 4); }
    const n = heal.list.filter((w) => w.healed).length; if (st && st.n !== n) { st.n = n; g.autosave?.(); }
    if (n >= s.heal.n) { const qq = heal.q; endHeal(); toast(L('כולם עומדים על הרגליים.', 'Every one of them is on their feet.'), 4000); sfx('quest_done'); Q().advanceExt(qq.id, s.id); }
  }
  function placeHeal() {
    const { q, s } = heal, c = T.PLACES[s.at], st = Q().act[q.id], got = st?.n | 0, H = s.heal;
    for (let i = 0, k = 0; heal.list.length < H.n && k < 160; k++) {
      const a = k * 2.399 + q.id.length * .7, r = s.r0 + (k * 53 % Math.max(1, s.r1 - s.r0)), x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, h = T.heightAt(x, z);
      if (h < 1.5 || T.waterAt(x, z, h, T.coastDist(x, z)) != null || g.world.collide?.blocked?.(x, z, .8)) continue;
      const done0 = i < got; i++;
      const W = ward(H.who, i, x, z, { loose: true, name: H.who === 'villager' ? L('כפרי חולה', 'A sick villager') : L('נוסע פצוע', 'A wounded traveller'), hp: 1, start: done0 ? 1 : H.hp, mode: done0 ? 'stand' : 'lie', facing: a, tint: H.sick && !done0 ? '#9ad870' : null });
      W.healed = done0;
      W.onHeal = () => { if (W.healed) return; W.healed = true; W.mode = 'stand'; W.hp = W.maxHp; glow(W.pos, ['#fff1b0', '#8dff9a', '#ffffff'], 26); sfx('heal'); g.floatAt?.(W.pos, t(L('תודה!', 'Thank you!')), 'exp', 2.4); if (H.sick) W.rig.root.traverse((m) => { if (m.isMesh && m.material?.color) m.material.color.lerp(new THREE.Color('#ffffff'), .25); }); };
      heal.list.push(W);
    }
  }
  function endHeal() { if (!heal) return; for (const W of heal.list) dropWard(W); heal = null; }

  // ---- a fight at a mark (Lamia, the son of Typhon, Nosos, Kampe, the rift guardians, the Shadow, the champions): they rise when
  // she comes near; all fall, the step ends; she leaves (or falls), they go and the step waits for her again
  function tickFight(q, s, p) {
    const at = Q().spotFor(q, s); if (!at) return;
    const d = Math.hypot(p.x - at.x, p.z - at.z), f = s.fight;
    if (!fight) {
      if (d > 30 || g.cutscene) return;
      fight = { q, s, at, foes: [] };
      for (let i = 0; i < (f.n || 1); i++) { const a = i / (f.n || 1) * TAU + .6, x = at.x + Math.sin(a) * 9, z = at.z + Math.cos(a) * 9; fight.foes.push(f.boss ? spawnBoss(g, f.boss, x, z) : spawnNamed(g, f.foe, x, z)); }
      fight.foes = fight.foes.filter(Boolean);
      if (s.start) toast(s.start, 4500); sfx('boss_roar', { vol: .7 }); g.shake?.(.4);
      return;
    }
    const st = Q().act[q.id]; if (st && (f.n || 1) > 1) st.n = fight.foes.filter((e) => e.dead).length;
    if (fight.foes.every((e) => e.dead)) { endFight(); toast(L('ניצחת.', 'You won.'), 3000); sfx('quest_done'); Q().advanceExt(q.id, s.id); return; }
    // Nosos breathes his sickness round him: a slow poison on her while she stands close
    for (const e of fight.foes) if (e.mgSick && !e.dead && Math.hypot(p.x - e.pos.x, p.z - e.pos.z) < 6 && Math.random() < .25) { g.hero.hp = Math.max(1, g.hero.hp - g.hero.maxHp * .01); glow(p, ['#8adf5a', '#4a8a2a'], 4); g.syncHud?.(); }
    if (d > 70 || g.player.dead) { endFight(true); toast(g.player.dead ? L('נפלת. חזרי לסימן כדי לנסות שוב.', 'You fell. Go back to the mark to try again.') : L('התרחקת, והקרב נגמר. חזרי לסימן כדי לנסות שוב.', 'You went too far and the fight is off. Go back to the mark to try again.'), 4500); }
  }
  function endFight(drop) {
    if (!fight) return; if (drop) for (const e of fight.foes) if (!e.dead) { e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); }
    fight = null;
  }

  // ---- a trial: waves at a mark in a limited time (15: "fail -> the step starts over"); with `guard`, figures by her that must
  // live (the healers' caravan, the shades at the gate): one falls, the trial fails
  function startTrial(q, s, at) {
    trial = { q, s, at, key: q.id + ':' + (g.time | 0), t: s.secs || 300, foes: [], wave: -1, said: 0, guards: [] };
    g.trial = true; Q().act[q.id].n = 0;
    if (s.guard) for (let i = 0; i < s.guard.n; i++) { const a = i / s.guard.n * TAU, x = at.x + Math.sin(a) * 3.2, z = at.z + Math.cos(a) * 3.2; const W = ward(s.guard.who, i, x, z, { name: s.guard.who === 'shade' ? L('צל של צדיק', 'Shade of the Just') : L('מרפא', 'Healer'), hp: s.guard.hp, start: 1, mode: 'stand', facing: a, ghost: s.guard.who === 'shade', tint: s.guard.who === 'shade' ? '#cfe4ff' : null }); W.onDeath = () => { if (trial) trial.lost = W; }; trial.guards.push(W); }
    toast(s.start, 4500); sfx('discover'); g.shake?.(.5); nextWave();
  }
  function nextWave() {
    const T0 = trial; T0.wave++; T0.foes = T0.foes.filter((f) => !f.dead);
    const [type0, n, dl, o = {}] = T0.s.waves[T0.wave], type = ETYPES[type0] ? type0 : 'skeleton', lv = Math.max(1, (g.hero?.level || 40) + (dl || 0));
    if (T0.wave > 0) { toast(L(`גל ${T0.wave + 1} מתוך ${T0.s.waves.length}!`, `Wave ${T0.wave + 1} of ${T0.s.waves.length}!`), 2500); sfx('bell'); }
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + .4 + T0.wave, x = T0.at.x + Math.sin(a) * 13, z = T0.at.z + Math.cos(a) * 13;
      const e = g.spawnEnemy?.(type, x, z, { level: lv, spawnFx: true, elite: !!o.elite }); if (!e) continue;
      if (o.hp) { e.maxHp = e.hp = Math.round(e.maxHp * o.hp); }
      e.trialFoe = T0.key; e.lairGuard = true; if (T0.s.foe && !o.elite) e.name = T0.s.foe; if (['idle', 'lurk', 'wander'].includes(e.state)) e.state = 'chase';
      T0.foes.push(e);
    }
  }
  function endTrial(won, why) {
    if (!trial) return; const { q, s, foes, guards } = trial; trial = null; g.trial = false;
    for (const e of foes) if (!e.dead) { e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); }
    for (const W of guards) dropWard(W);
    if (won) { toast(s.won, 5000); sfx('quest_done'); Q().advanceExt(q.id, s.id); }
    else { if (Q().act[q.id]) Q().act[q.id].n = 0; if (why) toast(why, 5000); Q().refreshMarks(); }
  }
  function tickTrial(q, s, p, step) {
    const at = Q().spotFor(q, s); if (!at) return;
    if (!trial) { if (Math.hypot(p.x - at.x, p.z - at.z) < 14 && !g.cutscene) startTrial(q, s, at); return; }
    trial.t -= step; if (Q().act[q.id]) Q().act[q.id].n = trial.wave;
    if (trial.lost) { const W = trial.lost; endTrial(false, L(`${t(W.name)} נפל. הניסיון מתחיל מחדש.`, `${t(W.name)} fell. The trial starts over.`)); return; }
    if (trial.foes.every((e) => e.dead)) { if (trial.wave + 1 >= s.waves.length) endTrial(true); else nextWave(); return; }
    if (g.player.dead) endTrial(false, L('נפלת. הניסיון מתחיל מחדש.', 'You fell. The trial starts over.'));
    else if (Math.hypot(p.x - trial.at.x, p.z - trial.at.z) > 45) endTrial(false, L('יצאת מהזירה. הניסיון נכשל.', 'You left the field. The trial failed.'));
    else if (trial.t <= 0) endTrial(false, L('הזמן עבר. הניסיון נכשל.', 'Time is up. The trial failed.'));
    else if (Math.ceil(trial.t) % 60 === 0 && Math.ceil(trial.t) !== trial.said) { trial.said = Math.ceil(trial.t); toast(L(`נשארו ${trial.said} שניות`, `${trial.said} seconds left`), 1800); }
  }

  // ---- escort: the lost soul waits at the mark; she comes near, it follows her; s.escort.dist out from the Acheron in time; shades
  // come for it on the way (they go for whichever is nearer, entities.js); it falls or the time runs out: back to the start
  function tickEscort(q, s, p, step) {
    const at = Q().spotFor(q, s); if (!at) return; const E = s.escort;
    if (!escort || escort.q !== q) {
      endEscort(); if (Math.hypot(p.x - at.x, p.z - at.z) > 60) return;
      const c = T.PLACES[s.at] || at, dx = at.x - c.x, dz = at.z - c.z, d = Math.hypot(dx, dz) || 1;
      let goal = { x: c.x + dx / d * E.dist, z: c.z + dz / d * E.dist }; for (let k = 0; k < 12 && T.heightAt(goal.x, goal.z) < 1.5; k++) { const a = Math.atan2(dx, dz) + (k + 1) * .5 * (k % 2 ? 1 : -1); goal = { x: c.x + Math.sin(a) * E.dist, z: c.z + Math.cos(a) * E.dist }; }
      escort = { q, s, at, goal, go: false, t: E.secs, foes: [], spawnT: 6, said: 0, soul: ward('soul', 0, at.x + 2, at.z, { name: L('נשמה אבודה', 'A lost soul'), hp: E.hp, start: 1, mode: 'stand', ghost: true, tint: '#9fd8ff' }) };
      escort.soul.onDeath = () => { if (escort) escort.lost = true; };
      return;
    }
    const W = escort.soul;
    if (!escort.go) { if (Math.hypot(p.x - W.pos.x, p.z - W.pos.z) < 5) { escort.go = true; W.mode = 'follow'; toast(L('הנשמה נצמדת אלייך. הוציאי אותה מכאן, מהר.', 'The soul clings to you. Get it out of here, fast.'), 4500); sfx('magic'); Q().refreshMarks(); } return; }
    escort.t -= step;
    if ((escort.spawnT -= step) <= 0 && escort.foes.filter((e) => !e.dead).length < 4) {
      escort.spawnT = 9; const a = Math.random() * TAU, x = W.pos.x + Math.sin(a) * 14, z = W.pos.z + Math.cos(a) * 14;
      const e = g.spawnEnemy?.(['keres', 'vrykolakas', 'shade'].find((k) => ETYPES[k]) || 'skeleton', x, z, { level: g.hero.level, spawnFx: true });
      if (e) { e.lairGuard = true; e.state = 'chase'; e.name = L('שומר השאול', 'Warden of the Dead'); escort.foes.push(e); }
    }
    const gd = Math.hypot(W.pos.x - escort.goal.x, W.pos.z - escort.goal.z);
    if (gd < 8) { const qq = escort.q; glow(W.pos, ['#ffffff', '#9fd8ff', '#fff1b0'], 40); endEscort(); toast(L('הנשמה רואה את השמש, ונעלמת בתוכה.', 'The soul sees the sun, and fades into it.'), 5000); sfx('quest_done'); Q().advanceExt(qq.id, s.id); return; }
    const fail = escort.lost ? L('הנשמה נפלה. היא חוזרת לאכרון: נסי שוב.', 'The soul fell. It goes back to the Acheron: try again.') : escort.t <= 0 ? L('הזמן עבר. הנשמה נמשכת בחזרה לאכרון.', 'Time is up. The soul is pulled back to the Acheron.') : g.player.dead ? L('נפלת. הנשמה חוזרת לאכרון.', 'You fell. The soul goes back to the Acheron.') : null;
    if (fail) { endEscort(); toast(fail, 5000); Q().refreshMarks(); return; }
    if (Math.ceil(escort.t) % 60 === 0 && Math.ceil(escort.t) !== escort.said) { escort.said = Math.ceil(escort.t); toast(L(`נשארו ${escort.said} שניות`, `${escort.said} seconds left`), 1800); }
  }
  function endEscort() { if (!escort) return; dropWard(escort.soul); for (const e of escort.foes) if (!e.dead) { e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); } escort = null; }

  // ---- Hades by the Acheron (15.5: "talk Hades"): his shade stands at the mark while the step asks for him; near him, his words
  let hades = null, hadesBusy = false;
  async function tickHades(q, s, p) {
    const at = Q().spotFor(q, s); if (!at) return;
    if (!hades) { hades = ward('soul', 3, at.x, at.z, { loose: true, name: NAMES.mag_hades.n, hp: 99, mode: 'stand', tint: '#1a1028' }); A()?.npcRemove(hades); hades.rig.root.scale.setScalar(1.35); }
    if (hadesBusy || Math.hypot(p.x - at.x, p.z - at.z) > 5 || g.cutscene) return;
    hadesBusy = true;
    try {
      await g.S.talk([['mag_hades', L('בתו של אסקלפיוס שלחה אותך. אבא שלה גנב ממני מתים, וזאוס הרג אותו על זה.', "Asclepius' daughter sent you. Her father stole the dead from me, and Zeus killed him for it.")],
        ['mag_hades', L('נשמה אחת. ילד שטבע בנמל, ושעוד לא שתה מהלתה. קחי אותו, אם תצליחי להוציא אותו. השומרים שלי לא ישאלו שאלות.', 'One soul. A boy who drowned in the harbour, and has not yet drunk from the Lethe. Take him, if you can get him out. My wardens will not ask questions.')]]);
      Q().advanceExt(q.id, s.id);
    } finally { hadesBusy = false; }
  }
  const dropHades = () => { if (hades) { dropWard(hades); hades = null; } };

  // ---- feed: a kill or collect step's monsters keep coming round her while she is in its area (a few at a time)
  function tickFeed(q, s, p, step) {
    const c = T.PLACES[s.at]; if (!c || Math.hypot(p.x - c.x, p.z - c.z) > (s.r || 500)) return;
    fed = fed.filter((e) => !e.dead && g.enemies.includes(e));
    if ((feedT -= step) > 0 || fed.length >= 3) return; feedT = 5;
    const types = (s.type || s.hunt || []).filter((k) => ETYPES[k]); if (!types.length) return;
    const a = Math.random() * TAU, x = p.x + Math.sin(a) * 26, z = p.z + Math.cos(a) * 26, h = T.heightAt(x, z); if (h < 1.5 || T.waterAt(x, z, h, T.coastDist(x, z)) != null) return;
    const e = g.spawnEnemy?.(types[Math.floor(Math.random() * types.length)], x, z, { level: Math.max(1, g.hero.level - 1), spawnFx: true }); if (e) fed.push(e);
  }
  // ---- the Keys of Hecate: elites of the dead round the Acheron while she is there; each drops one
  function tickElites(q, s, p, step) {
    const c = T.PLACES[s.at]; if (!c) return;
    elites = elites.filter((e) => { if (e.dead) { if (!e._mgKey) { e._mgKey = true; g.dropLoot?.(s.item, 1, e.pos.x, e.pos.z, true); } return false; } return true; });
    if (Math.hypot(p.x - c.x, p.z - c.z) > s.r || elites.length >= 2 || g.hero.count(s.item) >= s.n) return;
    if ((eliteT -= step) > 0) return; eliteT = 6;
    const a = Math.random() * TAU, x = p.x + Math.sin(a) * 28, z = p.z + Math.cos(a) * 28; if (T.heightAt(x, z) < 1.5) return;
    const types = s.elites.filter((k) => ETYPES[k]); if (!types.length) return;
    const e = g.spawnEnemy?.(types[Math.floor(Math.random() * types.length)], x, z, { level: g.hero.level, elite: true, spawnFx: true });
    if (e) { e.name = L('נושא מפתח', 'Key-bearer'); elites.push(e); }
  }
  // ---- scattered finds (the notes of the Muses): a few glinting on the ground while she is near
  function tickScatter(q, s, p, dt) {
    const c = T.PLACES[s.at], H = g.hero, need = s.n - H.count(s.item), S0 = (scat[s.at] ||= { list: [] });
    if (!c || need <= 0 || Math.hypot(p.x - c.x, p.z - c.z) > s.scatter[1] + 120) { S0.list = S0.list.filter((h) => g.pickups?.includes(h.loot)); return; }
    if (!S0.list.length || S0.list.every((h) => !g.pickups?.includes(h.loot))) {
      const out = []; for (let k = 0; out.length < need && k < 90; k++) { const a = k * 2.399 + q.id.length, r = s.scatter[0] + (k * 37 % (s.scatter[1] - s.scatter[0])); const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, h = T.heightAt(x, z); if (h > 1.5 && T.waterAt(x, z, h, T.coastDist(x, z)) == null && !g.world.collide?.blocked?.(x, z, .6)) out.push({ x, z }); }
      S0.list = out.map((sp) => { g.dropLoot?.(s.item, 1, sp.x, sp.z, true); return { ...sp, loot: g.pickups?.[g.pickups.length - 1], fx: 0 }; });
    }
    for (const h of S0.list) if (g.pickups?.includes(h.loot) && (h.fx -= dt) <= 0) { h.fx = .8; const lp = h.loot.pos || h; g.fx?.spawn?.(new THREE.Vector3(lp.x, g.world.ground(lp.x, lp.z) + .6, lp.z), 6, { colors: ['#fff1b0', '#ffffff', '#ffd84a'], speed: 1.4, life: .9, gravity: -1, size: .12, spread: .5 }); }
  }

  g.updaters.push({ fn: (dt) => {
    const Qs = Q(); if (!Qs || !g.hero || g.state !== 'play') return;
    hook(Qs);
    acc += dt; if (acc < .25) return; const step = acc; acc = 0;
    const p = g.player?.pos; if (!p || g.world?.realm) return;
    let tq = null, fq = null, hq = null, eq = null, dq = null;
    for (const q of MQ) {
      if (!act(q.id)) continue; const s = Qs.step(q); if (!s) continue;
      if (s.k === 'trial') tq = [q, s];
      else if (s.fight) fq = [q, s];
      else if (s.heal) hq = [q, s];
      else if (s.escort) eq = [q, s];
      else if (s.talk === 'hades') dq = [q, s];
      else if ((s.k === 'kill' || s.k === 'collect') && s.feed) tickFeed(q, s, p, step);
      if (s.k === 'collect' && s.elites) tickElites(q, s, p, step);
      if (s.k === 'collect' && s.scatter) tickScatter(q, s, p, step);
    }
    if (tq) tickTrial(tq[0], tq[1], p, step); else if (trial) endTrial(false);
    if (fq) { if (fight && fight.s !== fq[1]) endFight(true); tickFight(fq[0], fq[1], p); } else if (fight) endFight(true);
    if (hq) tickHeal(hq[0], hq[1], p, step); else if (heal) endHeal();
    if (eq) tickEscort(eq[0], eq[1], p, step); else if (escort) endEscort();
    if (dq) tickHades(dq[0], dq[1], p); else if (hades) dropHades();
    hookShops();
  } });

  // ------------------------------------------------------------------ Damnameneus and Iaso (jobplaces.js talkMaster: g.jobMasterHooks)
  const say = (key, x) => g.S.say(key, x);
  const roadFor = (tier, path) => ROAD(tier, path);
  // Roy 29.10: no shortcut any more (17.4 walked only the last step past a road's levels): every road is walked whole, at any level
  function beginRoad(q, who) {
    const Jq = jq(); if (!Jq) return; Jq.begin(q.id, who); Jq.track(q.id);
  }
  (g.jobMasterHooks ||= {}).mage = ({ p, add, nt }) => {
    const J = g.jobs, H = g.hero, Jq = jq(); if (J?.active !== 'mage' || !Jq) return false;
    const key = p.key, mp = p.def.path || (key === 'iaso' ? 'asclepius' : 'hecate'), tier = J.tier || 1, path = J.path;
    const dust = () => g.jobPlaces?.people?.dust?.(g.player.pos.x, g.player.pos.z, 50);
    const v2 = skillsV2On();
    // skills v2: the job-2 calling, chosen for good (null: not now)
    const choose = async () => {
      const { WIZ_CALLINGS: W, wizTitle } = await import('../../skillsv2/catalog/wizard.js');
      const c = await g.S.choose(key, W.ask, [W.damage.name, W.support.name, W.later]); if (c !== 0 && c !== 1) return null;
      const m = c === 0 ? 'damage' : 'support', ttl = wizTitle(2, m, g.onlineChar?.body === 'm' ? 'm' : 'f');
      const ok = await g.S.choose(key, Object.fromEntries(Object.keys(W.swear).map((l) => [l, W.swear[l].replace('{title}', ttl[l] || ttl.en)])), [W.oathYes, W.oathNo]);
      return ok === 0 ? { path: W[m].oath, sworn: W.sworn[m] } : null;
    };
    // 11: "switching path: with Damnameneus / Iaso, for a Water of Lethe + drachmas; the other path's skills lock and are kept"
    if (tier >= 2 && path && path !== mp && v2) { // (skills v2: her calling is sworn for good; the other master only greets her)
      add(L('על הקריאה שלי', 'About my calling', 'Sobre mi vocación'), async () => { const { WIZ_CALLINGS: W } = await import('../../skillsv2/catalog/wizard.js'); await say(key, W.other); });
      return true;
    }
    if (tier >= 2 && path && path !== mp) {
      add(L('להחליף את הדרך שלי לדרך שלך', 'Change my path to yours'), async () => {
        const fee = 500 + 20 * (H.level | 0), lethe = H.count('lethe_water');
        const c = await g.S.choose(key, L(`להחליף דרך עולה מי לתה אחד (יש לך ${lethe}) ו־${fee} דרכמות. הכישופים של הדרך הישנה יינעלו ויישמרו. להחליף?`, `Changing path costs one Water of Lethe (you have ${lethe}) and ${fee} drachmas. The old path's spells lock and are kept. Change?`), [L('להחליף', 'Change'), L('לא עכשיו', 'Not now')]);
        if (c !== 0) return;
        const r = await api.switchPath(mp);
        if (r?.ok) { dust(); await say(key, mp === 'hecate' ? L('ברוכה הבאה לאש. אל תסתכלי אחורה.', 'Welcome to the fire. Do not look back.') : L('ברוכה הבאה לאור. הידיים שלך יזכרו.', 'Welcome to the light. Your hands will remember.')); }
      });
      return true; // (the other master's: no tier from her)
    }
    if (nt) {
      const q = roadFor(nt.tier, mp), id = q?.id;
      const advance = async () => {
        if (!nt.ready) { await say(key, (nt.primary > 0 ? L(`עברת את הדרך. עכשיו צריך רמה ${nt.level} ו־${nt.primary} INT.`, `You have walked the road. Now you need level ${nt.level} and ${nt.primary} INT.`) : L(`עברת את הדרך. עכשיו צריך רמה ${nt.level}.`, `You have walked the road. Now you need level ${nt.level}.`))); return; }
        const pick = v2 && nt.tier === 2 ? await choose() : null; if (v2 && nt.tier === 2 && !pick) return; // (skills v2: the calling first)
        const mp2 = pick?.path || mp;
        const r = await J.chiron.advance(nt.tier === 2 ? mp2 : null);
        if (r?.ok) { if (id && stepOf(id) === 'back') Q().advanceExt(id, 'back'); MI.tierStarter(nt.tier, mp2); dust(); await say(key, pick?.sworn || q?.won || L('עלית בדרגה.', 'You have risen.')); }
      };
      if (q && act(id) && stepOf(id) === 'back') add(L('חזרתי מהדרך', 'I am back from the road'), () => (nt.tier === 4 && g.masterBoss ? g.masterBoss.gate({ job: 'mage', path: mp }, advance) : advance())); // (job 4: the duel with the path's master first, masterboss.js)
      else if (q && act(id)) add(L('על הדרך שלי', 'About my road'), async () => { await say(key, q.hint); Jq.track(id); });
      else if (q && !done(id)) add(nt.tier === 2 && v2 ? L('הדרך לדרגה 2 (בסופה תבחרי את הקריאה שלך)', 'The road to job 2 (at its end you choose your calling)', 'El camino al trabajo 2 (al final eliges tu vocación)') : nt.tier === 2 ? (mp === 'hecate' ? L('דלת האש (הדרך של הקטה)', "The door of fire (Hecate's path)") : L('דלת האור (הדרך של אסקלפיוס)', "The door of light (Asclepius' path)")) : L(`הדרך לעבודה ${nt.tier}`, `The road to job ${nt.tier}`), async () => {
        if (H.level < q.lvl) { await say(key, L(`עוד מוקדם. חזרי אליי ברמה ${q.lvl}.`, `It is too early. Come back to me at level ${q.lvl}.`)); return; }
        const other = nt.tier === 2 && ROAD(2, mp === 'hecate' ? 'asclepius' : 'hecate');
        if (other && act(other.id)) {
          const c = await g.S.choose(key, L('את כבר בדרך של הדלת השנייה. לעזוב אותה ולקחת את שלי?', 'You are already on the other door\'s road. Leave it and take mine?'), [L('לעזוב ולקחת את שלך', 'Leave it, take yours'), L('לא עכשיו', 'Not now')]);
          if (c !== 0) return; api.drop(other.id);
        }
        await g.S.talk(q.said.map((l) => [key, l])); beginRoad(q, p.def.n);
      });
      else add(L(`לעלות לעבודה ${nt.tier}`, `Advance to job ${nt.tier}`), advance);
    }
    // 15.7: the ultimates of the tiers she holds, on her path
    for (const tr of [2, 3, 4, 5]) {
      if (!path || path !== mp || tier < tr) continue;
      const uid = ULTS[mp][tr], qid = `q_ult_mag_${tr}_${mp}`, q = MQ_BY[qid], s = SKILLS[uid]; if (!s || H.skills.includes(uid)) continue;
      if (stepOf(qid) === 'back') add(L('הבסתי את האלוף', 'I beat the champion'), async () => { Q().advanceExt(qid, 'back'); await say(key, L(`עכשיו את יכולה ללמוד את ${s.name.he}. ממני.`, `Now you may learn ${s.name.en}. From me.`)); });
      else if (act(qid)) add(L('על ניסיון האולטימייט', 'About the ultimate trial'), async () => { await say(key, q.hint); Jq.track(qid); });
      else if (!done(qid)) { if (H.level >= q.lvl) add(L(`ניסיון האולטימייט: ${s.name.he}`, `The ultimate trial: ${s.name.en}`), async () => { await say(key, q.offer); Jq.begin(qid, p.def.n); Jq.track(qid); }); }
      else { const price = ULT_PRICE(uid); add(L(`ללמוד את ${s.name.he} (${price} ₯)`, `Learn ${s.name.en} (${price} ₯)`), async () => {
        if (H.count('drachma') < price) { await say(key, L(`זה עולה ${price} דרכמות. חזרי כשיהיו לך.`, `It costs ${price} drachmas. Come back when you have them.`)); return; }
        if (!(await api.learnUlt(uid, price))) return; dust(); await say(key, L('הכוח הזה שלך עכשיו. השתמשי בו בחוכמה.', 'This power is yours now. Use it wisely.'));
      }); }
    }
    return !!nt || tier >= 2;
  };

  // ------------------------------------------------------------------ the hall's shops (after jobshops.js wrapped Shops)
  function hookShops() {
    const P = Shops.prototype; if (!P._jobs || P._mage) return; P._mage = true;
    const stock0 = P.stock;
    P.stock = function (npc) {
      const out = stock0.call(this, npc), H = this.g.hero;
      if (npc?.job !== 'mage') return out;
      // the Sibyl: the ultimates are Damnameneus' and Iaso's to teach, after their trial (15.7, 7.3)
      if (npc.role === 'job_trainer') for (const o of out) if (MT[o.id]?.ult && !o.owned) { o.can = false; o.note = MT[o.id].path === 'asclepius' ? L('את האולטימייט מלמדת יאסו, אחרי ניסיון האולטימייט', 'Iaso teaches the ultimate, after the ultimate trial') : L('את האולטימייט מלמד דמנמנאוס, אחרי ניסיון האולטימייט', 'Damnameneus teaches the ultimate, after the ultimate trial'); o.price = [{ ...o.price[0], n: ULT_PRICE(o.id) }]; }
      // Telchis (16.3, 6.6): the two sets' pieces of her level (her path's; both while she has none)
      if (npc.role === 'job_outfitter') {
        const lv = this.townLevel(npc), seen = new Set(out.map((o) => o.id)), path = g.jobs?.active === 'mage' ? g.jobs.path : null;
        for (const id of MI.stock(lv, path)) {
          const x = resolve(id); if (!x || seen.has(id)) continue; seen.add(id);
          const o = { key: 'g:' + id, id, kind: 'gear', name: x.name, desc: x.desc, icon: iconFor(id), rarity: x.rarity || 'common', slot: x.slot, price: [{ id: 'drachma', n: drachmaPrice(itemLevel(x), { gear: true, grade: gradeIndex(x.rarity) }), name: ITEMS.drachma.name, icon: iconFor('drachma') }], owned: H.gearOwned.includes(id) || H.weapons?.includes(id), min: x.minLevel || 1, note: (x.minLevel || 1) > H.level ? L(`החל מרמה ${x.minLevel}`, `From level ${x.minLevel}`) : null, set: x.setId || BASES_SET(id) };
          o.can = o.price.every((c) => H.count(c.id) >= c.n); // (shop174, Roy 14.11: sold above her level too, marked)
          out.push(o);
        }
        markLevelReq(H, out);
      }
      return out;
    };
  }
  const BASES_SET = (id) => (MAGE_SETS.find((s) => id.startsWith('set_' + s + '_')) || null);

  // ------------------------------------------------------------------ the dev start's switch_mage_path (the migration's rules)
  DEV_RPC.push((name, a, { row, view, err }) => {
    if (name !== 'switch_mage_path') return undefined;
    const jm = row.jobs.mage, p = a.p_path;
    if (!['hecate', 'asclepius'].includes(p)) throw err('PATH_INVALID');
    if (!jm || jm.archived) throw err('NOT_HELD');
    if ((jm.tier || 1) < 2) throw err('TIER_LOW');
    if (jm.path === p) throw err('PATH_INVALID');
    if (row.lethe < 1) throw err('NO_LETHE');
    const lv = Math.max(1, Math.min(300, row.active_job === 'mage' ? row.level : jm.level | 0 || 1)), fee = 500 + 20 * lv;
    if ((g.hero?.count?.('drachma') ?? fee) < fee) throw err('NO_DRACHMA');
    jm.path = p; row.lethe--;
    return { ...view(), fee, drachma: Math.max(0, (g.hero?.count?.('drachma') || 0) - fee) };
  });

  const api = {
    MQ, MQ_BY, ULTS, ULT_PRICE,
    act, stepOf,
    begin: (id, who) => { const q = MQ_BY[id]; if (q?.tier && !q.ult) beginRoad(q, who); else jq()?.begin(id, who); },
    // a road left (the other door taken): its things go, it can be taken again
    drop: (id) => { const Qs = Q(), q = MQ_BY[id]; if (!Qs?.act[id] || !q) return false; if (trial?.q === q) endTrial(false); if (fight?.q === q) endFight(true); if (heal?.q === q) endHeal(); if (escort?.q === q) endEscort(); Qs.leaveStep(q); delete Qs.act[id]; if (Qs.tracked === id) Qs.tracked = null; Qs.refreshMarks(); g.autosave?.(); return true; },
    // 11: the other path (the server takes the Lethe and the drachmas; a dev start's purse is taken here, like replace_job)
    async switchPath(p) {
      const J = g.jobs, H = g.hero, S = g.onlineStats; if (!J || !H || !S) return { ok: false, code: 'NO_HERO' };
      const fee = 500 + 20 * (H.level | 0); if (H.count('drachma') < fee) { toast(L('אין מספיק דרכמות.', 'Not enough drachmas.')); return { ok: false, code: 'NO_DRACHMA' }; }
      await g.onlineProgress?.flush?.();
      const r = await S.call('switch_mage_path', { p_path: p });
      if (!r.ok) { toast({ NO_LETHE: L('צריך מי לתה.', 'You need a Water of Lethe.'), TIER_LOW: L('קודם עבודה 2.', 'First job 2.') }[r.code] || L(`לא הצליח (${r.code})`, `It did not work (${r.code})`)); return r; }
      const paid = Number.isFinite(+r.r?.fee) ? +r.r.fee : fee;
      if (!S.local && g.onlineChar?.id && g.onlineProgress?.sync) await g.onlineProgress.sync(); else H.takeItem('drachma', Math.min(paid, H.count('drachma')));
      J.refresh?.(); g.mage?.refresh?.(true); sfx('levelup'); toast(p === 'hecate' ? L('הדרך של הקטה פתוחה.', "Hecate's path is open.") : L('הדרך של אסקלפיוס פתוחה.', "Asclepius' path is open."), 5000); g.autosave?.();
      return r;
    },
    // the skill economy (Roy 30.10): the server takes the fee and records it (learn_job_skill, lessons.js g.skillEcon); true when learnt
    async learnUlt(uid, price) { if (g.skillEcon) { const r = await g.skillEcon.learn(uid); if (r?.ok) sfx('quest_done'); return !!r?.ok; } const H = g.hero; H.takeItem('drachma', price); H.learn?.(uid); if (!H.skills.includes(uid)) H.skills.push(uid); H.setUlt?.(uid); H.cds[uid] = 0; g.syncHud?.(true); g.autosave?.(); sfx('quest_done'); return true; },
    // (the tests)
    trialState: () => trial && { id: trial.q.id, t: trial.t, wave: trial.wave, waves: trial.s.waves.length, foes: trial.foes.filter((e) => !e.dead).length, guards: trial.guards.filter((w) => !w.dead).length },
    trialClock: (x) => { if (trial) trial.t = x; }, trialFoes: () => trial?.foes || [], trialGuards: () => trial?.guards || [],
    fightState: () => fight && { id: fight.q.id, step: fight.s.id, foes: fight.foes.filter((e) => !e.dead).length }, fightFoes: () => fight?.foes || [],
    healState: () => heal && { id: heal.q.id, n: heal.list.length, healed: heal.list.filter((w) => w.healed).length }, healFigures: () => heal?.list || [],
    escortState: () => escort && { id: escort.q.id, go: escort.go, t: escort.t, goal: escort.goal, soul: escort.soul && { x: escort.soul.pos.x, z: escort.soul.pos.z, hp: escort.soul.hp, dead: escort.soul.dead } }, escortSoul: () => escort?.soul || null,
    hadesNear: () => !!hades, items: MI,
  };
  return (g.mageQuests = api);
}
