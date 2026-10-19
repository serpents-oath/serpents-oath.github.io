// Side quests: townsfolk hand them out, the tracker and the map follow them, and they pay in weapons, gear, skills,
// potions and experience.
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import * as PR from './props.js';
import { L } from './text.js';
import { t } from './i18n.js';
import { expFor, WEAPONS, GEAR, ITEMS, SKILLS } from './rpg.js';
import { rollWeapon } from './weapons.js';

const TAU = Math.PI * 2;
const SETTLE = new Set(['city', 'town', 'village', 'home']);
const P = (id) => T.PLACES[id];

// step kinds (where a step has a place, `at` is a place id and `uv` a raw map point; either works):
//  kill    {type: [..] | null (any), n, at|uv, r, night}         hunt spawns help when type is set
//  collect {item, n, hunt: [..], at|uv, r}                        the items are handed over at the end
//  chest   {at|uv, r0, r1, coast, near, from, guards, items}      a guarded chest somewhere out there
//  use     {at|uv, r0, r1, from, shrine, label, take, give, msg}  something to do at a spot (a shrine when asked)
//  find    {item, at|uv, r0, r1, coast, near, from, keep, msg}    a lost thing glinting on the ground; handed over at
//                                                                 the end unless keep is set
//  visit   {at|uv, r0, r1, r, msg}                                 get there (a spot in the ring, or the place itself)
//  talk    {who: {place, role}, take, give, line}                 a delivery, maybe with something to carry back
//  return                                                        back to the giver (added unless noReturn)
//  ext     {id}                                                   something another module watches and ends (giants.js): it
//                                                                 starts the quest (`ext` quests are never offered by townsfolk),
//                                                                 says where to go (quests.ext[quest id](step)) and calls advanceExt
// `from: 'prev'` centres a step's ring on the spot of the step before it.
const Q = [
  // ================================================================ the original twenty
  {
    id: 'q_boars', giver: { place: 'elaia', role: 'shepherd' }, lvl: 1,
    title: L('חזירי בר במטע הזיתים', 'Boars in the Olive Grove'),
    offer: L('חזירי בר עושים חגיגה במטע הזיתים מאחורי הכפר. עוקרים שתילים, רודפים אחרי העיזים, בלי טיפת בושה. תגרשי חמישה? השאר כבר יבינו את הרמז.',
      'Wild boars are throwing a party in the olive grove out back. Uprooting saplings, chasing goats, zero shame. Knock out five? The rest will get the hint.'),
    remind: L('עדיין שומעים אותם בלילות. עוד כמה, קדימה.', 'Still hear them at night. A few more, come on.'),
    done: L('שקט במטע, סוף סוף. קחי את האלה הזאת, גילפתי אותה מעץ זית בן מאה. היא קשוחה יותר ממני.', "The grove's quiet, finally. Take this club, carved from a hundred-year-old olive. It's tougher than I am."),
    steps: [{ k: 'kill', type: ['boar'], n: 5, at: 'elaia', r: 650, text: L('גרשי חזירי בר ליד אליאה', 'Chase off wild boars near Elaia') }],
    reward: { items: [['olive_club', 1], ['potion_hp', 2]] },
  },
  {
    id: 'q_letter', giver: { place: 'elaia', role: 'elder' }, lvl: 1, after: ['q_boars'],
    title: L('מכתב לאתונה', 'A Letter for Athens'), gives: [['sealed_letter', 1]],
    offer: L('יש לי מכתב חתום לסוחר בשוק של אתונה. הוא מחכה לו כבר שבוע ושולח לי יונים עצבניות. הדרך מערבה, אי אפשר לטעות.',
      "I've got a sealed letter for a merchant in the Athens market. He's been waiting a week and keeps sending me passive-aggressive pigeons. The road goes west, can't miss it."),
    remind: L('המכתב עוד אצלך? אתונה במערב. פשוט הולכים בדרך.', 'Still got the letter? Athens is west. Just follow the road.'),
    done: L('הגיע? מצוין. הנה כובע עור. השמש בדרכים לא עושה הנחות.', "Delivered? Nice. Here's a leather cap. The sun out there doesn't do discounts."),
    steps: [{ k: 'talk', who: { place: 'athenai', role: 'merchant' }, take: [['sealed_letter', 1]],
      line: L('סוף סוף! תגידי לזקן מאליאה שהמשלוח יוצא מחר. ותודה, באמת.', 'Finally! Tell the elder of Elaia the shipment leaves tomorrow. And thanks, seriously.'),
      text: L('מסרי את המכתב לסוחר באתונה', 'Deliver the letter to the merchant in Athens') }],
    reward: { items: [['leather_cap', 1]] },
  },
  {
    id: 'q_smith', giver: { place: 'athenai', role: 'smith' }, lvl: 2,
    title: L('עורות לנפחייה', 'Pelts for the Forge'),
    offer: L('המפוח שלי נקרע, והעור בשוק פשוט עלוב. תביאי לי שלושה עורות זאב מהגבעות, ואחשל לך להב שעושה כבוד.',
      "My bellows ripped and the leather in the market is trash. Bring me three wolf pelts from the hills and I'll forge you a blade that actually slaps."),
    remind: L('שלושה עורות. הזאבים בגבעות מסביב לעיר, לא אצלי בסדנה.', 'Three pelts. The wolves are in the hills, not in my workshop.'),
    done: L('עור מעולה. הנה הקופיס שלך: ארד קורינתי, מושחז פעמיים. שלא תגידי שלא פינקתי.', "Quality leather. Here's your kopis: Corinthian bronze, sharpened twice. Don't say I never spoil you."),
    steps: [{ k: 'collect', item: 'wolf_pelt', n: 3, hunt: ['wolf'], at: 'athenai', r: 750, text: L('אספי עורות זאב בגבעות סביב אתונה', 'Collect wolf pelts in the hills around Athens') }],
    reward: { items: [['bronze_kopis', 1]] },
  },
  {
    id: 'q_nets', giver: { place: 'piraeus', role: 'fisher' }, lvl: 2,
    title: L('סרטנים ברשתות', 'Crabs in the Nets'),
    offer: L('סרטני ענק עולים בלילה מהים וגוזרים לנו את הרשתות על החוף. כל לילה רשת אחרת. די כבר. תעזרי לנקות את החוף?',
      "Giant crabs crawl up at night and snip our nets on the beach. A new net every night. We're so over it. Help clear the shore?"),
    remind: L('הם עוד שם על החול. תיזהרי מהצבתות, הן לא מתבדחות.', "They're still on the sand. Watch the claws, they're not joking."),
    done: L('החוף נקי! קחי את הפגיונות של אבא שלי. הוא תמיד אמר: שתי ידיים מהירות עדיפות על מגן.', "Beach is clear! Take my dad's daggers. He always said two quick hands beat a shield."),
    steps: [{ k: 'kill', type: ['crab'], n: 6, at: 'piraeus', r: 450, text: L('הביסי סרטני ענק על החוף של פיראוס', 'Defeat giant crabs on the Piraeus shore') }],
    reward: { items: [['harbor_daggers', 1]] },
  },
  {
    id: 'q_amphora', giver: { place: 'piraeus', role: 'elder' }, lvl: 4,
    title: L('האמפורה האבודה', 'The Lost Amphora'),
    offer: L('פעם נטרפה פה ספינה, והגלים זרקו לחוף תיבה עם האמפורה הקדושה של הנמל. הבעיה: נחש ים החליט שזה הבית שלו עכשיו. תחזירי אותה?',
      "A ship wrecked here ages ago, and the waves dumped a chest with the harbour's sacred amphora on the beach. Problem: a sea serpent decided it lives there now. Bring it home?"),
    remind: L('התיבה על החוף, קרוב לכאן. והנחש אף פעם לא ישן, מצטער.', "The chest's on the beach, close by. The serpent never sleeps, sorry."),
    done: L('האמפורה חזרה הביתה! קחי את קמע הים. הדייגים נשבעים שהוא שומר על מי שעונדת אותו.', 'The amphora is home! Take the sea amulet. The fishers swear it looks out for whoever wears it.'),
    steps: [{ k: 'chest', at: 'piraeus', r0: 110, r1: 380, coast: true, guards: [{ type: 'crab', n: 3 }, { type: 'serpent', n: 1, elite: true }], items: [['lost_amphora', 1]],
      text: L('מצאי את התיבה על החוף והביסי את השומרים', 'Find the chest on the shore and beat its guardians') }],
    take: [['lost_amphora', 1]],
    reward: { items: [['sea_amulet', 1]] },
  },
  {
    id: 'q_hermes', giver: { place: 'korinthos', role: 'priest' }, lvl: 3, noReturn: true, gives: [['olive_branch', 1]],
    title: L('מנחה בפרשת הדרכים', 'An Offering at the Crossroads'),
    offer: L('הרמס שומר על הדרכים, וגם על כל מי שממהר. בפרשת הדרכים לאתונה יש לו מזבח קטן. תניחי שם את ענף הזית, והוא ילמד את הרגליים שלך לטוס.',
      "Hermes looks after the roads, and anyone in a hurry. At the crossroads toward Athens he's got a little shrine. Leave this olive branch there and he'll teach your feet to fly."),
    remind: L('המזבח בפרשת הדרכים, בדרך לאתונה. לא מסובך.', "The shrine's at the crossroads on the Athens road. Easy."),
    steps: [{ k: 'use', uv: [-.04, .02], r0: 9, r1: 22, shrine: true, take: [['olive_branch', 1]],
      label: L('הניחי מנחה', 'Leave an offering'), msg: L('רוח קלה מדגדגת לך את הקרסוליים. הרמס מרוצה.', 'A light breeze tickles your ankles. Hermes approves.'),
      text: L('הניחי את ענף הזית במזבח של הרמס בפרשת הדרכים', "Leave the olive branch at Hermes' crossroads shrine") }],
    reward: { skill: 'dash' },
  },
  {
    id: 'q_corhelm', giver: { place: 'korinthos', role: 'smith' }, lvl: 5,
    title: L('נוצות לקסדה', 'Feathers for a Crest'),
    offer: L('יש לי קסדה קורינתית כמעט גמורה, רק חסרה לה ציצה. נוצות של הרפיות הן הכי טובות, הן אף פעם לא נרטבות. תביאי לי שלוש?',
      "I've got a Corinthian helm almost done, it just needs a crest. Harpy feathers are the best, they never get soggy. Bring me three?"),
    remind: L('שלוש נוצות. ההרפיות מקננות על הגבעות הסלעיות, ויש להן אופי.', "Three feathers. Harpies nest on the rocky hills, and they've got attitude."),
    done: L('תראי איך היא מבריקה. היא שלך, הרווחת אותה ביושר.', "Look at that shine. It's yours, fair and square."),
    steps: [{ k: 'collect', item: 'harpy_feather', n: 3, hunt: ['harpy'], at: 'korinthos', r: 850, text: L('אספי נוצות הרפיה סביב קורינתוס', 'Collect harpy feathers around Corinth') }],
    reward: { items: [['corinthian_helm', 1]] },
  },
  {
    id: 'q_moly', giver: { place: 'thebai', role: 'priest' }, lvl: 5,
    title: L('עשב המולי', 'The Moly Herb'),
    offer: L('אסקלפיוס ביקש שנגדל עשב מולי. גנבים החביאו את השתילים בתיבה מחוץ לעיר, ועכשיו מתים מהלכים שומרים עליה. כן, באמת. תחזירי את העשב, ואלמד אותך את תפילת הריפוי.',
      "Asclepius asked us to grow moly. Thieves stashed the plants in a chest outside the city, and now the walking dead guard it. Yes, really. Bring the herb back and I'll teach you the healing prayer."),
    remind: L('התיבה מחוץ לעיר. המתים לא ממש יודעים לשחרר.', "The chest's outside the city. The dead aren't great at letting go."),
    done: L('העשב שרד, יופי. עכשיו תקשיבי: כשמתפללים לאסקלפיוס, הנשימה הופכת לאור. נסי.', 'The herb made it, nice. Now listen: when you pray to Asclepius, breath turns into light. Try it.'),
    steps: [{ k: 'chest', at: 'thebai', r0: 200, r1: 430, guards: [{ type: 'skeleton', n: 2 }, { type: 'serpent', n: 2 }], items: [['moly_herb', 1]],
      text: L('מצאי את התיבה עם עשב המולי מחוץ לתבאי', 'Find the chest with the moly herb outside Thebes') }],
    take: [['moly_herb', 1]],
    reward: { skill: 'heal' },
  },
  {
    id: 'q_amazons', giver: { place: 'argos', role: 'elder' }, lvl: 6,
    title: L('האתגר של האמזונות', "The Amazons' Challenge"),
    offer: L('שליחה של האמזונות עברה פה וחיפשה לוחמת שתוכיח את עצמה. ובינתיים, סאטירים שיכורים עושים בלגן בכרמים. שתי ציפורים במכה אחת: תביסי שמונה, והיא תשאיר לך מתנה.',
      'An Amazon envoy passed through, scouting for a warrior to prove herself. Meanwhile, drunk satyrs are trashing our vineyards. Two birds, one stone: beat eight and she\'ll leave you a gift.'),
    remind: L('הסאטירים בכרמים שמסביב. השליחה צופה, אז תני הופעה.', "The satyrs are in the vineyards around town. The envoy's watching, so put on a show."),
    done: L('השליחה ראתה הכול והשאירה לך את צמד הגרזנים שלה. אומרים שבידיים הנכונות הם אף פעם לא מחטיאים.', 'The envoy saw everything and left you her twin axes. In the right hands, they say, they never miss.'),
    steps: [{ k: 'kill', type: ['satyr'], n: 8, at: 'argos', r: 750, text: L('הביסי סאטירים סביב ארגוס', 'Defeat satyrs around Argos') }],
    reward: { items: [['amazon_sagaris', 1]] },
  },
  {
    id: 'q_amazons2', giver: { place: 'argos', role: 'elder' }, lvl: 10, after: ['q_amazons'],
    title: L('ריקוד הלילה', 'The Night Dance'),
    offer: L('השליחה חזרה. לדבריה, אמזונות נלחמות הכי טוב בלילה, כשהמפלצות בשיא כוחן. תביסי שתים עשרה אחרי השקיעה, והיא תלמד אותך את ריקוד הלהבים.',
      "The envoy's back. She says Amazons fight best at night, when monsters are at their peak. Beat twelve after sundown and she'll teach you the blade dance."),
    remind: L('רק מה שנופל בלילה נחשב. כן, היא סופרת.', "Only night kills count. Yes, she's counting."),
    done: L('ככה רוקדות אמזונות. שני להבים, בלי הפסקה.', "That's how Amazons dance. Two blades, zero breaks."),
    steps: [{ k: 'kill', type: null, n: 12, night: true, text: L('הביסי מפלצות בלילה, בכל מקום', 'Defeat monsters at night, anywhere') }],
    reward: { skill: 'flurry' },
  },
  {
    id: 'q_labrys', giver: { place: 'kirrha', role: 'fisher' }, lvl: 7, noReturn: true,
    title: L('המקדש שעל החוף', 'The Shore Temple'),
    offer: L('יש מקדש ישן על החוף, עוד מימי מלכי כרתים. הגאות כיסתה אותו, ועכשיו יצורי ים גרים שם בלי לשלם שכירות. אומרים שיש שם תיבה עם גרזן כפול. תפתחי אותה, והוא שלך.',
      "There's an old shrine on the shore from the Cretan kings' days. The tide swallowed it and now sea creatures live there rent-free. Word is there's a chest with a double axe inside. Open it and it's yours."),
    remind: L('המקדש על החוף, לא רחוק מקירה.', "The shrine's on the shore, not far from Kirrha."),
    steps: [{ k: 'chest', at: 'kirrha', r0: 110, r1: 400, coast: true, rarity: 'rare', guards: [{ type: 'crab', n: 3 }, { type: 'serpent', n: 1, elite: true }], items: [['minoan_labrys', 1]],
      text: L('פתחי את התיבה במקדש שעל החוף ליד קירה', 'Open the chest at the shore shrine near Kirrha') }],
    reward: {},
  },
  {
    id: 'q_sun', giver: { place: 'delphoi', role: 'priest' }, lvl: 5, gives: [['sacred_lamp', 1]],
    title: L('המנורה של אפולו', "Apollo's Lamp"),
    offer: L('כל שנה מדליקים את מנורת הלהבה הקדושה ליד טבור העולם. השנה הדרכים מפחידות, והאומץ שלי נשאר בבית. תיקחי את המנורה, תדליקי שם ותחזרי?',
      'Every year we light the sacred lamp by the Navel of the World. This year the roads are sketchy and my courage stayed home. Take the lamp, light it there and come back?'),
    remind: L('טבור העולם ממש מעל העיר. מדליקים ליד האבן, זה הכול.', "The Navel of the World is right above town. Light it by the stone, that's it."),
    done: L('אפולו רואה את האור. קחי את קמע השמש, שיהיה לך חם על הלב.', 'Apollo sees the light. Take the sun amulet, keep your heart toasty.'),
    steps: [{ k: 'use', at: 'omphalos', r0: 7, r1: 16, take: [['sacred_lamp', 1]], label: L('הדליקי את המנורה', 'Light the lamp'),
      msg: L('הלהבה נדלקת לבד, לבנה וחמימה. מרשים.', 'The flame lights itself, white and warm. Fancy.'),
      text: L('הדליקי את המנורה ליד טבור העולם', 'Light the lamp at the Navel of the World') }],
    reward: { items: [['sun_amulet', 1]] },
  },
  {
    id: 'q_library', giver: { place: 'delphoi', role: 'elder' }, lvl: 10, noReturn: true,
    title: L('הספרייה הנשכחת', 'The Forgotten Library'),
    offer: L('מתחת למקדש אפולו יש ספרייה שאף אחד לא נכנס אליה מאה שנה. חיילי אבן שומרים על הדלת, וליד הכניסה יש תיבה עם קמע הינשוף של אתנה. תעברי אותם, והוא שלך. לנו אין את האומץ. וגם לא את הכושר, בואי נודה על האמת.',
      "Under Apollo's temple there's a library nobody's entered in a century. Stone soldiers guard the door, and by the entrance sits a chest with Athena's owl amulet. Get past them and it's yours. We don't have the nerve. Or, honestly, the cardio."),
    remind: L('הספרייה מתחת למקדש אפולו, מערבית לכאן.', "The library's under Apollo's temple, west of here."),
    steps: [{ k: 'chest', at: 'library', near: true, r0: 12, r1: 34, rarity: 'rare', guards: [{ type: 'stoneSoldier', n: 2 }, { type: 'skeleton', n: 2 }], items: [['owl_amulet', 1]],
      text: L('פתחי את התיבה ליד הספרייה הנשכחת', 'Open the chest by the Forgotten Library') }],
    reward: {},
  },
  {
    id: 'q_cyclops', giver: { place: 'naxos', role: 'elder' }, lvl: 9, noReturn: true,
    title: L('הקיקלופ של האי', 'The Island Cyclops'),
    offer: L('קיקלופ ירד מההרים וסחב לנו את העדרים. הוא נוחר ליד תיבה עם כל השלל שלו. רק הפטיש שלו שוקל כמו עגל. תביסי אותו, ומה שבתיבה שלך. עסקה?',
      "A cyclops came down from the hills and walked off with our flocks. He naps next to a chest full of loot. His hammer alone weighs as much as a calf. Beat him and the chest is yours. Deal?"),
    remind: L('הוא בגבעות של האי. אל תעירי אותו בלי נשק רציני.', "He's in the island's hills. Don't wake him without serious gear."),
    steps: [{ k: 'chest', at: 'naxos', r0: 150, r1: 420, rarity: 'rare', guards: [{ type: 'cyclops', n: 1, elite: true }], items: [['cyclops_maul', 1]],
      text: L('הביסי את הקיקלופ ופתחי את התיבה שלו בנקסוס', 'Beat the cyclops and open his chest on Naxos') }],
    reward: {},
  },
  {
    id: 'q_hermes2', giver: { place: 'korinthos', role: 'priest' }, lvl: 10, after: ['q_hermes'], gives: [['sealed_letter', 1]],
    title: L('השליחות של הרמס', "Hermes' Errand"),
    offer: L('הרמס מרוצה מהמנחה. עכשיו יש לו שליחות בשבילך: מגילה חתומה לזקן של ספרטה, דרומה דרך ארגוס. ובלי לאחר. שליחים של הרמס לא מאחרים. אף פעם.',
      "Hermes liked your offering. Now he needs a courier: a sealed scroll for the elder of Sparta, south through Argos. And don't be late. Hermes' couriers are never late. Ever."),
    remind: L('ספרטה בדרום, אחרי ארגוס. הרמס כבר מתופף באצבעות.', "Sparta's south, past Argos. Hermes is already tapping his foot."),
    done: L('התשובה הגיעה בזמן. הרמס השאיר לך את הלהבים שלו, קלים כמו הכנפיים על הסנדלים שלו.', 'The answer arrived on time. Hermes left you his blades, light as the wings on his sandals.'),
    steps: [{ k: 'talk', who: { place: 'sparta', role: 'elder' }, take: [['sealed_letter', 1]],
      line: L('מהרמס? יופי. תגידי לכוהן שהתשובה היא כן. נקודה.', 'From Hermes? Cool. Tell the priest the answer is yes. Full stop.'),
      text: L('מסרי את המגילה לזקן בספרטה', 'Deliver the scroll to the elder in Sparta') }],
    reward: { items: [['hermes_blades', 1]] },
  },
  {
    id: 'q_sparta', giver: { place: 'sparta', role: 'elder' }, lvl: 11,
    title: L('המבחן של ספרטה', 'The Trial of Sparta'),
    offer: L('בספרטה רק מי שעברה את המבחן חובשת את הקסדה. צאי להרים ותביסי שתים עשרה מפלצות. בלי לברוח, בלי לבכות, בלי הפסקות לנשנוש.',
      'In Sparta, only those who pass the trial wear the helm. Head into the hills and beat twelve monsters. No running, no crying, no snack breaks.'),
    remind: L('המבחן עוד לא נגמר. ספרטנים לא עושים חצי עבודה.', "The trial isn't over. Spartans don't do half a job."),
    done: L('אף ספרטני לא היה עושה את זה מהר יותר. הקסדה שלך. ואל תתרגלי למחמאות.', "No Spartan could've done it faster. The helm is yours. Don't get used to compliments."),
    steps: [{ k: 'kill', type: null, hunt: ['wolf', 'harpy', 'scorpion'], n: 12, at: 'sparta', r: 900, text: L('הביסי מפלצות סביב ספרטה', 'Defeat monsters around Sparta') }],
    reward: { items: [['spartan_helm', 1]] },
  },
  {
    id: 'q_quake', giver: { place: 'dion', role: 'smith' }, lvl: 9,
    title: L('ניבים לפטיש', 'Tusks for the Hammer'),
    offer: L('מניבים של חזירי בר יוצאות יתדות שמפצחות סלע. תביאי לי שלושה, ואלמד אותך להכות באדמה כך שההר עצמו ירעד. כן, זה מגניב כמו שזה נשמע.',
      "Boar tusks make wedges that split rock. Bring me three and I'll teach you to hit the ground so hard the mountain shakes. Yes, it's as cool as it sounds."),
    remind: L('שלושה ניבים. החזירים ביערות מסביב.', 'Three tusks. The boars are in the woods around here.'),
    done: L('עכשיו נשק כבד בשתי ידיים, ובום לתוך האדמה. ככה! מדהים.', 'Now a heavy two-hander, and boom, into the ground. Like that! Unreal.'),
    steps: [{ k: 'collect', item: 'boar_tusk', n: 3, hunt: ['boar'], at: 'dion', r: 850, text: L('אספי ניבי חזיר בר סביב דיון', 'Collect boar tusks around Dion') }],
    reward: { skill: 'quake' },
  },
  {
    id: 'q_forge', giver: { place: 'hephaistia', role: 'smith' }, lvl: 9,
    title: L('האש של הפייסטוס', "Hephaestus' Fire"),
    offer: L('זה האי של הפייסטוס. עקרבים ושלדים זוחלים מהסדקים של הר הגעש ומפחידים את הנפחים. תגרשי אותם, ואלמד אותך לזרוק את האש של האל. רק תשמרי על הגבות.',
      "This is Hephaestus' island. Scorpions and skeletons keep crawling out of the volcano's cracks and stressing the smiths out. Clear them and I'll teach you to throw the god's fire. Mind your eyebrows."),
    remind: L('הם יוצאים מהסדקים בהר. עוד כמה.', 'They crawl out of the cracks in the mountain. A few more.'),
    done: L('מחזיקים את האש בכף היד, לא באצבעות. יופי. עכשיו לזרוק!', 'Hold the fire in your palm, not your fingers. Good. Now throw!'),
    steps: [{ k: 'kill', type: ['scorpion', 'skeleton'], n: 10, at: 'hephaistia', r: 900, text: L('הביסי עקרבים ושלדים על האי', 'Defeat scorpions and skeletons on the island') }],
    reward: { skill: 'fireball' },
  },
  {
    id: 'q_seer', giver: { place: 'thebai', role: 'elder' }, lvl: 15,
    title: L('הנביא העיוור', 'The Blind Seer'),
    offer: L('טירסיאס הנביא העיוור לא יוצא מהבית מאז שצללים מסתובבים פה בלילות. הוא אומר שרק מי שתגרש אותם תשמע את הנבואה שלו. דרמטי? קצת. אבל הוא בדרך כלל צודק.',
      "Tiresias the blind seer hasn't left his house since shades started haunting the nights. He says only whoever drives them off gets his prophecy. Dramatic? A bit. But he's usually right."),
    remind: L('הצללים יוצאים רק בלילה. כמו חתולים, רק פחות חמודים.', 'Shades only come out at night. Like cats, but less cute.'),
    done: L('טירסיאס שלח הודעה: "את מה שאת לא רואה, אני אראה לך." ועכשיו גם את רואה.', 'Tiresias sent word: "What you cannot see, I will show you." And now you can.'),
    steps: [{ k: 'kill', type: ['shade'], n: 10, at: 'thebai', r: 900, night: true, text: L('הביסי צללים בלילה סביב תבאי', 'Defeat shades at night around Thebes') }],
    reward: { skill: 'prophecy' },
  },
  {
    id: 'q_owl', giver: { place: 'athenai', role: 'priest' }, lvl: 14,
    title: L('הינשוף של האקרופוליס', 'The Owl of the Acropolis'),
    offer: L('פסלים של חיילים התעוררו וצועדים סביב העיר כאילו היא שלהם. אתנה ממש לא הייתה מאשרת. תשברי שישה, והכוהנות יתנו לך את קסדת הינשוף.',
      'Soldier statues woke up and are marching around the city like they own it. Athena would so not approve. Smash six and the priestesses will give you the owl helm.'),
    remind: L('חיילי האבן צועדים בשדות מסביב לעיר.', 'The stone soldiers march in the fields around the city.'),
    done: L('אתנה ראתה מה עשית. הינשוף שלה ישמור עלייך.', 'Athena saw what you did. Her owl will watch over you.'),
    steps: [{ k: 'kill', type: ['stoneSoldier'], n: 6, at: 'athenai', r: 900, text: L('שברי חיילי אבן סביב אתונה', 'Shatter stone soldiers around Athens') }],
    reward: { items: [['owl_helm', 1]] },
  },

  // ================================================================ the wider world: lost things, errands, hunts, chains
  // ---- Attica and the isthmus (levels 1-7)
  {
    id: 'q_net', giver: { place: 'elaia', role: 'fisher' }, lvl: 1,
    title: L('רשת על הפנים', 'Net Loss'),
    offer: L('הגאות סחבה לי את הרשת בלילה. היא בטח זרוקה איפשהו על החוף, מסתבכת באצות ומתביישת. תמצאי אותה? אחזיר לך טובה בגדול.',
      "The tide ran off with my net last night. It's probably lying somewhere on the beach, tangled in seaweed and embarrassed. Find it? I'll owe you big."),
    remind: L('תחפשי על החוף, היא לא יכלה להגיע רחוק. היא רשת, לא דולפין.', "Check the beach, it can't have gone far. It's a net, not a dolphin."),
    done: L('הנה היא! קצת קרועה, אבל מי לא. קחי את הסנדלים האלה, יש לי יותר זוגות מרגליים. ושיקויים, על חשבון הבית.', "There she is! A bit torn, but who isn't. Take these sandals, I own more pairs than feet. And potions, on the house."),
    steps: [{ k: 'find', item: 'fishing_net', at: 'elaia', r0: 110, r1: 320, coast: true, text: L('מצאי את הרשת על החוף ליד אליאה', 'Find the net on the beach near Elaia') }],
    reward: { items: [['krepides', 1], ['potion_hp', 2]] },
  },
  {
    id: 'q_lyre', giver: { place: 'athenai', role: 'elder' }, lvl: 2,
    title: L('דרמת הלירה', 'Lyre Drama'),
    offer: L('נגן רחוב מפיראוס איבד מיתר של לירה איפשהו בגבעות כאן, ומאז הוא מנגן רק שירים עצובים. על מיתר אחד. אי אפשר לסבול. תמצאי את המיתר ותביאי לו?',
      "A street musician from Piraeus dropped a lyre string somewhere in the hills here, and since then he only plays sad songs. On one string. It's unbearable. Find it and bring it to him?"),
    remind: L('המיתר בגבעות סביב העיר. והנגן בפיראוס. וכולנו סובלים.', "The string's in the hills around the city. The musician's in Piraeus. And we're all suffering."),
    done: L('שמעתי שהוא מנגן שירים שמחים עכשיו. בקושי, אבל שמחים. תודה רבה!', "I hear he's playing happy songs now. Barely, but happy. Thank you!"),
    steps: [
      { k: 'find', item: 'lyre_string', at: 'athenai', r0: 170, r1: 420, text: L('חפשי את מיתר הלירה בגבעות סביב אתונה', 'Search the hills around Athens for the lyre string') },
      { k: 'talk', who: { place: 'piraeus', role: 'villager' }, take: [['lyre_string', 1]],
        line: L('המיתר שלי! וואו, תקשיבי לזה. טוב, אל תקשיבי עדיין, צריך לכוון.', "My string! Wow, listen to this. Actually, don't listen yet, it needs tuning."),
        text: L('החזירי את המיתר לנגן בפיראוס', 'Bring the string back to the musician in Piraeus') },
    ],
    reward: { items: [['potion_hp', 1], ['potion_mp', 1]] },
  },
  {
    id: 'q_garum', giver: { place: 'athenai', role: 'merchant' }, lvl: 3, after: ['q_letter'],
    title: L('מצב חירום: רוטב דגים', 'Fish Sauce Emergency'),
    offer: L('יש לי ארוחה גדולה הערב ונגמר לי הגרום. הדייגים בפיראוס מכינים את הטוב ביותר. תקפצי להביא צנצנת? ואל תפתחי אותה ברחוב, תסמכי עליי.',
      "Big dinner tonight and I'm out of garum. The fishers in Piraeus make the good stuff. Pop over and grab a jar? And don't open it in the street, trust me."),
    remind: L('צנצנת גרום מהדייג בפיראוס. האורחים כבר רעבים.', "One jar of garum from the Piraeus fisher. The guests are getting hungry."),
    done: L('הצלת את הערב! הריח? מושלם. קחי משהו קטן, מגיע לך.', "You saved dinner! The smell? Perfect. Take a little something, you earned it."),
    steps: [
      { k: 'talk', who: { place: 'piraeus', role: 'fisher' }, give: [['garum_jar', 1]],
        line: L('גרום לאתונה? ברור. תחזיקי את זה הכי רחוק מהאף שאפשר.', 'Garum for Athens? Sure thing. Hold it as far from your nose as you can.'),
        text: L('קחי צנצנת גרום מהדייג בפיראוס', 'Pick up a jar of garum from the Piraeus fisher') },
      { k: 'return', take: [['garum_jar', 1]] },
    ],
    noReturn: true,
    reward: { items: [['pilos_helm', 1], ['potion_hp', 2], ['potion_mp', 1]] },
  },
  {
    id: 'q_rose', giver: { place: 'korinthos', role: 'merchant' }, lvl: 5, gives: [['sealed_letter', 1]],
    title: L('ריח של עסקה', 'The Sweet Smell of Business'),
    offer: L('הלקוחות שלי רוצים בושם, והטוב ביותר מגיע מאפידאורוס. תמסרי את ההזמנה הזאת לסוחר שם ותחזירי לי בקבוק שמן ורדים? מחיר טוב, משלוח מהיר, כולם מרוצים.',
      "My customers want perfume, and the best comes from Epidauros. Take this order to the merchant there and bring me back a bottle of rose oil? Good price, fast delivery, everybody's happy."),
    remind: L('אפידאורוס בדרום־מזרח, דרך ארגוס. שמן ורדים, לא שמן זית. זה כבר קרה פעם.', "Epidauros is southeast, via Argos. Rose oil, not olive oil. It's happened before."),
    done: L('איזה ניחוח! הלקוחות יעמדו בתור. הנה, קחי את אלה.', "What a scent! The customers will line up. Here, take these."),
    steps: [
      { k: 'talk', who: { place: 'epidauros', role: 'merchant' }, take: [['sealed_letter', 1]], give: [['rose_oil', 1]],
        line: L('הזמנה מקורינתוס? בשמחה. הנה בקבוק אחד. אל תפילי אותו, הוא עולה כמו עז.', "An order from Corinth? Let's go. Here's one bottle. Don't drop it, it costs as much as a goat."),
        text: L('מסרי את ההזמנה לסוחר באפידאורוס', 'Deliver the order to the merchant in Epidauros') },
      { k: 'return', take: [['rose_oil', 1]] },
    ],
    noReturn: true,
    reward: { items: [['linen_cuirass', 1], ['potion_hp', 2], ['potion_mp', 1]] },
  },
  {
    id: 'q_snakes', giver: { place: 'epidauros', role: 'elder' }, lvl: 5,
    title: L('נחשים במרפאה', 'Snakes at the Clinic'),
    offer: L('נחשי המקדש של אסקלפיוס חמודים ולא מזיקים. הנחשים הענקיים שמסתובבים בחוץ? פחות. הם מפחידים את החולים. תגרשי חמישה?',
      "Asclepius' temple snakes are cute and harmless. The giant ones slithering around outside? Less so. They scare the patients. Chase off five?"),
    remind: L('רק הגדולים, בבקשה. את הקטנים אנחנו אוהבים.', 'Only the big ones, please. We love the little ones.'),
    done: L('החולים כבר מחייכים. טוב, חלקם. קחי, שיקויים טריים מהמרפאה.', "The patients are smiling again. Well, some of them. Here, fresh potions from the clinic."),
    steps: [{ k: 'kill', type: ['serpent'], n: 5, at: 'epidauros', r: 650, text: L('הביסי נחשי ענק סביב אפידאורוס', 'Defeat giant serpents around Epidauros') }],
    reward: { items: [['potion_hp', 3]] },
  },
  {
    id: 'q_spring', giver: { place: 'epidauros', role: 'elder' }, lvl: 6, after: ['q_snakes'],
    title: L('מים מהמעיין', 'Water from the Spring'),
    offer: L('המרפאים צריכים מים מהמעיין הקדוש ליד ביצת סטימפלוס. כן, ליד הציפורים. לא, הן לא נחמדות. תמלאי בקבוק ותחזירי?',
      "The healers need water from the sacred spring by the Stymphalos marsh. Yes, near the birds. No, they're not nice. Fill a flask and bring it back?"),
    remind: L('המעיין ליד האגם של סטימפלוס, צפון־מערבית לארגוס.', "The spring's by the Stymphalos lake, northwest of Argos."),
    done: L('צלולים כמו בדולח. המרפאים אומרים תודה, ומבחינתי: עבודה מצוינת.', 'Clear as crystal. The healers say thanks, and I say: nice work.'),
    steps: [
      { k: 'use', uv: [-.255, .14], r0: 12, r1: 70, shrine: true, give: [['spring_water', 1]],
        label: L('מלאי את הבקבוק', 'Fill the flask'), msg: L('המים קרים כמו קרח. הבקבוק מלא.', "The water's ice cold. Flask filled."),
        text: L('מלאי מים במעיין הקדוש ליד סטימפלוס', 'Fill a flask at the sacred spring near Stymphalos') },
      { k: 'return', take: [['spring_water', 1]] },
    ],
    noReturn: true, expMul: .6,
    reward: { items: [['potion_mp', 2], ['potion_hp', 1]] },
  },
  {
    id: 'q_riddle', giver: { place: 'thebai', role: 'merchant' }, lvl: 7,
    title: L('חידה בלי פתרון', 'A Riddle Nobody Wants'),
    offer: L('נוסע השאיר פה חידה: "מה הולך על ארבע בבוקר..." ואז כולם התחילו לבכות. מאז הספינקס, אף אחד בתבאי לא נוגע בחידות. תשאלי בדלפי? הם אוהבים את הדברים האלה.',
      'A traveller left a riddle here: "What walks on four legs in the morning..." and then everyone started crying. Since the Sphinx, nobody in Thebes touches riddles. Ask in Delphi? They love this stuff.'),
    remind: L('דלפי, ואז מה שיגידו לך שם. ובבקשה, בלי לחזור על החידה בקול.', "Delphi, then wherever they send you. And please, don't say the riddle out loud."),
    done: L('"אדם"? זה הכול? כל הדרמה הזאת בשביל "אדם"? באמת? טוב, תודה. קחי משהו.', '"A human"? That\'s it? All that drama for "a human"? Wow. Well, thanks. Take something.'),
    steps: [
      { k: 'talk', who: { place: 'delphoi', role: 'priest' },
        line: L('האורקל אומרת שהיא יודעת, אבל תענה רק בחידה. בעצם, תשאלי את הדייג בקירה. הוא שמע את כל החידות בעולם, הוא משעמם מספיק בשביל זה.', "The Oracle says she knows, but she'll only answer in a riddle. Actually, ask the fisher in Kirrha. He's heard every riddle ever, he's that boring."),
        text: L('שאלי על החידה בדלפי', 'Ask about the riddle in Delphi') },
      { k: 'talk', who: { place: 'kirrha', role: 'fisher' },
        line: L('ארבע, שתיים, שלוש? אדם. זחילה, הליכה, מקל. עכשיו תני לי לדוג בשקט.', 'Four, two, three? A human. Crawling, walking, walking stick. Now let me fish in peace.'),
        text: L('שאלי את הדייג בקירה', 'Ask the fisher in Kirrha') },
    ],
    expMul: .6,
    reward: { items: [['potion_mp', 2]] },
  },
  // ---- Argolid and the marsh (levels 8-9)
  {
    id: 'q_birds', giver: { place: 'stymphalos', role: 'elder' }, lvl: 8,
    title: L('הבעיה של סטימפלוס', 'The Stymphalos Situation'),
    offer: L('הרקלס גירש את הציפורים מהביצה שלנו לפני המון זמן. נחשי מה? הן חזרו. הן בעצם הרפיות עם בעיית יחסי ציבור. תביאי ארבע נוצות כהוכחה שהן קיבלו את המסר?',
      "Heracles chased the birds off our marsh ages ago. Guess what? They're back. Basically harpies with a PR problem. Bring four feathers as proof they got the message?"),
    remind: L('ארבע נוצות. הן מסתובבות סביב הביצה וצורחות על כולם.', 'Four feathers. They circle the marsh and scream at everyone.'),
    done: L('שקט! שומעים צפרדעים בפעם הראשונה השנה. את גיבורה, אין מה לעשות.', 'Silence! I can hear frogs for the first time this year. You\'re a hero, no way around it.'),
    steps: [{ k: 'collect', item: 'harpy_feather', n: 4, hunt: ['harpy'], at: 'stymphalos', r: 700, text: L('אספי נוצות הרפיה סביב סטימפלוס', 'Collect harpy feathers around Stymphalos') }],
    reward: { items: [['potion_hp', 2], ['potion_mp', 1]] },
  },
  {
    id: 'q_pipes', giver: { place: 'stymphalos', role: 'shepherd' }, lvl: 8,
    title: L('הכבשים לא מקשיבות', "The Sheep Won't Listen"),
    offer: L('איבדתי את החליל שלי בגבעות. בלי חליל, הכבשים מתעלמות ממני. לגמרי. אחת מהן אפילו גלגלה עיניים. תמצאי אותו לפני שהן מתאגדות?',
      "I lost my pipes in the hills. Without them the sheep ignore me. Completely. One of them rolled her eyes at me. Find them before the sheep unionise?"),
    remind: L('החליל בגבעות מסביב. אם את שומעת פעייה מתנשאת, את בכיוון.', "The pipes are in the hills around here. If you hear a smug baa, you're getting close."),
    done: L('תודה! עכשיו נראה מי הבוס. טוב, היא עדיין הבוסית, אבל לפחות מקשיבים לי.', "Thanks! Now we'll see who's boss. Okay, she's still the boss, but at least they listen."),
    steps: [{ k: 'find', item: 'shepherd_flute', at: 'stymphalos', r0: 160, r1: 450, text: L('מצאי את החליל בגבעות סביב סטימפלוס', 'Find the pipes in the hills around Stymphalos') }],
    reward: { items: [['potion_hp', 1], ['potion_mp', 1]] },
  },
  {
    id: 'q_hera', giver: { place: 'argos', role: 'merchant' }, lvl: 8,
    title: L('הרה במסיבה', 'Hera at the Party'),
    offer: L('הסאטירים גנבו את הפסלון של הרה מהחגיגות, ועכשיו הם משתמשים בו כקישוט למסיבה. אם הרה תגלה, כולנו בצרות. תחזירי אותו מהר?',
      "The satyrs stole Hera's statuette from the festival and now they're using it as party decor. If Hera finds out, we're all in trouble. Get it back, fast?"),
    remind: L('הם החביאו אותו בתיבה בכרמים. תעקבי אחרי המוזיקה הגרועה.', "They stashed it in a chest in the vineyards. Follow the terrible music."),
    done: L('הוא שבור קצת, אבל נגיד שזה סגנון. הרה לא צריכה לדעת. אף פעם. קחי, ותודה.', "It's a little broken, but let's call it a style. Hera never needs to know. Ever. Take these, and thanks."),
    steps: [{ k: 'chest', at: 'argos', r0: 160, r1: 450, guards: [{ type: 'satyr', n: 2 }, { type: 'satyr', n: 1, elite: true }], items: [['broken_statuette', 1]],
      text: L('החזירי את הפסלון מהתיבה של הסאטירים', 'Recover the statuette from the satyrs\' chest') }],
    take: [['broken_statuette', 1]],
    reward: { items: [['muscle_cuirass', 1], ['potion_hp', 2], ['potion_mp', 1]] },
  },
  {
    id: 'q_afterparty', giver: { place: 'naxos', role: 'fisher' }, lvl: 9,
    title: L('המסיבה שאחרי', 'The Afterparty'),
    offer: L('דיוניסוס עשה פה מסיבה, ומישהו השאיר נאד יין שלם בחולות. המסיבה הבאה במיקונוס, והם בדיוק צריכים יין. תמצאי אותו ותביאי לשם? אחריות חברתית, נגיד.',
      "Dionysus threw a party here and someone left a whole wineskin in the dunes. The next party's on Mykonos, and they're short on wine. Find it and take it over? Call it social responsibility."),
    remind: L('הנאד בחולות של נקסוס, והמסיבה במיקונוס. סדר פעולות פשוט.', "The wineskin's in the Naxos dunes, the party's on Mykonos. Simple order of operations."),
    done: L('ממיקונוס שלחו תודה ושלושה קולות צרודים. נשמע שהיה מוצלח.', 'Mykonos sent thanks and three hoarse voices. Sounds like it went well.'),
    steps: [
      { k: 'find', item: 'wine_skin', at: 'naxos', r0: 110, r1: 360, coast: true, keep: true, text: L('מצאי את נאד היין בחולות של נקסוס', 'Find the wineskin in the Naxos dunes') },
      { k: 'talk', who: { place: 'mykonos', role: 'elder' }, take: [['wine_skin', 1]],
        line: L('יין מנקסוס? הצלת את המסיבה! אל תספרי לאף אחד שזקן כמוני רוקד.', "Wine from Naxos? You saved the party! Don't tell anyone an old-timer like me dances."),
        text: L('הביאי את היין לזקן במיקונוס', 'Take the wine to the elder on Mykonos') },
    ],
    expMul: .6,
    reward: { items: [['potion_hp', 2], ['potion_mp', 2]] },
  },
  // ---- the Peloponnese (levels 10-13)
  {
    id: 'q_nestor', giver: { place: 'pylos', role: 'elder' }, lvl: 10,
    title: L('הסיפורים של נסטור', "Nestor's Stories"),
    offer: L('נסטור הזקן סיפר את אותו סיפור ארבעים פעם: שהוא ניצח בהיאבקות באולימפיה כשהיה צעיר. תקפצי לאולימפיה ותשאלי את הזקן שם אם זה נכון? זה לא נותן לי מנוחה.',
      "Old Nestor's told the same story forty times: that he won the wrestling at Olympia in his youth. Pop over to Olympia and ask the elder there if it's true? I have to know."),
    remind: L('אולימפיה בצפון. תשאלי את הזקן שם. ואל תספרי לנסטור ששאלנו.', "Olympia's north of here. Ask the elder there. And don't tell Nestor we asked."),
    done: L('הוא ניצח כי השני נרדם? הא! זה נשאר בינינו. טוב, בינינו ובין כל הכפר. והנה, הוא השאיר אצלי את קסדת הניבים הישנה שלו "לשמירה". עברו ארבעים שנה. קחי.', 'He won because the other guy fell asleep? Ha. That stays between us. And the whole village. Oh, and he left his old tusk helmet with me "for safekeeping". That was forty years ago. Take it.'),
    steps: [{ k: 'talk', who: { place: 'olympia', role: 'elder' },
      line: L('נסטור? הוא ניצח, זה נכון. היריב שלו נרדם באמצע. נסטור סיפר לו סיפור.', 'Nestor? He won, all right. His opponent fell asleep halfway. Nestor was telling him a story.'),
      text: L('שאלי את הזקן באולימפיה על נסטור', 'Ask the elder in Olympia about Nestor') }],
    reward: { items: [['boar_helm', 1], ['potion_mp', 2]] },
  },
  {
    id: 'q_games', giver: { place: 'olympia', role: 'elder' }, lvl: 10,
    title: L('המשחקים הלא רשמיים', 'The Unofficial Games'),
    offer: L('האתלטים פה מתאמנים מול חזירים וזאבים. כלומר, בורחים מהם. תראי להם איך עושים את זה: ארבעה חזירים, ארבעה זאבים. אני אמדוד זמן.',
      "The athletes here train against boars and wolves. Meaning they run away from them. Show them how it's done: four boars, four wolves. I'll hold the timer."),
    remind: L('הקהל מחכה. טוב, שלושה אנשים ועז. אבל מחכים.', "The crowd's waiting. Okay, three people and a goat. But they're waiting."),
    done: L('מקום ראשון! אין מדליה, אבל יש את המגפיים שאטלנטה שכחה פה, שיקויים ותהילה נצחית. בעיקר שיקויים.', "First place! No medal, but there are the boots Atalanta forgot here, potions and eternal glory. Mostly potions."),
    steps: [
      { k: 'kill', type: ['boar'], n: 4, at: 'olympia', r: 700, text: L('הביסי חזירי בר סביב אולימפיה', 'Defeat wild boars around Olympia') },
      { k: 'kill', type: ['wolf'], n: 4, at: 'olympia', r: 700, text: L('הביסי זאבים סביב אולימפיה', 'Defeat wolves around Olympia') },
    ],
    expMul: .6,
    reward: { items: [['atalanta_boots', 1], ['potion_hp', 3]] },
  },
  {
    id: 'q_laconic', giver: { place: 'sparta', role: 'smith' }, lvl: 11,
    title: L('הזמנה לקונית', 'A Laconic Order'),
    offer: L('ארבעה עורות זאב. לכי.', 'Four wolf pelts. Go.'),
    remind: L('עורות.', 'Pelts.'),
    done: L('טוב. מגני שוק. קחי.', 'Good. Greaves. Take.'),
    steps: [{ k: 'collect', item: 'wolf_pelt', n: 4, hunt: ['wolf'], at: 'sparta', r: 850, text: L('אספי ארבעה עורות זאב סביב ספרטה', 'Collect four wolf pelts around Sparta') }],
    reward: { items: [['bronze_greaves', 1], ['potion_hp', 2], ['potion_mp', 1]] },
  },
  {
    id: 'q_thread', giver: { place: 'gytheion', role: 'fisher' }, lvl: 12, noReturn: true,
    title: L('חוט של זהב', 'A Golden Thread'),
    offer: L('אחרי הסערה נחש ים התמקם ליד תיבה שנפלטה לחוף. אומרים שבפנים יש חוט מגיזת הזהב. אם זה נכון, הוא שייך ליולקוס, הנמל של הארגונאוטים. תביאי אותו לשם?',
      "After the storm a sea serpent settled next to a chest that washed up on the shore. Word is there's a thread of the Golden Fleece inside. If that's true, it belongs in Iolkos, the Argonauts' port. Take it there?"),
    remind: L('התיבה על החוף, והחוט הולך ליולקוס בצפון.', "The chest's on the shore, and the thread goes to Iolkos up north."),
    steps: [
      { k: 'chest', at: 'gytheion', r0: 120, r1: 380, coast: true, guards: [{ type: 'crab', n: 2 }, { type: 'serpent', n: 1, elite: true }], items: [['fleece_thread', 1]],
        text: L('פתחי את התיבה על החוף ליד גיתיאון', 'Open the chest on the shore near Gytheion') },
      { k: 'talk', who: { place: 'iolkos', role: 'elder' }, take: [['fleece_thread', 1]],
        line: L('חוט מגיזת הזהב? באמת? וואו. הוא נכנס ישר למוזיאון. טוב, לארגז. אבל ארגז מכובד. קחי, ותודה!', "A thread from the Fleece? For real? Wow. Straight into the museum. Well, a crate. But a respectable crate. Here, thank you!"),
        text: L('הביאי את החוט לזקן ביולקוס', 'Bring the thread to the elder in Iolkos') },
    ],
    expMul: .65,
    reward: { items: [['potion_hp', 3], ['potion_mp', 2]] },
  },
  {
    id: 'q_key', giver: { place: 'naupaktos', role: 'elder' }, lvl: 12,
    title: L('המפתח שנפל', 'The Key That Fell'),
    offer: L('המפתח של בית הסירות הישן נפל מהרציף, והגלים גלגלו אותו לאנשהו על החוף. בלעדיו אי אפשר לפתוח את המחסן. תמצאי אותו?',
      "The key to the old boathouse fell off the pier and the waves rolled it off somewhere along the beach. Without it we can't open the shed. Find it?"),
    remind: L('תחפשי על החוף. מפתח ארד ירקרק, ולא, הוא לא נעלם בכוונה.', "Search the beach. A greenish bronze key, and no, it didn't vanish on purpose."),
    done: L('מעולה. עכשיו רק צריך מישהי עם אומץ לפתוח את הדלת. תחזיקי אותו בינתיים.', "Great. Now we just need someone brave enough to open the door. Hang on to it for now."),
    steps: [{ k: 'find', item: 'bronze_key', at: 'naupaktos', r0: 90, r1: 300, coast: true, keep: true, text: L('מצאי את המפתח על החוף ליד נאופקטוס', 'Find the key on the beach near Naupaktos') }],
    reward: { items: [['potion_hp', 2]] },
  },
  {
    id: 'q_boathouse', giver: { place: 'naupaktos', role: 'elder' }, lvl: 13, after: ['q_key'],
    title: L('מה יש בבית הסירות', "What's in the Boathouse"),
    offer: L('בית הסירות על החוף נעול כבר עשר שנים. אנשים שומעים משם רעשים בלילה. בטח סתם חולדות. גדולות. עם עצמות. תפתחי ותבדקי?',
      "The boathouse on the shore has been locked for ten years. People hear noises from it at night. Probably just rats. Big ones. With bones. Open it up and check?"),
    remind: L('המפתח אצלך. בית הסירות על החוף. החולדות מחכות.', "You've got the key. The boathouse is on the shore. The rats are waiting."),
    done: L('שלדים? ידעתי שאלה לא חולדות. טוב, לא ידעתי. אבל חשדתי. תודה, גיבורה.', "Skeletons? I knew it wasn't rats. Okay, I didn't know. But I suspected. Thanks, hero."),
    steps: [
      { k: 'use', at: 'naupaktos', r0: 150, r1: 380, coast: true, take: [['bronze_key', 1]],
        label: L('פתחי את המנעול', 'Unlock it'), msg: L('המנעול נפתח בחריקה מוגזמת. משהו בפנים זז.', 'The lock opens with an over-the-top creak. Something inside moves.'),
        text: L('פתחי את בית הסירות הישן על החוף', 'Unlock the old boathouse on the shore') },
      { k: 'chest', from: 'prev', r0: 4, r1: 14, guards: [{ type: 'skeleton', n: 3 }], items: [['potion_hp', 2], ['potion_mp', 1]],
        text: L('הביסי את מה שגר בבית הסירות ופתחי את התיבה', 'Beat whatever lives in the boathouse and open the chest') },
    ],
    expMul: .65,
    reward: { items: [['potion_hp', 1]] },
  },
  {
    id: 'q_moorings', giver: { place: 'iolkos', role: 'fisher' }, lvl: 12,
    title: L('נחשים ברציף של הארגו', 'Serpents at the Argo Pier'),
    offer: L('נחשי ים מתמקמים ברציף הישן של הארגו, ממש איפה שהתיירים מצטלמים. רע לעסקים. תגרשי ארבעה?',
      "Sea serpents are setting up at the Argo's old pier, right where the tourists take selfies. Bad for business. Chase off four?"),
    remind: L('הם סביב הנמל ולאורך החוף. ארבעה, ונחזור לשגרה.', "They're around the harbour and along the shore. Four, and we're back to normal."),
    done: L('הרציף פנוי! תצטלמי שם אם בא לך, מגיע לך. וקחי את השריון הזה, תפור מקשקשים של נחשים כמו אלה שהבסת.', 'The pier is clear! Take a selfie there if you like, you deserve it. And take this corslet, sewn from the scales of serpents just like the ones you beat.'),
    steps: [{ k: 'kill', type: ['serpent'], n: 4, at: 'iolkos', r: 650, text: L('הביסי נחשי ים סביב יולקוס', 'Defeat sea serpents around Iolkos') }],
    reward: { items: [['scale_cuirass', 1], ['potion_hp', 2], ['potion_mp', 1]] },
  },
  {
    id: 'q_peacocks', giver: { place: 'samos', role: 'elder' }, lvl: 13,
    title: L('הטווסים של הרה', "Hera's Peacocks"),
    offer: L('הטווסים הקדושים של הרה מסתובבים פה חופשי, וההרפיות מתעמרות בהם. ממש בריוניות, עם צחוקים והכול. תגרשי שש?',
      "Hera's sacred peacocks roam free here, and the harpies keep bullying them. Actual bullying, with laughing and everything. Chase off six?"),
    remind: L('ההרפיות בגבעות של האי. הטווסים סומכים עלייך.', "The harpies are in the island's hills. The peacocks are counting on you."),
    done: L('הטווסים פרשו זנב לכבודך. זה כבוד גדול, תאמיני לי.', 'The peacocks fanned their tails for you. That\'s a big deal, trust me.'),
    steps: [{ k: 'kill', type: ['harpy'], n: 6, at: 'samos', r: 700, text: L('הביסי הרפיות על סאמוס', 'Defeat harpies on Samos') }],
    reward: { items: [['potion_hp', 2], ['potion_mp', 2]] },
  },
  // ---- Crete and the southern islands (levels 12-14)
  {
    id: 'q_sweet', giver: { place: 'knossos', role: 'merchant' }, lvl: 12,
    title: L('עסקה מתוקה', 'A Sweet Deal'),
    offer: L('הסוחרת בזקרוס מוכרת את הדבש הכי טוב בכרתים, והוא היה צריך להיות פה אתמול. תקפצי להביא צנצנת? היא כבר מחכה.',
      "The merchant in Zakros sells the best honey on Crete, and I needed it yesterday. Pop over and grab a jar? She's expecting someone."),
    remind: L('זקרוס בקצה המזרחי של האי. צנצנת דבש, בלי לטעום בדרך.', "Zakros is at the island's eastern tip. One jar of honey, no tasting on the way."),
    done: L('הדבש הגיע ולא חסר כלום. טוב, כמעט כלום. אני רואה את סימן האצבע. קחי.', "The honey's here and nothing's missing. Okay, almost nothing. I can see the fingerprint. Here."),
    steps: [
      { k: 'talk', who: { place: 'zakros', role: 'merchant' }, give: [['honey_jar', 1]],
        line: L('מקנוסוס? הנה הדבש. תגידי לו שהמחיר עלה. סתם. או שלא.', "From Knossos? Here's the honey. Tell him the price went up. Kidding. Or not."),
        text: L('קחי צנצנת דבש מהסוחרת בזקרוס', 'Pick up a jar of honey from the merchant in Zakros') },
      { k: 'return', take: [['honey_jar', 1]] },
    ],
    noReturn: true,
    reward: { items: [['potion_hp', 2], ['potion_mp', 1]] },
  },
  {
    id: 'q_palace', giver: { place: 'zakros', role: 'elder' }, lvl: 14,
    title: L('האוצר של הארמון', 'The Palace Treasury'),
    offer: L('לארמון שלנו היה פעם אוצר. עכשיו יש לו תיבה אחת בגבעות, ועקרבים שחושבים שהיא שלהם. תסלקי אותם? מה שבפנים, שלך. אולי זה רק פיתות, אבל אולי לא.',
      "Our palace used to have a treasury. Now it has one chest in the hills, and scorpions who think it's theirs. Clear them out? Whatever's inside is yours. Might just be flatbread, but maybe not."),
    remind: L('התיבה בגבעות סביב הכפר. העקרבים שם, ושומרים עליה בקנאות.', "The chest's in the hills around the village. The scorpions are there, being territorial."),
    done: L('היו שם פיתות, נכון? לא, שיקויים! עוד יותר טוב. הרבה יותר טוב.', "It was flatbread, wasn't it? No, potions! Better. Way better."),
    steps: [{ k: 'chest', at: 'zakros', r0: 150, r1: 420, guards: [{ type: 'scorpion', n: 3 }, { type: 'scorpion', n: 1, elite: true }], items: [['potion_hp', 3], ['potion_mp', 2]],
      text: L('פתחי את התיבה בגבעות של זקרוס', 'Open the chest in the hills of Zakros') }],
    reward: {},
  },
  {
    id: 'q_hotsprings', giver: { place: 'thera', role: 'elder' }, lvl: 14,
    title: L('המעיינות החמים', 'Hot Spring Season'),
    offer: L('המעיינות החמים פה הם הדבר הכי טוב באי. גם העקרבים חושבים ככה, ועכשיו הם תפסו את כל המקומות הטובים. תסלקי חמישה?',
      "The hot springs here are the best thing on the island. The scorpions think so too, and now they've grabbed all the good spots. Clear out five?"),
    remind: L('העקרבים סביב ההר. הם אוהבים חם, את פחות.', "The scorpions are around the mountain. They like it hot. You, less so."),
    done: L('המעיינות פנויים! תבואי לטבול מתי שבא לך. על חשבון הבית.', 'The springs are free! Come soak anytime. On the house.'),
    steps: [{ k: 'kill', type: ['scorpion'], n: 5, at: 'thera', r: 600, text: L('הביסי עקרבים על תרה', 'Defeat scorpions on Thera') }],
    reward: { items: [['potion_hp', 3]] },
  },
  {
    id: 'q_quills', giver: { place: 'kos', role: 'elder' }, lvl: 14,
    title: L('נוצות לרופאים', 'Quills for the Doctors'),
    offer: L('בית הספר לרפואה פה צריך נוצות כתיבה. כתב היד של הרופאים גרוע מספיק גם עם נוצה טובה. עם נוצה גרועה, זה כבר פשע. שלוש נוצות הרפיה?',
      "The medical school here needs writing quills. Doctors' handwriting is bad enough with a good quill. With a bad one, it's a crime. Three harpy feathers?"),
    remind: L('שלוש נוצות. ההרפיות בגבעות של האי.', "Three feathers. The harpies are in the island's hills."),
    done: L('עכשיו אפשר לקרוא את המרשמים. כמעט. קחי, שיקויים מוסמכים.', 'Now we can read the prescriptions. Almost. Here, certified potions.'),
    steps: [{ k: 'collect', item: 'harpy_feather', n: 3, hunt: ['harpy'], at: 'kos', r: 600, text: L('אספי נוצות הרפיה על קוס', 'Collect harpy feathers on Kos') }],
    reward: { items: [['potion_hp', 2], ['potion_mp', 2]] },
  },
  // ---- the north (levels 14-20)
  {
    id: 'q_horses', giver: { place: 'larisa', role: 'elder' }, lvl: 14,
    title: L('הסוסים בלחץ', 'Spooked Horses'),
    offer: L('קנטאורים דוהרים סביב העיר ויורים חיצים על כל מה שזז. הסוסים שלנו בהיסטריה, והאמת שגם אנחנו. תרגיעי את המצב? חמישה יספיקו.',
      "Centaurs are galloping around town shooting arrows at anything that moves. Our horses are hysterical, and honestly so are we. Calm things down? Five should do it."),
    remind: L('הקנטאורים במישורים מסביב. תיזהרי מהחיצים, הם מכוונים טוב יותר ממה שנראה.', "The centaurs are on the plains around town. Watch the arrows, their aim's better than it looks."),
    done: L('הסוסים אוכלים שוב. זה סימן טוב. קחי, ותודה מכל האורוות.', "The horses are eating again. That's a good sign. Take these, with thanks from every stable."),
    steps: [{ k: 'kill', type: ['centaur'], n: 5, at: 'larisa', r: 900, text: L('הביסי קנטאורים סביב לריסה', 'Defeat centaurs around Larisa') }],
    reward: { items: [['thracian_helm', 1], ['potion_hp', 3], ['potion_mp', 1]] },
  },
  {
    id: 'q_clinic', giver: { place: 'trikka', role: 'elder' }, lvl: 15,
    title: L('מרפאה בלי תרופות', 'A Clinic Out of Stock'),
    offer: L('אסקלפיוס נולד פה, אז כולם מצפים שנדע לרפא. בפועל, נגמרו לנו החומרים. מקשקשי נחשים טוחנים משחה מעולה. שלושה, בבקשה?',
      "Asclepius was born here, so everyone expects us to cure stuff. Truth is, we're out of supplies. Serpent scales grind into a great ointment. Three, please?"),
    remind: L('שלושה קשקשים. הנחשים בנחלים מסביב.', 'Three scales. The serpents are by the streams around here.'),
    done: L('המשחה מוכנה. ריח נוראי, תוצאות מצוינות. קחי כמה.', 'The ointment is ready. Smells awful, works great. Take some.'),
    steps: [{ k: 'collect', item: 'serpent_scale', n: 3, hunt: ['serpent'], at: 'trikka', r: 700, text: L('אספי קשקשי נחש סביב טריקה', 'Collect serpent scales around Trikka') }],
    reward: { items: [['potion_hp', 4]] },
  },
  {
    id: 'q_nightshift', giver: { place: 'trikka', role: 'shepherd' }, lvl: 16,
    title: L('משמרת לילה', 'Night Shift'),
    offer: L('כל לילה שלדים יוצאים מהגבעות ומבהילים לי את העדר. הכבשים לא ישנות, אז גם לי אין שינה. אף אחד פה לא ישן. תעשי משמרת לילה? שישה שלדים.',
      "Every night skeletons crawl out of the hills and spook my flock. The sheep can't sleep, I can't sleep, nobody sleeps. Pull a night shift? Six skeletons."),
    remind: L('הם יוצאים רק בלילה. קפה אין, מצטער.', "They only come out at night. No coffee, sorry."),
    done: L('ישנתי שמונה שעות! את לא מבינה כמה זה. תודה, באמת.', "I slept eight hours! You have no idea. Thank you, seriously."),
    steps: [{ k: 'kill', type: ['skeleton'], n: 6, at: 'trikka', r: 800, night: true, text: L('הביסי שלדים בלילה סביב טריקה', 'Defeat skeletons at night around Trikka') }],
    reward: { items: [['potion_hp', 2], ['potion_mp', 2]] },
  },
  {
    id: 'q_oak', giver: { place: 'dodona', role: 'elder' }, lvl: 15,
    title: L('האלון המדבר', 'The Talking Oak'),
    offer: L('האלון הקדוש של זאוס עונה על שאלות. בעיקר בלחישות, ובעיקר בחוסר סבלנות. כבר שבוע הוא מרשרש משהו על "סכנה". תקשיבי לו ותעשי מה שהוא אומר?',
      "Zeus' sacred oak answers questions. Mostly in whispers, mostly impatiently. For a week it's been rustling something about \"danger\". Listen to it and do what it says?"),
    remind: L('האלון מחוץ לכפר. תקשיבי טוב. הוא לא חוזר על עצמו.', "The oak's outside the village. Listen carefully. It doesn't repeat itself."),
    done: L('האלון שקט עכשיו. סימן שהוא מרוצה. או שהוא ישן. בכל מקרה, יופי.', "The oak's quiet now. That means it's happy. Or asleep. Either way, nice."),
    steps: [
      { k: 'use', at: 'dodona', r0: 120, r1: 320, shrine: true,
        label: L('הקשיבי לאלון', 'Listen to the oak'), msg: L('העלים לוחשים: "זאבים. הרבה. נו, תזוזי."', 'The leaves whisper: "Wolves. Lots. Well, get moving."'),
        text: L('הקשיבי לאלון הקדוש ליד דודונה', 'Listen to the sacred oak near Dodona') },
      { k: 'kill', type: ['wolf'], n: 5, at: 'dodona', r: 750, text: L('הביסי זאבים סביב דודונה', 'Defeat wolves around Dodona') },
    ],
    expMul: .6,
    reward: { items: [['potion_hp', 2], ['potion_mp', 2]] },
  },
  {
    id: 'q_mastic', giver: { place: 'chios', role: 'elder' }, lvl: 15,
    title: L('מצב דביק', 'A Sticky Situation'),
    offer: L('גוש מסטיק נפל מהעגלה בדרך לנמל. זה הדבר הכי יקר באי! והסוחרת במיטילנה כבר שילמה. תמצאי אותו ותביאי לה?',
      "A lump of mastic fell off the cart on the way to the harbour. It's the most valuable thing on the island! And the merchant on Mytilene already paid. Find it and deliver it?"),
    remind: L('המסטיק איפשהו בגבעות סביב הכפר. ואז למיטילנה, צפונה.', "The mastic's somewhere in the hills around the village. Then on to Mytilene, up north."),
    done: L('הגיע בשלום? נהדר! הנה, ואל תלעסי את כל השיקויים בבת אחת.', "Arrived safe? Great! Here, and don't chew all the potions at once."),
    steps: [
      { k: 'find', item: 'mastic_resin', at: 'chios', r0: 120, r1: 360, keep: true, text: L('מצאי את גוש המסטיק סביב כיוס', 'Find the lump of mastic around Chios') },
      { k: 'talk', who: { place: 'mytilene', role: 'merchant' }, take: [['mastic_resin', 1]],
        line: L('מסטיק מכיוס! הריח הזה... טוב, זמן ללעוס. תודה!', "Chios mastic! That smell... right, time to chew. Thanks!"),
        text: L('מסרי את המסטיק לסוחרת במיטילנה', 'Deliver the mastic to the merchant on Mytilene') },
    ],
    expMul: .65,
    reward: { items: [['potion_hp', 2], ['potion_mp', 2]] },
  },
  {
    id: 'q_poem', giver: { place: 'mytilene', role: 'elder' }, lvl: 15,
    title: L('השיר שעף', 'The Poem That Flew Away'),
    offer: L('משוררת מקומית כתבה שיר אהבה, חתמה אותו בשעווה, והרוח העיפה אותו. הוא חתום כי הוא מביך. מאוד. תמצאי אותו לפני שמישהו אחר ימצא?',
      "A local poet wrote a love poem, sealed it in wax, and the wind blew it away. It's sealed because it's embarrassing. Very. Find it before someone else does?"),
    remind: L('השיר בגבעות סביב העיר. ואל תפתחי! טוב, תציצי. לא, אל תציצי.', "The poem's in the hills around town. And don't open it! Okay, peek. No, don't."),
    done: L('לא פתחת, נכון? יופי. גם אני לא. טוב, קצת. הוא ממש מביך. קחי.', "You didn't open it, right? Good. Me neither. Okay, a little. It's really embarrassing. Here."),
    steps: [{ k: 'find', item: 'sealed_letter', at: 'mytilene', r0: 120, r1: 360, text: L('מצאי את השיר החתום סביב מיטילנה', 'Find the sealed poem around Mytilene') }],
    reward: { items: [['potion_mp', 3]] },
  },
  {
    id: 'q_nessie', giver: { place: 'kastoria', role: 'elder' }, lvl: 17,
    title: L('מפלצת האגם (כנראה)', 'The Lake Monster (Probably)'),
    offer: L('הילדים נשבעים שיש מפלצת באגם. לדעתי זה בול עץ. תלכי לבדוק? אם זה בול עץ, אני צודק. אם זו מפלצת, תעשי משהו.',
      "The kids swear there's a monster in the lake. I think it's a log. Go take a look? If it's a log, I win. If it's a monster, do something about it."),
    remind: L('האגם ממש פה, צפונית לכפר. תלכי לחוף ותסתכלי.', "The lake's right here, north of the village. Go to the shore and look."),
    done: L('בול עץ עם חברים? טוב, אף אחד מאיתנו לא צדק. אבל לפחות שקט. קחי.', "A log with friends? Okay, nobody wins. But at least it's quiet. Here."),
    steps: [
      { k: 'visit', uv: [-.615, -.765], r0: 0, r1: 60, r: 14, msg: L('זה... בול עץ. וואו. רגע, בול העץ הזה זז.', 'It\'s... a log. Wow. Wait, the log just moved.'),
        text: L('בדקי את חוף האגם ליד קסטוריה', 'Check the lake shore near Kastoria') },
      { k: 'kill', type: ['serpent'], n: 3, at: 'kastoria', r: 700, text: L('הביסי את "בולי העץ" סביב קסטוריה', 'Defeat the "logs" around Kastoria') },
    ],
    expMul: .6,
    reward: { items: [['potion_hp', 3], ['potion_mp', 1]] },
  },
  {
    id: 'q_colossus', giver: { place: 'rhodos', role: 'smith' }, lvl: 16,
    title: L('בלגן ענקי', 'A Colossal Mess'),
    offer: L('מישהו בונה פסל ענק מארד "מושאל". כלומר, גנוב. מהנפחייה שלי. חיילי אבן שומרים על המחסן שלו בגבעות. תחזירי לי את הארד?',
      "Someone's building a giant statue out of \"borrowed\" bronze. Meaning stolen. From my forge. Stone soldiers guard his stash in the hills. Get my bronze back?"),
    remind: L('המחסן בגבעות סביב העיר. חיילי האבן לא משתפים פעולה.', "The stash is in the hills around town. The stone soldiers don't negotiate."),
    done: L('הארד שלי! הפסל יחכה. אולי פעם מישהו באמת יבנה אחד כזה. קחי, ותודה.', "My bronze! The statue can wait. Maybe someday someone will actually build one. Take these, thanks."),
    steps: [{ k: 'chest', at: 'rhodos', r0: 180, r1: 480, guards: [{ type: 'stoneSoldier', n: 3 }], items: [['potion_hp', 2], ['potion_mp', 2]],
      text: L('פתחי את המחסן של הגנב בגבעות של רודוס', "Open the thief's stash in the hills of Rhodes") }],
    reward: {},
  },
  {
    id: 'q_royal', giver: { place: 'pella', role: 'merchant' }, lvl: 18, gives: [['sealed_letter', 1]],
    title: L('משלוח מלכותי', 'Royal Delivery'),
    offer: L('מכתב רשמי לזקן של דיון, ובתמורה הוא שולח דבש מהאולימפוס. אומרים שהאלים עצמם מתים עליו. תעשי את הסיבוב?',
      "An official letter for the elder of Dion, and in return he sends honey from Olympus. They say the gods themselves are sweet on it. Do the run?"),
    remind: L('דיון בדרום־מערב, למרגלות ההר. מכתב הולך, דבש חוזר.', "Dion is southwest, at the foot of the mountain. Letter goes, honey comes back."),
    done: L('דבש של אלים! טוב, של דבורים שגרות ליד אלים. גם טוב. קחי.', "Honey of the gods! Well, of bees that live near gods. Still great. Here."),
    steps: [
      { k: 'talk', who: { place: 'dion', role: 'elder' }, take: [['sealed_letter', 1]], give: [['honey_jar', 1]],
        line: L('מפלה? סוף סוף. הנה הדבש. תשמרי עליו, הדובים פה מקבלים רעיונות.', "From Pella? Finally. Here's the honey. Keep it safe, the bears here get ideas."),
        text: L('מסרי את המכתב לזקן בדיון', 'Deliver the letter to the elder in Dion') },
      { k: 'return', take: [['honey_jar', 1]] },
    ],
    noReturn: true, expMul: .6,
    reward: { items: [['potion_hp', 3], ['potion_mp', 2]] },
  },
  {
    id: 'q_stash', giver: { place: 'pella', role: 'smith' }, lvl: 19,
    title: L('המחבוא בצפון', 'The Northern Stash'),
    offer: L('קיקלופ וחבורת חיילי אבן שומרים על מחבוא בגבעות. אף אחד לא יודע מה יש שם, וזה בדיוק מה שמסקרן. בא לך?',
      "A cyclops and a gang of stone soldiers are guarding a stash in the hills. Nobody knows what's in it, which is exactly the fun part. You in?"),
    remind: L('המחבוא בגבעות סביב העיר. הקיקלופ לא ישן, הוא רק עוצם עין.', "The stash is in the hills around town. The cyclops doesn't sleep, he just closes his eye."),
    done: L('שרדת! ומה היה שם? שיקויים? נפלא. מגיע לך כל אחד מהם.', "You survived! And what was in there? Potions? Amazing. You earned every one."),
    steps: [{ k: 'chest', at: 'pella', r0: 200, r1: 500, rarity: 'rare', guards: [{ type: 'stoneSoldier', n: 2 }, { type: 'cyclops', n: 1, elite: true }], items: [['potion_hp', 4], ['potion_mp', 3]],
      text: L('פתחי את המחבוא בגבעות של פלה', 'Open the stash in the hills of Pella') }],
    reward: {},
  },
  {
    id: 'q_castaway', giver: { place: 'kerkyra', role: 'elder' }, lvl: 18,
    title: L('הבחור שנשטף לחוף', 'The Guy Who Washed Up'),
    offer: L('כל כמה שנים נשטף לחוף איזה בחור שטוען שהוא מלך. הבוקר מצאו עקבות על החוף, אבל בכפר אין אף זר. תבדקי? ואם הוא באמת מלך, תבררי של איזו ממלכה.',
      "Every few years some guy washes up claiming he's a king. This morning there were footprints on the beach, and nobody in the village. Check it out? And if he really is a king, find out of where."),
    remind: L('קודם החוף, ואז תשאלי באיתקה. הם תמיד מאבדים את המלך שלהם.', "First the beach, then ask on Ithaca. They're always losing their king."),
    done: L('הוא היה פה, אכל שלוש צלחות מרק והמשיך הביתה? טיפוסי. קחי, ותודה.', "He was here, ate three bowls of soup and kept going home? Classic. Here, and thanks."),
    steps: [
      { k: 'visit', at: 'kerkyra', r0: 120, r1: 320, coast: true, r: 12, msg: L('עקבות, גלימה רטובה מאוד, ושלט: "תיכף חוזר. באמת."', 'Footprints, a very soggy cloak, and a sign: "Back soon. Honestly."'),
        text: L('בדקי את העקבות על החוף של קרקירה', 'Check the footprints on the Kerkyra beach') },
      { k: 'talk', who: { place: 'ithaca', role: 'elder' },
        line: L('גלימה רטובה ושלט? זה המלך שלנו. הוא עושה את זה כל הזמן. הוא יגיע. בסוף.', "A soggy cloak and a sign? That's our king. He does this all the time. He'll get here. Eventually."),
        text: L('שאלי את הזקן באיתקה', 'Ask the elder on Ithaca') },
    ],
    expMul: .65,
    reward: { items: [['potion_hp', 3], ['potion_mp', 2]] },
  },
  {
    id: 'q_thunder', giver: { place: 'dion', role: 'elder' }, lvl: 19, after: ['q_royal'],
    title: L('מתחת לחלון של זאוס', "Under Zeus' Window"),
    offer: L('אנחנו גרים ממש מתחת לאולימפוס, ומדי פעם זאוס זורק לנו ברק "בטעות". אם תביאי לו מנחה שמכבדת אותו ותוכיחי את עצמך בלילה, אולי הוא ילמד אותך לזרוק אחד בעצמך.',
      "We live right under Olympus, and now and then Zeus drops a lightning bolt on us \"by accident\". Bring him a proper offering and prove yourself at night, and maybe he'll teach you to throw one yourself."),
    remind: L('נוצות, מזבח, לילה. בסדר הזה. זאוס אוהב סדר. טוב, לפעמים.', 'Feathers, altar, night. In that order. Zeus likes order. Sometimes.'),
    done: L('שמעת את הרעם הזה? זה היה בשבילך. תרימי יד לשמיים... ובום. ככה. רק לא בתוך הכפר, טוב?', "Hear that thunder? That was for you. Raise a hand to the sky... and boom. Like that. Just not inside the village, okay?"),
    steps: [
      { k: 'collect', item: 'harpy_feather', n: 5, hunt: ['harpy'], at: 'dion', r: 850, text: L('אספי חמש נוצות הרפיה סביב דיון', 'Collect five harpy feathers around Dion') },
      { k: 'use', uv: [-.165, -.775], r0: 10, r1: 70, shrine: true,
        label: L('הניחי את הנוצות על המזבח', 'Lay the feathers on the altar'), msg: L('השמיים מעל ההר מתבהרים. מישהו שם למעלה שם לב.', 'The sky over the mountain clears. Someone up there noticed.'),
        text: L('הניחי את המנחה במזבח למרגלות האולימפוס', 'Leave the offering at the altar below Olympus') },
      { k: 'kill', type: null, n: 8, at: 'dion', r: 900, night: true, text: L('הביסי מפלצות בלילה סביב דיון', 'Defeat monsters at night around Dion') },
    ],
    expMul: .8,
    reward: { skill: 'thunder', items: [['potion_mp', 2]] },
  },
  // the late-game swap: the Serpent's Oath gives way to RISE (the final boss can only be beaten with it)
  {
    id: 'q_rise', giver: { place: 'delphoi', role: 'elder' }, lvl: 18, story: 'c3_hades',
    title: L('השבועה של המתים', 'The Oath of the Dead'),
    offer: L('את זו שירדה לשאול ועלתה חזרה, נכון? יופי. אז תקשיבי: מה שמחכה לך בסוף מוגן במגן של מתים. שום להב בידי בני חיים לא עובר אותו. אבל אם המתים יסכימו להילחם בשבילך... זה כבר סיפור אחר.',
      "You're the one who went down to the Underworld and came back up, right? Cool. So listen: what's waiting for you at the end is shielded by a ward of the dead. No living blade gets through it. But if the dead agree to fight for you... that's a different story."),
    remind: L('צללים בלילה, ואז הגדה של האכרון. המתים לא עונים למי שלא הוכיחה את עצמה.', "Shades at night, then the bank of the Acheron. The dead don't answer someone who hasn't proved herself."),
    done: L('הרגשת את זה? עשרים נשמות אמרו כן. מעכשיו, כשתלחצי על F, הן יקומו. תתייחסי אליהן יפה, הן חיכו לזה הרבה זמן.', 'Feel that? Twenty souls said yes. From now on, press F and they rise. Be nice to them, they waited a long time for this.'),
    steps: [
      { k: 'kill', type: ['shade'], n: 12, at: 'acheron', r: 900, night: true, text: L('שחררי 12 צללים בלילה ליד האכרון', 'Set 12 shades free at night near the Acheron') },
      { k: 'visit', at: 'acheron', r0: 0, r1: 40, r: 10, msg: L('המים עוצרים. לרגע שומעים עשרים קולות לוחשים את השם שלך. הם מסכימים.', 'The water stops. For a moment twenty voices whisper your name. They agree.'),
        text: L('עמדי על גדת האכרון ותני למתים לענות', 'Stand on the bank of the Acheron and let the dead answer') },
    ],
    expMul: 1,
    reward: { ult: 'rise', items: [['potion_hp', 3]] },
  },
  // ---- the ultimates: three tiers, each earned later and hitting harder than the last ----
  {
    id: 'q_oath', giver: { place: 'thebai', role: 'priest' }, lvl: 10,
    title: L('שבועת הנחש', "The Serpent's Oath"),
    offer: L('יש לך עיניים של מישהי שנשבעה משהו. אני מכיר את המבט. פעם, ליד טבור העולם, הנחשים של פיתון לימדו גיבורים שבועה שמרימה אותם לשמיים. הם עדיין שם, ועדיין עצבניים. תביסי שמונה מהם, ואז תעמדי ליד האבן ותגידי את השבועה בקול.',
      "You've got the eyes of someone who swore something. I know the look. Once, by the Navel of the World, Python's serpents taught heroes an oath that lifts them into the sky. They're still there, and still grumpy. Beat eight of them, then stand by the stone and say your oath out loud."),
    remind: L('שמונה נחשים ליד טבור העולם, ואז השבועה ליד האבן. בקול, כן? הנחשים לא שומעים טוב.', "Eight serpents by the Navel of the World, then the oath by the stone. Out loud, okay? Serpents don't hear well."),
    done: L('שמעתי את זה עד לכאן. יפה מאוד. מעכשיו F מרים אותך לשמיים. תנחתי רק על מי שמגיע לו.', 'I heard that from here. Nicely done. From now on, F lifts you into the sky. Only land on those who deserve it.'),
    steps: [
      { k: 'kill', type: ['serpent'], n: 8, at: 'omphalos', r: 700, text: L('הביסי 8 נחשים ליד טבור העולם', 'Beat 8 serpents near the Navel of the World') },
      { k: 'visit', at: 'omphalos', r0: 0, r1: 30, r: 9, msg: L('את אומרת את השבועה, והאבן עונה בזמזום חם. משהו זהוב מתפתל סביב הקרסוליים שלך.', 'You speak the oath, and the stone answers with a warm hum. Something golden coils around your ankles.'),
        text: L('אמרי את השבועה ליד טבור העולם', 'Speak the oath by the Navel of the World') },
    ],
    expMul: 1,
    reward: { ult: 'oath', items: [['potion_mp', 2]] },
  },
  {
    id: 'q_zeus', giver: { place: 'dion', role: 'elder' }, lvl: 25, after: ['q_thunder'],
    title: L('זעם האולימפוס', 'Wrath of Olympus'),
    offer: L('הברק שלימדתי אותך היה רק הקדמה. מי שמחזיקה את הזעם האמיתי של האולימפוס צריכה קודם להוכיח שהיא לא נשברת. הקיקלופים על המדרון גונבים מהנפחייה של הפייסטוס. ארבעה מהם, ואז לפסגה. זאוס לא אוהב לחכות, אבל הוא אוהב הופעות.',
      "The lightning I taught you was only the opening act. Whoever holds the true wrath of Olympus has to prove she doesn't break first. The cyclopes on the slope keep raiding Hephaestus' forge. Four of them, then the summit. Zeus hates waiting, but he loves a show."),
    remind: L('ארבעה קיקלופים על מדרונות האולימפוס, ואז הפסגה. ואל תסתכלי למטה.', "Four cyclopes on the slopes of Olympus, then the summit. And don't look down."),
    done: L('ראיתי את השמיים מכאן. הם השחירו בשבילך. מעכשיו הזעם הזה שלך, על F. תשתמשי בו כשאין ברירה. או כשמתחשק לך לתת הופעה.', "I saw the sky from here. It went black for you. That wrath is yours now, on F. Use it when there's no other way. Or when you feel like a show."),
    steps: [
      { k: 'kill', type: ['cyclops'], n: 4, at: 'olympus', r: 900, text: L('הביסי 4 קיקלופים על מדרונות האולימפוס', 'Beat 4 cyclopes on the slopes of Olympus') },
      { k: 'visit', at: 'olympus', r0: 0, r1: 40, r: 10, msg: L('ענן אחד יורד אלייך מהפסגה. ברק פוגע בך, וזה לא כואב. הוא נשאר בכפות ידייך.', "A single cloud comes down from the summit. Lightning strikes you, and it doesn't hurt. It stays in your palms."),
        text: L('עלי לפסגת האולימפוס', 'Climb to the summit of Olympus') },
    ],
    expMul: 1.5,
    reward: { ult: 'zeus', items: [['potion_hp', 3], ['potion_mp', 3]] },
  },
  // ================================================================ the walled cities: the hunt brings home trade goods
  {
    id: 'q_wool', giver: { place: 'sparta', role: 'elder' }, lvl: 3,
    title: L('גלימות לפלנקס', 'Cloaks for the Phalanx'),
    offer: L('כל ספרטני מקבל גלימה אדומה אחת לכל החיים. הבעיה היא שהחיים פה ארוכים, והגלימות לא. חסרים לי שישה צרורות צמר מהכבשים בשדות. לא לשאול איך, רק להביא.',
      "Every Spartan gets one red cloak for life. Trouble is, lives here run long and cloaks don't. I'm six bundles of wool short, from the sheep out in the fields. Don't ask how, just bring them."),
    remind: L('שישה צרורות צמר. הכבשים בשדות מסביב לעיר, הן לא באות לבד.', "Six bundles of wool. The sheep are in the fields round the city, they won't come on their own."),
    done: L('צמר טוב, עבה. הנה, להב מהנשקייה של העיר. ספרטה משלמת בברזל.', 'Good wool, thick. Here, a blade from the city armoury. Sparta pays in iron.'),
    steps: [{ k: 'collect', item: 'wool', n: 6, at: 'sparta', r: 700, text: L('אספי צמר מכבשים ליד ספרטה', 'Collect wool from sheep near Sparta') }],
    reward: { forge: 1, items: [['drachma', 60]] },
  },
  {
    id: 'q_lyres', giver: { place: 'korinthos', role: 'merchant' }, lvl: 4,
    title: L('קרניים לנבלים', 'Horns for the Lyres'),
    offer: L('הנבלים של קורינתוס נמכרים עד מצרים, וכל אחד צריך שתי קרני עז לזרועות. הספק שלי גמר את המלאי. ארבע קרניים מהעיזים בהרים, ויש לך הנחה אצלי לכל החיים. טוב, לשבוע.',
      "Corinthian lyres sell as far as Egypt, and each one needs two goat horns for the arms. My maker has run dry. Four horns from the goats in the hills and you get a discount for life. Well, for a week."),
    remind: L('ארבע קרני עז. העיזים אוהבות סלעים ומדרונות.', 'Four goat horns. Goats like rocks and slopes.'),
    done: L('מושלם. אלה יישמעו כמו אפולו עצמו. הנה הכסף, ושני שיקויים מהספינה האחרונה.', "Perfect. These will sound like Apollo himself. Here's the silver, and two draughts off the last ship."),
    steps: [{ k: 'collect', item: 'goat_horn', n: 4, at: 'korinthos', r: 800, text: L('אספי קרני עז בהרים ליד קורינתוס', 'Collect goat horns in the hills near Corinth') }],
    reward: { items: [['drachma', 70], ['potion_mp', 2]] },
  },
  {
    id: 'q_wolves_thebes', giver: { place: 'thebai', role: 'smith' }, lvl: 5,
    title: L('הזאבים של קיתירון', 'The Wolves of Kithairon'),
    offer: L('הזאבים מהר קיתירון יורדים עד החומות בלילות. השומרים צריכים פרוות לחורף, והסדנה שלי צריכה שקט. ארבע פרוות זאב, ואחשל לך משהו שווה.',
      "The wolves from Mount Kithairon come down to the walls at night. The guards need furs for winter, and I need quiet to work. Four wolf pelts and I'll forge you something worth having."),
    remind: L('ארבע פרוות זאב. הם בגבעות מסביב לתבאי, בעיקר בלילה.', 'Four wolf pelts. They are in the hills round Thebes, mostly at night.'),
    done: L('פרוות יפות. והנה מה שהבטחתי, ישר מהסדן. עוד חם.', "Fine pelts. And here's what I promised, straight off the anvil. Still warm."),
    steps: [{ k: 'collect', item: 'wolf_pelt', n: 4, hunt: ['wolf'], at: 'thebai', r: 750, text: L('אספי פרוות זאב בגבעות ליד תבאי', 'Collect wolf pelts in the hills near Thebes') }],
    reward: { forge: 1, items: [['potion_hp', 2]] },
  },
  {
    id: 'q_tanner', giver: { place: 'larisa', role: 'smith' }, lvl: 6,
    title: L('רתמות לפרשים', 'Harness for the Riders'),
    offer: L('הפרשים של תסליה רוכבים כמו רוח, אבל הרתמות שלהם נקרעות כמו נייר. צריך ארבעה עורות צבי רכים, ושני ניבי חזיר בשביל האבזמים. תביאי, ואחשל לך להב של פרשים.',
      "Thessaly's riders ride like the wind, but their harness tears like papyrus. It takes soft deer hide, four of them, and two boar tusks for the buckles. Bring them and I'll forge you a rider's blade."),
    remind: L('ארבעה עורות צבי ושני ניבי חזיר. הצבאים ביערות, החזירים בכל מקום שיש בוץ.', 'Four deer hides and two boar tusks. Deer in the woods, boars anywhere there is mud.'),
    done: L('עור מעולה. הרתמות יחזיקו עשר שנים. הנה הלהב, ותנסי לא לשבור אותו על הראש של ענק.', "Excellent leather. The harness will last ten years. Here's the blade, and try not to break it on a giant's head."),
    steps: [
      { k: 'collect', item: 'deer_hide', n: 4, at: 'larisa', r: 900, text: L('אספי עורות צבי ביערות ליד לריסה', 'Collect deer hides in the woods near Larisa') },
      { k: 'collect', item: 'boar_tusk', n: 2, hunt: ['boar'], at: 'larisa', r: 900, text: L('אספי ניבי חזיר ליד לריסה', 'Collect boar tusks near Larisa') },
    ],
    reward: { forge: 2, items: [['drachma', 40]] },
  },
  {
    id: 'q_feast', giver: { place: 'pella', role: 'elder' }, lvl: 7,
    title: L('המשתה של המלך', "The King's Feast"),
    offer: L('המלך של מקדוניה עורך משתה, והמטבח ריק. הציידים שלו חזרו עם ארנבת אחת ותירוצים. שמונה נתחי בשר מהחיות בשדות, ואת מוזמנת לשולחן. כלומר, לכסף.',
      "The king of Macedon is throwing a feast and the kitchen is empty. His hunters came back with one hare and a lot of excuses. Eight cuts of meat from the beasts in the fields and you're invited to the table. Meaning, to the silver."),
    remind: L('שמונה נתחי בשר. כבשים, עיזים, צבאים. המלך לא בררן.', "Eight cuts of meat. Sheep, goats, deer. The king isn't fussy."),
    done: L('המטבח מריח כמו חג. הנה, בשם המלך: כסף, שיקויים, ותודה שהוא עצמו לא יגיד.', "The kitchen smells like a festival. Here, in the king's name: silver, draughts, and the thanks he won't say himself."),
    steps: [{ k: 'collect', item: 'raw_meat', n: 8, at: 'pella', r: 900, text: L('אספי בשר מחיות ליד פלה', 'Collect meat from beasts near Pella') }],
    reward: { items: [['drachma', 140], ['potion_hp', 3]] },
  },
  {
    id: 'q_tusks', giver: { place: 'delphoi', role: 'smith' }, lvl: 8,
    title: L('ניבים למנחה', 'Tusks for the Offering'),
    offer: L('עולי הרגל לדלפי רוצים קמעות מניבי חזיר, כי מישהו אמר להם שהפיתיה אוהבת את זה. היא לא. אבל הם משלמים. חמישה ניבים, ואחלוק איתך ברווח.',
      "Pilgrims to Delphi want boar-tusk charms because someone told them the Pythia likes them. She doesn't. But they pay. Five tusks and I'll share."),
    remind: L('חמישה ניבי חזיר. החזירים במורדות מתחת למקדש.', 'Five boar tusks. The boars are on the slopes below the sanctuary.'),
    done: L('עולי הרגל יהיו מאושרים, והפיתיה תגלגל עיניים. הנה החלק שלך, ומשהו מהסדן.', "The pilgrims will be thrilled and the Pythia will roll her eyes. Here's your share, and something off the anvil."),
    steps: [{ k: 'collect', item: 'boar_tusk', n: 5, hunt: ['boar'], at: 'delphoi', r: 800, text: L('אספי ניבי חזיר ליד דלפי', 'Collect boar tusks near Delphi') }],
    reward: { forge: 1, items: [['drachma', 50]] },
  },
  {
    id: 'q_feathers', giver: { place: 'knossos', role: 'merchant' }, lvl: 9,
    title: L('נוצות לארמון', 'Feathers for the Palace'),
    offer: L('הנסיכות בארמון של קנוסוס רוצות מניפות מנוצות הרפיה. כן, מההרפיות. כן, אלה שצורחות. חמש נוצות, ואני משלם כמו שמשלמים לגיבורים.',
      "The princesses in the palace of Knossos want fans of harpy feathers. Yes, from the harpies. Yes, the screaming ones. Five feathers and I'll pay as heroes get paid."),
    remind: L('חמש נוצות הרפיה. הן מקננות בצוקים מעל העיר.', 'Five harpy feathers. They nest on the cliffs above the city.'),
    done: L('הן יהיו מאושרות, ואני אהיה עשיר. הנה הלהב שהבטחתי, מהנשקייה של המלך מינוס.', "They'll be delighted and I'll be rich. Here's the blade I promised, from King Minos' armoury."),
    steps: [{ k: 'collect', item: 'harpy_feather', n: 5, hunt: ['harpy'], at: 'knossos', r: 800, text: L('אספי נוצות הרפיה ליד קנוסוס', 'Collect harpy feathers near Knossos') }],
    reward: { forge: 2, items: [['drachma', 60]] },
  },
  {
    id: 'q_scales', giver: { place: 'rhodos', role: 'smith' }, lvl: 13,
    title: L('קשקשים לקולוסוס', 'Scales for the Colossus'),
    offer: L('הקולוסוס בתיקונים אצלי, ומלח הים אוכל את הארד. קשקשים של נחש ים לא מחלידים. ארבעה, ואתן לך את הקמע שאבא שלי הכין מהקשקש הראשון שלו.',
      "I'm mending the Colossus, and the sea salt eats the bronze. Sea-serpent scales never rust. Four of them and I'll give you the charm my father made from his first scale."),
    remind: L('ארבעה קשקשי נחש. הנחשים בחופים של האי.', "Four serpent scales. The serpents haunt the island's shores."),
    done: L('הקולוסוס יעמוד עוד מאה שנה. והנה הקמע. הוא נושך, אבל רק את מי שמגיע לו.', 'The Colossus will stand another hundred years. And here is the charm. It bites, but only those who deserve it.'),
    steps: [{ k: 'collect', item: 'serpent_scale', n: 4, hunt: ['serpent'], at: 'rhodos', r: 700, text: L('אספי קשקשי נחש ליד רודוס', 'Collect serpent scales near Rhodes') }],
    reward: { items: [['serpent_amulet', 1], ['drachma', 80]] },
  },
  // round 19: the two giants at war on the road to the Acheron (giants.js): they ask for it themselves, and every step ends there
  {
    id: 'q_giants', ext: true, giver: { place: 'giants', role: 'giants' }, lvl: 10, noReturn: true, expMul: 1.3,
    title: L('על האש לענקים', 'A Barbecue for Giants'),
    offer: L('שני ענקים בגודל של הר רבים זה עם זה ליד הדרך לנהר האכרון. הם נחו המון זמן כי נמאס להם, ועכשיו משעמם להם, אז הם חזרו לריב. הם כבר לא זוכרים משהו אחר. רק דבר אחד עצר אותם פעם: על האש, עם נתח בשר ענק. ויש נתח כזה אצל דמאליס, הפרה הזועמת שגרה במערה.',
      'Two giants the size of mountains are fighting by the road to the Acheron. They rested for ages because they were sick of it, now they are bored, so they went back to fighting. They no longer remember anything else. Only one thing ever stopped them: a barbecue with a giant cut of meat. And there is such a cut, on Damalis, the furious heifer who lives in a cave.'),
    steps: [
      { k: 'ext', id: 'cow', text: L('הביסי את דמאליס, הפרה הזועמת שבמערה', 'Defeat Damalis, the furious heifer in the cave') },
      { k: 'ext', id: 'drag', text: L('גררי את נתח הבשר הענק אל הענקים', 'Drag the giant haunch to the giants') },
    ],
    reward: { forge: 3, items: [['drachma', 250], ['potion_hp', 3]] },
  },
];
const BY = Object.fromEntries(Q.map((q) => [q.id, q]));
for (const q of Q) {
  q.steps = q.steps.slice();
  if (!q.noReturn) q.steps.push({ k: 'return' });
  // an explicit return step may name what the giver takes back
  for (const s of q.steps) if (s.k === 'return' && s.take) q.take = [...(q.take || []), ...s.take];
  q.reward.exp = Math.round(expFor(q.lvl) * (q.expMul || .45));
}

