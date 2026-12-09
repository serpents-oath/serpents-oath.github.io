// Side quests: townsfolk hand them out, the tracker and the map follow them, and they pay in weapons, gear, skills,
// potions and experience.
// Roy 05.12 (campaign only): the story's own side quests (js/sidequests.js) join this table at run time (addQuests) and use
// q.noExp, q.flag / q.vary (a chapter's choice), q.face (a story person speaks as the giver), s.fixed (a spot set by hand) and
// g.questReward (keepsakes, titles, named pieces), all read here; nothing of it exists online.
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import * as PR from './props.js';
import { L } from './text.js';
import { t, NAMES } from './i18n.js';
import { actionKey } from './keys.js';
import { WEAPONS, GEAR, ITEMS, SKILLS } from './rpg.js';
import { rollWeapon, withGrade } from './weapons.js';
import { NAMED_K } from './campweapons.js'; // Roy 10.12 (campaign): the named errand weapons, paid as drachmas now
import { questGrade, questItem, itemRoll } from './drops.js';
import { isOnline } from './mode.js';
import { reqWord } from './reqword.js'; // Roy 05.12 (campaign only): a quest's level reads as the chapter that opens it
import { questExp } from './pacing.js';
import { onlineQuestLevels, takeLevel } from './online/questlevels.js';
import { ANCHORS as ONLINE_ANCHORS } from './online/levels.js';
import { GoalMark, HeadMarks, markBoost, markers } from './marks.js';
import { tutSellers, tutSpot } from './maps.js';
// Roy r36 #4 ("pigs spawn infinitely"): online every monster is its region's own species (online/bestiary.js: the Olive-Grove
// Boar of the fields of Elaia is a 'boar' body, ETYPES[...].obBody), so a quest that asks for boars counts them, and its hunt (update)
// sees them as the quarry already there. Before, only the campaign's 'boar' counted: the land's boars she fought did nothing for
// the quest, and its hunt kept bringing more boars out beside her. The campaign has no obBody: the type alone, as before.
export const MARK_LVL = 20; // (Roy 3.11: the monsters a kill or hunt quest asks for wear a mark up to this quest level; Quests.markGoals)
export const isKind = (types, e) => !!e && (types.includes(e.type) || (!!e.T?.obBody && types.includes(e.T.obBody)));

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
// round 22 (Roy): every quest has a level by where it sends V and what it asks: below it the offer shows
// "recommended level N" and can't be taken. The texts are shorter (over 20% fewer characters) and gentler.
const Q = [
  // ================================================================ the original twenty
  {
    id: 'q_boars', giver: { place: 'elaia', role: 'shepherd' }, lvl: 1,
    title: L('חזירי בר במטע הזיתים', 'Boars in the Olive Grove'),
    offer: L('חזירי בר עוקרים שתילים במטע ורודפים אחרי העיזים. תגרשי חמישה? השאר יבינו לבד.',
      'Wild boars are uprooting saplings in the grove and chasing the goats. Drive off five? The rest will get the message.'),
    remind: L('עדיין שומעים אותם בלילות. עוד קצת.', 'I still hear them at night. A few more.'),
    done: L('שקט במטע, סוף סוף. קחי את האלה הזאת, מעץ זית בן מאה.', "The grove is quiet at last. Take this club, carved from a hundred-year-old olive."),
    steps: [{ k: 'kill', type: ['boar'], n: 5, at: 'elaia', r: 650, text: L('גרשי חזירי בר ליד אליאה', 'Drive off wild boars near Elaia') }],
    reward: { items: [['olive_club', 1], ['sa_shepherd_chlamys', 1], ['potion_hp', 2]] }, // (v31b: the shepherd's own cloak too, the first cape: catalog.js CAPES)
  },
  {
    id: 'q_letter', giver: { place: 'elaia', role: 'elder' }, lvl: 2, after: ['q_boars'],
    title: L('מכתב לאתונה', 'A Letter for Athens'), gives: [['sealed_letter', 1]],
    offer: L('יש לי מכתב חתום לסוחר בשוק של אתונה. הוא מחכה לו כבר שבוע. הדרך מערבה.',
      "I have a sealed letter for a merchant in the Athens market. He's been waiting a week. The road runs west."),
    remind: L('אתונה במערב. פשוט הולכים בדרך.', 'Athens is west. Just follow the road.'),
    done: L('הגיע? מצוין. קחי כובע עור, השמש בדרכים חזקה.', "Delivered? Wonderful. Take this leather cap, the sun on the road is strong."),
    steps: [{ k: 'talk', who: { place: 'athenai', role: 'merchant' }, take: [['sealed_letter', 1]],
      line: L('סוף סוף! תגידי לזקן שהמשלוח יוצא מחר. תודה.', 'At last! Tell the elder the shipment leaves tomorrow. Thank you.'),
      text: L('מסרי את המכתב לסוחר באתונה', 'Deliver the letter to the merchant in Athens') }],
    reward: { items: [['leather_cap', 1]] },
  },
  {
    id: 'q_smith', giver: { place: 'athenai', role: 'smith' }, lvl: 3,
    title: L('עורות לנפחייה', 'Pelts for the Forge'),
    offer: L('המפוח שלי נקרע. תביאי שלושה עורות זאב מהגבעות, ואחשל לך להב טוב.',
      "My bellows tore. Bring me three wolf pelts from the hills and I'll forge you a good blade."),
    remind: L('שלושה עורות. הזאבים בגבעות סביב העיר.', 'Three pelts. The wolves roam the hills around the city.'),
    done: L('עור מעולה. הנה הקופיס שלך, ארד קורינתי מושחז.', "Fine leather. Here's your kopis, sharpened Corinthian bronze."),
    steps: [{ k: 'collect', item: 'wolf_pelt', n: 3, hunt: ['wolf'], at: 'athenai', r: 750, text: L('אספי עורות זאב בגבעות סביב אתונה', 'Collect wolf pelts in the hills around Athens') }],
    reward: { items: [['bronze_kopis', 1]] },
  },
  {
    id: 'q_nets', giver: { place: 'piraeus', role: 'fisher' }, lvl: 3,
    title: L('סרטנים ברשתות', 'Crabs in the Nets'),
    offer: L('סרטני ענק עולים בלילה וגוזרים לנו את הרשתות על החוף. תעזרי לנקות את החוף?',
      'Giant crabs come up at night and cut our nets on the beach. Will you help clear the shore?'),
    remind: L('הם עוד על החול. תיזהרי מהצבתות.', "They're still on the sand. Mind the claws."),
    done: L('החוף נקי! קחי את הפגיונות של אבא שלי. הוא אמר ששתי ידיים מהירות עדיפות על מגן.', "The beach is clear! Take my father's daggers. He said two quick hands beat a shield."),
    steps: [{ k: 'kill', type: ['crab'], n: 6, at: 'piraeus', r: 450, text: L('הביסי סרטני ענק על החוף של פיראוס', 'Defeat giant crabs on the Piraeus shore') }],
    reward: { items: [['harbor_daggers', 1]] },
  },
  {
    id: 'q_amphora', giver: { place: 'piraeus', role: 'elder' }, lvl: 6,
    title: L('האמפורה האבודה', 'The Lost Amphora'),
    offer: L('הגלים זרקו לחוף תיבה עם האמפורה הקדושה של הנמל, ונחש ים שומר עליה. תחזירי אותה?',
      "The waves washed up a chest with the harbour's sacred amphora, and a sea serpent guards it. Will you bring it home?"),
    remind: L('התיבה על החוף, קרוב לכאן.', "The chest is on the beach, close by."),
    done: L('האמפורה חזרה! קחי את קמע הים, הדייגים אומרים שהוא שומר.', 'The amphora is home! Take the sea amulet. The fishers say it protects.'),
    steps: [{ k: 'chest', at: 'piraeus', r0: 110, r1: 380, coast: true, guards: [{ type: 'crab', n: 3 }, { type: 'serpent', n: 1, elite: true }], items: [['lost_amphora', 1]],
      text: L('מצאי את התיבה על החוף והביסי את השומרים', 'Find the chest on the shore and beat its guardians') }],
    take: [['lost_amphora', 1]],
    reward: { items: [['sea_amulet', 1]] },
  },
  {
    id: 'q_hermes', giver: { place: 'korinthos', role: 'priest' }, lvl: 3, noReturn: true, gives: [['olive_branch', 1]],
    title: L('מנחה בפרשת הדרכים', 'An Offering at the Crossroads'),
    offer: L('הרמס שומר על הדרכים. בפרשת הדרכים לאתונה יש לו מזבח. הניחי שם ענף זית, והוא ילמד את רגלייך לטוס.',
      "Hermes watches over the roads. He has a shrine at the crossroads toward Athens. Leave this olive branch there and he'll teach your feet to fly."),
    remind: L('המזבח בפרשת הדרכים, בדרך לאתונה.', "The shrine is at the crossroads on the Athens road."),
    steps: [{ k: 'use', uv: [-.04, .02], r0: 9, r1: 22, shrine: true, take: [['olive_branch', 1]],
      label: L('הניחי מנחה', 'Leave an offering'), msg: L('רוח קלה עוברת על הקרסוליים. הרמס מרוצה.', 'A light breeze brushes your ankles. Hermes is pleased.'),
      text: L('הניחי את ענף הזית במזבח של הרמס בפרשת הדרכים בדרך לאתונה', "Leave the olive branch at Hermes' shrine, at the crossroads on the Athens road") }],
    reward: { skill: 'dash' },
  },
  {
    id: 'q_corhelm', giver: { place: 'korinthos', role: 'smith' }, lvl: 6,
    title: L('נוצות לקסדה', 'Feathers for a Crest'),
    offer: L('לקסדה הקורינתית שלי חסרה ציצה. נוצות הרפיה הן הטובות ביותר. תביאי שלוש?',
      'My Corinthian helm still needs a crest. Harpy feathers are the best. Bring me three?'),
    remind: L('שלוש נוצות. ההרפיות מקננות על הגבעות הסלעיות.', 'Three feathers. The harpies nest on the rocky hills.'),
    done: L('תראי איך היא מבריקה. היא שלך.', "Look at that shine. It's yours."),
    steps: [{ k: 'collect', item: 'harpy_feather', n: 3, hunt: ['harpy'], at: 'korinthos', r: 850, text: L('אספי נוצות הרפיה סביב קורינתוס', 'Collect harpy feathers around Corinth') }],
    reward: { items: [['corinthian_helm', 1], ['sa_hoplite_cloak', 1, 1]] }, // (v31b: a hoplite's crimson cloak to go with the helm, Epic at least: [id, n, grade])
  },
  {
    id: 'q_moly', giver: { place: 'thebai', role: 'priest' }, lvl: 7,
    title: L('עשב המולי', 'The Moly Herb'),
    offer: L('גנבים החביאו את שתילי המולי בתיבה מחוץ לעיר, ומתים מהלכים שומרים עליה. תחזירי אותם, ואלמד אותך את תפילת הריפוי.',
      "Thieves hid our moly plants in a chest outside the city, and the walking dead guard it. Bring them back and I'll teach you the healing prayer."),
    remind: L('התיבה מחוץ לעיר.', "The chest is outside the city."),
    done: L('העשב שרד. עכשיו הקשיבי: כשמתפללים לאסקלפיוס, הנשימה הופכת לאור.', 'The herb survived. Now listen: when you pray to Asclepius, breath turns into light.'),
    steps: [{ k: 'chest', at: 'thebai', r0: 200, r1: 430, guards: [{ type: 'skeleton', n: 2 }, { type: 'serpent', n: 2 }], items: [['moly_herb', 1]],
      text: L('מצאי את התיבה עם המולי מחוץ לתבאי', 'Find the chest with the moly outside Thebes') }],
    take: [['moly_herb', 1]],
    reward: { skill: 'heal' },
  },
  {
    id: 'q_amazons', giver: { place: 'argos', role: 'elder' }, lvl: 8,
    title: L('האתגר של האמזונות', "The Amazons' Challenge"),
    offer: L('שליחה של האמזונות מחפשת לוחמת ראויה, וסאטירים הורסים לנו את הכרמים. הביסי שמונה, והיא תשאיר לך מתנה.',
      'An Amazon envoy is looking for a worthy warrior, and satyrs are wrecking our vineyards. Beat eight and she will leave you a gift.'),
    remind: L('הסאטירים בכרמים מסביב. השליחה צופה.', "The satyrs are in the vineyards around town. The envoy is watching."),
    done: L('השליחה השאירה לך את צמד הגרזנים שלה.', 'The envoy left you her twin axes.'),
    steps: [{ k: 'kill', type: ['satyr'], n: 8, at: 'argos', r: 750, text: L('הביסי סאטירים סביב ארגוס', 'Defeat satyrs around Argos') }],
    reward: { items: [['amazon_sagaris', 1]] },
  },
  {
    id: 'q_amazons2', giver: { place: 'argos', role: 'elder' }, lvl: 11, after: ['q_amazons'],
    title: L('ריקוד הלילה', 'The Night Dance'),
    offer: L('השליחה חזרה. אמזונות נלחמות בלילה, כשהמפלצות בשיא כוחן. הביסי שתים עשרה אחרי השקיעה, והיא תלמד אותך את ריקוד הלהבים.',
      "The envoy is back. Amazons fight at night, when monsters are strongest. Beat twelve after sundown and she'll teach you the blade dance."),
    remind: L('רק מה שנופל בלילה נחשב.', 'Only night victories count.'),
    done: L('ככה רוקדות אמזונות. שני להבים, בלי הפסקה.', "That's how Amazons dance. Two blades, never still."),
    steps: [{ k: 'kill', type: null, n: 12, night: true, text: L('הביסי מפלצות בלילה, בכל מקום', 'Defeat monsters at night, anywhere') }],
    reward: { skill: 'flurry' },
  },
  {
    id: 'q_labrys', giver: { place: 'kirrha', role: 'fisher' }, lvl: 12, noReturn: true,
    title: L('המקדש שעל החוף', 'The Shore Temple'),
    offer: L('הגאות כיסתה מקדש ישן מימי מלכי כרתים, ויצורי ים גרים בו. יש שם תיבה עם גרזן כפול. פתחי אותה, והוא שלך.',
      "The tide swallowed an old shrine from the Cretan kings' days, and sea creatures live there now. Inside is a chest with a double axe. Open it and it's yours."),
    remind: L('המקדש על החוף, לא רחוק מקירה.', "The shrine is on the shore, not far from Kirrha."),
    steps: [{ k: 'chest', at: 'kirrha', r0: 110, r1: 400, coast: true, rarity: 'rare', guards: [{ type: 'crab', n: 3 }, { type: 'serpent', n: 1, elite: true }], items: [['minoan_labrys', 1]],
      text: L('פתחי את התיבה במקדש שעל החוף ליד קירה', 'Open the chest at the shore shrine near Kirrha') }],
    reward: {},
  },
  {
    id: 'q_sun', giver: { place: 'delphoi', role: 'priest' }, lvl: 12, gives: [['sacred_lamp', 1]],
    title: L('המנורה של אפולו', "Apollo's Lamp"),
    offer: L('כל שנה מדליקים את המנורה הקדושה ליד טבור העולם. השנה הדרכים מסוכנות. תדליקי אותה שם ותחזרי?',
      'Every year we light the sacred lamp by the Navel of the World. This year the roads are dangerous. Will you light it there and come back?'),
    remind: L('טבור העולם ממש מעל העיר. מדליקים ליד האבן.', "The Navel of the World is just above town. Light it by the stone."),
    done: L('אפולו רואה את האור. קחי את קמע השמש.', 'Apollo sees the light. Take the sun amulet.'),
    steps: [{ k: 'use', at: 'omphalos', r0: 7, r1: 16, take: [['sacred_lamp', 1]], label: L('הדליקי את המנורה', 'Light the lamp'),
      msg: L('הלהבה נדלקת לבד, לבנה וחמימה.', 'The flame lights by itself, white and warm.'),
      text: L('הדליקי את המנורה ליד טבור העולם', 'Light the lamp at the Navel of the World') }],
    reward: { items: [['sun_amulet', 1]] },
  },
  {
    id: 'q_library', giver: { place: 'delphoi', role: 'elder' }, lvl: 15, noReturn: true,
    title: L('הספרייה הנשכחת', 'The Forgotten Library'),
    offer: L('מתחת למקדש אפולו יש ספרייה שאיש לא נכנס אליה מאה שנה. חיילי אבן שומרים על תיבה עם קמע הינשוף של אתנה. עברי אותם, והוא שלך.',
      "Under Apollo's temple lies a library no one has entered in a century. Stone soldiers guard a chest with Athena's owl amulet. Get past them and it's yours."),
    remind: L('הספרייה מתחת למקדש אפולו, מערבית לכאן.', "The library is under Apollo's temple, west of here."),
    steps: [{ k: 'chest', at: 'library', near: true, r0: 12, r1: 34, rarity: 'rare', guards: [{ type: 'stoneSoldier', n: 2 }, { type: 'skeleton', n: 2 }], items: [['owl_amulet', 1]],
      text: L('פתחי את התיבה ליד הספרייה הנשכחת', 'Open the chest by the Forgotten Library') }],
    reward: {},
  },
  {
    id: 'q_cyclops', giver: { place: 'naxos', role: 'elder' }, lvl: 10, noReturn: true,
    title: L('הקיקלופ של האי', 'The Island Cyclops'),
    offer: L('קיקלופ ירד מההרים ולקח לנו את העדרים. הוא ישן ליד תיבה מלאה שלל. הביסי אותו, ומה שבתיבה שלך.',
      'A cyclops came down from the hills and took our flocks. He sleeps beside a chest full of loot. Beat him and the chest is yours.'),
    remind: L('הוא בגבעות של האי. בואי עם נשק טוב.', "He's in the island's hills. Bring a good weapon."),
    steps: [{ k: 'chest', at: 'naxos', r0: 150, r1: 420, rarity: 'rare', guards: [{ type: 'cyclops', n: 1, elite: true }], items: [['cyclops_maul', 1]],
      text: L('הביסי את הקיקלופ ופתחי את התיבה בנקסוס', 'Beat the cyclops and open his chest on Naxos') }],
    reward: {},
  },
  {
    id: 'q_hermes2', giver: { place: 'korinthos', role: 'priest' }, lvl: 11, after: ['q_hermes'], gives: [['sealed_letter', 1]],
    title: L('השליחות של הרמס', "Hermes' Errand"),
    offer: L('הרמס אהב את המנחה, ועכשיו הוא צריך שליחה: מגילה חתומה לזקן של ספרטה, דרומה דרך ארגוס.',
      'Hermes liked your offering, and now he needs a courier: a sealed scroll for the elder of Sparta, south through Argos.'),
    remind: L('ספרטה בדרום, אחרי ארגוס.', "Sparta is south, past Argos."),
    done: L('התשובה הגיעה בזמן. הרמס השאיר לך את הלהבים שלו, קלים ככנפיים.', 'The answer came in time. Hermes left you his blades, light as wings.'),
    steps: [{ k: 'talk', who: { place: 'sparta', role: 'elder' }, take: [['sealed_letter', 1]],
      line: L('מהרמס? תגידי לכוהן שהתשובה היא כן.', 'From Hermes? Tell the priest the answer is yes.'),
      text: L('מסרי את המגילה לזקן בספרטה', 'Deliver the scroll to the elder in Sparta') }],
    reward: { items: [['hermes_blades', 1]] },
  },
  {
    id: 'q_sparta', giver: { place: 'sparta', role: 'elder' }, lvl: 12,
    title: L('המבחן של ספרטה', 'The Trial of Sparta'),
    offer: L('בספרטה רק מי שעברה את המבחן חובשת את הקסדה. צאי להרים והביסי שתים עשרה מפלצות.',
      'In Sparta, only those who pass the trial wear the helm. Go into the hills and beat twelve monsters.'),
    remind: L('המבחן עוד לא נגמר.', "The trial isn't over yet."),
    done: L('עשית את זה יפה. הקסדה שלך.', 'Well done. The helm is yours.'),
    steps: [{ k: 'kill', type: null, hunt: ['wolf', 'harpy', 'scorpion'], n: 12, at: 'sparta', r: 900, text: L('הביסי מפלצות סביב ספרטה', 'Defeat monsters around Sparta') }],
    reward: { items: [['spartan_helm', 1]] },
  },
  {
    id: 'q_quake', giver: { place: 'dion', role: 'smith' }, lvl: 17,
    title: L('ניבים לפטיש', 'Tusks for the Hammer'),
    offer: L('מניבי חזיר יוצאות יתדות שמפצחות סלע. תביאי שלושה, ואלמד אותך להכות באדמה עד שההר ירעד.',
      "Boar tusks make wedges that split rock. Bring me three and I'll teach you to strike the ground until the mountain shakes."),
    remind: L('שלושה ניבים. החזירים ביערות מסביב.', 'Three tusks. The boars are in the woods nearby.'),
    done: L('עכשיו נשק כבד בשתי ידיים, והכי חזק שאפשר לתוך האדמה. ככה!', 'Now a heavy two-hander, as hard as you can into the ground. Like that!'),
    steps: [{ k: 'collect', item: 'boar_tusk', n: 3, hunt: ['boar'], at: 'dion', r: 850, text: L('אספי ניבי חזיר סביב דיון', 'Collect boar tusks around Dion') }],
    reward: { skill: 'quake' },
  },
  {
    id: 'q_forge', giver: { place: 'hephaistia', role: 'smith' }, lvl: 16,
    title: L('האש של הפייסטוס', "Hephaestus' Fire"),
    offer: L('עקרבים ושלדים זוחלים מהסדקים של הר הגעש ומפחידים את הנפחים. גרשי אותם, ואלמד אותך לזרוק את האש של האל.',
      "Scorpions and skeletons crawl out of the volcano's cracks and frighten the smiths. Drive them off and I'll teach you to throw the god's fire."),
    remind: L('הם יוצאים מהסדקים בהר. עוד כמה.', 'They crawl out of the cracks in the mountain. A few more.'),
    done: L('מחזיקים את האש בכף היד. יופי. עכשיו לזרוק!', 'Hold the fire in your palm. Good. Now throw!'),
    steps: [{ k: 'kill', type: ['scorpion', 'skeleton'], n: 10, at: 'hephaistia', r: 900, text: L('הביסי עקרבים ושלדים על האי', 'Defeat scorpions and skeletons on the island') }],
    reward: { skill: 'fireball' },
  },
  {
    id: 'q_seer', giver: { place: 'thebai', role: 'elder' }, lvl: 16,
    title: L('הנביא העיוור', 'The Blind Seer'),
    offer: L('טירסיאס הנביא לא יוצא מהבית מאז שצללים מסתובבים בלילות. רק מי שתגרש אותם תשמע את הנבואה שלו.',
      "Tiresias the seer hasn't left his house since shades began haunting the nights. Only the one who drives them off will hear his prophecy."),
    remind: L('הצללים יוצאים רק בלילה.', 'The shades only come out at night.'),
    done: L('טירסיאס שלח: "את מה שאת לא רואה, אני אראה לך." ועכשיו גם את רואה.', 'Tiresias sends word: "What you cannot see, I will show you." Now you can.'),
    steps: [{ k: 'kill', type: ['shade'], n: 10, at: 'thebai', r: 900, night: true, text: L('הביסי צללים בלילה סביב תבאי', 'Defeat shades at night around Thebes') }],
    reward: { skill: 'prophecy' },
  },
  {
    id: 'q_owl', giver: { place: 'athenai', role: 'priest' }, lvl: 15,
    title: L('הינשוף של האקרופוליס', 'The Owl of the Acropolis'),
    offer: L('פסלי חיילים התעוררו וצועדים סביב העיר. שברי שישה, והכוהנות יתנו לך את קסדת הינשוף.',
      'Soldier statues have woken and march around the city. Break six and the priestesses will give you the owl helm.'),
    remind: L('חיילי האבן צועדים בשדות מסביב לעיר.', 'The stone soldiers march in the fields around the city.'),
    done: L('אתנה ראתה. הינשוף שלה ישמור עלייך.', 'Athena saw. Her owl will watch over you.'),
    steps: [{ k: 'kill', type: ['stoneSoldier'], n: 6, at: 'athenai', r: 900, text: L('שברי חיילי אבן סביב אתונה', 'Shatter stone soldiers around Athens') }],
    reward: { items: [['owl_helm', 1], ['sa_saffron_himation', 1]] }, // (capes2: the priestesses' own saffron, catalog.js CAPES)
  },

  // ================================================================ the wider world: lost things, errands, hunts, chains
  // ---- Attica and the isthmus
  {
    id: 'q_net', giver: { place: 'elaia', role: 'fisher' }, lvl: 1,
    title: L('הרשת שנסחפה', 'Net Loss'),
    offer: L('הגאות סחבה לי את הרשת בלילה. היא בטח זרוקה איפשהו על החוף. תמצאי אותה?',
      'The tide took my net last night. It must be lying somewhere on the beach. Will you find it?'),
    remind: L('חפשי על החוף, היא לא הגיעה רחוק.', "Check the beach, it can't have gone far."),
    done: L('הנה היא! קחי את הסנדלים האלה, ושיקויים על חשבוני.', 'There it is! Take these sandals, and some potions on me.'),
    steps: [{ k: 'find', item: 'fishing_net', at: 'elaia', r0: 110, r1: 320, coast: true, text: L('מצאי את הרשת על החוף ליד אליאה', 'Find the net on the beach near Elaia') }],
    reward: { items: [['krepides', 1], ['potion_hp', 2]] },
  },
  {
    id: 'q_lyre', giver: { place: 'athenai', role: 'elder' }, lvl: 3,
    title: L('המיתר האבוד', 'The Lost String'),
    offer: L('נגן מפיראוס איבד מיתר של לירה בגבעות כאן, ומאז הוא מנגן רק שירים עצובים. תמצאי את המיתר ותביאי לו?',
      'A musician from Piraeus lost a lyre string in the hills here, and since then he only plays sad songs. Find it and bring it to him?'),
    remind: L('המיתר בגבעות סביב העיר, והנגן בפיראוס.', "The string is in the hills around the city, and the musician is in Piraeus."),
    done: L('שמעתי שהוא שוב מנגן שירים שמחים. תודה!', 'I hear he plays happy songs again. Thank you!'),
    steps: [
      { k: 'find', item: 'lyre_string', at: 'athenai', r0: 170, r1: 420, text: L('חפשי את מיתר הלירה בגבעות סביב אתונה', 'Search the hills around Athens for the lyre string') },
      { k: 'talk', who: { place: 'piraeus', role: 'villager' }, take: [['lyre_string', 1]],
        line: L('המיתר שלי! רק רגע, צריך לכוון.', 'My string! Just a moment, it needs tuning.'),
        text: L('החזירי את המיתר לנגן בפיראוס', 'Bring the string back to the musician in Piraeus') },
    ],
    reward: { items: [['potion_hp', 1], ['potion_mp', 1]] },
  },
  {
    id: 'q_garum', giver: { place: 'athenai', role: 'merchant' }, lvl: 3, after: ['q_letter'],
    title: L('רוטב דגים בדחיפות', 'Fish Sauce in a Hurry'),
    offer: L('יש לי ארוחה גדולה הערב ונגמר לי הגרום. הדייגים בפיראוס מכינים את הטוב ביותר. תביאי צנצנת?',
      "Big dinner tonight and I'm out of garum. The fishers in Piraeus make the best. Bring me a jar?"),
    remind: L('צנצנת גרום מהדייג בפיראוס.', 'One jar of garum from the Piraeus fisher.'),
    done: L('הצלת את הערב! קחי משהו קטן, מגיע לך.', 'You saved the dinner! Take a little something, you earned it.'),
    steps: [
      { k: 'talk', who: { place: 'piraeus', role: 'fisher' }, give: [['garum_jar', 1]],
        line: L('גרום לאתונה? בבקשה. כדאי להחזיק אותו רחוק מהאף.', 'Garum for Athens? Here you are. Best hold it away from your nose.'),
        text: L('קחי צנצנת גרום מהדייג בפיראוס', 'Pick up a jar of garum from the Piraeus fisher') },
      { k: 'return', take: [['garum_jar', 1]] },
    ],
    noReturn: true,
    reward: { items: [['pilos_helm', 1], ['potion_hp', 2], ['potion_mp', 1]] },
  },
  {
    id: 'q_rose', giver: { place: 'korinthos', role: 'merchant' }, lvl: 6, gives: [['sealed_letter', 1]],
    title: L('ריח של ורדים', 'The Scent of Roses'),
    offer: L('הבושם הטוב ביותר מגיע מאפידאורוס. תמסרי את ההזמנה לסוחר שם ותחזירי לי בקבוק שמן ורדים?',
      'The best perfume comes from Epidauros. Take this order to the merchant there and bring me back a bottle of rose oil?'),
    remind: L('אפידאורוס בדרום־מזרח, דרך ארגוס.', 'Epidauros is southeast, via Argos.'),
    done: L('איזה ניחוח! הנה, קחי את אלה.', 'What a scent! Here, take these.'),
    steps: [
      { k: 'talk', who: { place: 'epidauros', role: 'merchant' }, take: [['sealed_letter', 1]], give: [['rose_oil', 1]],
        line: L('הזמנה מקורינתוס? בשמחה. שמרי על הבקבוק.', 'An order from Corinth? Gladly. Take care of the bottle.'),
        text: L('מסרי את ההזמנה לסוחר באפידאורוס', 'Deliver the order to the merchant in Epidauros') },
      { k: 'return', take: [['rose_oil', 1]] },
    ],
    noReturn: true,
    reward: { items: [['linen_cuirass', 1], ['potion_hp', 2], ['potion_mp', 1]] },
  },
  {
    id: 'q_snakes', giver: { place: 'epidauros', role: 'elder' }, lvl: 6,
    title: L('נחשים במרפאה', 'Snakes at the Clinic'),
    offer: L('נחשי המקדש של אסקלפיוס לא מזיקים, אבל הנחשים הענקיים בחוץ מפחידים את החולים. תגרשי חמישה?',
      "Asclepius' temple snakes are harmless, but the giant ones outside frighten the patients. Drive off five?"),
    remind: L('רק הגדולים, בבקשה.', 'Only the big ones, please.'),
    done: L('החולים שוב מחייכים. קחי שיקויים טריים מהמרפאה.', 'The patients are smiling again. Take some fresh potions from the clinic.'),
    steps: [{ k: 'kill', type: ['serpent'], n: 5, at: 'epidauros', r: 650, text: L('הביסי נחשי ענק סביב אפידאורוס', 'Defeat giant serpents around Epidauros') }],
    reward: { items: [['potion_hp', 3]] },
  },
  {
    id: 'q_spring', giver: { place: 'epidauros', role: 'elder' }, lvl: 9, after: ['q_snakes'],
    title: L('מים מהמעיין', 'Water from the Spring'),
    offer: L('המרפאים צריכים מים מהמעיין הקדוש ליד ביצת סטימפלוס. תמלאי בקבוק ותחזירי?',
      'The healers need water from the sacred spring by the Stymphalos marsh. Fill a flask and bring it back?'),
    remind: L('המעיין ליד האגם של סטימפלוס, צפון־מערבית לארגוס.', 'The spring is by the Stymphalos lake, northwest of Argos.'),
    done: L('צלולים כמו בדולח. המרפאים מודים לך.', 'Clear as crystal. The healers thank you.'),
    steps: [
      { k: 'use', uv: [-.255, .14], r0: 12, r1: 70, shrine: true, give: [['spring_water', 1]],
        label: L('מלאי את הבקבוק', 'Fill the flask'), msg: L('המים קרים כקרח. הבקבוק מלא.', 'The water is ice cold. The flask is full.'),
        text: L('מלאי מים במעיין הקדוש ליד סטימפלוס', 'Fill a flask at the sacred spring near Stymphalos') },
      { k: 'return', take: [['spring_water', 1]] },
    ],
    noReturn: true, expMul: .6,
    reward: { items: [['potion_mp', 2], ['potion_hp', 1]] },
  },
  {
    id: 'q_riddle', giver: { place: 'thebai', role: 'merchant' }, lvl: 13,
    title: L('חידה בלי פתרון', 'An Unsolved Riddle'),
    offer: L('נוסע השאיר פה חידה: "מה הולך על ארבע בבוקר..." מאז הספינקס, איש בתבאי לא נוגע בחידות. תשאלי בדלפי?',
      'A traveller left us a riddle: "What walks on four legs in the morning..." Since the Sphinx, no one in Thebes will touch riddles. Ask in Delphi?'),
    remind: L('קודם דלפי, ואז לאן שישלחו אותך.', 'Delphi first, then wherever they send you.'),
    done: L('"אדם"? זה הכול? תודה, ירד לי אבן מהלב. קחי משהו.', '"A human"? That\'s all? Thank you, what a relief. Take something.'),
    steps: [
      { k: 'talk', who: { place: 'delphoi', role: 'priest' },
        line: L('האורקל עונה רק בחידות. שאלי את הדייג בקירה, הוא שמע כל חידה בעולם.', 'The Oracle answers only in riddles. Ask the fisher in Kirrha, he has heard every riddle there is.'),
        text: L('שאלי על החידה בדלפי', 'Ask about the riddle in Delphi') },
      { k: 'talk', who: { place: 'kirrha', role: 'fisher' },
        line: L('ארבע, שתיים, שלוש? אדם. זוחל, הולך, ואז נשען על מקל.', 'Four, two, three? A human. Crawling, walking, then a walking stick.'),
        text: L('שאלי את הדייג בקירה', 'Ask the fisher in Kirrha') },
    ],
    expMul: .6,
    reward: { items: [['potion_mp', 2]] },
  },
  // ---- Argolid and the marsh
  {
    id: 'q_birds', giver: { place: 'stymphalos', role: 'elder' }, lvl: 9,
    title: L('הציפורים של סטימפלוס', 'The Stymphalos Birds'),
    offer: L('הרקלס גירש את הציפורים מהביצה שלנו לפני שנים, והן חזרו, בדמות הרפיות. תביאי ארבע נוצות כהוכחה?',
      'Heracles drove the birds from our marsh long ago, and now they are back as harpies. Bring four feathers as proof?'),
    remind: L('ארבע נוצות. הן חגות סביב הביצה.', 'Four feathers. They circle the marsh.'),
    done: L('שקט! שומעים צפרדעים בפעם הראשונה השנה. תודה.', 'Silence! I can hear frogs for the first time this year. Thank you.'),
    steps: [{ k: 'collect', item: 'harpy_feather', n: 4, hunt: ['harpy'], at: 'stymphalos', r: 700, text: L('אספי נוצות הרפיה סביב סטימפלוס', 'Collect harpy feathers around Stymphalos') }],
    reward: { items: [['potion_hp', 2], ['potion_mp', 1]] },
  },
  {
    id: 'q_pipes', giver: { place: 'stymphalos', role: 'shepherd' }, lvl: 9,
    title: L('החליל של הרועה', "The Shepherd's Pipes"),
    offer: L('איבדתי את החליל בגבעות, ובלעדיו הכבשים לא מקשיבות לי. תמצאי אותו?',
      "I lost my pipes in the hills, and without them the sheep won't listen to me. Will you find them?"),
    remind: L('החליל בגבעות מסביב.', 'The pipes are in the hills around here.'),
    done: L('תודה! עכשיו הן יקשיבו שוב.', "Thank you! Now they'll listen again."),
    steps: [{ k: 'find', item: 'shepherd_flute', at: 'stymphalos', r0: 160, r1: 450, text: L('מצאי את החליל בגבעות סביב סטימפלוס', 'Find the pipes in the hills around Stymphalos') }],
    reward: { items: [['potion_hp', 1], ['potion_mp', 1]] },
  },
  {
    id: 'q_hera', giver: { place: 'argos', role: 'merchant' }, lvl: 8,
    title: L('הפסלון של הרה', "Hera's Statuette"),
    offer: L('הסאטירים גנבו את הפסלון של הרה מהחגיגות. אם הרה תגלה, כולנו בצרות. תחזירי אותו?',
      "The satyrs stole Hera's statuette from the festival. If Hera finds out, we're all in trouble. Will you get it back?"),
    remind: L('הם החביאו אותו בתיבה בכרמים.', 'They hid it in a chest in the vineyards.'),
    done: L('הוא קצת שבור, אבל נתקן. תודה, קחי את אלה.', "It's a little broken, but we'll mend it. Thank you, take these."),
    steps: [{ k: 'chest', at: 'argos', r0: 160, r1: 450, guards: [{ type: 'satyr', n: 2 }, { type: 'satyr', n: 1, elite: true }], items: [['broken_statuette', 1]],
      text: L('החזירי את הפסלון מהתיבה של הסאטירים', "Recover the statuette from the satyrs' chest") }],
    take: [['broken_statuette', 1]],
    reward: { items: [['muscle_cuirass', 1], ['potion_hp', 2], ['potion_mp', 1]] },
  },
  {
    id: 'q_afterparty', giver: { place: 'naxos', role: 'fisher' }, lvl: 9,
    title: L('היין של דיוניסוס', "Dionysus' Wine"),
    offer: L('אחרי החגיגה של דיוניסוס נשאר נאד יין שלם בחולות. החגיגה הבאה במיקונוס, והם צריכים יין. תביאי אותו לשם?',
      "After Dionysus' feast a whole wineskin was left in the dunes. The next feast is on Mykonos, and they need wine. Take it there?"),
    remind: L('הנאד בחולות של נקסוס, והחגיגה במיקונוס.', 'The wineskin is in the Naxos dunes, the feast is on Mykonos.'),
    done: L('ממיקונוס שלחו תודה. נשמע שהיה שמח.', 'Mykonos sends thanks. It sounds like a happy night.'),
    steps: [
      { k: 'find', item: 'wine_skin', at: 'naxos', r0: 110, r1: 360, coast: true, keep: true, text: L('מצאי את נאד היין בחולות של נקסוס', 'Find the wineskin in the Naxos dunes') },
      { k: 'talk', who: { place: 'mykonos', role: 'elder' }, take: [['wine_skin', 1]],
        line: L('יין מנקסוס? הצלת את החגיגה!', 'Wine from Naxos? You saved the feast!'),
        text: L('הביאי את היין לזקן במיקונוס', 'Take the wine to the elder on Mykonos') },
    ],
    expMul: .6,
    reward: { items: [['potion_hp', 2], ['potion_mp', 2]] },
  },
  // ---- the Peloponnese
  {
    id: 'q_nestor', giver: { place: 'pylos', role: 'elder' }, lvl: 11,
    title: L('הסיפורים של נסטור', "Nestor's Stories"),
    offer: L('נסטור הזקן מספר שוב ושוב שניצח בהיאבקות באולימפיה בצעירותו. תשאלי את הזקן באולימפיה אם זה נכון?',
      'Old Nestor keeps telling us he won the wrestling at Olympia in his youth. Ask the elder in Olympia if it is true?'),
    remind: L('אולימפיה בצפון. שאלי את הזקן שם.', 'Olympia is to the north. Ask the elder there.'),
    done: L('הוא באמת ניצח! והנה קסדת הניבים הישנה שלו, הוא השאיר אותה אצלי לפני ארבעים שנה. קחי.', 'He really won! And here is his old tusk helmet, he left it with me forty years ago. Take it.'),
    steps: [{ k: 'talk', who: { place: 'olympia', role: 'elder' },
      line: L('נסטור? הוא ניצח, נכון. היריב שלו נרדם באמצע הסיפור שלו.', 'Nestor? He won, all right. His opponent fell asleep during one of his stories.'),
      text: L('שאלי את הזקן באולימפיה על נסטור', 'Ask the elder in Olympia about Nestor') }],
    reward: { items: [['boar_helm', 1], ['potion_mp', 2]] },
  },
  {
    id: 'q_games', giver: { place: 'olympia', role: 'elder' }, lvl: 11,
    title: L('המשחקים הלא רשמיים', 'The Unofficial Games'),
    offer: L('האתלטים פה מתאמנים מול חזירים וזאבים, ובעיקר בורחים מהם. הראי להם איך עושים את זה: ארבעה חזירים, ארבעה זאבים.',
      "The athletes here train against boars and wolves, and mostly run from them. Show them how it's done: four boars, four wolves."),
    remind: L('הקהל מחכה לך.', 'The crowd is waiting for you.'),
    done: L('מקום ראשון! קחי את המגפיים שאטלנטה שכחה פה, ושיקויים.', 'First place! Take the boots Atalanta left here, and some potions.'),
    steps: [
      { k: 'kill', type: ['boar'], n: 4, at: 'olympia', r: 700, text: L('הביסי חזירי בר סביב אולימפיה', 'Defeat wild boars around Olympia') },
      { k: 'kill', type: ['wolf'], n: 4, at: 'olympia', r: 700, text: L('הביסי זאבים סביב אולימפיה', 'Defeat wolves around Olympia') },
    ],
    expMul: .6,
    reward: { items: [['atalanta_boots', 1], ['potion_hp', 3]] },
  },
  {
    id: 'q_laconic', giver: { place: 'sparta', role: 'smith' }, lvl: 12,
    title: L('הזמנה לקונית', 'A Laconic Order'),
    offer: L('ארבעה עורות זאב. לכי.', 'Four wolf pelts. Go.'),
    remind: L('עורות.', 'Pelts.'),
    done: L('טוב. מגני שוק. קחי.', 'Good. Greaves. Take.'),
    steps: [{ k: 'collect', item: 'wolf_pelt', n: 4, hunt: ['wolf'], at: 'sparta', r: 850, text: L('אספי ארבעה עורות זאב סביב ספרטה', 'Collect four wolf pelts around Sparta') }],
    reward: { items: [['bronze_greaves', 1], ['potion_hp', 2], ['potion_mp', 1]] },
  },
  {
    id: 'q_thread', giver: { place: 'gytheion', role: 'fisher' }, lvl: 13, noReturn: true,
    title: L('חוט של זהב', 'A Golden Thread'),
    offer: L('אחרי הסערה נחש ים התמקם ליד תיבה שנפלטה לחוף. אומרים שיש בה חוט מגיזת הזהב. הוא שייך ליולקוס. תביאי אותו לשם?',
      'After the storm a sea serpent settled by a chest washed up on the shore. They say it holds a thread of the Golden Fleece. It belongs in Iolkos. Take it there?'),
    remind: L('התיבה על החוף, והחוט הולך ליולקוס בצפון.', 'The chest is on the shore, and the thread goes to Iolkos in the north.'),
    steps: [
      { k: 'chest', at: 'gytheion', r0: 120, r1: 380, coast: true, guards: [{ type: 'crab', n: 2 }, { type: 'serpent', n: 1, elite: true }], items: [['fleece_thread', 1]],
        text: L('פתחי את התיבה על החוף ליד גיתיאון', 'Open the chest on the shore near Gytheion') },
      { k: 'talk', who: { place: 'iolkos', role: 'elder' }, take: [['fleece_thread', 1]],
        line: L('חוט מגיזת הזהב? באמת? נשמור עליו בכבוד. קחי, ותודה!', 'A thread of the Fleece? Truly? We will keep it with honour. Here, thank you!'),
        text: L('הביאי את החוט לזקן ביולקוס', 'Bring the thread to the elder in Iolkos') },
    ],
    expMul: .65,
    reward: { items: [['potion_hp', 3], ['potion_mp', 2]] },
  },
  {
    id: 'q_key', giver: { place: 'naupaktos', role: 'elder' }, lvl: 12,
    title: L('המפתח שנפל', 'The Key That Fell'),
    offer: L('המפתח של בית הסירות נפל מהרציף, והגלים סחפו אותו לחוף. בלעדיו אי אפשר לפתוח. תמצאי אותו?',
      "The boathouse key fell off the pier and the waves carried it along the beach. We can't open it without the key. Will you find it?"),
    remind: L('חפשי על החוף. מפתח ארד ירקרק.', 'Search the beach. A greenish bronze key.'),
    done: L('מצוין. שמרי אותו אצלך בינתיים.', 'Wonderful. Keep it with you for now.'),
    steps: [{ k: 'find', item: 'bronze_key', at: 'naupaktos', r0: 90, r1: 300, coast: true, keep: true, text: L('מצאי את המפתח על החוף ליד נאופקטוס', 'Find the key on the beach near Naupaktos') }],
    reward: { items: [['potion_hp', 2]] },
  },
  {
    id: 'q_boathouse', giver: { place: 'naupaktos', role: 'elder' }, lvl: 13, after: ['q_key'],
    title: L('מה יש בבית הסירות', "What's in the Boathouse"),
    offer: L('בית הסירות נעול כבר עשר שנים, ובלילות שומעים משם רעשים. תפתחי ותבדקי?',
      'The boathouse has been locked for ten years, and at night we hear noises inside. Open it and take a look?'),
    remind: L('המפתח אצלך, ובית הסירות על החוף.', 'You have the key, and the boathouse is on the shore.'),
    done: L('שלדים? טוב שבדקת. תודה.', "Skeletons? Good thing you looked. Thank you."),
    steps: [
      { k: 'use', at: 'naupaktos', r0: 150, r1: 380, coast: true, take: [['bronze_key', 1]],
        label: L('פתחי את המנעול', 'Unlock it'), msg: L('המנעול נפתח בחריקה. משהו בפנים זז.', 'The lock opens with a creak. Something inside moves.'),
        text: L('פתחי את בית הסירות הישן על החוף', 'Unlock the old boathouse on the shore') },
      { k: 'chest', from: 'prev', r0: 4, r1: 14, guards: [{ type: 'skeleton', n: 3 }], items: [['potion_hp', 2], ['potion_mp', 1]],
        text: L('הביסי את מה שבפנים ופתחי את התיבה', 'Beat what lives inside and open the chest') },
    ],
    expMul: .65,
    reward: { items: [['potion_hp', 1]] },
  },
  {
    id: 'q_moorings', giver: { place: 'iolkos', role: 'fisher' }, lvl: 13,
    title: L('נחשים ברציף של הארגו', 'Serpents at the Argo Pier'),
    offer: L('נחשי ים מתמקמים ברציף הישן של הארגו, והספינות לא יכולות לעגון. תגרשי ארבעה?',
      "Sea serpents are nesting at the Argo's old pier, and the ships can't moor. Drive off four?"),
    remind: L('הם סביב הנמל ולאורך החוף.', 'They are around the harbour and along the shore.'),
    done: L('הרציף פנוי! קחי את השריון הזה, תפור מקשקשי נחש.', 'The pier is clear! Take this corslet, sewn from serpent scales.'),
    steps: [{ k: 'kill', type: ['serpent'], n: 4, at: 'iolkos', r: 650, text: L('הביסי נחשי ים סביב יולקוס', 'Defeat sea serpents around Iolkos') }],
    reward: { items: [['scale_cuirass', 1], ['potion_hp', 2], ['potion_mp', 1]] },
  },
  {
    id: 'q_peacocks', giver: { place: 'samos', role: 'elder' }, lvl: 13,
    title: L('הטווסים של הרה', "Hera's Peacocks"),
    offer: L('ההרפיות מציקות לטווסים הקדושים של הרה. תגרשי שש?',
      "The harpies keep harassing Hera's sacred peacocks. Drive off six?"),
    remind: L('ההרפיות בגבעות של האי.', "The harpies are in the island's hills."),
    done: L('הטווסים פרשו זנב לכבודך.', 'The peacocks fanned their tails for you.'),
    steps: [{ k: 'kill', type: ['harpy'], n: 6, at: 'samos', r: 700, text: L('הביסי הרפיות על סאמוס', 'Defeat harpies on Samos') }],
    reward: { items: [['potion_hp', 2], ['potion_mp', 2]] },
  },
  // ---- Crete and the southern islands
  {
    id: 'q_sweet', giver: { place: 'knossos', role: 'merchant' }, lvl: 13,
    title: L('דבש מזקרוס', 'Honey from Zakros'),
    offer: L('הסוחרת בזקרוס מוכרת את הדבש הכי טוב בכרתים. תביאי לי צנצנת? היא מחכה לך.',
      'The merchant in Zakros sells the best honey on Crete. Bring me a jar? She is expecting you.'),
    remind: L('זקרוס בקצה המזרחי של האי.', "Zakros is at the island's eastern tip."),
    done: L('הדבש הגיע בשלום. קחי.', 'The honey arrived safely. Here.'),
    steps: [
      { k: 'talk', who: { place: 'zakros', role: 'merchant' }, give: [['honey_jar', 1]],
        line: L('מקנוסוס? הנה הדבש. דרישת שלום.', 'From Knossos? Here is the honey. Give him my regards.'),
        text: L('קחי צנצנת דבש מהסוחרת בזקרוס', 'Pick up a jar of honey from the merchant in Zakros') },
      { k: 'return', take: [['honey_jar', 1]] },
    ],
    noReturn: true,
    reward: { items: [['potion_hp', 2], ['potion_mp', 1]] },
  },
  {
    id: 'q_palace', giver: { place: 'zakros', role: 'elder' }, lvl: 14,
    title: L('האוצר של הארמון', 'The Palace Treasury'),
    offer: L('מהאוצר של הארמון נשארה תיבה אחת בגבעות, ועקרבים שומרים עליה. סלקי אותם, ומה שבפנים שלך.',
      "All that's left of the palace treasury is one chest in the hills, guarded by scorpions. Clear them out and what's inside is yours."),
    remind: L('התיבה בגבעות סביב הכפר.', 'The chest is in the hills around the village.'),
    done: L('שיקויים! זה מה ששמרו שם. תהני מהם.', 'Potions! So that is what they kept. Enjoy them.'),
    steps: [{ k: 'chest', at: 'zakros', r0: 150, r1: 420, guards: [{ type: 'scorpion', n: 3 }, { type: 'scorpion', n: 1, elite: true }], items: [['potion_hp', 3], ['potion_mp', 2]],
      text: L('פתחי את התיבה בגבעות של זקרוס', 'Open the chest in the hills of Zakros') }],
    reward: {},
  },
  {
    id: 'q_hotsprings', giver: { place: 'thera', role: 'elder' }, lvl: 14,
    title: L('המעיינות החמים', 'The Hot Springs'),
    offer: L('עקרבים תפסו את המעיינות החמים של האי. תסלקי חמישה?',
      "Scorpions have taken over the island's hot springs. Clear out five?"),
    remind: L('העקרבים סביב ההר.', 'The scorpions are around the mountain.'),
    done: L('המעיינות פנויים! בואי לטבול מתי שתרצי.', 'The springs are free! Come and bathe whenever you like.'),
    steps: [{ k: 'kill', type: ['scorpion'], n: 5, at: 'thera', r: 600, text: L('הביסי עקרבים על תרה', 'Defeat scorpions on Thera') }],
    reward: { items: [['potion_hp', 3]] },
  },
  {
    id: 'q_quills', giver: { place: 'kos', role: 'elder' }, lvl: 14,
    title: L('נוצות לרופאים', 'Quills for the Doctors'),
    offer: L('בית הספר לרפואה צריך נוצות כתיבה. תביאי שלוש נוצות הרפיה?',
      'The medical school needs writing quills. Bring three harpy feathers?'),
    remind: L('שלוש נוצות. ההרפיות בגבעות של האי.', "Three feathers. The harpies are in the island's hills."),
    done: L('עכשיו אפשר לכתוב מרשמים. קחי שיקויים.', 'Now we can write prescriptions. Take some potions.'),
    steps: [{ k: 'collect', item: 'harpy_feather', n: 3, hunt: ['harpy'], at: 'kos', r: 600, text: L('אספי נוצות הרפיה על קוס', 'Collect harpy feathers on Kos') }],
    reward: { items: [['potion_hp', 2], ['potion_mp', 2]] },
  },
  // ---- the north
  {
    id: 'q_horses', giver: { place: 'larisa', role: 'elder' }, lvl: 15,
    title: L('הסוסים בבהלה', 'Spooked Horses'),
    offer: L('קנטאורים דוהרים סביב העיר ויורים חיצים, והסוסים שלנו בבהלה. הביסי חמישה?',
      'Centaurs gallop around town shooting arrows, and our horses are terrified. Beat five?'),
    remind: L('הקנטאורים במישורים מסביב. היזהרי מהחיצים.', 'The centaurs are on the plains nearby. Watch the arrows.'),
    done: L('הסוסים שוב אוכלים. קחי, בתודה מכל האורוות.', 'The horses are eating again. Take these, with thanks from every stable.'),
    steps: [{ k: 'kill', type: ['centaur'], n: 5, at: 'larisa', r: 900, text: L('הביסי קנטאורים סביב לריסה', 'Defeat centaurs around Larisa') }],
    reward: { items: [['thracian_helm', 1], ['potion_hp', 3], ['potion_mp', 1]] },
  },
  {
    id: 'q_clinic', giver: { place: 'trikka', role: 'elder' }, lvl: 16,
    title: L('משחה למרפאה', 'Ointment for the Clinic'),
    offer: L('נגמרו לנו החומרים במרפאה. מקשקשי נחשים מכינים משחה מעולה. תביאי שלושה?',
      'Our clinic has run out of supplies. Serpent scales make a fine ointment. Bring three?'),
    remind: L('שלושה קשקשים. הנחשים בנחלים מסביב.', 'Three scales. The serpents live by the streams nearby.'),
    done: L('המשחה מוכנה. קחי כמה שיקויים.', 'The ointment is ready. Take some potions.'),
    steps: [{ k: 'collect', item: 'serpent_scale', n: 3, hunt: ['serpent'], at: 'trikka', r: 700, text: L('אספי קשקשי נחש סביב טריקה', 'Collect serpent scales around Trikka') }],
    reward: { items: [['potion_hp', 4]] },
  },
  {
    id: 'q_nightshift', giver: { place: 'trikka', role: 'shepherd' }, lvl: 17,
    title: L('משמרת לילה', 'Night Shift'),
    offer: L('כל לילה שלדים יוצאים מהגבעות ומבהילים את העדר. תשמרי לילה אחד? שישה שלדים.',
      'Every night skeletons climb out of the hills and scare my flock. Keep watch one night? Six skeletons.'),
    remind: L('הם יוצאים רק בלילה.', 'They only come out at night.'),
    done: L('ישנתי לילה שלם! תודה, באמת.', 'I slept the whole night! Thank you, truly.'),
    steps: [{ k: 'kill', type: ['skeleton'], n: 6, at: 'trikka', r: 800, night: true, text: L('הביסי שלדים בלילה סביב טריקה', 'Defeat skeletons at night around Trikka') }],
    reward: { items: [['potion_hp', 2], ['potion_mp', 2]] },
  },
  {
    id: 'q_oak', giver: { place: 'dodona', role: 'elder' }, lvl: 15,
    title: L('האלון המדבר', 'The Talking Oak'),
    offer: L('האלון הקדוש של זאוס לוחש כבר שבוע על "סכנה". הקשיבי לו ועשי מה שהוא אומר?',
      'For a week Zeus\' sacred oak has whispered of "danger". Listen to it and do as it says?'),
    remind: L('האלון מחוץ לכפר. הקשיבי היטב.', "The oak stands outside the village. Listen closely."),
    done: L('האלון שקט עכשיו. סימן שהוא מרוצה.', 'The oak is quiet now. That means it is content.'),
    steps: [
      { k: 'use', at: 'dodona', r0: 120, r1: 320, shrine: true,
        label: L('הקשיבי לאלון', 'Listen to the oak'), msg: L('העלים לוחשים: "זאבים. הרבה."', 'The leaves whisper: "Wolves. Many."'),
        text: L('הקשיבי לאלון הקדוש ליד דודונה', 'Listen to the sacred oak near Dodona') },
      { k: 'kill', type: ['wolf'], n: 5, at: 'dodona', r: 750, text: L('הביסי זאבים סביב דודונה', 'Defeat wolves around Dodona') },
    ],
    expMul: .6,
    reward: { items: [['sa_wolf_cloak', 1], ['potion_hp', 2], ['potion_mp', 2]] }, // (capes2: a pelt off the pack, catalog.js CAPES)
  },
  {
    id: 'q_mastic', giver: { place: 'chios', role: 'elder' }, lvl: 15,
    title: L('גוש המסטיק', 'The Lump of Mastic'),
    offer: L('גוש מסטיק יקר נפל מהעגלה בדרך לנמל, והסוחרת במיטילנה כבר שילמה. תמצאי אותו ותביאי לה?',
      'A precious lump of mastic fell off the cart on the way to the harbour, and the merchant on Mytilene has already paid. Find it and bring it to her?'),
    remind: L('המסטיק בגבעות סביב הכפר, ואז צפונה למיטילנה.', 'The mastic is in the hills around the village, then north to Mytilene.'),
    done: L('הגיע בשלום? נהדר! קחי.', 'It arrived safely? Wonderful! Here.'),
    steps: [
      { k: 'find', item: 'mastic_resin', at: 'chios', r0: 120, r1: 360, keep: true, text: L('מצאי את גוש המסטיק סביב כיוס', 'Find the lump of mastic around Chios') },
      { k: 'talk', who: { place: 'mytilene', role: 'merchant' }, take: [['mastic_resin', 1]],
        line: L('מסטיק מכיוס! איזה ריח. תודה!', 'Mastic from Chios! What a scent. Thank you!'),
        text: L('מסרי את המסטיק לסוחרת במיטילנה', 'Deliver the mastic to the merchant on Mytilene') },
    ],
    expMul: .65,
    reward: { items: [['potion_hp', 2], ['potion_mp', 2]] },
  },
  {
    id: 'q_poem', giver: { place: 'mytilene', role: 'elder' }, lvl: 15,
    title: L('השיר שעף', 'The Poem That Flew Away'),
    offer: L('משוררת חתמה שיר אהבה בשעווה, והרוח העיפה אותו. תמצאי אותו לפני שמישהו אחר ימצא?',
      'A poet sealed a love poem in wax, and the wind blew it away. Find it before someone else does?'),
    remind: L('השיר בגבעות סביב העיר. ובלי לפתוח.', 'The poem is in the hills around town. And please, no opening it.'),
    done: L('תודה. היא תשמח מאוד. קחי.', 'Thank you. She will be so glad. Here.'),
    steps: [{ k: 'find', item: 'sealed_letter', at: 'mytilene', r0: 120, r1: 360, text: L('מצאי את השיר החתום סביב מיטילנה', 'Find the sealed poem around Mytilene') }],
    reward: { items: [['potion_mp', 3]] },
  },
  {
    id: 'q_nessie', giver: { place: 'kastoria', role: 'elder' }, lvl: 17,
    title: L('מפלצת האגם', 'The Lake Monster'),
    offer: L('הילדים נשבעים שיש מפלצת באגם. אני חושב שזה בול עץ. תלכי לבדוק?',
      "The children swear there's a monster in the lake. I think it's a log. Will you go and look?"),
    remind: L('האגם צפונית לכפר. לכי לחוף ותסתכלי.', 'The lake is north of the village. Go to the shore and look.'),
    done: L('אז הילדים צדקו, בערך. תודה שבדקת. קחי.', 'So the children were right, more or less. Thanks for looking. Here.'),
    steps: [
      { k: 'visit', uv: [-.615, -.765], r0: 0, r1: 60, r: 14, msg: L('זה בול עץ... רגע, הוא זז.', "It's a log... wait, it moved."),
        text: L('בדקי את חוף האגם ליד קסטוריה', 'Check the lake shore near Kastoria') },
      { k: 'kill', type: ['serpent'], n: 3, at: 'kastoria', r: 700, text: L('הביסי את "בולי העץ" סביב קסטוריה', 'Defeat the "logs" around Kastoria') },
    ],
    expMul: .6,
    reward: { items: [['potion_hp', 3], ['potion_mp', 1]] },
  },
  {
    id: 'q_colossus', giver: { place: 'rhodos', role: 'smith' }, lvl: 16,
    title: L('הארד הגנוב', 'The Stolen Bronze'),
    offer: L('מישהו גנב ארד מהנפחייה שלי כדי לבנות פסל ענק. חיילי אבן שומרים על המחסן שלו בגבעות. תחזירי לי אותו?',
      'Someone stole bronze from my forge to build a giant statue. Stone soldiers guard his stash in the hills. Will you get it back?'),
    remind: L('המחסן בגבעות סביב העיר.', 'The stash is in the hills around town.'),
    done: L('הארד שלי! תודה, קחי את אלה.', 'My bronze! Thank you, take these.'),
    steps: [{ k: 'chest', at: 'rhodos', r0: 180, r1: 480, guards: [{ type: 'stoneSoldier', n: 3 }], items: [['potion_hp', 2], ['potion_mp', 2]],
      text: L('פתחי את המחסן של הגנב בגבעות של רודוס', "Open the thief's stash in the hills of Rhodes") }],
    reward: {},
  },
  {
    id: 'q_royal', giver: { place: 'pella', role: 'merchant' }, lvl: 18, gives: [['sealed_letter', 1]],
    title: L('משלוח מלכותי', 'Royal Delivery'),
    offer: L('מכתב רשמי לזקן של דיון, ובתמורה הוא שולח דבש מהאולימפוס. תעשי את הדרך?',
      'An official letter for the elder of Dion, and in return he sends honey from Olympus. Will you make the trip?'),
    remind: L('דיון בדרום־מערב, למרגלות ההר.', 'Dion is southwest, at the foot of the mountain.'),
    done: L('דבש מהאולימפוס! קחי, ותודה.', 'Honey from Olympus! Here, and thank you.'),
    steps: [
      { k: 'talk', who: { place: 'dion', role: 'elder' }, take: [['sealed_letter', 1]], give: [['honey_jar', 1]],
        line: L('מפלה? הנה הדבש. שמרי עליו מהדובים.', 'From Pella? Here is the honey. Keep it safe from the bears.'),
        text: L('מסרי את המכתב לזקן בדיון', 'Deliver the letter to the elder in Dion') },
      { k: 'return', take: [['honey_jar', 1]] },
    ],
    noReturn: true, expMul: .6,
    reward: { items: [['potion_hp', 3], ['potion_mp', 2]] },
  },
  {
    id: 'q_stash', giver: { place: 'pella', role: 'smith' }, lvl: 20,
    title: L('המחבוא בצפון', 'The Northern Stash'),
    offer: L('קיקלופ וחיילי אבן שומרים על מחבוא בגבעות. איש לא יודע מה יש בו. רוצה לבדוק?',
      'A cyclops and stone soldiers guard a stash in the hills. No one knows what is inside. Want to find out?'),
    remind: L('המחבוא בגבעות סביב העיר.', 'The stash is in the hills around town.'),
    done: L('חזרת בשלום! מגיע לך כל מה שמצאת.', 'You came back safe! You earned everything you found.'),
    steps: [{ k: 'chest', at: 'pella', r0: 200, r1: 500, rarity: 'rare', guards: [{ type: 'stoneSoldier', n: 2 }, { type: 'cyclops', n: 1, elite: true }], items: [['potion_hp', 4], ['potion_mp', 3]],
      text: L('פתחי את המחבוא בגבעות של פלה', 'Open the stash in the hills of Pella') }],
    reward: { items: [['sa_royal_chlamys', 1, 1]] }, // (capes2: a king's purple in the stash, Epic at least: [id, n, grade])
  },
  {
    id: 'q_castaway', giver: { place: 'kerkyra', role: 'elder' }, lvl: 19,
    title: L('הזר שנשטף לחוף', 'The Stranger on the Shore'),
    offer: L('הבוקר מצאו עקבות על החוף, אבל בכפר אין אף זר. תבדקי? אולי מישהו צריך עזרה.',
      'This morning there were footprints on the beach, but no stranger in the village. Will you look? Someone may need help.'),
    remind: L('קודם החוף, ואז שאלי באיתקה.', 'The beach first, then ask on Ithaca.'),
    done: L('אז הוא בדרך הביתה. יופי. קחי, ותודה.', 'So he is on his way home. Good. Here, and thank you.'),
    steps: [
      { k: 'visit', at: 'kerkyra', r0: 120, r1: 320, coast: true, r: 12, msg: L('עקבות, גלימה רטובה, ופתק: "תיכף חוזר."', 'Footprints, a wet cloak, and a note: "Back soon."'),
        text: L('בדקי את העקבות על החוף של קרקירה', 'Check the footprints on the Kerkyra beach') },
      { k: 'talk', who: { place: 'ithaca', role: 'elder' },
        line: L('גלימה ופתק? זה המלך שלנו. הוא תמיד חוזר בסוף.', "A cloak and a note? That's our king. He always finds his way home."),
        text: L('שאלי את הזקן באיתקה', 'Ask the elder on Ithaca') },
    ],
    expMul: .65,
    reward: { items: [['potion_hp', 3], ['potion_mp', 2]] },
  },
  {
    id: 'q_thunder', giver: { place: 'dion', role: 'elder' }, lvl: 21, after: ['q_royal'],
    title: L('מתחת לחלון של זאוס', "Under Zeus' Window"),
    offer: L('אנחנו גרים מתחת לאולימפוס. הביאי לזאוס מנחה ראויה והוכיחי את עצמך בלילה, ואולי ילמד אותך לזרוק ברק.',
      'We live beneath Olympus. Bring Zeus a worthy offering and prove yourself at night, and he may teach you to throw lightning.'),
    remind: L('נוצות, מזבח, לילה. בסדר הזה.', 'Feathers, altar, night. In that order.'),
    done: L('שמעת את הרעם? הוא היה בשבילך. הרימי יד לשמיים, וברק ייפול.', 'Did you hear the thunder? It was for you. Raise a hand to the sky and lightning falls.'),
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
    offer: L('את ירדת לשאול וחזרת. מה שמחכה לך בסוף מוגן במגן של מתים, ושום להב חי לא עובר אותו. אבל אם המתים יילחמו בשבילך...',
      'You went down to the Underworld and came back. What waits for you at the end is shielded by a ward of the dead, and no living blade gets through. But if the dead fight for you...'),
    remind: L('צללים בלילה, ואז גדת האכרון.', 'Shades at night, then the bank of the Acheron.'),
    done: L('עשרים נשמות אמרו כן. מעכשיו, כשתלחצי על F, הן יקומו לעזרתך.', 'Twenty souls said yes. From now on, press F and they will rise to help you.'),
    steps: [
      { k: 'kill', type: ['shade'], n: 12, at: 'acheron', r: 900, night: true, text: L('שחררי 12 צללים בלילה ליד האכרון', 'Set 12 shades free at night near the Acheron') },
      { k: 'visit', at: 'acheron', r0: 0, r1: 40, r: 10, msg: L('המים נעצרים, ועשרים קולות לוחשים את שמך. הם מסכימים.', 'The water stills, and twenty voices whisper your name. They agree.'),
        text: L('עמדי על גדת האכרון ותני למתים לענות', 'Stand on the bank of the Acheron and let the dead answer') },
    ],
    expMul: 1,
    reward: { ult: 'rise', items: [['potion_hp', 3]] },
  },
  // ---- the ultimates: three tiers, each earned later and hitting harder than the last ----
  {
    id: 'q_oath', giver: { place: 'thebai', role: 'priest' }, lvl: 14,
    title: L('שבועת הנחש', "The Serpent's Oath"),
    offer: L('יש לך עיניים של מי שנשבעה משהו. ליד טבור העולם, הנחשים של פיתון לימדו פעם גיבורים שבועה שמרימה אותם לשמיים. הביסי שמונה מהם, ואמרי את השבועה ליד האבן.',
      "You have the eyes of someone who swore an oath. By the Navel of the World, Python's serpents once taught heroes an oath that lifts them into the sky. Beat eight of them, then speak your oath by the stone."),
    remind: L('שמונה נחשים ליד טבור העולם, ואז השבועה ליד האבן.', 'Eight serpents by the Navel of the World, then the oath by the stone.'),
    done: L('שמעתי אותך עד לכאן. מעכשיו F מרים אותך לשמיים.', 'I heard you from here. From now on, F lifts you into the sky.'),
    steps: [
      { k: 'kill', type: ['serpent'], n: 8, at: 'omphalos', r: 700, text: L('הביסי 8 נחשים ליד טבור העולם', 'Beat 8 serpents near the Navel of the World') },
      { k: 'visit', at: 'omphalos', r0: 0, r1: 30, r: 9, msg: L('את אומרת את השבועה, והאבן עונה בזמזום חם.', 'You speak the oath, and the stone answers with a warm hum.'),
        text: L('אמרי את השבועה ליד טבור העולם', 'Speak the oath by the Navel of the World') },
    ],
    expMul: 1,
    reward: { ult: 'oath', items: [['potion_mp', 2]] },
  },
  {
    id: 'q_zeus', giver: { place: 'dion', role: 'elder' }, lvl: 25, after: ['q_thunder'],
    title: L('זעם האולימפוס', 'Wrath of Olympus'),
    offer: L('הברק היה רק ההתחלה. מי שמחזיקה בזעם של האולימפוס צריכה להוכיח שהיא לא נשברת. הביסי ארבעה קיקלופים על המדרון, ואז עלי לפסגה.',
      'The lightning was only the beginning. Whoever holds the wrath of Olympus must prove she will not break. Beat four cyclopes on the slope, then climb to the summit.'),
    remind: L('ארבעה קיקלופים על מדרונות האולימפוס, ואז הפסגה.', 'Four cyclopes on the slopes of Olympus, then the summit.'),
    done: L('ראיתי את השמיים משחירים בשבילך. הזעם הזה שלך עכשיו, על F.', 'I saw the sky darken for you. That wrath is yours now, on F.'),
    steps: [
      { k: 'kill', type: ['cyclops'], n: 4, at: 'olympus', r: 900, text: L('הביסי 4 קיקלופים על מדרונות האולימפוס', 'Beat 4 cyclopes on the slopes of Olympus') },
      { k: 'visit', at: 'olympus', r0: 0, r1: 40, r: 10, msg: L('ברק פוגע בך, ולא כואב. הוא נשאר בכפות ידייך.', "Lightning strikes you, and it doesn't hurt. It stays in your palms."),
        text: L('עלי לפסגת האולימפוס', 'Climb to the summit of Olympus') },
    ],
    expMul: 1.5,
    reward: { ult: 'zeus', items: [['sa_fleece_mantle', 1, 2], ['potion_hp', 3], ['potion_mp', 3]] }, // (capes2: the Golden Fleece, Legendary)
  },
  // round 30 (Roy): three more ultimates, each past the last: fire at Hephaistia, earth at Olympia, the void at Mytilene
  {
    id: 'q_inferno', giver: { place: 'hephaistia', role: 'smith' }, lvl: 32, after: ['q_zeus'],
    title: L('תופת הפייסטוס', 'Inferno of Hephaestus'),
    offer: L('הזעם של זאוס בידייך, אבל אש? אש היא של הנפח. בתרה יש הר שבוער מבפנים, והיצורים סביבו שותים מהאש שלו. הביסי עשרה מהם, ואז עלי אל הלוע ותני לאש לבחור בך.',
      "You hold Zeus' wrath, but fire? Fire belongs to the smith. On Thera there is a mountain that burns inside, and the creatures around it drink its fire. Beat ten of them, then climb to the crater and let the fire choose you."),
    remind: L('עשרה יצורים סביב תרה, ואז הלוע של ההר הבוער.', 'Ten creatures around Thera, then the crater of the burning mountain.'),
    done: L('אני מריח את האש עלייך מכאן. מעכשיו, כשתקראי לכוח העליון, ההר יענה.', 'I can smell the fire on you from here. From now on, when you call your ultimate, the mountain answers.'),
    steps: [
      { k: 'kill', type: null, n: 10, at: 'thera', r: 900, text: L('הביסי 10 יצורים סביב תרה', 'Defeat 10 creatures around Thera') },
      { k: 'visit', at: 'thera', r0: 0, r1: 45, r: 10, msg: L('הלוע נושף עלייך חום, והאש לא שורפת. היא נכנסת לכפות ידייך.', "The crater breathes heat on you, and the fire doesn't burn. It sinks into your palms."),
        text: L('עמדי בלוע של תרה', 'Stand in the crater of Thera') },
    ],
    expMul: 1.6,
    reward: { ult: 'inferno', items: [['potion_hp', 3], ['potion_mp', 3]] },
  },
  {
    id: 'q_gaia', giver: { place: 'olympia', role: 'elder' }, lvl: 45, after: ['q_inferno'],
    title: L('זעם גאיה', 'Wrath of Gaia'),
    offer: L('לפני זאוס, לפני המשחקים, כאן עמד מזבח של גאיה, האדמה עצמה. היא עדיין ערה מתחת לרגליים שלנו. הביסי חמישה־עשר יצורים ששוטטים על האדמה שלה, ואז היכנעי לה ליד המזבח הישן.',
      "Before Zeus, before the games, an altar to Gaia stood here, the earth herself. She is still awake under our feet. Beat fifteen creatures that roam her land, then kneel to her by the old altar."),
    remind: L('חמישה־עשר יצורים סביב אולימפיה, ואז המזבח של גאיה.', "Fifteen creatures around Olympia, then Gaia's altar."),
    done: L('הרגשתי את האדמה זזה כשכרעת. היא איתך עכשיו.', 'I felt the ground move when you knelt. She is with you now.'),
    steps: [
      { k: 'kill', type: null, n: 15, at: 'olympia', r: 900, text: L('הביסי 15 יצורים סביב אולימפיה', 'Defeat 15 creatures around Olympia') },
      { k: 'visit', at: 'olympia', r0: 0, r1: 40, r: 10, msg: L('את כורעת, והאדמה פועמת מתחת לכפות ידייך כמו לב ענק.', 'You kneel, and the ground beats under your palms like a giant heart.'),
        text: L('כרעי ליד המזבח של גאיה באולימפיה', "Kneel by Gaia's altar at Olympia") },
    ],
    expMul: 1.8,
    reward: { ult: 'gaia', items: [['potion_hp', 4], ['potion_mp', 4]] },
  },
  {
    id: 'q_void', giver: { place: 'mytilene', role: 'elder' }, lvl: 60, after: ['q_gaia'],
    title: L('לוע הכאוס', 'Maw of Chaos'),
    offer: L('לפני האדמה ולפני השמיים היה רק כאוס: ריק שבולע הכול. יש אי שאין ממנו חזרה, ושם הריק דק כמו קליפה. הביסי שם שמונה־עשר יצורים בלילה, ואז עמדי במקום שבו הקליפה נסדקת. אם תחזרי, הריק יחזור איתך.',
      'Before the earth and before the sky there was only Chaos: a void that swallows everything. There is an island of no return, and there the void is thin as a shell. Beat eighteen creatures there at night, then stand where the shell cracks. If you come back, the void comes back with you.'),
    remind: L('שמונה־עשר יצורים בלילה על האי שאין ממנו חזרה, ואז הסדק.', 'Eighteen creatures at night on the Island of No Return, then the crack.'),
    done: L('חזרת. ואני רואה אותו בעינייך, את הריק. השתמשי בו בזהירות.', 'You came back. And I can see it in your eyes, the void. Use it carefully.'),
    steps: [
      { k: 'kill', type: null, n: 18, at: 'noreturn', r: 900, night: true, text: L('הביסי 18 יצורים בלילה על האי שאין ממנו חזרה', 'Defeat 18 creatures at night on the Island of No Return') },
      { k: 'visit', at: 'noreturn', r0: 0, r1: 45, r: 10, msg: L('האוויר נשאב פנימה, הכוכבים מתעקמים, ולרגע אין כלום. ואז את שוב כאן, והריק בתוכך.', 'The air is sucked inward, the stars bend, and for a moment there is nothing. Then you are here again, with the void inside you.'),
        text: L('עמדי במקום שבו הריק דק', 'Stand where the void is thin') },
    ],
    expMul: 2,
    reward: { ult: 'void', items: [['potion_hp', 5], ['potion_mp', 5]] },
  },
  // ================================================================ the walled cities: the hunt brings home trade goods
  {
    id: 'q_wool', giver: { place: 'sparta', role: 'elder' }, lvl: 10,
    title: L('גלימות לפלנקס', 'Cloaks for the Phalanx'),
    offer: L('כל ספרטני מקבל גלימה אדומה אחת לכל החיים, והגלימות מתבלות. חסרים לי שישה צרורות צמר מהכבשים בשדות.',
      'Every Spartan gets one red cloak for life, and the cloaks wear thin. I need six bundles of wool from the sheep in the fields.'),
    remind: L('שישה צרורות צמר. הכבשים בשדות מסביב.', 'Six bundles of wool. The sheep are in the fields nearby.'),
    done: L('צמר טוב. הנה להב מהנשקייה של העיר.', 'Good wool. Here is a blade from the city armoury.'),
    steps: [{ k: 'collect', item: 'wool', n: 6, at: 'sparta', r: 700, text: L('אספי צמר מכבשים ליד ספרטה', 'Collect wool from sheep near Sparta') }],
    reward: { forge: 1, items: [['drachma', 60]] },
  },
  {
    id: 'q_lyres', giver: { place: 'korinthos', role: 'merchant' }, lvl: 6,
    title: L('קרניים לנבלים', 'Horns for the Lyres'),
    offer: L('כל נבל קורינתי צריך שתי קרני עז, והמלאי נגמר. תביאי ארבע קרניים מהעיזים בהרים?',
      'Every Corinthian lyre needs two goat horns, and I have run out. Bring four horns from the goats in the hills?'),
    remind: L('ארבע קרני עז. העיזים אוהבות סלעים ומדרונות.', 'Four goat horns. Goats like rocks and slopes.'),
    done: L('מושלם. הנה הכסף, ושני שיקויים.', "Perfect. Here's the silver, and two potions."),
    steps: [{ k: 'collect', item: 'goat_horn', n: 4, at: 'korinthos', r: 800, text: L('אספי קרני עז בהרים ליד קורינתוס', 'Collect goat horns in the hills near Corinth') }],
    reward: { items: [['drachma', 70], ['potion_mp', 2]] },
  },
  {
    id: 'q_wolves_thebes', giver: { place: 'thebai', role: 'smith' }, lvl: 7,
    title: L('הזאבים של קיתירון', 'The Wolves of Kithairon'),
    offer: L('הזאבים מהר קיתירון יורדים עד החומות בלילות. ארבע פרוות זאב, ואחשל לך משהו טוב.',
      "The wolves of Mount Kithairon come down to the walls at night. Four wolf pelts and I'll forge you something good."),
    remind: L('ארבע פרוות. הזאבים בגבעות סביב תבאי.', 'Four pelts. The wolves roam the hills around Thebes.'),
    done: L('פרוות יפות. והנה מה שהבטחתי, עוד חם מהסדן.', "Fine pelts. And here's what I promised, still warm from the anvil."),
    steps: [{ k: 'collect', item: 'wolf_pelt', n: 4, hunt: ['wolf'], at: 'thebai', r: 750, text: L('אספי פרוות זאב בגבעות ליד תבאי', 'Collect wolf pelts in the hills near Thebes') }],
    reward: { forge: 1, items: [['potion_hp', 2]] },
  },
  {
    id: 'q_tanner', giver: { place: 'larisa', role: 'smith' }, lvl: 14,
    title: L('רתמות לפרשים', 'Harness for the Riders'),
    offer: L('הרתמות של פרשי תסליה נקרעות. צריך ארבעה עורות צבי ושני ניבי חזיר לאבזמים. תביאי, ואחשל לך להב של פרשים.',
      "The Thessalian riders' harness keeps tearing. I need four deer hides and two boar tusks for the buckles. Bring them and I'll forge you a rider's blade."),
    remind: L('ארבעה עורות צבי ושני ניבי חזיר.', 'Four deer hides and two boar tusks.'),
    done: L('עור מעולה. הנה הלהב.', "Excellent leather. Here's the blade."),
    steps: [
      { k: 'collect', item: 'deer_hide', n: 4, at: 'larisa', r: 900, text: L('אספי עורות צבי ביערות ליד לריסה', 'Collect deer hides in the woods near Larisa') },
      { k: 'collect', item: 'boar_tusk', n: 2, hunt: ['boar'], at: 'larisa', r: 900, text: L('אספי ניבי חזיר ליד לריסה', 'Collect boar tusks near Larisa') },
    ],
    reward: { forge: 2, items: [['drachma', 40]] },
  },
  {
    id: 'q_feast', giver: { place: 'pella', role: 'elder' }, lvl: 17,
    title: L('המשתה של המלך', "The King's Feast"),
    offer: L('המלך של מקדוניה עורך משתה, והמטבח ריק. תביאי שמונה נתחי בשר מהחיות בשדות?',
      'The king of Macedon is holding a feast and the kitchen is empty. Bring eight cuts of meat from the beasts in the fields?'),
    remind: L('שמונה נתחי בשר. כבשים, עיזים, צבאים.', 'Eight cuts of meat. Sheep, goats, deer.'),
    done: L('המטבח מריח כמו חג. הנה, בשם המלך.', "The kitchen smells like a festival. Here, in the king's name."),
    steps: [{ k: 'collect', item: 'raw_meat', n: 8, at: 'pella', r: 900, text: L('אספי בשר מחיות ליד פלה', 'Collect meat from beasts near Pella') }],
    reward: { items: [['drachma', 140], ['potion_hp', 3]] },
  },
  {
    id: 'q_tusks', giver: { place: 'delphoi', role: 'smith' }, lvl: 13,
    title: L('ניבים לקמעות', 'Tusks for Charms'),
    offer: L('עולי הרגל לדלפי רוצים קמעות מניבי חזיר. חמישה ניבים, ואחלוק איתך ברווח.',
      'Pilgrims to Delphi want boar-tusk charms. Five tusks and I will share the profit.'),
    remind: L('חמישה ניבים. החזירים במורדות מתחת למקדש.', 'Five tusks. The boars are on the slopes below the sanctuary.'),
    done: L('הנה החלק שלך, ומשהו מהסדן.', "Here's your share, and something off the anvil."),
    steps: [{ k: 'collect', item: 'boar_tusk', n: 5, hunt: ['boar'], at: 'delphoi', r: 800, text: L('אספי ניבי חזיר ליד דלפי', 'Collect boar tusks near Delphi') }],
    reward: { forge: 1, items: [['drachma', 50]] },
  },
  {
    id: 'q_feathers', giver: { place: 'knossos', role: 'merchant' }, lvl: 12,
    title: L('נוצות לארמון', 'Feathers for the Palace'),
    offer: L('הנסיכות בארמון של קנוסוס רוצות מניפות מנוצות הרפיה. חמש נוצות, ואשלם היטב.',
      'The princesses of Knossos want fans of harpy feathers. Five feathers and I will pay well.'),
    remind: L('חמש נוצות. ההרפיות מקננות בצוקים מעל העיר.', 'Five feathers. The harpies nest on the cliffs above the city.'),
    done: L('הנה הלהב שהבטחתי, מהנשקייה של המלך מינוס.', "Here's the blade I promised, from King Minos' armoury."),
    steps: [{ k: 'collect', item: 'harpy_feather', n: 5, hunt: ['harpy'], at: 'knossos', r: 800, text: L('אספי נוצות הרפיה ליד קנוסוס', 'Collect harpy feathers near Knossos') }],
    reward: { forge: 2, items: [['drachma', 60]] },
  },
  {
    id: 'q_scales', giver: { place: 'rhodos', role: 'smith' }, lvl: 15,
    title: L('קשקשים לקולוסוס', 'Scales for the Colossus'),
    offer: L('מלח הים אוכל את הארד של הקולוסוס, וקשקשי נחש ים לא מחלידים. ארבעה, ואתן לך את הקמע שאבא שלי הכין.',
      'Sea salt eats the Colossus\' bronze, and sea-serpent scales never rust. Bring four and I will give you the charm my father made.'),
    remind: L('ארבעה קשקשים. הנחשים בחופי האי.', "Four scales. The serpents haunt the island's shores."),
    done: L('הקולוסוס יעמוד עוד מאה שנה. והנה הקמע.', 'The Colossus will stand another hundred years. And here is the charm.'),
    steps: [{ k: 'collect', item: 'serpent_scale', n: 4, hunt: ['serpent'], at: 'rhodos', r: 700, text: L('אספי קשקשי נחש ליד רודוס', 'Collect serpent scales near Rhodes') }],
    reward: { items: [['serpent_amulet', 1], ['drachma', 80]] },
  },
  // ================================================================ round 23 (Roy): a keeper with a quest at every temple
  // ("in every temple, without exception, except those with story people"): every walled town's temple (the keeper stands
  // on the steps, poi.js; the priest inside still sells skills) and Zeus' temple on Olympus. Not Elaia's (the story's
  // opening), not the Temple of Athena, the Last Island or the Island of No Return (the story's). Levels follow the
  // ground they send V to (rpg.js DANGER), like every other quest.
  {
    id: 'q_tk_athenai', giver: { place: 'athenai', role: 'acolyte' }, lvl: 4,
    title: L('המנורה של המקדש', 'The Temple Lamp'),
    offer: L('ילד שאל את מנורת המקדש כדי לראות ינשופים בלילה, ואיבד אותה בגבעות. תמצאי אותה? אתנה כבר סלחה לו.',
      'A boy borrowed the temple lamp to watch owls at night and lost it in the hills. Will you find it? Athena has already forgiven him.'),
    remind: L('המנורה בגבעות סביב העיר. היא נוצצת בשמש.', 'The lamp is in the hills around the city. It glints in the sun.'),
    done: L('היא חזרה! הלילה האש תדלק שוב. קחי, ותודה.', "It's back! Tonight the flame burns again. Here, and thank you."),
    steps: [{ k: 'find', item: 'sacred_lamp', at: 'athenai', r0: 130, r1: 340, text: L('מצאי את מנורת המקדש בגבעות סביב אתונה', 'Find the temple lamp in the hills around Athens') }],
    reward: { items: [['potion_hp', 2], ['drachma', 30]] },
  },
  {
    id: 'q_tk_piraeus', giver: { place: 'piraeus', role: 'acolyte' }, lvl: 4,
    title: L('צדפים לפוסידון', 'Shells for Poseidon'),
    offer: L('לפני שהם מפליגים, המלחים משאירים צדף על המזבח של פוסידון. אבל הסרטנים על החוף צובטים כל מי שמתקרב. תגרשי חמישה?',
      "Before they sail, the sailors leave a shell on Poseidon's altar. But the crabs on the beach pinch anyone who comes near. Drive off five?"),
    remind: L('הסרטנים על החוף, ממש ליד הנמל.', 'The crabs are on the beach, right by the harbour.'),
    done: L('עכשיו אפשר לאסוף צדפים בשקט. שהים יהיה טוב אלייך.', 'Now the shells can be gathered in peace. May the sea be kind to you.'),
    steps: [{ k: 'kill', type: ['crab'], n: 5, at: 'piraeus', r: 500, text: L('גרשי 5 סרטנים על החוף ליד פיראוס', 'Drive off 5 crabs on the beach near Piraeus') }],
    reward: { items: [['potion_hp', 2], ['drachma', 30]] },
  },
  {
    id: 'q_tk_mytilene', giver: { place: 'mytilene', role: 'acolyte' }, lvl: 15,
    title: L('מיתר למוזות', 'A String for the Muses'),
    offer: L('בערב מנגנים כאן שירים למוזות, ומיתר של הנבל נקרע ועף ברוח לגבעות. תמצאי אותו? בלעדיו השיר נשמע עצוב.',
      'In the evening we play songs for the Muses here, and a lyre string snapped and blew away into the hills. Will you find it? Without it the song sounds sad.'),
    remind: L('המיתר בגבעות סביב העיר. הוא דק ומבריק.', 'The string is in the hills around town. It is thin and shiny.'),
    done: L('הנבל שלם! הערב נשיר גם בשבילך.', 'The lyre is whole! Tonight we will sing for you too.'),
    steps: [{ k: 'find', item: 'lyre_string', at: 'mytilene', r0: 120, r1: 360, text: L('מצאי את מיתר הנבל בגבעות סביב מיטילנה', 'Find the lyre string in the hills around Mytilene') }],
    reward: { items: [['potion_mp', 3], ['drachma', 50]] },
  },
  {
    id: 'q_tk_korinthos', giver: { place: 'korinthos', role: 'acolyte' }, lvl: 6,
    title: L('מים לאגן', 'Water for the Basin'),
    offer: L('בחג ממלאים את אגן המקדש ממעיין שעל הגבעה, והברכיים שלי כבר לא מה שהיו. תמלאי כד בשבילי?',
      'On feast days the temple basin is filled from a spring up on the hill, and my knees are not what they were. Will you fill a jug for me?'),
    remind: L('המעיין על הגבעה מחוץ לעיר. כד אחד מספיק.', 'The spring is on the hill outside town. One jug is enough.'),
    done: L('מים קרים ונקיים. האגן יהיה מלא בחג. תודה, באמת.', 'Cold, clean water. The basin will be full for the feast. Thank you, truly.'),
    steps: [
      { k: 'use', at: 'korinthos', r0: 140, r1: 380, shrine: true, give: [['spring_water', 1]],
        label: L('מלאי את הכד', 'Fill the jug'), msg: L('המים קרים וצלולים. הכד מלא.', 'The water is cold and clear. The jug is full.'),
        text: L('מלאי כד במעיין שעל הגבעה ליד קורינתוס', 'Fill a jug at the spring on the hill near Corinth') },
      { k: 'return', take: [['spring_water', 1]] },
    ],
    noReturn: true, expMul: .55,
    reward: { items: [['potion_mp', 2], ['drachma', 40]] },
  },
  {
    id: 'q_tk_thebai', giver: { place: 'thebai', role: 'acolyte' }, lvl: 8,
    title: L('משמרת לילה', 'Night Watch'),
    offer: L('עולי רגל ישנים על מדרגות המקדש, וזאבים מייללים ליד הדלת כל לילה. תגרשי חמישה? אז כולם יישנו בשקט.',
      'Pilgrims sleep on the temple steps, and wolves howl by the door every night. Drive off five? Then everyone can sleep.'),
    remind: L('הזאבים יוצאים רק בלילה, בגבעות סביב העיר.', 'The wolves only come out at night, in the hills around town.'),
    done: L('הלילה היה שקט כמו מקדש. קחי, ותנוחי קצת.', 'Last night was as quiet as a temple. Here, and get some rest.'),
    steps: [{ k: 'kill', type: ['wolf'], n: 5, at: 'thebai', r: 700, night: true, text: L('גרשי 5 זאבים בלילה ליד תבאי', 'Drive off 5 wolves at night near Thebes') }],
    reward: { items: [['potion_hp', 2], ['potion_mp', 1], ['drachma', 40]] },
  },
  {
    id: 'q_tk_sparta', giver: { place: 'sparta', role: 'acolyte' }, lvl: 12,
    title: L('הפרס של ארטמיס', "Artemis' Prize"),
    offer: L('בחג של ארטמיס הבנות רצות מרוץ, והזוכה מקבלת עור צבי רך. השנה אין לנו אף אחד. תביאי שלושה?',
      "At Artemis' feast the girls run a race, and the winner gets a soft deer hide. This year we have none. Bring three?"),
    remind: L('שלושה עורות צבי. הצבאים ביערות סביב ספרטה.', 'Three deer hides. The deer are in the woods around Sparta.'),
    done: L('שלושה! אז יהיו שלוש זוכות השנה. תודה.', 'Three! Then there will be three winners this year. Thank you.'),
    steps: [{ k: 'collect', item: 'deer_hide', n: 3, at: 'sparta', r: 800, text: L('אספי עורות צבי ביערות ליד ספרטה', 'Collect deer hides in the woods near Sparta') }],
    reward: { items: [['potion_mp', 2], ['drachma', 70]] },
  },
  {
    id: 'q_tk_knossos', giver: { place: 'knossos', role: 'acolyte' }, lvl: 12,
    title: L('הנחשים של האלה', "The Goddess' Snakes"),
    offer: L('האלה שלנו מחזיקה נחשים בידיים, ואנחנו מניחים לרגליה קשקשים כמנחה. הנחשים בחוף נושכים את הדייגים. תביאי שלושה קשקשים?',
      'Our goddess holds snakes in her hands, and we lay scales at her feet as an offering. The serpents on the shore bite the fishermen. Bring three scales?'),
    remind: L('שלושה קשקשים. הנחשים בחופים ליד קנוסוס.', 'Three scales. The serpents are on the shores near Knossos.'),
    done: L('יפים ונוצצים. הדייגים יודו לך, וגם אני.', 'Beautiful and shining. The fishermen thank you, and so do I.'),
    steps: [{ k: 'collect', item: 'serpent_scale', n: 3, hunt: ['serpent'], at: 'knossos', r: 750, text: L('אספי קשקשי נחש ליד קנוסוס', 'Collect serpent scales near Knossos') }],
    reward: { items: [['potion_hp', 2], ['drachma', 60]] },
  },
  {
    id: 'q_tk_delphoi', giver: { place: 'delphoi', role: 'acolyte' }, lvl: 14,
    title: L('הרפיות מעל המקדש', 'Harpies over the Sanctuary'),
    offer: L('עולי הרגל מביאים עוגות דבש לאפולו, וההרפיות חוטפות אותן מהידיים. תבריחי ארבע? אפולו יעריך את זה.',
      'Pilgrims bring honey cakes for Apollo, and the harpies snatch them right out of their hands. Chase off four? Apollo will appreciate it.'),
    remind: L('ההרפיות מקננות בצוקים מעל דלפי.', 'The harpies nest on the cliffs above Delphi.'),
    done: L('העוגות מגיעות שוב אל המזבח. הנה משהו מהנשקייה של המקדש.', 'The cakes reach the altar again. Here is something from the temple armoury.'),
    steps: [{ k: 'kill', type: ['harpy'], n: 4, at: 'delphoi', r: 800, text: L('הבריחי 4 הרפיות ליד דלפי', 'Chase off 4 harpies near Delphi') }],
    reward: { forge: 1, items: [['potion_hp', 1]] },
  },
  {
    id: 'q_tk_larisa', giver: { place: 'larisa', role: 'acolyte' }, lvl: 15,
    title: L('הפסלון של אסקלפיוס', 'The Little Asclepius'),
    offer: L('פסלון של אסקלפיוס נפל מעגלה בדרך לכאן. החולים מתגעגעים אליו. תחפשי בשדות סביב העיר?',
      'A small statue of Asclepius fell off a cart on the way here. The sick miss him. Will you look in the fields around town?'),
    remind: L('הפסלון בשדות סביב לריסה. הוא קטן, תסתכלי טוב.', 'The statue is in the fields around Larisa. He is small, look carefully.'),
    done: L('הנה הוא! קצת שבור, אבל שלם בלב. תודה.', "There he is! A little chipped, but whole at heart. Thank you."),
    steps: [{ k: 'find', item: 'broken_statuette', at: 'larisa', r0: 140, r1: 420, text: L('מצאי את הפסלון בשדות סביב לריסה', 'Find the statue in the fields around Larisa') }],
    reward: { items: [['potion_hp', 3], ['drachma', 50]] },
  },
  {
    id: 'q_tk_rhodos', giver: { place: 'rhodos', role: 'acolyte' }, lvl: 16,
    title: L('האש של הליוס', "Helios' Flame"),
    offer: L('פעם בשנה מדליקים את אש המקדש מחדש, ממזבח על הגבעה שהשמש נוגעת בו ראשון. תביאי את הלפיד?',
      "Once a year the temple fire is lit anew, from an altar on the hill the sun touches first. Will you bring the torch?"),
    remind: L('המזבח על הגבעה מחוץ לעיר. הדליקי שם ותחזרי.', 'The altar is on the hill outside town. Light it there and come back.'),
    done: L('אש חדשה ונקייה. השנה תהיה טובה. קחי.', 'A fresh, clean fire. It will be a good year. Here.'),
    steps: [
      { k: 'use', at: 'rhodos', r0: 160, r1: 420, shrine: true,
        label: L('הדליקי את הלפיד', 'Light the torch'), msg: L('הלפיד נדלק בלהבה זהובה ושקטה.', 'The torch catches with a quiet, golden flame.'),
        text: L('הדליקי לפיד במזבח שעל הגבעה ליד רודוס', 'Light a torch at the altar on the hill near Rhodes') },
    ],
    expMul: .55,
    reward: { items: [['potion_mp', 3], ['drachma', 80]] },
  },
  {
    id: 'q_tk_pella', giver: { place: 'pella', role: 'acolyte' }, lvl: 19,
    title: L('יין לדיוניסוס', 'Wine for Dionysus'),
    offer: L('החג של דיוניסוס קרוב, והיין הכי טוב בא מדיון. הסוחר שם כבר יודע. תביאי לי נאד אחד?',
      'The feast of Dionysus is near, and the best wine comes from Dion. The merchant there already knows. Bring me one wineskin?'),
    remind: L('הסוחר בדיון, למרגלות האולימפוס.', 'The merchant is in Dion, at the foot of Olympus.'),
    done: L('איזה ריח! דיוניסוס יחייך השנה. קחי, ותודה.', 'What a smell! Dionysus will smile this year. Here, and thank you.'),
    steps: [
      { k: 'talk', who: { place: 'dion', role: 'merchant' }, give: [['wine_skin', 1]],
        line: L('בשביל המקדש בפלה? הנה, הכי טוב שיש. ובזהירות בדרך.', 'For the temple in Pella? Here, the very best. And go carefully.'),
        text: L('קחי נאד יין מהסוחר בדיון', 'Get a wineskin from the merchant in Dion') },
      { k: 'return', take: [['wine_skin', 1]] },
    ],
    noReturn: true, expMul: .6,
    reward: { items: [['potion_hp', 2], ['potion_mp', 2], ['drachma', 120]] },
  },
  {
    id: 'q_tk_olympus', giver: { place: 'olympus', role: 'acolyte' }, lvl: 23,
    title: L('האח של הסטיה', "Hestia's Hearth"),
    offer: L('כאן למעלה עולי הרגל מביאים עצים לאח של הסטיה. אבל בלילות מפלצות משוטטות על המדרון, ואף אחד לא עולה. תפני את הדרך לילה אחד?',
      "Up here the pilgrims bring wood for Hestia's hearth. But at night monsters prowl the slopes, and no one climbs. Will you clear the way one night?"),
    remind: L('בלילה, על מדרונות האולימפוס. שמונה מספיקות.', 'At night, on the slopes of Olympus. Eight will do.'),
    done: L('הבוקר עלו שלושה עולי רגל עם עצים. האש בוערת. זה בשבילך.', 'Three pilgrims came up this morning with wood. The fire is burning. This is for you.'),
    steps: [{ k: 'kill', type: null, n: 8, at: 'olympus', r: 800, night: true, text: L('הביסי 8 מפלצות בלילה על מדרונות האולימפוס', 'Defeat 8 monsters at night on the slopes of Olympus') }],
    expMul: .7,
    reward: { forge: 2, items: [['potion_hp', 3], ['potion_mp', 3]] },
  },
  // round 19: the two giants at war on the road to the Acheron (giants.js): they ask for it themselves, and every step ends there.
  // round 22 (Roy): recommended level 50, and only at 50 can she take it (giants.js asks through quests.offer)
  {
    id: 'q_giants', ext: true, giver: { place: 'giants', role: 'giants' }, lvl: 50, noReturn: true, expMul: 1.3,
    title: L('על האש לענקים', 'A Barbecue for Giants'),
    offer: L('שני ענקים בגודל הר רבים ליד הדרך לאכרון, ושכחו כל דבר אחר. רק דבר אחד עצר אותם פעם: על האש עם נתח בשר ענק. נתח כזה יש לדמאליס, הפרה הזועמת שבמערה.',
      'Two mountain-sized giants are fighting by the road to the Acheron and have forgotten everything else. Only one thing ever stopped them: a barbecue with a giant cut of meat. Damalis, the furious heifer in the cave, has such a cut.'),
    steps: [
      { k: 'ext', id: 'cow', text: L('הביסי את דמאליס, הפרה הזועמת שבמערה', 'Defeat Damalis, the furious heifer in the cave') },
      { k: 'ext', id: 'drag', text: L('גררי את נתח הבשר אל הענקים', 'Drag the haunch to the giants') },
    ],
    reward: { forge: 3, items: [['drachma', 250], ['potion_hp', 3]] },
  },
];
// BETA ONLINE (Roy 27.10: "quests should give a bit more EXP"): every quest's EXP online x this (the tutorial's too,
// online/tutorial.js); the campaign x1. The server's EXP bucket grows to match (20261031140000_online_quest_exp_x15.sql).
export const ONLINE_QUEST_EXP = 1.5;
const QUEST_EXP = isOnline() ? ONLINE_QUEST_EXP : 1;
const BY = Object.fromEntries(Q.map((q) => [q.id, q]));
// BETA ONLINE (Roy 2.11: "change the quests so they fit ONLINE"): the side quests were levelled for the campaign (1-25, the
// Athens smith's at 3) while the online world's areas run 1-300 (Athens' monsters are level 8). Online only, a side quest's
// level follows the area its giver stands in (online/levels.js ANCHORS: the level the monsters round that place are made
// at): its giver's area level, plus how far it stood over the easiest quest of the same giver place in the campaign (at most
// 5: a harder errand stays a little harder), never under the area it sends her to fight in, nor under a quest it follows
// (`after`). Everything that
// reads q.lvl follows: the EXP (questExp below), the "recommended level" gate and the quest log, the forged weapon and the
// added piece (drops.js questGrade / questItem). The campaign's q.lvl is kept as q.lvlCampaign. A giver place without an
// anchor (the giants: their own level-50 fight, giants.js) keeps its level; the jobs' quests (addQuests) and the tutorial
// (online/tutorial.js) are levelled for their own halls and are not touched. The campaign is unchanged. (online/questlevels.js)
// It can be taken up to 3 levels under that (q.takeLvl, never under 1: Elaia's first quest is level 4 online, a new character
// takes it at 1); the EXP, the rewards and the "recommended level" stay at q.lvl. (Re-levelled quests only: not the giants.)
if (isOnline()) { const lv = onlineQuestLevels(Q); for (const q of Q) { q.lvlCampaign = q.lvl; q.lvl = lv[q.id]; if (anchored(q)) q.takeLvl = takeLevel(q.lvl); } }
function anchored(q) { return ONLINE_ANCHORS[q.giver?.place] != null; }
// the level she can take a quest at (q.takeLvl online, else its level)
const needOf = (q) => q.takeLvl ?? q.lvl;
function settle(q) {
  q.steps = q.steps.slice();
  if (!q.noReturn) q.steps.push({ k: 'return' });
  // an explicit return step may name what the giver takes back
  for (const s of q.steps) if (s.k === 'return' && s.take) q.take = [...(q.take || []), ...s.take];
  q.reward.exp = q.noExp ? 0 : Math.round(questExp(q.lvl, q.expMul || .45) * QUEST_EXP); // (pacing.js questExp: effort x (the level's bar + 40 on-level kills)) (noExp: the campaign's side quests, sidequests.js: no EXP at all)
}
for (const q of Q) settle(q);
// BETA ONLINE JOBS (js/online/jobquests.js): the jobs' quests join the table at run time, online only, before the Quests are
// made (a saved quest of an id the table does not know is dropped). Roy 05.12: the campaign's side quests (js/sidequests.js) join
// the same way, campaign only (never online)
export function addQuests(list) { for (const q of list) { if (BY[q.id]) continue; settle(q); Q.push(q); BY[q.id] = q; } }

