// BETA ONLINE JOBS, phase 7 (Roy's jobs spec 15.2 "warrior, Kallimachos"; Hippolyta since Roy 06.11, 15.7 "the ultimate trial", 16 "shops", 6.6): the
// warrior's road from job 2 to job 5, ONLINE ONLY (main.js installs it after jobs/warrior.js, only online). Its quests join the
// table before the Quests are made (quests.js addQuests); their own steps are run here, like jobquests.js runs its own.
//   q_job_war_2  (40, Olympia, ~50 min)  20 wild centaurs round Olympia · 6 Arcadian bear hides · a duel with the Shade of Milo of
//                Croton in the stadium (an elite) · back to Hippolyta, who raises her to Myrmidon
//   q_job_war_3  (80, Dion / Pella, 1.5-2 h)  40 creatures round Dion by night (Roy 11.11: was 30) · the spear Achilles lost, in a guarded chest at the
//                foot of Olympus · Gegenes by Pella (an elite) · "Line of Marathon": 5 waves on the plain in 6 minutes · back
//   q_job_war_4  (150, Samos / Kastoria, ~3 h)  Enyo's words · 60 creatures on Samos (Roy 11.11: was 40) · 5 Bronze of Ares from elites · the Arena
//                of Ares: 5 waves, then Phobos and Deimos (a pair of bosses) · back
//   q_job_war_5  (200, Mytilene -> Hephaistia, 4-6 h)  the forge at Hephaistia · the echo of the Nemean Lion (boss) · the echo
//                of the Hydra (boss: a head cut regrows unless the next blow follows fast or burns) · Cerberus at 200 · back
//   q_ult_war_N  (15.7, at each ultimate's level, ~15-20 min) a champion of the region (an elite of its level) · back: then
//                Hippolyta teaches the ultimate at the temples' price x1.5 (7.3); Enyo shows it, but does not sell it
//   the master   Hippolyta takes "Advance to job N" over for the warrior (jobplaces.js g.jobMasterHooks): the road first
//   the shops    Enyo: the ultimates go to Hippolyta; Lykos: the heavy sets' armour of her level (6.6: "the warrior uses the
//                existing heavy sets": Cyclopean Stone 15, Sparta 45, Olympian 90, Titans 180, Athena 200, Nemesis 230)
// Deviation: the spec's "inner room" arenas (Arena of Ares, Cerberus) are open-air arenas ringed with columns at their places.
import * as THREE from '../../three.module.min.js';
import * as T from '../../terrain.js';
import { L } from '../../text.js';
import { t } from '../../i18n.js';
import { ITEMS, SKILLS, iconFor, itemLevel } from '../../weapons.js';
import { addQuests } from '../../quests.js';
import { Enemy } from '../../entities.js';
import { Shops, markLevelReq } from '../../shops.js';
import { TEMPLE_PRICE } from '../../skillcat.js';
import { BASES, BASE_IDS, makeId, resolve } from '../../catalog.js';
import { drachmaPrice } from '../../drops.js';
import { gradeIndex } from '../../progress.js';
import { audio } from '../../audio.js';
import { WAR, ULTS } from './warrior_data.js';
import { longTrial } from './ult_long.js';
import { priceOf } from '../skillecon.js';
// (bosscaves.js is loaded on install, online only: a static import here would load it in the campaign too, as in mage_quests.js)
let BC = null;

const TAU = Math.PI * 2;
const sfx = (n, o) => { try { audio.sfxPlay?.(n, o); } catch { /* audio not started */ } };
const back = { k: 'ext', id: 'back', text: L('חזרי להיפוליטה בשדה מרתון', 'Go back to Hippolyta on the Plain of Marathon') };
const giver = { place: 'marathon', role: 'kallimachos' };
export const ULT_PRICE = (id) => priceOf(id); // the skill economy (Roy 30.10): an ultimate x2 after its ~2 h trial (skillecon.js; 7.3 was x1.5)
const HEAVY_SETS = ['cyclops', 'sparta', 'olympian', 'titans', 'athena', 'nemesis'];
const ARMOUR = new Set(['helmet', 'body', 'boots', 'wings', 'shield']);