const TXQ = {
  accepted: (q) => L(`משימה חדשה: <b>${q.title.he}</b>`, `New quest: <b>${q.title.en}</b>`),
  updated: (txt) => L(`<b>משימה עודכנה.</b> ${txt.he}`, `<b>Quest updated.</b> ${txt.en}`),
  complete: L('משימה הושלמה', 'Quest complete'),
  back: (name, place) => L(`חזרי אל ${name.he} ב${place.he}`, `Return to ${name.en} in ${place.en}`),
  skill: (s) => L(`כישור: ${s.name.he}`, `Skill: ${s.name.en}`),
  night: L('רק בלילה', 'Night only'),
  needLvl: (n) => L(`תחזרי אליי ברמה ${n}, יהיה לי משהו בשבילך.`, `Come back at level ${n}, I'll have something for you.`),
  story: L('הסיפור', 'The story'),
  where: (q) => L(`משימה: ${q.title.he}`, `Quest: ${q.title.en}`),
};

function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function dry(x, z) { const h = T.heightAt(x, z); return h > 1.2 && T.waterAt(x, z, h, T.coastDist(x, z)) == null ? h : null; }
function landAt(x, z) { const h = T.heightAt(x, z); return h > .25 && T.waterAt(x, z, h, T.coastDist(x, z)) == null; }
function flatOK(x, z, r = 3.5) {
  const h = dry(x, z); if (h == null) return false;
  for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const k = dry(x + dx, z + dz); if (k == null || Math.abs(k - h) > 1.5) return false; }
  return true;
}
function clearOfPlaces(x, z, except) {
  for (const p of T.placeList) {
    if (p.x == null || p.kind === 'sea' || p.id === except) continue;
    if (Math.hypot(p.x - x, p.z - z) < (p.r || 50) + 28) return false;
  }
  return T.roadAt(x, z) > 9;
}
function inSettlement(x, z) {
  for (const p of T.placeList) if (SETTLE.has(p.kind) && Math.hypot(p.x - x, p.z - z) < (p.r || 50) + 20) return true;
  return false;
}
// a deterministic open spot in a ring around (cx, cz)
function findSpot(seed, cx, cz, r0, r1, o = {}) {
  const R = T.mulberry(seed);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 220; i++) {
      const a = R() * TAU, r = r0 + (r1 - r0) * R();
      const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
      if (!T.inWorld(x, z) || !flatOK(x, z) || !clearOfPlaces(x, z, o.except)) continue;
      if (o.coast && pass === 0) { const sd = T.coastDist(x, z); if (sd < 10 || sd > 55) continue; }
      if (pass === 0) { const h = T.heightAt(x, z), b = T.biomeAt(x, z, h); if (b === T.B.FOREST || b === T.B.PINE) continue; }
      return { x, z };
    }
  }
  return null;
}
const fromUV = (u, v) => ({ x: u * T.HALF, z: v * T.HALF });
// the centre of a step's ground: a raw map point or a named place
const centreOf = (s) => (s.uv ? fromUV(s.uv[0], s.uv[1]) : s.at && P(s.at) ? { x: P(s.at).x, z: P(s.at).z } : null);