const TXQ = {
  accepted: (q) => L(`משימה חדשה: <b>${q.title.he}</b>`, `New quest: <b>${q.title.en}</b>`),
  updated: (txt) => L(`<b>משימה עודכנה.</b> ${txt.he}`, `<b>Quest updated.</b> ${txt.en}`),
  complete: L('משימה הושלמה', 'Quest complete'),
  back: (name, place) => L(`חזרי אל ${name.he} ב${place.he}`, `Return to ${name.en} in ${place.en}`),
  skill: (s) => L(`כישור: ${s.name.he}`, `Skill: ${s.name.en}`),
  night: L('רק בלילה', 'Night only'),
  needLvl: (n) => reqWord(n) || L(`תחזרי אליי ברמה ${n}, יהיה לי משהו בשבילך.`, `Come back at level ${n}, I'll have something for you.`), // (Roy 05.12: the campaign names the chapter: reqword.js)
  recLvl: (n) => reqWord(n) || L(`רמה מומלצת ${n}`, `Recommended level ${n}`),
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
      if (o.claims && o.claims.some((c) => Math.hypot(c.x - x, c.z - z) < (c.r || 0) + 4)) continue; // Roy 10.11: not inside a building / scenery footprint another planner claimed
      if (o.coast && pass === 0) { const sd = T.coastDist(x, z); if (sd < 10 || sd > 55) continue; }
      if (pass === 0) { const h = T.heightAt(x, z), b = T.biomeAt(x, z, h); if (b === T.B.FOREST || b === T.B.PINE) continue; }
      return { x, z };
    }
  }
  return null;
}
const fromUV = (u, v) => ({ x: u * T.HALF, z: v * T.HALF });
// the steps another module runs (it says where they are, quests.ext[quest id](step), and moves them on with advanceExt):
// ext; and BETA ONLINE JOBS' trial (waves at a marked spot, in time), sneak (from mark to mark unseen) and job (an oath sworn),
// spec 15 (js/online/jobquests.js). No campaign quest uses the last three
const EXTK = new Set(['ext', 'trial', 'sneak', 'job']);
// the centre of a step's ground: a raw map point or a named place
const centreOf = (s) => (s.uv ? fromUV(s.uv[0], s.uv[1]) : s.at && P(s.at) ? { x: P(s.at).x, z: P(s.at).z } : null);