// ------------------------------------------------------------------------------------------- the quests
export const WQ = [
  { id: 'q_job_war_2', ext: true, giver, lvl: 40, noReturn: true, expMul: 1, jobs: true, tier: 2,
    title: L('דרכו של המירמידון', 'The Way of the Myrmidon'),
    offer: L('"אכילס לא נולד מירמידון. הוא הפך לאחד."', '"Achilles was not born a Myrmidon. He became one."'),
    said: [L('אכילס לא נולד מירמידון. הוא הפך לאחד: בשדות של אולימפיה, מול מה שאחרים ברחו ממנו.', 'Achilles was not born a Myrmidon. He became one: in the fields of Olympia, against what others ran from.'),
      L('הקנטאורים הפראיים שם, הדובים של ארקדיה. ובאצטדיון מחכה הצל של מילון מקרוטון, שאף אחד לא הפיל אותו בחייו.', 'The wild centaurs there, the bears of Arcadia. And in the stadium waits the shade of Milo of Croton, whom no one ever threw while he lived.'),
      L('הפילי אותו, וחזרי אליי.', 'Throw him, and come back to me.')],
    hint: L('קנטאורים, עורות דובים, ומילון באצטדיון של אולימפיה. אחר כך אליי.', 'Centaurs, bear hides, and Milo in the stadium of Olympia. Then to me.'),
    won: L('מילון שכב על הגב? אז את מירמידון. קומי, לוחמת של אכילס.', "Milo lay on his back? Then you are a Myrmidon. Rise, warrior of Achilles."),
    steps: [
      { k: 'kill', type: ['centaurBrute'], n: 20, at: 'olympia', r: 520, text: L('הביסי 20 קנטאורים פראיים סביב אולימפיה', 'Defeat 20 wild centaurs around Olympia') },
      { k: 'collect', item: 'arcadian_hide', n: 6, hunt: ['arcadianBear'], at: 'olympia', r: 620, text: L('אספי 6 עורות מהדובים הארקדיים סביב אולימפיה', 'Collect 6 hides from the Arcadian bears round Olympia') },
      { k: 'ext', id: 'duel', at: 'olympia', r0: 40, r1: 110, foe: { type: 'heroWraith', hp: 5, dl: 2, tint: '#d8a860', name: L('הצל של מילון מקרוטון', 'Shade of Milo of Croton') },
        start: L('"אף אחד לא הפיל אותי. בואי, נסי."', '"No one ever threw me. Come, try."'), text: L('נצחי בדו־קרב את הצל של מילון מקרוטון באצטדיון', 'Win the duel against the Shade of Milo of Croton in the stadium') },
      back,
    ],
    reward: { items: [['potion_hp', 4], ['potion_mp', 3], ['drachma', 1200]] } },
  { id: 'q_job_war_3', ext: true, giver, lvl: 80, noReturn: true, expMul: 1.3, jobs: true, tier: 3,
    title: L('הפולמרך', 'The Polemarch'),
    offer: L('"פולמרך מוביל אחרים. קודם תראי לי שאת יודעת להחזיק שורה לבד."', '"A polemarch leads others. First show me you can hold a line alone."'),
    said: [L('פולמרך מוביל אחרים. אני הובלתי את האמזונות שלי לאטיקה, ונפלתי כאן, בשורה הראשונה.', 'A polemarch leads others. I led my Amazons into Attica, and fell here, in the first rank.'),
      L('לכי לדיון. בלילה יוצאים שם יצורים שאף צבא לא רוצה לפגוש. אחר כך: למרגלות האולימפוס שוכבת החנית שאכילס איבד, ושומר עליה משהו גדול.', 'Go to Dion. By night creatures come out there that no army wants to meet. Then: at the foot of Olympus lies the spear Achilles lost, and something big guards it.'),
      L('ליד פלה מחכה גגנס, ענק בן־האדמה. ובסוף: השורה של מרתון. חמישה גלים, שש דקות.', 'By Pella waits Gegenes, the earth-born giant. And last: the line of Marathon. Five waves, six minutes.')],
    hint: L('דיון בלילה, החנית למרגלות האולימפוס, גגנס ליד פלה, והשורה של מרתון.', 'Dion by night, the spear at the foot of Olympus, Gegenes by Pella, and the line of Marathon.'),
    won: L('השורה החזיקה. מהיום את מובילה אותה, פולמרך.', 'The line held. From today you lead it, Polemarch.'),
    steps: [
      { k: 'kill', type: null, n: 40, at: 'dion', r: 520, night: true, text: L('הביסי 40 יצורים סביב דיון בלילה', 'Defeat 40 creatures around Dion at night') },
      { k: 'chest', at: 'olympus', r0: 140, r1: 320, rarity: 'rare', guards: [{ type: 'stoneSoldier', n: 2 }, { type: 'minotaurKin', n: 1, elite: true }], items: [['achilles_spear', 1]], text: L('מצאי את החנית שאכילס איבד, למרגלות האולימפוס', 'Find the spear Achilles lost, at the foot of Olympus') },
      { k: 'ext', id: 'gegenes', at: 'pella', r0: 160, r1: 300, foe: { type: 'gegenes', hp: 4, dl: 2, name: L('גגנס בן־האדמה', 'Gegenes the Earth-born') },
        start: L('האדמה נפתחת, וגגנס קם ממנה בששת זרועותיו.', 'The earth opens, and Gegenes rises from it on his six arms.'), text: L('הביסי את גגנס ליד פלה', 'Beat Gegenes near Pella') },
      { k: 'trial', id: 'marathon_line', at: 'marathon', r0: 34, r1: 52, secs: 360, foe: L('פשטן', 'Raider'),
        waves: [['stoneSoldier', 4, 0], ['centaurBrute', 4, 0], ['minotaurKin', 3, 1], ['laistrygon', 3, 1], ['gegenes', 1, 2, { elite: true, hp: 2 }]],
        start: L('היפוליטה: "שורה אחת. אף אחד לא עובר!"', 'Hippolyta: "One line. No one gets through!"'), won: L('חמישה גלים נשברו על המגן שלך.', 'Five waves broke on your shield.'),
        text: L('"השורה של מרתון": חמישה גלים בשדה, בתוך 6 דקות', '"The Line of Marathon": five waves on the plain, within 6 minutes') },
      back,
    ],
    reward: { items: [['potion_hp', 6], ['potion_mp', 4], ['drachma', 4000]] } },
  { id: 'q_job_war_4', ext: true, giver, lvl: 150, noReturn: true, expMul: 1.6, jobs: true, tier: 4,
    title: L('אלופת ארס', 'Champion of Ares'),
    offer: L('"ארס לא אוהב אף אחד. אבל הוא מכבד את מי שלא נסוגה."', '"Ares loves no one. But he honours the one who does not fall back."'),
    said: [L('ארס לא אוהב אף אחד. אבל הוא מכבד את מי שלא נסוגה. אניו, הכוהנת שלו, תגיד לך מה הוא רוצה.', 'Ares loves no one. But he honours the one who does not fall back. Enyo, his priestess, will tell you what he wants.')],
    hint: L('אניו, סאמוס, הארד של ארס מהעילית, והזירה של ארס ליד קסטוריה.', 'Enyo, Samos, the Bronze of Ares from the elite, and the Arena of Ares by Kastoria.'),
    won: L('פובוס ודימוס ברחו בחזרה לאביהם. ארס ראה אותך, אלופה.', 'Phobos and Deimos have fled back to their father. Ares saw you, Champion.'),
    steps: [
      { k: 'ext', id: 'enyo', text: L('דברי עם אניו, כוהנת ארס, בשדה מרתון', 'Talk to Enyo, priestess of Ares, on the Plain of Marathon'),
        line: L('אניו: "שישים בסאמוס. חמישה ארדים מהחזקים שבהם. ואז הזירה שלו: שם מחכים לך הבנים שלו, הפחד והאימה."', 'Enyo: "Sixty on Samos. Five bronzes from the strongest of them. Then his arena: there his sons wait for you, Fear and Terror."') },
      { k: 'kill', type: null, n: 60, at: 'samos', r: 620, text: L('הביסי 60 יצורים בסאמוס', 'Defeat 60 creatures on Samos') },
      { k: 'collect', item: 'ares_bronze', n: 5, at: 'samos', r: 700, elites: ['minotaurKin', 'khalkotauros', 'laistrygon'], text: L('קחי 5 "ארד של ארס" מאויבי עילית בסאמוס', 'Take 5 "Bronze of Ares" from elite foes on Samos') },
      { k: 'trial', id: 'ares_arena', at: 'kastoria', r0: 70, r1: 150, secs: 420, arena: true, foe: L('לוחם ארס', 'Warrior of Ares'),
        waves: [['keres', 4, 0], ['stoneSoldier', 5, 0], ['minotaurKin', 3, 1], ['khalkotauros', 2, 1], ['laistrygon', 3, 2]],
        bosses: [{ id: 'war_phobos', base: 'heroWraith', theme: 'blood', tint: '#8a1a1a', hp: .6, name: L('פובוס', 'Phobos'), title: L('הפחד, בנו של ארס', 'Fear, son of Ares') },
          { id: 'war_deimos', base: 'heroWraith', theme: 'storm', tint: '#2a2a6a', hp: .6, name: L('דימוס', 'Deimos'), title: L('האימה, בנו של ארס', 'Terror, son of Ares') }],
        start: L('שער הזירה נטרק. "ארס צופה!"', 'The arena gate slams. "Ares is watching!"'), won: L('הזירה שותקת. ארס ראה מספיק.', 'The arena falls silent. Ares has seen enough.'),
        text: L('"הזירה של ארס" ליד קסטוריה: חמישה גלים, ואז פובוס ודימוס', '"The Arena of Ares" by Kastoria: five waves, then Phobos and Deimos') },
      { ...back, text: L('חזרי לשדה מרתון: הדו־קרב האחרון מחכה לך', 'Go back to the Plain of Marathon: the last duel waits for you', 'Vuelve a la llanura de Maratón: te espera el último duelo') }, // (the duel: masterboss.js)
    ],
    reward: { items: [['potion_hp', 8], ['potion_mp', 6], ['drachma', 12000]] } },
  { id: 'q_job_war_5', ext: true, giver, lvl: 200, noReturn: true, expMul: 2, jobs: true, tier: 5,
    title: L('יורשת הרקלס', 'Heir of Heracles'),
    offer: L('"שלושה אתגרים עוד מהדהדים בנפחייה של הפייסטוס."', '"Three labours still echo in Hephaestus\' forge."'),
    said: [L('הרקלס סיים שנים־עשר אתגרים. שלושה מהם עוד מהדהדים בנפחייה של הפייסטוס, בהפייסטיה שבלמנוס.', "Heracles finished twelve labours. Three of them still echo in Hephaestus' forge, at Hephaistia on Lemnos."),
      L('האריה, ההידרה והכלב של השאול. מי שמנצחת את שלושתם, ממשיכה את הדרך שלו.', 'The lion, the hydra and the hound of the underworld. She who beats all three walks on in his road.')],
    hint: L('לנפחייה בהפייסטיה, ומשם: האריה, ההידרה, קרברוס.', 'To the forge at Hephaistia, and from there: the lion, the hydra, Cerberus.'),
    won: L('שלושת ההדים שתקו. מהיום את יורשת הרקלס.', 'The three echoes are silent. From today you are the Heir of Heracles.'),
    steps: [
      { k: 'visit', at: 'hephaistia', r: 60, msg: L('הפטישים בנפחייה מכים לבד. בכל מכה, הד של שאגה.', 'The hammers in the forge strike by themselves. In every blow, the echo of a roar.'), text: L('בקרי בנפחייה של הפייסטוס בהפייסטיה', "Visit Hephaestus' forge at Hephaistia") },
      { k: 'ext', id: 'lion', at: 'hephaistia', r0: 160, r1: 280, boss: { id: 'war_lion_echo', base: 'nemean', theme: 'den', tint: '#ffd27a', name: L('ההד של האריה הנמאי', 'Echo of the Nemean Lion'), title: L('האתגר הראשון', 'The first labour') }, text: L('הביסי את ההד של האריה הנמאי', 'Beat the echo of the Nemean Lion') },
      { k: 'ext', id: 'hydra', at: 'hephaistia', r0: 160, r1: 300, boss: { id: 'war_hydra_echo', base: 'hydraling', theme: 'swamp', tint: '#6ad05a', hydra: true, name: L('ההד של ההידרה', 'Echo of the Hydra'), title: L('האתגר השני', 'The second labour') }, text: L('הביסי את ההד של ההידרה (ראש שנחתך צומח מחדש, אלא אם המכה הבאה מהירה או בוערת)', 'Beat the echo of the Hydra (a cut head grows back unless the next blow comes fast or burns)') },
      { k: 'ext', id: 'cerberus', at: 'hephaistia', r0: 60, r1: 150, arena: true, boss: { id: 'war_cerberus', base: 'orthrus', theme: 'magma', tint: '#2a1a2a', lv: 200, name: L('קרברוס', 'Cerberus'), title: L('האתגר השנים־עשר', 'The twelfth labour') }, text: L('הביסי את קרברוס (רמה 200)', 'Beat Cerberus (level 200)') },
      back,
    ],
    reward: { items: [['potion_hp', 10], ['potion_mp', 8], ['drachma', 30000]] } },
  // ---- 15.7: the ultimate trials (a champion of the region at the ultimate's level)
  ...[[2, 'olympia', 'cyclops', L('אלוף הקיקלופים', 'Cyclops Champion')], [3, 'dion', 'gryphon', L('גריפון הסלעים', 'Crag Gryphon')], [4, 'samos', 'khalkotauros', L('שור הארד של סאמוס', 'Bronze Bull of Samos')], [5, 'hephaistia', 'typhonling', L('בן טייפון', 'Spawn of Typhon')]].map(([tier, at, type, name]) => ({
    id: 'q_ult_war_' + tier, ext: true, giver, lvl: WAR[ULTS[tier]].lvl, noReturn: true, expMul: .5, jobs: true, ult: ULTS[tier],
    title: L(`ניסיון האולטימייט: ${SKILLS_NAME(ULTS[tier]).he}`, `The Ultimate Trial: ${SKILLS_NAME(ULTS[tier]).en}`),
    offer: L('"כוח כזה לא מלמדים. מוכיחים שמגיע לך."', '"Power like this is not taught. You prove you deserve it."'),
    hint: L(`האלוף מחכה ליד ${placeName(at).he}.`, `The champion waits near ${placeName(at).en}.`),
    steps: [
      { k: 'ext', id: 'champion', at, r0: 120, r1: 260, foe: { type, hp: 6, dl: 3, elite: true, name }, start: L('האלוף מרים את ראשו. הוא חיכה לך.', 'The champion raises its head. It was waiting for you.'), text: L(`הביסי את ${name.he} ליד ${placeName(at).he}`, `Beat the ${name.en} near ${placeName(at).en}`) },
      back,
    ],
    reward: { items: [['potion_hp', 3], ['drachma', 500 * tier]] } })),
];
function SKILLS_NAME(id) { const n = { skill_085: L('נפילתו הראשונה של הטיטאן', "Titan's First Fall"), skill_088: L('שער הטרטרוס', 'Gate of Tartarus'), skill_091: L('אטלס המשוחרר', 'Atlas Unbound'), war_twelve_labours: L('שנים עשר האתגרים', 'The Twelve Labours') }; return n[id]; }
function placeName(id) { const n = { olympia: L('אולימפיה', 'Olympia'), dion: L('דיון', 'Dion'), samos: L('סאמוס', 'Samos'), hephaistia: L('הפייסטיה', 'Hephaistia') }; return n[id] || L(id, id); }
// the skill economy (Roy 30.10): each ultimate's trial ~2 h (ult_long.js); the master teaches it after, at x2 (skillecon.js)
for (const q of WQ) if (/^q_ult_war_\d$/.test(q.id)) longTrial(q, { job: 'warrior', tier: +q.id.slice(-1) });
export const WQ_BY = Object.fromEntries(WQ.map((q) => [q.id, q]));