export class Quests {
  constructor(g, saved) {
    this.g = g;
    this.act = {}; this.done = new Set(saved?.done || []);
    this.tracked = saved?.tracked || null; this.tracking = !!saved?.tracking; this.guide = saved?.guide === 'giver' ? 'giver' : 'step';
    this.spots = { ...(saved?.spots || {}) };
    for (const [id, st] of Object.entries(saved?.act || {})) if (BY[id]) this.act[id] = { s: Math.min(st.s | 0, BY[id].steps.length - 1), n: st.n | 0, giver: st.giver || null };
    if (this.tracked && !this.act[this.tracked]) { this.tracked = null; this.tracking = false; }
    this.placed = new Map(); // step anchors made this session: chests, shrines, offering spots, lost things
    this.hunters = []; this.huntT = 3; this.acc = 0; this.markAcc = 0; this.busy = false;
    this.ext = {}; // quest id -> (step) => where an `ext` step is done (registered by the module that runs it)
    g.onVillager = (npc, on) => { if (on) this.hookNpc(npc); };
    for (const npc of g.villagers?.values?.() || []) this.hookNpc(npc);
    for (const id of Object.keys(this.act)) this.enterStep(BY[id], true);
  }
  // ------------------------------------------------------------ who is who
  storyOpen() { const s = this.g.story; return !!s && s.ch !== 'prologue'; }
  roleIn(npc, who) { return npc.S?.folk?.some((f) => f.role === who.role) ? who.role : 'elder'; }
  isWho(npc, who) { return !!who && npc.place === who.place && npc.role === this.roleIn(npc, who) && (npc.f?.i ?? 0) === 0; }
  available(q) {
    const H = this.g.hero;
    if (q.ext) return false;
    return this.storyOpen() && (!q.story || this.g.story?.done?.has(q.story)) && !this.done.has(q.id) && !this.act[q.id] && (q.after || []).every((a) => this.done.has(a)) && H && H.level >= q.lvl;
  }
  soon(q) { // offered once the level is there
    const H = this.g.hero;
    if (q.ext) return false;
    return this.storyOpen() && !this.done.has(q.id) && !this.act[q.id] && (q.after || []).every((a) => this.done.has(a)) && H && H.level < q.lvl;
  }
  step(q) { const st = this.act[q.id]; return st ? q.steps[st.s] : null; }
  relevant(npc) {
    for (const q of Q) {
      if (this.isWho(npc, q.giver) && !this.done.has(q.id)) return true;
      if (q.steps.some((s) => s.k === 'talk' && this.isWho(npc, s.who))) return true;
    }
    return false;
  }
  hookNpc(npc) {
    if (!npc || npc.questHooked || !this.relevant(npc)) return;
    npc.questHooked = true;
    if (npc.f) npc.f.nightOut = true; // quest folk stay out after dark
    npc.onTalk = () => this.talk(npc);
    this.markNpc(npc);
  }
  markNpc(npc) {
    let m = false;
    for (const q of Q) {
      const s = this.step(q);
      if (s && s.k === 'return' && this.isWho(npc, q.giver)) m = true;
      else if (s && s.k === 'talk' && this.isWho(npc, s.who)) m = true;
      else if (this.available(q) && this.isWho(npc, q.giver)) m = true;
    }
    npc.questMark = m;
  }
  refreshMarks() { for (const npc of this.g.villagers?.values?.() || []) if (npc.questHooked) this.markNpc(npc); this.g.ui?.setTracker?.(this.trackerRows()); }
  npcFor(who) { for (const npc of this.g.villagers?.values?.() || []) if (this.isWho(npc, who)) return npc; return null; }
  // ------------------------------------------------------------ talking
  async talk(npc) {
    const g = this.g, S = g.S;
    if (this.busy || npc.talking) return;
    this.busy = true; npc.talking = true; let chat = false;
    const p = g.player?.pos; if (p) { npc.rig.root.rotation.y = npc.facing = Math.atan2(p.x - npc.pos.x, p.z - npc.pos.z); }
    try {
      for (const q of Q) { // a quest coming home
        const s = this.step(q);
        if (s?.k === 'return' && this.isWho(npc, q.giver)) { await S.say(npc.key, q.done || q.remind); this.complete(q); return; }
      }
      for (const q of Q) { // a delivery
        const s = this.step(q);
        if (s?.k === 'talk' && this.isWho(npc, s.who)) {
          await S.say(npc.key, s.line); this.take(s.take);
          for (const [id, n] of s.give || []) g.give(id, n);
          this.advance(q); return;
        }
      }
      for (const q of Q) { // a nudge
        if (this.act[q.id] && this.isWho(npc, q.giver)) { await S.say(npc.key, q.remind); return; }
      }
      const q = Q.find((x) => this.available(x) && this.isWho(npc, x.giver));
      if (q) {
        const ok = await g.ui.questOffer({ giver: npc.key, title: q.title, text: q.offer, reward: this.rewardView(q) });
        if (ok) this.accept(q, npc);
        return;
      }
      const later = Q.find((x) => this.soon(x) && this.isWho(npc, x.giver));
      if (later && Math.random() < .5) { await S.say(npc.key, TXQ.needLvl(later.lvl)); if (!['priest', 'weaponsmith', 'armourer', 'trader'].includes(npc.role)) return; } // shopkeepers still open the shop
      chat = true;
    } finally {
      npc.talking = false; if (npc.anim) npc.anim.talk = false; this.busy = false; this.refreshMarks();
      if (chat) this.chatter(npc);
    }
  }
  chatter(npc) { const f = npc.onTalk; npc.onTalk = null; try { npc.interact?.onUse?.(); } finally { npc.onTalk = f; } }
  take(list) { for (const [id, n] of list || []) this.g.hero.takeItem(id, n); }
  // ------------------------------------------------------------ flow
  accept(q, npc) {
    const g = this.g;
    this.act[q.id] = { s: 0, n: 0, giver: npc?.name || null };
    for (const [id, n] of q.gives || []) g.give(id, n);
    this.tracked = q.id; this.tracking = true; this.guide = 'step';
    g.S.toast(TXQ.accepted(q), 3500);
    this.enterStep(q);
    this.checkCollect(q);
    this.refreshMarks(); g.autosave?.();
  }
  // an `ext` quest: started, asked about and moved on by the module that runs it (giants.js)
  begin(id, giverName) { const q = BY[id]; if (!q || this.act[id] || this.done.has(id)) return false; this.accept(q, { name: giverName }); return true; }
  extStep(id) { const q = BY[id], s = q && this.step(q); return s?.k === 'ext' ? s.id : null; }
  advanceExt(id, stepId) { const q = BY[id]; if (q && this.extStep(id) === stepId) this.advance(q); }
  advance(q) {
    const st = this.act[q.id]; if (!st) return;
    this.leaveStep(q);
    st.s++; st.n = 0;
    if (st.s >= q.steps.length) { this.complete(q); return; }
    this.enterStep(q);
    this.g.S.toast(TXQ.updated(this.stepText(q)), 4000); this.g.S.sfx('ui');
    this.checkCollect(q);
    this.refreshMarks(); this.g.autosave?.();
  }
  complete(q) {
    const g = this.g, st = this.act[q.id];
    if (!st) return;
    this.leaveStep(q);
    this.take(q.take);
    for (const s of q.steps) if (s.k === 'collect') this.take([[s.item, s.n]]);
    for (const s of q.steps) if (s.k === 'find' && !s.keep) this.take([[s.item, 1]]);
    delete this.act[q.id]; this.done.add(q.id);
    if (this.tracked === q.id) { this.tracked = Object.keys(this.act)[0] || null; this.tracking = false; this.guide = 'step'; }
    g.ui.discover(q.title, TXQ.complete); g.S.sfx('quest_done');
    const R = q.reward;
    for (const [id, n] of R.items || []) g.give(id, n);
    // a weapon forged for her: around her own level, better the more `forge` says
    if (R.forge != null && R.forge > 0) g.give(rollWeapon(Math.max(q.lvl, g.hero.level) + R.forge, Math.random, R.forge > 1), 1);
    if (R.skill) g.learnSkill(R.skill);
    if (R.ult) { g.hero.learn(R.ult); g.hero.setUlt(R.ult); g.hero.cds[R.ult] = 0; g.syncHud?.(true); g.ui.toast?.(L(`כוח עליון חדש על F: <b>${SKILLS[R.ult].name.he}</b>. אפשר להחליף בין הכוחות בתיק (I)`, `New ultimate on F: <b>${SKILLS[R.ult].name.en}</b>. Swap between them in your satchel (I)`), 6500); }
    if (R.exp) g.giveExp(R.exp, g.player?.pos);
    // now and then a quest-giver adds something old they had lying about: a scroll with a hint of what is coming, or a map
    const roll = Math.random();
    if (roll < .18) g.give('treasure_map', 1); else if (roll < .42) g.give('lore_scroll', 1);
    this.refreshMarks(); g.autosave?.();
  }
  track(id, guide = 'step') {
    if (id === 'story') { this.tracking = false; return true; }
    if (!this.act[id]) return false;
    this.tracked = id; this.tracking = true; this.guide = guide === 'giver' ? 'giver' : 'step'; return true;
  }
  // a step's anchor in the world: a chest, a shrine, an offering spot, a lost thing, a place to look at.
  // The first step keeps the quest's own key (older saves); later steps get their own.
  spotKey(q, s) { const i = q.steps.indexOf(s); return i <= 0 ? q.id : q.id + ':' + i; }
  spotFor(q, s) {
    const key = this.spotKey(q, s);
    if (this.spots[key]) return this.spots[key];
    let at = null;
    if (s.from === 'prev') { const i = q.steps.indexOf(s); if (i > 0) at = this.spotFor(q, q.steps[i - 1]); }
    else at = centreOf(s);
    if (!at) return null;
    const pl = s.at && !s.uv ? P(s.at) : null;
    const r0 = s.near && pl ? (pl.r || 40) * .5 + s.r0 : s.r0 ?? 0, r1 = s.near && pl ? (pl.r || 40) * .5 + s.r1 : s.r1 ?? 40;
    const seed = hashStr(key);
    const sp = findSpot(seed + 7, at.x, at.z, r0, r1, { coast: s.coast, except: s.at }) || findSpot(seed + 99, at.x, at.z, r0, r1 * 1.6, { except: s.at });
    if (sp) this.spots[key] = { x: Math.round(sp.x * 10) / 10, z: Math.round(sp.z * 10) / 10 };
    return this.spots[key] || null;
  }
  // where a visit step is reached: its spot when it has a ring, else the place itself
  visitAt(q, s) {
    if (s.r1 != null) return this.spotFor(q, s);
    return centreOf(s);
  }
  enterStep(q, quiet) {
    const g = this.g, s = this.step(q); if (!s) return;
    const idx = this.act[q.id].s, key = q.id + ':' + idx;
    if (this.placed.has(key)) return;
    if (s.k === 'chest') {
      const sp = this.spotFor(q, s); if (!sp || !g.addChest) return;
      const c = g.addChest({ id: 'q_' + q.id + (idx ? '_' + idx : ''), x: sp.x, z: sp.z, rarity: s.rarity || 'common', guards: s.guards, items: s.items, quest: true, kind: 'quest',
        onOpen: () => { if (this.step(q) === s) this.advance(q); } });
      this.placed.set(key, { chest: c });
      if (c?.opened && this.step(q) === s) queueMicrotask(() => this.advance(q));
    } else if (s.k === 'use') {
      const sp = this.spotFor(q, s); if (!sp) return;
      const rec = { spot: sp };
      if (s.shrine) {
        const face = Math.atan2(-sp.x, -sp.z);
        rec.feature = g.world.addFeature({ id: 'qshrine_' + q.id + (idx ? '_' + idx : ''), x: sp.x, z: sp.z, r: 140, build: () => {
          const p = PR.makeShrine(hashStr(q.id) % 7 + 1);
          p.root.position.set(sp.x, g.world.ground(sp.x, sp.z), sp.z); p.root.rotation.y = face;
          return { root: p.root, colliders: PR.collidersToWorld(p) };
        } });
      }
      rec.interact = g.addInteract({ pos: { x: sp.x, z: sp.z }, label: s.label, r: 2.8, h: 2.2, kind: 'quest',
        onUse: () => {
          if (this.step(q) !== s) return;
          this.take(s.take);
          for (const [id, n] of s.give || []) g.give(id, n);
          g.S.sfx('bell'); g.S.toast(s.msg, 3500);
          g.fx?.spawn?.(new THREE.Vector3(sp.x, g.world.ground(sp.x, sp.z) + 1.2, sp.z), 26, { colors: ['#fff2b0', '#ffffff', '#ffd24a'], speed: 3, life: 1.3, gravity: -1.5, size: .2, spread: .7 });
          this.advance(q);
        } });
      this.placed.set(key, rec);
    } else if (s.k === 'find') {
      this.placed.set(key, { spot: this.spotFor(q, s), loot: null, fxT: 0 });
    } else if (s.k === 'visit') {
      this.placed.set(key, { spot: this.visitAt(q, s) });
    } else this.placed.set(key, {});
  }
  leaveStep(q) {
    const st = this.act[q.id]; if (!st) return;
    const key = q.id + ':' + st.s, rec = this.placed.get(key);
    if (rec?.interact) this.g.removeInteract(rec.interact);
    // the shrine stays standing; only its interaction goes
  }
  // a lost thing lies at its spot while V is near; a sparkle shows where
  tickFind(q, s, p, dt) {
    const g = this.g, rec = this.placed.get(q.id + ':' + this.act[q.id].s), sp = rec?.spot;
    if (!sp) return;
    const d = Math.hypot(p.x - sp.x, p.z - sp.z);
    if (d > 80) return;
    if (!rec.loot || !g.pickups?.includes(rec.loot)) {
      g.dropLoot?.(s.item, 1, sp.x, sp.z);
      rec.loot = g.pickups?.[g.pickups.length - 1] || null;
    }
    if ((rec.fxT -= dt) <= 0) {
      rec.fxT = .9;
      const lp = rec.loot?.pos || sp;
      g.fx?.spawn?.(new THREE.Vector3(lp.x, g.world.ground(lp.x, lp.z) + .9, lp.z), 7, { colors: ['#fff6c0', '#ffffff', '#ffd24a'], speed: 1.6, life: 1, gravity: -1.2, size: .14, spread: .5 });
    }
  }
  // ------------------------------------------------------------ events
  onKill(e) {
    const g = this.g;
    for (const q of Q) {
      const s = this.step(q); if (!s) continue;
      if (s.k === 'kill') {
        if (s.type ? !s.type.includes(e.type) : e.animal) continue; // "any monster" never counts a sheep
        if (s.night && !g.world.sky.isNight) continue;
        const c = centreOf(s);
        if (c && s.r && Math.hypot(e.pos.x - c.x, e.pos.z - c.z) > s.r + 40) continue;
        const st = this.act[q.id]; st.n++;
        if (st.n >= s.n) this.advance(q); else g.autosave?.();
      } else if (s.k === 'collect' && e.questHunt === q.id && Math.random() < .45) {
        g.dropLoot?.(s.item, 1, e.pos.x + .6, e.pos.z + .4); // the hunted ones carry what the quest asks for more often
      }
    }
  }
  onItem(id) {
    const p = this.g.player?.pos;
    for (const q of Q) {
      const s = this.step(q);
      if (s?.k === 'find' && s.item === id && p) {
        const sp = this.placed.get(q.id + ':' + this.act[q.id].s)?.spot;
        if (!sp || Math.hypot(p.x - sp.x, p.z - sp.z) < 40) { if (s.msg) this.g.S?.toast?.(s.msg, 3000); this.advance(q); continue; }
      }
      this.checkCollect(q);
    }
  }
  onDiscover() { this.refreshMarks(); }
  checkCollect(q) {
    const s = this.step(q);
    if (s?.k === 'collect' && this.g.hero.count(s.item) >= s.n) this.advance(q);
  }
  update(dt) {
    const g = this.g, p = g.player?.pos;
    if (!p) return;
    this.markAcc += dt;
    if (this.markAcc > 1.5) { this.markAcc = 0; this.refreshMarks(); for (const npc of g.villagers?.values?.() || []) if (!npc.questHooked) this.hookNpc(npc); }
    this.acc += dt; if (this.acc < .25) return;
    const step = this.acc; this.acc = 0;
    // quest hunters wander off when V leaves
    this.hunters = this.hunters.filter((e) => {
      if (e.dead) return false;
      if (g.world.realm || Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > 140) { e.dispose(); g.enemies = g.enemies.filter((x) => x !== e); return false; }
      return true;
    });
    if (g.world.realm || g.cutscene || g.storyFight) return;
    // lost things to pick up, places to reach
    for (const id of Object.keys(this.act)) {
      const q = BY[id], s = this.step(q); if (!s) continue;
      if (s.k === 'find') this.tickFind(q, s, p, step);
      else if (s.k === 'visit') {
        const c = this.placed.get(id + ':' + this.act[id].s)?.spot || this.visitAt(q, s);
        const r = s.r || (s.at && P(s.at) && s.r1 == null ? (P(s.at).r || 40) * .8 : 12);
        if (c && Math.hypot(p.x - c.x, p.z - c.z) < r) {
          if (s.msg) g.S.toast(s.msg, 4200);
          g.fx?.spawn?.(new THREE.Vector3(c.x, g.world.ground(c.x, c.z) + 1, c.z), 18, { colors: ['#fff2b0', '#ffffff'], speed: 2.5, life: 1.1, gravity: -1.5, size: .18, spread: .8 });
          this.advance(q);
        }
      }
    }
    this.huntT -= step; if (this.huntT > 0) return;
    this.huntT = 5 + Math.random() * 3;
    // a hunting quest keeps a few of its quarry around while V is in its grounds
    for (const id of Object.keys(this.act)) {
      const q = BY[id], s = this.step(q); if (!s) continue;
      const types = s.hunt || (s.k === 'kill' ? s.type : null);
      const c = centreOf(s);
      if (!types || !c || !s.r) continue;
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (d > s.r || (s.night && !g.world.sky.isNight)) continue;
      if (this.hunters.filter((e) => e.questHunt === q.id).length >= 3) continue;
      const near = g.enemies.filter((e) => !e.dead && types.includes(e.type) && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 45).length;
      if (near >= 3) continue;
      for (let k = 0; k < 12; k++) {
        const a = Math.random() * TAU, r = 24 + Math.random() * 10, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
        if (types[0] === 'crab' ? !landAt(x, z) : !dry(x, z)) continue;
        if (inSettlement(x, z)) continue;
        const type = types[Math.floor(Math.random() * types.length)];
        const e = g.spawnEnemy?.(type, x, z, { spawnFx: true });
        if (e) { e.questHunt = q.id; this.hunters.push(e); }
        break;
      }
    }
  }
  // ------------------------------------------------------------ where to go
  targetOf(q) {
    const g = this.g, s = this.step(q);
    if (!s) return null;
    const pl = (id) => (P(id) ? { x: P(id).x, z: P(id).z } : null);
    if (s.k === 'kill' || s.k === 'collect') {
      const c = centreOf(s); if (!c) return null;
      const p = g.player?.pos;
      if (p && s.r && Math.hypot(p.x - c.x, p.z - c.z) < s.r * .8) return { x: c.x, z: c.z, inside: true };
      return c;
    }
    if (s.k === 'chest' || s.k === 'use' || s.k === 'find') return this.spotFor(q, s);
    if (s.k === 'visit') return this.visitAt(q, s);
    if (s.k === 'talk') { const n = this.npcFor(s.who); return n ? n.pos : pl(s.who.place); }
    if (s.k === 'return') { const n = this.npcFor(q.giver); return n ? n.pos : pl(q.giver.place); }
    if (s.k === 'ext') return this.ext[q.id]?.(s) || null;
    return null;
  }
  // where the one who sent V is waiting: the live villager if he is loaded, otherwise his town
  giverAt(q) { const n = this.npcFor(q.giver); return n ? n.pos : P(q.giver.place) ? { x: P(q.giver.place).x, z: P(q.giver.place).z } : null; }
  markTarget() {
    if (!this.tracked || !this.act[this.tracked]) return null;
    const q = BY[this.tracked];
    const tg = this.guide === 'giver' ? this.giverAt(q) : this.targetOf(q);
    return tg && !tg.inside ? tg : null;
  }
  stepText(q) {
    const s = this.step(q); if (!s) return null;
    if (s.k === 'return') {
      const st = this.act[q.id], pl = P(q.giver.place);
      return TXQ.back(st.giver || L('נותן המשימה', 'the quest giver'), pl?.name || L('', ''));
    }
    return s.text;
  }
  progressOf(q) {
    const s = this.step(q), st = this.act[q.id]; if (!s || !st) return null;
    if (s.k === 'kill') return `${st.n}/${s.n}`;
    if (s.k === 'collect') return `${Math.min(s.n, this.g.hero.count(s.item))}/${s.n}`;
    return null;
  }
  rewardView(q) {
    const R = q.reward, items = [];
    for (const [id, n] of R.items || []) {
      const d = WEAPONS[id] || GEAR[id] || ITEMS[id]; if (!d) continue;
      items.push({ id, name: d.name, rarity: d.rarity || 'common', count: n });
    }
    for (const s of q.steps) if (s.k === 'chest') for (const [id, n] of s.items) {
      const d = WEAPONS[id] || GEAR[id]; if (d) items.push({ id, name: d.name, rarity: d.rarity || 'common', count: n });
    }
    return { exp: R.exp, items, text: R.skill && SKILLS[R.skill] ? TXQ.skill(SKILLS[R.skill]) : null };
  }
  trackerRows() {
    const ids = Object.keys(this.act).sort((a, b) => (b === this.tracked) - (a === this.tracked));
    return ids.map((id) => {
      const q = BY[id], s = this.step(q), on = id === this.tracked && this.tracking;
      return {
        id, title: q.title, text: this.stepText(q), progress: this.progressOf(q), tracked: on, night: !!s?.night,
        giver: this.act[id].giver || L('נותן המשימה', 'the quest giver'), giverPlace: P(q.giver.place)?.name || null,
        toGiver: on && this.guide === 'giver', ready: s?.k === 'return',
      };
    });
  }
  list() {
    const out = [];
    const sg = this.g.story?.target?.();
    if (sg) out.push({ id: 'story', main: true, title: TXQ.story, text: sg.name, tracked: !this.tracking });
    for (const id of Object.keys(this.act)) {
      const q = BY[id], st = this.act[id];
      out.push({
        id, title: q.title, giver: st.giver, text: q.offer, tracked: this.tracking && this.tracked === id, done: false,
        steps: q.steps.map((s, i) => ({ text: i === st.s ? this.stepText(q) : s.k === 'return' ? TXQ.back(st.giver || L('', ''), P(q.giver.place)?.name || L('', '')) : s.text, done: i < st.s })).filter((s, i) => i <= st.s),
        progress: this.progressOf(q), reward: this.rewardView(q),
      });
    }
    for (const id of this.done) { const q = BY[id]; if (q) out.push({ id, title: q.title, text: q.offer, done: true, reward: this.rewardView(q) }); }
    return out;
  }
  mapMarkers() {
    const g = this.g, out = [], seen = new Set();
    for (const id of Object.keys(this.act)) {
      const q = BY[id], tg = this.targetOf(q); if (!tg) continue;
      out.push({ id: 'q_' + id, x: tg.x, z: tg.z, name: t(q.title), sub: t(this.stepText(q) || ''), known: true, tracked: id === this.tracked });
    }
    // a quest on offer: the mark stands on the giver herself once she is about; from far away it marks her town.
    // Close by with no giver in sight there is nothing to point at, so no mark (it used to float beside the square).
    const me = g.player?.pos;
    for (const q of Q) {
      if (!this.available(q)) continue;
      const pl = P(q.giver.place); if (!pl || !g.discovered?.has(q.giver.place)) continue;
      const n = this.npcFor(q.giver), far = !me || Math.hypot(me.x - pl.x, me.z - pl.z) > 300;
      const at = n && !n.hidden && n.pos ? n.pos : far ? pl : null, key = n && !n.hidden ? n.key || q.giver.place + ':' + q.id : q.giver.place;
      if (!at || seen.has(key) || (!n && seen.has(q.giver.place))) continue;
      seen.add(key); seen.add(q.giver.place);
      out.push({ id: 'qa_' + key, x: at.x, z: at.z, name: t(TXQ.where(q)), sub: t(pl.name), known: true });
    }
    // an `ext` quest on offer: where its module says (giants.js: the giants themselves, until she has met them)
    for (const q of Q) {
      if (!q.ext || this.act[q.id] || this.done.has(q.id) || !this.storyOpen()) continue;
      const o = this.extOffer?.[q.id]?.(); if (o) out.push({ id: 'qa_' + q.id, x: o.x, z: o.z, name: t(TXQ.where(q)), sub: t(o.sub), known: true });
    }
    return out;
  }
  state() {
    const act = {};
    for (const [id, st] of Object.entries(this.act)) act[id] = { s: st.s, n: st.n, giver: st.giver };
    return { act, done: [...this.done], tracked: this.tracked, tracking: this.tracking, guide: this.guide, spots: this.spots };
  }
}
export const QUESTS = Q;