// (Roy 10.11 drew a kill / collect goal's ground as a red dashed ring on the map; Roy 11.11 took the ring away: a goal's
// monsters count anywhere, see onKill)
export class Quests {
  constructor(g, saved) {
    this.g = g;
    this.act = {}; this.done = new Set(saved?.done || []);
    // round 22 (Roy): a followed quest never takes the story's guide any more; it gets its own yellow arrow (`follow`).
    // Old saves said `tracking` for the same choice. main.js still asks `tracking` (it used to hand the quest the gold
    // arrow), which now always answers no, so the story's arrow stays the story's.
    this.tracked = saved?.tracked || null; this.follow = saved?.follow ?? true; this.guide = saved?.guide === 'giver' ? 'giver' : 'step';
    this.spots = { ...(saved?.spots || {}) };
    for (const [id, st] of Object.entries(saved?.act || {})) if (BY[id]) this.act[id] = { s: Math.min(st.s | 0, BY[id].steps.length - 1), n: st.n | 0, giver: st.giver || null, ...(st.x ? { x: { ...st.x } } : {}) };
    if (this.tracked && !this.act[this.tracked]) this.tracked = Object.keys(this.act)[0] || null;
    this.placed = new Map(); // step anchors made this session: chests, shrines, offering spots, lost things
    this.hunters = []; this.huntT = 3; this.acc = 0; this.markAcc = 0; this.busy = false;
    this.ext = {}; // quest id -> (step) => where an `ext` step is done (registered by the module that runs it)
    this.lockShown = new Set(); // shopkeepers show a quest above V's level once a visit, then open the shop
    this.heads = null; this.goal = null; // the ? and ! over the folk, and the followed quest's "go here" mark (marks.js, built lazily)
    g.onVillager = (npc, on) => { if (on) this.hookNpc(npc); };
    for (const npc of g.villagers?.values?.() || []) this.hookNpc(npc);
    for (const id of Object.keys(this.act)) this.enterStep(BY[id], true);
  }
  // ------------------------------------------------------------ who is who
  storyOpen() { const s = this.g.story; return !!s && s.ch !== 'prologue'; }
  // a town without the giver's trade has its elder stand in for her. Only for a townsfolk trade: a giver no town has (the
  // jobs' Chiron and the masters, js/online/jobquests.js) is never stood in for (Roy 3.11: Elaia's elder wore the mark of
  // Chiron's quests, and the tracker's way back to "the giver" led to the elder, who has nothing to do with them)
  folkRole(role) {
    if (!this.folkRoles?.size) { const R = new Set(); for (const S of [...(this.g.poiTowns || []), ...(this.g.poiHamlets || [])]) for (const f of S.folk || []) R.add(f.role); this.folkRoles = R; }
    return this.folkRoles.has(role);
  }
  roleIn(npc, who) { return npc.S?.folk?.some((f) => f.role === who.role) || !this.folkRole(who.role) ? who.role : 'elder'; }
  isWho(npc, who) { return !!who && npc.place === who.place && npc.role === this.roleIn(npc, who) && (npc.f?.i ?? 0) === 0; }
  available(q) {
    const H = this.g.hero;
    if (q.ext) return false;
    return this.storyOpen() && (!q.story || this.g.story?.done?.has(q.story)) && (!q.flag || this.flagOk(q)) && !this.done.has(q.id) && !this.act[q.id] && (q.after || []).every((a) => this.done.has(a)) && H && (H.gateLevel ?? H.level) >= needOf(q);
  }
  // Roy 05.12 (campaign side quests, sidequests.js N2): a quest gated on a choice made in a chapter. q.flag: [key, value] (that
  // campaign flag, g.flags, holds that value) or a key alone (the flag is set). q.vary: { flag | beat, offer, done, remind } other
  // words once that flag is set or that story beat is done (vary() picks them; none: the quest's own)
  flagOk(q) { const f = Array.isArray(q.flag) ? q.flag : [q.flag], v = this.g.flags?.[f[0]]; return f.length > 1 ? v === f[1] : !!v; }
  // Roy 05.12 (N1): a story person in a town (q.face, a NAMES key: Myrine, Philon, Doros) speaks as the giver of her quest (talk below)
  vary(q, k) { const V = q.vary; if (V && V[k] && (V.flag ? !!this.g.flags?.[V.flag] : this.g.story?.done?.has?.(V.beat))) return V[k]; return q[k]; }
  soon(q) { // offered once the level is there
    const H = this.g.hero;
    if (q.ext) return false;
    return this.storyOpen() && (!q.flag || this.flagOk(q)) && !this.done.has(q.id) && !this.act[q.id] && (q.after || []).every((a) => this.done.has(a)) && H && (H.gateLevel ?? H.level) < needOf(q);
  }
  get tracking() { return false; } // main.js: the story's gold arrow is never handed to a quest (see `follow`)
  step(q) { const st = this.act[q.id]; return st ? q.steps[st.s] : null; }
  // Parallel objectives: a run of kill / collect steps one after another ("kill deer AND boars") is one set of goals that
  // count in any order; the quest moves on once every one of them is met. A lone kill / collect step is a set of one.
  // st.s is the first step of the open set (its count is st.n); the others' kill counts are st.x[index].
  openSteps(q) {
    const st = this.act[q.id]; if (!st) return [];
    const fight = (s) => s && (s.k === 'kill' || s.k === 'collect');
    let e = st.s + 1; if (fight(q.steps[st.s])) while (fight(q.steps[e])) e++;
    const out = []; for (let i = st.s; i < e; i++) out.push(i); return out;
  }
  // Roy 11.11 ("no required order between objectives: any objective can progress at any time"): every kill / collect
  // objective of a quest under way counts from the start, the open set and every one still ahead of it (a kill ahead keeps
  // its count in st.x[index] and brings it along when the quest gets there; a goal already met is passed at once)
  countSteps(q) {
    const st = this.act[q.id]; if (!st) return [];
    const out = this.openSteps(q);
    for (let i = (out[out.length - 1] ?? st.s) + 1; i < q.steps.length; i++) if (q.steps[i].k === 'kill' || q.steps[i].k === 'collect') out.push(i);
    return out;
  }
  countOf(q, i) { const st = this.act[q.id]; return !st ? 0 : i === st.s ? st.n : (st.x?.[i] | 0); }
  stepMet(q, i) {
    const s = q.steps[i];
    if (s?.k === 'kill') return this.countOf(q, i) >= s.n;
    if (s?.k === 'collect') return this.g.hero.count(s.item) >= s.n;
    return false;
  }
  // the first open objective not yet met (the one the tracker names and the arrow points at), else the first
  focusOf(q) { const o = this.openSteps(q); return o.find((i) => !this.stepMet(q, i)) ?? o[0]; }
  checkGroup(q) {
    const o = this.openSteps(q), s = q.steps[o[0]];
    if (o.length && (s.k === 'kill' || s.k === 'collect') && o.every((i) => this.stepMet(q, i))) this.advance(q);
  }
  // ------------------------------------------------------------ level gates (round 22, Roy)
  levelOf(id) { return BY[id]?.lvl ?? 1; }
  // the scroll's Accept is locked under `need` (ui.js questOffer): online a quest she can already take (needOf) shows its
  // recommended level and is open, so the scroll is told her level is at least that
  offerLevel(q) { const lv = this.g.hero?.gateLevel ?? this.g.hero?.level ?? 1; // (gateLevel: rpg.js; the campaign's story over opens every quest)
    return lv >= needOf(q) ? Math.max(lv, q.lvl) : lv; }
  canTake(id) { const q = BY[id], H = this.g.hero; return !!q && !this.done.has(id) && !this.act[id] && !!H && (H.gateLevel ?? H.level) >= needOf(q); }
  // the quest offer as a scroll: "recommended level N" on every offer; below it Accept is locked. For an `ext` quest the
  // module that runs it asks here (giants.js: `await g.quests.offer('q_giants', 'giants')`) and the quest starts on Accept.
  async offer(id, who, giverName) {
    const q = BY[id], g = this.g; if (!q || this.act[id] || this.done.has(id) || !g.ui?.questOffer) return false;
    const ok = await g.ui.questOffer({ giver: who, title: q.title, text: q.offer, reward: this.rewardView(q), need: q.lvl, level: this.offerLevel(q) });
    if (!ok || !this.canTake(id)) return false;
    if (q.ext) return this.begin(id, giverName ?? who);
    this.accept(q, { name: giverName ?? null }); return true;
  }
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
  // round 33 (Roy): what floats over a quest-giver's head (and marks her on the map). Roy 06.11, MapleStory's model, one
  // mark a person, in this order: '?' (gold, pulsing) when a quest is done and she gives the reward (a hand-in, or a
  // delivery / talk step that ends with her), else '!' (gold, pulsing) when she has a new quest at V's level (available():
  // hero.level >= needOf(q), the scroll's own gate), else a still grey '?' (questSign 'wait') while a quest of hers is
  // under way and its requirements are not all met. A quest still above V's level shows nothing (no dim '!' any more).
  // questMark stays "something to do here now" (it hides the trade badge, poi.js).
  markNpc(npc) {
    let m = false, sign = null;
    const rank = { '?': 3, '!': 2, wait: 1 }, put = (k) => { if (!sign || rank[k] > rank[sign]) sign = k; };
    for (const q of Q) {
      const s = this.step(q), mine = this.isWho(npc, q.giver);
      if (s && s.k === 'return' && mine) { m = true; put('?'); }
      else if (s && s.k === 'talk' && this.isWho(npc, s.who)) { m = true; put('?'); }
      else if (s && mine) put('wait');
      else if (this.available(q) && mine) { m = true; put('!'); }
    }
    npc.questMark = m; npc.questSign = sign; npc.questLvl = 0;
  }
  refreshMarks() { for (const npc of this.g.villagers?.values?.() || []) if (npc.questHooked) this.markNpc(npc); this.g.ui?.setTracker?.(this.trackerRows()); }
  // Roy 10.11: where `who` is for a map mark or the arrow: the live person when loaded, else the post he stands on (poi.js npcHome, deterministic), else the town
  // (it was the live person or the town's middle: a mark that leapt a hundred metres whenever the town loaded or unloaded)
  whereIs(who) {
    const n = this.npcFor(who); if (n?.pos) return { x: n.pos.x, z: n.pos.z };
    const S = this.g.poiTowns?.find((q) => q.id === who.place), h = S && this.g.npcHome?.(who.place, this.roleIn({ S }, who));
    if (h) return h;
    const pl = P(who.place); return pl ? { x: pl.x, z: pl.z } : null;
  }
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
        if (s?.k === 'return' && this.isWho(npc, q.giver)) { await S.say(q.face || npc.key, this.vary(q, 'done') || this.vary(q, 'remind')); this.complete(q); return; }
      }
      for (const q of Q) { // a delivery
        const s = this.step(q);
        if (s?.k === 'talk' && this.isWho(npc, s.who)) {
          await S.say(s.face || npc.key, s.line); this.take(s.take); // (s.face: a side quest's story person, Roy 05.12 N1)
          for (const [id, n] of s.give || []) g.give(id, n);
          this.advance(q); return;
        }
      }
      for (const q of Q) { // a nudge
        if (this.act[q.id] && q.remind && this.isWho(npc, q.giver)) { await S.say(q.face || npc.key, this.vary(q, 'remind')); return; } // (a quest with no reminder line, the jobs' own: nothing to nudge with)
      }
      const q = Q.find((x) => this.available(x) && this.isWho(npc, x.giver));
      if (q) {
        const ok = await g.ui.questOffer({ giver: q.face || npc.key, title: q.title, text: this.vary(q, 'offer'), reward: this.rewardView(q), need: q.lvl, level: this.offerLevel(q) });
        if (ok) this.accept(q, q.face && NAMES[q.face] ? { name: NAMES[q.face].n } : npc); // (N1: the quest log names the story person)
        return;
      }
      // a quest above her level: the same scroll with "recommended level N" and Accept locked (round 22, Roy). A shopkeeper
      // shows it once a visit and then opens the shop as usual
      const later = Q.filter((x) => this.soon(x) && this.isWho(npc, x.giver)).sort((a, b) => a.lvl - b.lvl)[0];
      const shop = ['priest', 'weaponsmith', 'armourer', 'trader'].includes(npc.role);
      if (later && (!shop || !this.lockShown.has(later.id))) {
        this.lockShown.add(later.id);
        await g.ui.questOffer({ giver: later.face || npc.key, title: later.title, text: this.vary(later, 'offer'), reward: this.rewardView(later), need: later.lvl, level: g.hero.gateLevel ?? g.hero.level });
        if (!shop) return;
      }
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
    this.tracked = q.id; this.follow = true; this.guide = 'step';
    g.S.toast(TXQ.accepted(q), 3500);
    this.enterStep(q);
    this.checkCollect(q);
    this.refreshMarks(); g.autosave?.();
  }
  // an `ext` quest: started, asked about and moved on by the module that runs it (giants.js)
  begin(id, giverName) { const q = BY[id]; if (!q || this.act[id] || this.done.has(id)) return false; this.accept(q, { name: giverName }); return true; }
  extStep(id) { const q = BY[id], s = q && this.step(q); return EXTK.has(s?.k) ? s.id || s.k : null; } // (BETA ONLINE JOBS: trial / sneak / job are run like ext, by js/online/jobquests.js)
  advanceExt(id, stepId) { const q = BY[id]; if (q && this.extStep(id) === stepId) this.advance(q); }
  advance(q) {
    const st = this.act[q.id]; if (!st) return;
    this.leaveStep(q);
    st.s = this.openSteps(q).pop() + 1; st.n = st.x?.[st.s] | 0; // (a kill ahead already counted brings its count, Roy 11.11)
    if (st.x) { for (const k of Object.keys(st.x)) if (+k <= st.s) delete st.x[k]; if (!Object.keys(st.x).length) delete st.x; }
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
    if (this.tracked === q.id) { this.tracked = Object.keys(this.act)[0] || null; this.guide = 'step'; }
    g.ui.discover(q.title, TXQ.complete); g.S.sfx('quest_done');
    const R = q.reward;
    // round 28 (drops.js questGrade): the weapons and gear a quest names come in the quest's grade (mostly Normal, mid-tier ones
    // Epic, three Legendary); a quest that names none adds one of its level and grade
    const gr = questGrade(q); let gotGear = false;
    for (const [id, n, g0] of R.items || []) { // (g0: a grade the piece comes in at least, v31b)
      if (g.campGear && NAMED_K[id]) { g.give('drachma', 150 * (n || 1)); continue; } // Roy 10.12 (campaign): the weapons come 1 at a chapter's end + 2 a chapter (campgear.js), not from these errands: drachmas instead
      if (WEAPONS[id] || GEAR[id]) { gotGear = true; const gg = Math.max(gr, g0 | 0); g.give(gg ? withGrade(id, gg) : id, n); } else g.give(id, n);
    }
    // a weapon forged for her: around the quest's level, better the more `forge` says
    if (R.forge != null && R.forge > 0) { gotGear = true; g.give(g.campGear ? questItem(q) : rollWeapon(q.lvl + R.forge, Math.random, R.forge > 1, { grade: Math.max(gr, R.forge > 1 ? 1 : 0) }), 1); } // (Roy 03.12, campaign: its own weapons only; questItem is a piece there, drops.js)
    if (!gotGear && itemRoll()) g.give(questItem(q), 1); // (BETA ONLINE: the added piece is rare, drops.js DROPS.online; what a quest names or forges stays)
    if (R.skill) g.learnSkill(R.skill);
    if (R.ult) { g.hero.learn(R.ult); g.hero.setUlt(R.ult); g.hero.cds[R.ult] = 0; g.syncHud?.(true); const uk = actionKey('skill3') === '—' ? 'F' : actionKey('skill3'), ik = actionKey('skills') === '—' ? 'K' : actionKey('skills'); g.ui.toast?.(L(`כוח עליון חדש על ${uk}: <b>${SKILLS[R.ult].name.he}</b>. אפשר להחליף בין הכוחות בחלון הכישורים (${ik})`, `New ultimate on ${uk}: <b>${SKILLS[R.ult].name.en}</b>. Swap between them in the skills window (${ik})`), 6500); }
    if (R.exp) g.giveExp(R.exp, g.player?.pos);
    g.questReward?.(q); // Roy 05.12 (campaign side quests, sidequests.js): its gear, keepsakes, title, mount and world change
    // now and then a quest-giver adds something old they had lying about: a scroll with a hint of what is coming, or a map
    const roll = Math.random();
    if (roll < .18) g.give('treasure_map', 1); else if (roll < .42) g.give('lore_scroll', 1);
    this.refreshMarks(); g.autosave?.();
  }
  track(id, guide = 'step') {
    if (id === 'story') { this.follow = false; return true; } // the story always has its arrow: this only puts the yellow one away
    if (!this.act[id]) return false;
    if (guide === 'giver' && !this.atGiver(BY[id])) return false; // (Roy 05.11: the giver only once the quest is on its way back to him)
    this.tracked = id; this.follow = true; this.guide = guide === 'giver' && !BY[id]?.noReturn ? 'giver' : 'step'; return true; // (a quest that never goes back to its giver has no way back to show)
  }
  // Roy 05.11 (the quest helper): only the step she is on may be pointed at. The way back to the giver is that step only
  // once she is on it (a 'return' step); before that the giver is a step not reached yet, and a 'giver' guide saved earlier
  // falls back to the current step
  atGiver(q) { return !!q && !q.noReturn && !!this.act[q.id] && this.step(q)?.k === 'return'; }
  guideOf(q) { return this.guide === 'giver' && this.atGiver(q) ? 'giver' : 'step'; }
  // a step's anchor in the world: a chest, a shrine, an offering spot, a lost thing, a place to look at.
  // The first step keeps the quest's own key (older saves); later steps get their own.
  spotKey(q, s) { const i = q.steps.indexOf(s); return i <= 0 ? q.id : q.id + ':' + i; }
  spotFor(q, s) {
    const key = this.spotKey(q, s);
    if (this.spots[key]) return this.keepClear(key, this.spots[key]);
    let at = null;
    if (s.from === 'prev') { const i = q.steps.indexOf(s); if (i > 0) at = this.spotFor(q, q.steps[i - 1]); }
    else at = centreOf(s);
    if (!at) return null;
    if (s.fixed) { this.spots[key] = { x: Math.round(at.x * 10) / 10, z: Math.round(at.z * 10) / 10 }; return this.spots[key]; } // (Roy 05.12, side quests: a spot set by hand, her yard in Elaia: no search)
    const pl = s.at && !s.uv ? P(s.at) : null;
    const r0 = s.near && pl ? (pl.r || 40) * .5 + s.r0 : s.r0 ?? 0, r1 = s.near && pl ? (pl.r || 40) * .5 + s.r1 : s.r1 ?? 40;
    const seed = hashStr(key);
    const cl = s.yard ? (this.g.claims || []).filter((c) => Math.hypot(c.x - at.x, c.z - at.z) > (c.r || 0)) : this.g.claims; // (s.yard: a spot in the place's own yard, so the claim it stands in does not count) (g.claims: the footprints the town / scenery planners hold; the same list on every build, so the spot is the same every time)
    const sp = findSpot(seed + 7, at.x, at.z, r0, r1, { coast: s.coast, except: s.at, claims: cl }) || findSpot(seed + 99, at.x, at.z, r0, r1 * 1.6, { except: s.at, claims: cl });
    if (sp) this.spots[key] = { x: Math.round(sp.x * 10) / 10, z: Math.round(sp.z * 10) / 10 };
    return this.spots[key] ? this.keepClear(key, this.spots[key]) : null;
  }
  // Roy 10.11 (the marked spot "is not there"): the wild trees keep off a quest's spot (a chest, a shrine, a lost thing), as they keep off
  // every other planner's yard (chunks.reserve), once per spot; a chunk already built keeps what it has
  keepClear(key, sp) {
    const R = (this.cleared ||= new Set());
    if (!R.has(key)) { R.add(key); try { this.g.world?.chunks?.reserve?.(sp.x, sp.z, 4.5); } catch { /* no world yet */ } }
    return sp;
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
      const st = this.act[q.id]; if (!st) continue;
      let counted = false;
      for (const i of this.countSteps(q)) { // every objective of the quest counts the kill, in any order (Roy 11.11)
        const s = q.steps[i];
        if (s.k === 'kill') {
          if (this.countOf(q, i) >= s.n) continue; // (a goal already met takes no more)
          if (s.type ? !isKind(s.type, e) : e.animal) continue; // "any monster" never counts a sheep
          if (s.night && !g.world.sky.isNight) continue;
          // (no ground: Roy 11.11, "killing a boar counts anywhere"; the step's place only guides the arrow and the hunts)
          if (i === st.s) st.n++; else (st.x ||= {})[i] = (st.x[i] | 0) + 1;
          counted = true;
        } else if (s.k === 'collect' && e.questHunt === q.id && (!s.hunt || isKind(s.hunt, e)) && Math.random() < .45) {
          g.dropLoot?.(s.item, 1, e.pos.x + .6, e.pos.z + .4); // the hunted ones carry what the quest asks for more often
        }
      }
      if (counted) { this.checkGroup(q); if (this.act[q.id] === st) g.autosave?.(); }
    }
  }
  // Roy 3.11 ("if you need to kill a specific monster, up to level 20 at least, it should really mark the monster, not only
  // the area"): what the open kill and hunt steps of quests of level MARK_LVL and under (online: the re-levelled q.lvl) ask
  // for, for the marks over those monsters' heads (mobmarks.js). A kill step by onKill's own rule: its kinds (isKind), at
  // night when it says so, anywhere (Roy 11.11); a hunt (collect) step's quarry while she still needs what it drops.
  // A step for "any monster" (no kinds) marks nothing: every monster would wear one. Only while the step is unfinished.
  markGoals() {
    const out = [], H = this.g.hero;
    for (const id of Object.keys(this.act)) {
      const q = BY[id]; if (!this.step(q) || !(q.lvl <= MARK_LVL || q.jobs)) continue;
      for (const i of this.countSteps(q)) {
        const s = q.steps[i];
        if (s.k === 'kill' && s.type?.length && this.countOf(q, i) < s.n) out.push({ q: id, types: s.type, night: !!s.night, c: null, r: 0 });
        else if (s.k === 'collect' && s.hunt?.length && (H?.count(s.item) ?? 0) < s.n) out.push({ q: id, types: s.hunt, night: false, c: null, r: 0 });
      }
    }
    return out;
  }
  // does this monster count toward one of those goals now (another player's own quarry, which she cannot fight, never does)
  markHit(goals, e, night = !!this.g.world?.sky?.isNight) {
    if (!e || e.dead || e.animal || (e.netPriv && e._netSpawned)) return false;
    for (const G of goals) if ((!G.night || night) && isKind(G.types, e) && (!G.c || Math.hypot(e.pos.x - G.c.x, e.pos.z - G.c.z) <= G.r)) return true;
    return false;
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
  checkCollect(q) { this.checkGroup(q); }
  // ------------------------------------------------------------ the marks in the world (round 33, Roy; marks.js)
  // a gold '!' (to take) / '?' (to hand in), a still grey '?' (under way) or a dim '!'+level over each quest-giver near V,
  // and the followed quest's next spot under the big gold "go here" mark: the quest's own, beside the story's, never
  // instead of it. A followed quest that leads to a person (a delivery, the way back) shows no ground mark: her '?' marks
  // her, from further off.
  drawSigns(dt) {
    const g = this.g, p = g.player; if (!g.scene || !p) return;
    const show = !g.cutscene && g.state === 'play' && !p.dead && !g.world?.realm;
    const tg = show ? this.markTarget() : null, dd = tg ? Math.hypot(tg.x - p.pos.x, tg.z - p.pos.z) : 0;
    let tgWho = null;
    const near = [];
    if (show) for (const v of g.villagers?.values?.() || []) {
      if (v.pos === tg) tgWho = v;
      if (v.tutSign || !v.questSign || v.hidden || !v.rig?.root?.visible) continue;
      const d = Math.abs(v.pos.x - p.pos.x) + Math.abs(v.pos.z - p.pos.z); if (d < (v.pos === tg ? 120 : v.questSign === 'wait' ? 30 : 56)) near.push([d, v, v.questSign, v.pos]);
    }
    // BETA ONLINE (Roy 05.11): people who are not townsfolk but give quests (online/startisle/guide.js g.questFolk: the
    // starting island's) wear the same marks; each has pos, rig and questSign
    if (show) for (const v of g.questFolk?.() || []) {
      if (!v.questSign || !v.rig?.root?.visible) continue;
      if (tg && Math.hypot(v.pos.x - tg.x, v.pos.z - tg.z) < 1.5) tgWho = v;
      const d = Math.abs(v.pos.x - p.pos.x) + Math.abs(v.pos.z - p.pos.z); if (d < (tgWho === v ? 120 : v.questSign === 'wait' ? 30 : 56)) near.push([d, v, v.questSign, v.pos]);
    }
    // round 23 (Roy): the tutorial's sellers (story.js sets npc.tutSign until V buys there) wear a '!' from further off
    // (a story errand: round 33), over the temple door when the priest keeps shop inside; only those, never every seller
    if (show) for (const v of tutSellers(g)) {
      const at = tutSpot(v); if (!v.inside && (v.hidden || v.rig?.root?.visible === false)) continue;
      const d = Math.abs(at.x - p.pos.x) + Math.abs(at.z - p.pos.z); if (d < 90) near.push([d - 1000, v, '?', at]); // first in line (Roy 06.11: the gold '?': the errand ends with her)
    }
    near.sort((a, b) => a[0] - b[0]);
    const t0 = g.time || 0, yaw = g.cam?.yawCur ?? Math.PI / 4, H = (this.heads ||= new HeadMarks(10));
    const boost = show && markBoost(g); // the starting island up to level 3 (Roy 06.11, marks.js)
    H.begin();
    for (const [, v, kind, at] of near) {
      // above the head, and a trade's dim mark above her gold talk diamond (main.js); a priest inside her temple: over the
      // spot at the door where her diamond floats
      let head = v.inside && v.badge ? v.badge.position.y + .35 : (v.pos.y || g.world.ground(v.pos.x, v.pos.z)) + (v.rig?.markH ?? 2.55 * (v.rig?.s?.scale || 1)) - .05; // (markH: a rig whose head is not where its scale says, the online masters: masterrigs.js)
      if (!v.inside && g.overRoof) head = g.overRoof(v, at.x, at.z, head); // v31 (Roy): over a stall's roof, not up through it
      if (kind === 'lock') continue; // (no mark for a quest above her level: Roy 06.11)
      if (!markers.ask(v.pos, at.x, at.z, kind, 0, t0)) continue; // (one mark per spot: marks.js markers)
      H.put(g.scene, kind, at.x, head, at.z, t0, yaw, 0, at.x * .7, at === v.pos && v.rig?.root ? v.rig.root.rotation.y : null, // turned the way she looks (Roy)
        { boost, gy: v.inside ? null : v.pos.y || g.world.ground(at.x, at.z) });
    }
    H.end();
    // the followed quest's next spot (a place, a thing, a monster's grounds): the quest arrow over the ground mark
    const goal = (this.goal ||= new GoalMark()), on = !!tg && !tgWho && dd > 2.4 && dd < 90;
    let headH = null; // a villager standing on the spot: the arrow over his head, and his "?" claims the spot
    if (on) for (const f of g.talkFolk || []) {
      if (!f.rig?.root?.visible || !f.pos || Math.abs(f.pos.x - tg.x) + Math.abs(f.pos.z - tg.z) > 1.5) continue;
      headH = (f.rig.markH ?? 2.55 * (f.rig.s?.scale || 1)) - .05; markers.ask(f.pos, f.pos.x, f.pos.z, '?', 0, t0);
      break;
    }
    goal.update(g.scene, on ? tg : null, on ? g.world.ground(tg.x, tg.z) : 0, t0, dt, yaw, boost, headH);
  }
  update(dt) {
    const g = this.g, p = g.player?.pos;
    if (!p) return;
    this.drawSigns(dt);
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
      const q = BY[id]; if (!this.step(q)) continue;
      const open = this.openSteps(q).filter((i) => !this.stepMet(q, i)), s = q.steps[open[Math.floor(Math.random() * open.length)] ?? this.act[id].s]; // (one of the unmet goals, by turns)
      const types = s.hunt || (s.k === 'kill' ? s.type : null);
      const c = centreOf(s);
      if (!types || !c || !s.r || s.herd) continue;
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (d > s.r || (s.night && !g.world.sky.isNight)) continue;
      if (this.hunters.filter((e) => e.questHunt === q.id).length >= 3) continue;
      const near = g.enemies.filter((e) => !e.dead && isKind(types, e) && !(e.netPriv && e._netSpawned) && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 45).length; // (online: the land's own boars count, online/bestiary.js obBody; another player's own quarry, which she cannot fight, does not)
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
    const g = this.g, s = this.step(q) && q.steps[this.focusOf(q)];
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
    if (s.k === 'talk') return this.whereIs(s.who);
    if (s.k === 'return') return this.whereIs(q.giver);
    if (EXTK.has(s.k)) return this.ext[q.id]?.(s) || null;
    return null;
  }
  // true when an active quest's guided spot (its giver on the way back, else its target) lies within r of (x, z)
  needsAt(x, z, r = 3) {
    for (const id in this.act) {
      const q = BY[id]; if (!q) continue;
      let at = null;
      try { at = this.atGiver(q) ? this.giverAt(q) : this.targetOf(q); } catch { at = null; }
      if (at && Math.hypot(at.x - x, at.z - z) < r) return true;
    }
    return false;
  }
  // where the one who sent V is waiting: the live villager if he is loaded, otherwise his town
  giverAt(q) { return this.whereIs(q.giver); }
  markTarget() {
    if (!this.follow || !this.tracked || !this.act[this.tracked]) return null;
    const q = BY[this.tracked];
    const tg = this.guideOf(q) === 'giver' ? this.giverAt(q) : this.targetOf(q);
    return tg && !tg.inside ? tg : null;
  }
  stepText(q) {
    const s = this.step(q) && q.steps[this.focusOf(q)]; if (!s) return null;
    if (s.k === 'return') {
      const st = this.act[q.id], pl = P(q.giver.place);
      return TXQ.back(st.giver || L('נותן המשימה', 'the quest giver'), pl?.name || L('', ''));
    }
    return s.text;
  }
  progressOf(q) {
    const st = this.act[q.id], fi = st && this.focusOf(q), s = st && q.steps[fi]; if (!s || !st) return null;
    if (s.k === 'kill') return `${Math.min(s.n, this.countOf(q, fi))}/${s.n}`;
    if (EXTK.has(s.k) && s.n > 1) return `${st.n}/${s.n}`;
    if (s.k === 'collect') return `${Math.min(s.n, this.g.hero.count(s.item))}/${s.n}`;
    return null;
  }
  rewardView(q) {
    const R = q.reward, items = [];
    for (const [id, n, g0] of R.items || []) {
      const d = WEAPONS[id] || GEAR[id] || ITEMS[id]; if (!d) continue;
      const gd = (WEAPONS[id] || GEAR[id]) ? withGrade(id, Math.max(questGrade(q), g0 | 0)) : id, dd = WEAPONS[gd] || GEAR[gd] || d;
      items.push({ id: gd, name: dd.name, rarity: dd.rarity || 'common', count: n });
    }
    for (const id of R.gear || []) { const d = WEAPONS[id] || GEAR[id]; if (d) items.push({ id, name: d.name, rarity: d.rarity || 'common', count: 1 }); } // (Roy 05.12: a side quest's named piece, sidequests.js)
    for (const s of q.steps) if (s.k === 'chest') for (const [id, n] of s.items) {
      const d = WEAPONS[id] || GEAR[id]; if (d) items.push({ id, name: d.name, rarity: d.rarity || 'common', count: n });
    }
    return { exp: R.exp, items, text: R.skill && SKILLS[R.skill] ? TXQ.skill(SKILLS[R.skill]) : R.note || null }; // (R.note: a side quest's keepsake / title line)
  }
  // the quest panel (round 22, Roy: "a shopping list"): every open quest with all of its steps, the ones behind her ticked,
  // the current one with its count, the ones ahead greyed
  stepsOf(q) {
    const st = this.act[q.id]; if (!st) return [];
    const back = () => TXQ.back(st.giver || L('נותן המשימה', 'the quest giver'), P(q.giver.place)?.name || L('', ''));
    const open = this.openSteps(q), fi = this.focusOf(q), many = open.length > 1;
    return q.steps.map((s, i) => {
      const inSet = open.includes(i), fight = s.k === 'kill' || s.k === 'collect', ahead = fight && i > st.s && !inSet;
      const met = ((many && inSet) || ahead) && this.stepMet(q, i); // (an objective ahead counts already, Roy 11.11)
      const have = s.k === 'kill' ? Math.min(s.n, this.countOf(q, i)) : s.k === 'collect' ? Math.min(s.n, this.g.hero.count(s.item)) : 0;
      const prog = fight ? `${have}/${s.n}` : null;
      return {
        text: i === fi ? this.stepText(q) : s.k === 'return' ? back() : s.text,
        done: i < st.s || met, cur: inSet && !met, night: !!s.night,
        // Roy 11.11: an objective under way (some of its count done, not all) shows its circle yellow; one not started, empty
        started: i >= st.s && !met && (fight ? have > 0 : EXTK.has(s.k) && i === st.s && s.n > 1 && st.n > 0),
        progress: inSet ? (many ? prog : this.progressOf(q)) : ahead ? prog : s.n > 1 && i > st.s ? `0/${s.n}` : null,
      };
    });
  }
  trackerRows() {
    const ids = Object.keys(this.act).sort((a, b) => (b === this.tracked) - (a === this.tracked));
    return ids.map((id) => {
      const q = BY[id], s = this.step(q), on = id === this.tracked && this.follow;
      return {
        id, title: q.title, text: this.stepText(q), progress: this.progressOf(q), tracked: on, night: !!s?.night,
        giver: this.act[id].giver || L('נותן המשימה', 'the quest giver'), giverPlace: P(q.giver.place)?.name || null, back: !q.noReturn, // (back false: no way back to show for a quest that never goes back)
        toGiver: on && this.guideOf(q) === 'giver', ready: this.atGiver(q), steps: this.stepsOf(q),
      };
    });
  }
  list() {
    const out = [];
    const sg = this.g.story?.target?.();
    if (sg) out.push({ id: 'story', main: true, title: TXQ.story, text: sg.name, tracked: !this.follow });
    for (const id of Object.keys(this.act)) {
      const q = BY[id], st = this.act[id];
      out.push({
        id, title: q.title, giver: st.giver, text: q.offer, tracked: this.follow && this.tracked === id, done: false,
        steps: q.steps.map((s, i) => ({ text: i === st.s ? this.stepText(q) : s.k === 'return' ? TXQ.back(st.giver || L('', ''), P(q.giver.place)?.name || L('', '')) : s.text, done: i < st.s })).filter((s, i) => i <= st.s),
        progress: this.progressOf(q), reward: this.rewardView(q),
      });
    }
    for (const id of this.done) { const q = BY[id]; if (q) out.push({ id, title: q.title, text: q.offer, done: true, reward: this.rewardView(q) }); }
    return out;
  }
  // the map's quest marks (round 22, Roy; MapleStory's way since 3.11): '?' ('qturn') on the person an open quest leads
  // back to (a hand-in, a delivery), the quest arrow ('quest', Roy 06.11) where the followed quest's step is (it rides the minimap's rim), '!'
  // ('qoffer') on a giver with a quest V can take (a quest still above her level is not shown: Roy, 27.10)
  mapMarkers() {
    const g = this.g, out = [], seen = new Set();
    for (const id of Object.keys(this.act)) {
      const q = BY[id], tg = this.targetOf(q); if (!tg) continue;
      const on = id === this.tracked && this.follow, s = this.step(q);
      // round 33: a quest under way shows on the map only as the followed goal, or once it leads to a person ('?')
      const turn = s?.k === 'return' || s?.k === 'talk';
      if (!on && !turn) continue;
      out.push({ id: 'q_' + id, kind: turn ? 'qturn' : 'quest', x: tg.x, z: tg.z, name: t(q.title), sub: t(this.stepText(q) || ''), known: true, tracked: on, qnext: on && this.guideOf(q) !== 'giver' });
    }
    if (this.follow && this.act[this.tracked] && this.guideOf(BY[this.tracked]) === 'giver') {
      const q = BY[this.tracked], at = this.giverAt(q);
      const same = at && out.find((m) => m.id === 'q_' + q.id && Math.hypot(m.x - at.x, m.z - at.z) < 1); // (on her way back the step's mark is the giver's: one mark, not two)
      if (same) Object.assign(same, { tracked: true, qnext: true });
      else if (at) out.push({ id: 'qg_' + q.id, kind: this.step(q)?.k === 'return' ? 'qturn' : 'qwait', x: at.x, z: at.z, name: t(q.title), sub: t(this.stepText(q) || ''), known: true, tracked: true, qnext: true });
    }
    // a giver: the mark stands on her once she is about; from far away it marks her town (one mark a town: a quest she
    // can take wins over one she can't yet). Close by with no giver in sight there is nothing to point at, so no mark.
    const me = g.player?.pos;
    // Roy, 27.10: a quest above her level is not on the map at all; its mark appears when she reaches the level
    // (the dim '!' with a level, 'qlock', is no longer drawn)
    const offers = Q.filter((q) => this.available(q));
    for (const q of offers) {
      const pl = P(q.giver.place); if (!pl || !g.discovered?.has(q.giver.place)) continue;
      const lock = false;
      const n = this.npcFor(q.giver), far = !me || Math.hypot(me.x - pl.x, me.z - pl.z) > 300;
      const at = n && !n.hidden && n.pos ? n.pos : far ? this.whereIs(q.giver) || pl : null, key = n && !n.hidden ? n.key || q.giver.place + ':' + q.id : q.giver.place;
      if (!at || seen.has(key) || (!n && seen.has(q.giver.place))) continue;
      if (n && (n.questSign === '?' || n.questSign === 'wait')) continue; // her own open quest marks her already
      seen.add(key); seen.add(q.giver.place);
      out.push({ id: 'qa_' + key, kind: lock ? 'qlock' : 'qoffer', lvl: lock ? q.lvl : 0, x: at.x, z: at.z, name: t(TXQ.where(q)), sub: lock ? `${t(TXQ.recLvl(q.lvl))} · ${t(pl.name)}` : t(pl.name), known: true });
    }
    // an `ext` quest on offer: where its module says (giants.js: the giants themselves, until she has met them)
    for (const q of Q) {
      if (!q.ext || this.act[q.id] || this.done.has(q.id) || !this.storyOpen()) continue;
      const o = this.extOffer?.[q.id]?.(); if (!o) continue;
      if ((g.hero?.gateLevel ?? g.hero?.level ?? 1) < needOf(q)) continue; // above her level: not on the map until she is there (Roy, 27.10)
      out.push({ id: 'qa_' + q.id, kind: 'qoffer', lvl: 0, x: o.x, z: o.z, name: t(TXQ.where(q)), sub: t(o.sub), known: true });
    }
    return out;
  }
  state() {
    const act = {};
    for (const [id, st] of Object.entries(this.act)) act[id] = { s: st.s, n: st.n, giver: st.giver, ...(st.x ? { x: { ...st.x } } : {}) };
    return { act, done: [...this.done], tracked: this.tracked, follow: this.follow, tracking: this.follow, guide: this.guide, spots: this.spots };
  }
}
export const QUESTS = Q;