function addItems() {
  const reg = (id, o) => { ITEMS[id] ||= { id, kind: 'quest', stack: true, ...o }; };
  reg('arcadian_hide', { color: '#7a5a3a', name: L('עור דוב ארקדי', 'Arcadian Bear Hide', 'Piel de oso arcadio'), desc: L('עור עבה של דוב מהרי ארקדיה. היפוליטה ביקשה שישה.', 'The thick hide of a bear from the Arcadian hills. Hippolyta asked for six.', 'La gruesa piel de un oso de los montes de Arcadia. Hipólita pidió seis.') });
  reg('achilles_spear', { color: '#e8d8a8', name: L('החנית של אכילס', "Achilles' Spear", 'La lanza de Aquiles'), desc: L('חנית אפר מפליון, שרק אכילס יכול היה להניף. עכשיו היא שלך לשמור.', 'An ash spear from Pelion that only Achilles could wield. Now it is yours to keep.', 'Una lanza de fresno del Pelión que solo Aquiles podía blandir. Ahora es tuya.') });
  reg('ares_bronze', { color: '#c8702a', name: L('ארד של ארס', 'Bronze of Ares', 'Bronce de Ares'), desc: L('ארד אדום וחם, שנופל רק מהחזקים שבלוחמים. אניו ביקשה חמישה.', 'Red, warm bronze that falls only from the strongest fighters. Enyo asked for five.', 'Bronce rojo y cálido que solo dejan caer los guerreros más fuertes. Enío pidió cinco.') });
}

// ------------------------------------------------------------------------------------------- the quest bosses
// A boss of the caves' kind (bosscaves.js CaveBoss: its bar, its rage at half, its quake), without the cave's flags and loot: a
// purse, draughts and the quest's step. The Hydra's echo: each quarter of its health cut is a head; unless the next blow
// follows within 1.5 s, or burns, the head grows back (+12% health)
const makeQuestBoss = (CaveBoss) => class QuestBoss extends CaveBoss {
  constructor(g, type, x, z, opts = {}) { super(g, type, x, z, opts); this.questBoss = true; this.heads = 0; this.cutAt = -1; this.lastHit = -9; }
  damage(amount, from, o = {}) {
    const g = this.g, tt = g.time || 0, before = this.hp;
    if (this.B.hydra && this.cutAt > 0 && (tt - this.cutAt < 1.5 || o.el === 'fire' || o.burn)) { this.cutAt = -1; g.floatAt?.(this.pos, t(L('הגדם נצרב!', 'The stump is seared!')), 'exp', (this.T.height || 3) + .5); }
    const r = super.damage(amount, from, o);
    if (this.B.hydra && !this.dead) { const q = Math.floor((1 - this.hp / this.maxHp) * 4), q0 = Math.floor((1 - before / this.maxHp) * 4); if (q > q0 && q > this.heads) { this.heads = q; this.cutAt = tt; g.floatAt?.(this.pos, t(L('ראש נחתך!', 'A head is cut!')), 'crit', (this.T.height || 3) + .8); } }
    this.lastHit = tt; return r;
  }
  update(dt) {
    this.seen = -Infinity; // (no cave here: nothing of its health goes out to a cave's party, bosscaves.js NET)
    if (this.B.hydra && this.cutAt > 0 && (this.g.time || 0) - this.cutAt > 1.5 && !this.dead) {
      this.cutAt = -1; this.heads = Math.max(0, this.heads - 1); this.hp = Math.min(this.maxHp, this.hp + this.maxHp * .12); this.drawHp?.();
      this.g.floatAt?.(this.pos, t(L('הראש צומח מחדש!', 'The head grows back!')), 'miss', (this.T.height || 3) + .8); sfx('boss_roar', { vol: .6 });
      this.g.fx?.spawn?.(new THREE.Vector3(this.pos.x, this.pos.y + (this.T.height || 3) * .8, this.pos.z), 18, { colors: ['#6ad05a', '#2a6a1a', '#ffffff'], speed: 3, life: .7, gravity: 2, size: .14 });
    }
    super.update(dt);
  }
  die() {
    if (this.dead) return;
    const g = this.g, lv = this.level;
    this.drop = [['drachma', Math.round(80 + lv * 16)], ['potion_hp', 2 + Math.floor(lv / 100)], ['relic', 1]];
    this.disengage(); this.qTele?.kill?.(); this.qTele = null; for (const r of this.rain || []) r.tele?.kill(); this.rain = null;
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
  const lv = B0.lv || g.hero?.level || 100, B = { party: 1, f: false, ...B0, lv };
  const key = BC.typeOf(g, B); g.enemyClass[key] = QuestBoss;
  const e = g.spawnEnemy(key, x, z, { level: lv, facing: Math.atan2(g.player.pos.x - x, g.player.pos.z - z) });
  if (e && B0.hp) { e.maxHp = e.hp = Math.round(e.maxHp * B0.hp); e.baseMaxHp = e.maxHp; }
  if (e) { e.lairGuard = true; e.noExp = true; }
  return e;
}
// a named foe (an elite, bigger, with more health): the duels, Gegenes, the ultimate trials' champions
function spawnNamed(g, f, x, z) {
  const e = g.spawnEnemy(f.type, x, z, { level: Math.max(1, (g.hero?.level || 40) + (f.dl || 0)), elite: f.elite !== false, spawnFx: true }); if (!e) return null;
  e.maxHp = e.hp = Math.round(e.maxHp * (f.hp || 3)); e.name = f.name; e.lairGuard = true; e.state = 'chase';
  const s = (e.rig?.root?.scale?.x || 1) * 1.25; e.rig?.root?.scale?.setScalar?.(s);
  if (f.tint && e.rig?.root) e.rig.root.traverse((o) => { if (o.isMesh && o.material?.color && !Array.isArray(o.material)) { o.material = o.material.clone(); o.material.color.lerp(new THREE.Color(f.tint), .45); o.material.transparent = true; o.material.opacity = .82; } });
  return e;
}
// an open-air arena: a ring of columns and braziers round the mark (the spec's "inner room"; see the header)
function makeArena(g, at, R = 22) {
  const root = new THREE.Group(), stone = new THREE.MeshLambertMaterial({ color: '#c8bca4' }), fire = new THREE.MeshBasicMaterial({ color: '#ff8a3a' });
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU, x = at.x + Math.sin(a) * R, z = at.z + Math.cos(a) * R, gy = g.world.ground(x, z);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(.45, .55, 4.2, 8), stone); col.position.set(x, gy + 2.1, z); root.add(col);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.3, .35, 1.3), stone); cap.position.set(x, gy + 4.35, z); root.add(cap);
    if (i % 3 === 0) { const fl = new THREE.Mesh(new THREE.ConeGeometry(.35, .8, 6), fire); fl.position.set(x, gy + 4.95, z); root.add(fl); }
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(R - .6, R, 64), new THREE.MeshBasicMaterial({ color: '#ff6a3a', transparent: true, opacity: .35, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(at.x, g.world.ground(at.x, at.z) + .08, at.z); root.add(ring);
  g.scene.add(root); return root;
}

// ------------------------------------------------------------------------------------------- install
export function installWarriorQuests(g, { ui } = {}) {
  if (g.warQuests) return g.warQuests;
  import('../bosscaves.js').then((m) => { BC = m; QuestBoss = makeQuestBoss(m.CaveBoss); }).catch((e) => console.warn('warrior quest bosses', e));
  addItems(); addQuests(WQ);
  const Q = () => g.quests, jq = () => g.jobQuests, ctx = () => g.jobPlaces?.ctx;
  const act = (id) => !!Q()?.act?.[id], stepOf = (id) => Q()?.extStep(id), done = (id) => !!Q()?.done?.has(id);
  const toast = (x, ms = 4000) => (ui || g.ui)?.toast?.(t(x), ms);
  let hooked = null, acc = 0, trial = null, fight = null, elites = [];
  const where = (q, s) => {
    if (s.id === 'back') return ctx()?.npcPos('kallimachos') || ctx()?.hall('warrior');
    if (s.id === 'enyo') return ctx()?.npcPos('enyo') || ctx()?.hall('warrior');
    return Q().spotFor(q, s);
  };
  function hook(Qs) { if (hooked === Qs) return; hooked = Qs; for (const q of WQ) Qs.ext[q.id] = (s) => where(q, s); }

  // ---- a fight at a mark (a duel, a boss, a champion): it rises when she comes near; it falls, the step ends; she leaves, it goes
  function tickFight(q, s, p) {
    const at = Q().spotFor(q, s); if (!at) return;
    const d = Math.hypot(p.x - at.x, p.z - at.z);
    if (!fight) {
      if (d > 30 || g.cutscene || (s.boss && !BC)) return; // (the boss waits for bosscaves.js, loaded on install)
      fight = { q, s, at, foes: [], arena: s.arena ? makeArena(g, at) : null };
      const x = at.x + 8, z = at.z + 6;
      if (s.boss) fight.foes.push(spawnBoss(g, s.boss, x, z)); else fight.foes.push(spawnNamed(g, s.foe, x, z));
      fight.foes = fight.foes.filter(Boolean);
      if (s.start) toast(s.start, 4500); sfx('boss_roar', { vol: .7 }); g.shake?.(.4);
      return;
    }
    if (fight.foes.every((e) => e.dead)) { endFight(); toast(L('ניצחת.', 'You won.'), 3000); sfx('quest_done'); Q().advanceExt(q.id, s.id); return; }
    if (d > 70 || g.player.dead) { endFight(true); toast(g.player.dead ? L('נפלת. חזרי לסימן כדי לנסות שוב.', 'You fell. Go back to the mark to try again.') : L('התרחקת, והקרב נגמר. חזרי לסימן כדי לנסות שוב.', 'You went too far and the fight is off. Go back to the mark to try again.'), 4500); }
  }
  function endFight(drop) {
    if (!fight) return; if (drop) for (const e of fight.foes) if (!e.dead) { e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); }
    fight.arena?.removeFromParent(); fight = null;
  }
  // ---- a trial: waves at a mark in a limited time (15: "fail -> the step starts over"), then, in the arena, its bosses
  function startTrial(q, s, at) {
    trial = { q, s, at, key: q.id + ':' + (g.time | 0), t: s.secs || 300, foes: [], wave: -1, said: 0, arena: s.arena ? makeArena(g, at) : null, bosses: false };
    g.trial = true; Q().act[q.id].n = 0; toast(s.start, 4500); sfx('discover'); g.shake?.(.5); nextWave();
  }
  function nextWave() {
    const T0 = trial; T0.wave++; T0.foes = T0.foes.filter((f) => !f.dead);
    if (T0.wave >= T0.s.waves.length) { // the arena's masters
      T0.bosses = true; T0.t += 180; toast(L('השער הגדול נפתח...', 'The great gate opens...'), 3500);
      T0.s.bosses.forEach((B, i) => { const a = i * Math.PI + .6, e = spawnBoss(g, B, T0.at.x + Math.sin(a) * 9, T0.at.z + Math.cos(a) * 9); if (e) { e.trialFoe = T0.key; e.engage?.(); T0.foes.push(e); } });
      return;
    }
    const [type, n, dl, o = {}] = T0.s.waves[T0.wave], lv = Math.max(1, (g.hero?.level || 40) + (dl || 0));
    if (T0.wave > 0) { toast(L(`גל ${T0.wave + 1} מתוך ${T0.s.waves.length}!`, `Wave ${T0.wave + 1} of ${T0.s.waves.length}!`), 2500); sfx('bell'); }
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + .4 + T0.wave, x = T0.at.x + Math.sin(a) * 11, z = T0.at.z + Math.cos(a) * 11;
      const e = g.spawnEnemy?.(type, x, z, { level: lv, spawnFx: true, elite: !!o.elite }); if (!e) continue;
      if (o.hp) { e.maxHp = e.hp = Math.round(e.maxHp * o.hp); }
      e.trialFoe = T0.key; e.lairGuard = true; if (T0.s.foe && !o.elite) e.name = T0.s.foe; if (['idle', 'lurk', 'wander'].includes(e.state)) e.state = 'chase';
      T0.foes.push(e);
    }
  }
  function endTrial(won, why) {
    if (!trial) return; const { q, s, foes, arena } = trial; trial = null; g.trial = false; arena?.removeFromParent();
    for (const e of foes) if (!e.dead) { e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); }
    if (won) { toast(s.won, 5000); sfx('quest_done'); Q().advanceExt(q.id, s.id); }
    else { if (Q().act[q.id]) Q().act[q.id].n = 0; if (why) toast(why, 5000); Q().refreshMarks(); }
  }
  function tickTrial(q, s, p, step) {
    const at = Q().spotFor(q, s); if (!at) return;
    if (!trial) { if (Math.hypot(p.x - at.x, p.z - at.z) < 14 && !g.cutscene) startTrial(q, s, at); return; }
    trial.t -= step;
    if (trial.foes.every((e) => e.dead)) { if (trial.bosses || (trial.wave + 1 >= s.waves.length && !s.bosses)) endTrial(true); else nextWave(); return; }
    if (g.player.dead) endTrial(false, L('נפלת. הניסיון מתחיל מחדש.', 'You fell. The trial starts over.'));
    else if (Math.hypot(p.x - trial.at.x, p.z - trial.at.z) > 45) endTrial(false, L('יצאת מהזירה. הניסיון נכשל.', 'You left the field. The trial failed.'));
    else if (trial.t <= 0) endTrial(false, L('הזמן עבר. הניסיון נכשל.', 'Time is up. The trial failed.'));
    else if (Math.ceil(trial.t) % 60 === 0 && Math.ceil(trial.t) !== trial.said) { trial.said = Math.ceil(trial.t); toast(L(`נשארו ${trial.said} שניות`, `${trial.said} seconds left`), 1800); }
  }
  // ---- the Bronze of Ares: the strong ones of Samos carry it (a couple of elites round her while she is there; each drops one)
  function tickElites(q, s, p) {
    const c = T.PLACES[s.at]; if (!c) return;
    elites = elites.filter((e) => { if (e.dead) { if (!e._bronze) { e._bronze = true; g.dropLoot?.('ares_bronze', 1, e.pos.x, e.pos.z, true); } return false; } return true; });
    if (Math.hypot(p.x - c.x, p.z - c.z) > s.r || elites.length >= 2 || g.hero.count(s.item) >= s.n) return;
    if ((acc2 -= .25) > 0) return; acc2 = 6;
    const a = Math.random() * TAU, x = p.x + Math.sin(a) * 28, z = p.z + Math.cos(a) * 28; if (T.heightAt(x, z) < 1.5) return;
    const e = g.spawnEnemy?.(s.elites[Math.floor(Math.random() * s.elites.length)], x, z, { level: g.hero.level, elite: true, spawnFx: true });
    if (e) { e.name = L('לוחם עילית של ארס', 'Elite of Ares'); elites.push(e); }
  }
  let acc2 = 0;

  g.updaters.push({ fn: (dt) => {
    const Qs = Q(); if (!Qs || !g.hero || g.state !== 'play') return;
    hook(Qs);
    acc += dt; if (acc < .25) return; const step = acc; acc = 0;
    const p = g.player?.pos; if (!p || g.world?.realm) return;
    let tq = null, fq = null;
    for (const q of WQ) {
      if (!act(q.id)) continue; const s = Qs.step(q); if (!s) continue;
      if (s.k === 'trial') tq = [q, s];
      else if (s.k === 'ext' && (s.foe || s.boss)) fq = [q, s];
      else if (s.k === 'collect' && s.elites) tickElites(q, s, p);
      else if (s.id === 'enyo') { const e = ctx()?.npcPos('enyo'); if (e && Math.hypot(p.x - e.x, p.z - e.z) < 4.5) { toast(s.line, 8000); Qs.advanceExt(q.id, 'enyo'); } }
    }
    if (tq) tickTrial(tq[0], tq[1], p, step); else if (trial) endTrial(false);
    if (fq) { if (fight && fight.s !== fq[1]) endFight(true); tickFight(fq[0], fq[1], p); } else if (fight) endFight(true);
    hookShops();
  } });

  // ------------------------------------------------------------------ Hippolyta (jobplaces.js talkMaster: g.jobMasterHooks)
  const say = (key, x) => g.S.say(key, x);
  (g.jobMasterHooks ||= {}).warrior = ({ p, add, nt }) => {
    const J = g.jobs, H = g.hero, Jq = jq(); if (J?.active !== 'warrior' || !Jq) return false;
    const key = p.key, dust = () => g.jobPlaces?.people?.dust?.(g.player.pos.x, g.player.pos.z, 50);
    const advance = async (id) => {
      if (!nt.ready) { await say(key, (nt.primary > 0 ? L(`עברת את הדרך. עכשיו צריך רמה ${nt.level} ו־${nt.primary} STR.`, `You have walked the road. Now you need level ${nt.level} and ${nt.primary} STR.`) : L(`עברת את הדרך. עכשיו צריך רמה ${nt.level}.`, `You have walked the road. Now you need level ${nt.level}.`))); return; }
      const r = await J.chiron.advance(null);
      if (r?.ok) { if (id && stepOf(id) === 'back') Q().advanceExt(id, 'back'); dust(); await say(key, WQ_BY['q_job_war_' + nt.tier].won); }
    };
    if (nt) {
      const id = 'q_job_war_' + nt.tier, q = WQ_BY[id];
      if (q && act(id) && stepOf(id) === 'back') add(L('חזרתי מהדרך', 'I am back from the road'), () => (nt.tier === 4 && g.masterBoss ? g.masterBoss.gate({ job: 'warrior' }, () => advance(id)) : advance(id))); // (job 4: the duel with her first, masterboss.js)
      else if (q && act(id)) add(L('על הדרך שלי', 'About my road'), async () => { await say(key, q.hint); Jq.track(id); });
      else if (q && !done(id)) add(L(`הדרך לעבודה ${nt.tier}`, `The road to job ${nt.tier}`), async () => {
        if (H.level < q.lvl) { await say(key, L(`עוד מוקדם. חזרי אליי ברמה ${q.lvl}.`, `It is too early. Come back to me at level ${q.lvl}.`)); return; }
        await g.S.talk(q.said.map((l) => [key, l])); Jq.begin(id, p.def.n); Jq.track(id);
      });
      else add(L(`לעלות לעבודה ${nt.tier}`, `Advance to job ${nt.tier}`), () => advance(null));
    }
    // 15.7: the ultimates of the tiers she holds
    for (const tier of [2, 3, 4, 5]) {
      const uid = ULTS[tier], qid = 'q_ult_war_' + tier, q = WQ_BY[qid], s = SKILLS[uid]; if ((J.tier || 1) < tier || !s || H.skills.includes(uid)) continue;
      if (stepOf(qid) === 'back') add(L('הבסתי את האלוף', 'I beat the champion'), async () => { Q().advanceExt(qid, 'back'); await say(key, L(`עכשיו את יכולה ללמוד את ${s.name.he}. ממני.`, `Now you may learn ${s.name.en}. From me.`)); });
      else if (act(qid)) add(L('על ניסיון האולטימייט', 'About the ultimate trial'), async () => { await say(key, q.hint); Jq.track(qid); });
      else if (!done(qid)) { if (H.level >= q.lvl) add(L(`ניסיון האולטימייט: ${s.name.he}`, `The ultimate trial: ${s.name.en}`), async () => { await say(key, q.offer); Jq.begin(qid, p.def.n); Jq.track(qid); }); }
      else { const price = ULT_PRICE(uid); add(L(`ללמוד את ${s.name.he} (${price} ₯)`, `Learn ${s.name.en} (${price} ₯)`), async () => {
        if (H.count('drachma') < price) { await say(key, L(`זה עולה ${price} דרכמות. חזרי כשיהיו לך.`, `It costs ${price} drachmas. Come back when you have them.`)); return; }
        // the skill economy (Roy 30.10): the server takes the fee and records it (learn_job_skill, lessons.js g.skillEcon)
        if (g.skillEcon) { const r = await g.skillEcon.learn(uid); if (!r?.ok) return; }
        else { H.takeItem('drachma', price); H.learn?.(uid); if (!H.skills.includes(uid)) H.skills.push(uid); H.setUlt?.(uid); H.cds[uid] = 0; g.syncHud?.(true); g.autosave?.(); }
        dust(); sfx('quest_done'); await say(key, L('הכוח הזה שלך עכשיו. אל תבזבזי אותו על זאבים.', 'This power is yours now. Do not waste it on wolves.'));
      }); }
    }
    return !!nt;
  };

  // ------------------------------------------------------------------ the hall's shops (after jobshops.js wrapped Shops)
  function hookShops() {
    const P = Shops.prototype; if (!P._jobs || P._war) return; P._war = true;
    const stock0 = P.stock;
    P.stock = function (npc) {
      const out = stock0.call(this, npc), H = this.g.hero;
      if (npc?.role === 'job_trainer' && npc.job === 'warrior') for (const o of out) if (WAR[o.id]?.ult && !o.owned) { o.can = false; o.note = L('את האולטימייט מלמדת היפוליטה, אחרי ניסיון האולטימייט', 'Hippolyta teaches the ultimate, after the ultimate trial'); o.price = [{ ...o.price[0], n: ULT_PRICE(o.id) }]; }
      if (npc?.role === 'job_outfitter' && npc.job === 'warrior') {
        const lv = this.townLevel(npc), seen = new Set(out.map((o) => o.id));
        for (const b of BASE_IDS) {
          const d = BASES[b]; if (!d.setId || !HEAVY_SETS.includes(d.setId) || !ARMOUR.has(d.cat) || d.lvl > lv + 5 || d.max < lv - 10) continue;
          const id = makeId(b, Math.max(d.lvl, Math.min(d.max, lv)), 0), x = resolve(id); if (!x || seen.has(id)) continue; seen.add(id);
          const o = { key: 'g:' + id, id, kind: 'gear', name: x.name, desc: x.desc, icon: iconFor(id), rarity: x.rarity || 'common', slot: x.slot, price: [{ id: 'drachma', n: drachmaPrice(itemLevel(x), { gear: true, grade: gradeIndex(x.rarity) }), name: ITEMS.drachma.name, icon: iconFor('drachma') }], owned: H.gearOwned.includes(id), min: x.minLevel || 1, note: (x.minLevel || 1) > H.level ? L(`החל מרמה ${x.minLevel}`, `From level ${x.minLevel}`) : null, set: d.setId };
          o.can = o.price.every((c) => H.count(c.id) >= c.n); // (shop174, Roy 14.11: sold above her level too, marked)
          out.push(o);
        }
        markLevelReq(H, out);
      }
      return out;
    };
  }
  return (g.warQuests = { WQ, WQ_BY, trialState: () => trial && { id: trial.q.id, t: trial.t, wave: trial.wave, waves: trial.s.waves.length, bosses: trial.bosses, foes: trial.foes.filter((e) => !e.dead).length }, trialClock: (x) => { if (trial) trial.t = x; }, fightState: () => fight && { id: fight.q.id, step: fight.s.id, foes: fight.foes.filter((e) => !e.dead).length }, fightFoes: () => fight?.foes || [], trialFoes: () => trial?.foes || [], ULT_PRICE, hookShops, spawnBoss: (B, x, z) => spawnBoss(g, B, x, z) });
}
