// BETA ONLINE JOBS, phase 7 (Roy's jobs spec, SerpentsOath_Jobs.md 15.3 "Archer: Atalanta", 15.7 "the ultimate's trial", 15.8
// "the arrow quests"; Roy 28.10: "make it look good"): the archer's quests from tier 2 on. ONLINE ONLY: archer.js installs it
// (main.js, online only), before the Quests are made, so the saved progress of these quests is kept.
//   q_job_arc_2  (40, Atalanta) 20 Corax round Delphi · the forgotten Scythian gorytos by the Omphalos (guarded) · 10 Stoneborn by
//                the Forgotten Library downed from over 10 m · back to Atalanta -> job 2
//   q_job_arc_3  (80, Atalanta) 4 tracks between Pella and Dion · 40 creatures by night (Roy 11.11: was 25) · the Calydonian Boar (a boss) · back
//   q_job_arc_4  (150, Iphigenia) 3 sun stones on the rocks by Samos, struck from afar · 60 creatures round Ithaca (Roy 11.11: was 40) · the Pythian
//                cleft (a `trial`: Python and his brood, in time) · back to Iphigenia
//   q_job_arc_5  (200, Atalanta) 7 star shards from the elites of Mytilene and Chios · the cliff on Thera by night · Gaia's
//                Scorpion (a boss) · back
//   q_ult_arc_N  (15.7, at each tier's ultimate's level) one elite of a land of that level · back; then Iphigenia sells it
//   q_arrows_gryphon (80, Teucer) 3 gryphon nests round Pella, Dion and Olympus · 20 gryphons · the golden egg (an elite guards it)
//                · back -> Teucer makes Gryphon-Fletched Arrows
//   q_arrows_hydra   (140, Teucer) 25 venom sacs from creatures of level 130 or more · the marsh on the Island of No Return by
//                night · the Hydra's Spawn (a boss whose heads grow back: fire, or many quick blows) · back -> Hydra-Venom Arrows
//   q_arrows_apollo  (200, Atalanta, after q_job_arc_5) 5 sun altars lit by day (Chios, Mytilene, Hephaistia) · 30 undead by
//                night · Gaia's Scorpion, risen stronger (a Sun Shard, sure the first time) · back -> Arrows of Apollo
// Every step kind is the engine's (quests.js) or an `ext`/`trial` this file runs (Qs.ext, advanceExt), as jobquests.js does.
// The masters' words go through jobplaces.js's phase 7 hooks (g.jobExt.archer: talk, masterOptions, tierGate).
import * as THREE from '../../three.module.min.js';
import * as T from '../../terrain.js';
import { L } from '../../text.js';
import { t } from '../../i18n.js';
import { ITEMS, SKILLS } from '../../weapons.js';
import { addQuests } from '../../quests.js';
import { monsterLevel } from '../../rpg.js';
import { bossBar } from '../../boss.js';
import { audio } from '../../audio.js';
import { ARC, ULTS } from './archer_data.js';
import { longTrial } from './ult_long.js';

export const ARC_ULT_QUEST = { 2: 'q_ult_arc_2', 3: 'q_ult_arc_3', 4: 'q_ult_arc_4', 5: 'q_ult_arc_5' };
export const TIER_QUEST = { 2: 'q_job_arc_2', 3: 'q_job_arc_3', 4: 'q_job_arc_4', 5: 'q_job_arc_5' };
const TIER_LVL = { 2: 40, 3: 80, 4: 150, 5: 200 };
const WHO = { atalanta: L('אטלנטה בחורשת ארטמיס', "Atalanta in Artemis' Grove"), iphigenia: L('איפיגניה בחורשת ארטמיס', "Iphigenia in Artemis' Grove"), teucer: L('טאוקרוס בחורשת ארטמיס', "Teucer in Artemis' Grove") };
const back = (who) => ({ k: 'ext', id: 'back', who, text: L(`חזרי ל${WHO[who].he}`, `Go back to ${WHO[who].en}`) });
const G = (role) => ({ place: 'grove', role });
// the ultimate's trial (15.7): the elite of a land of the ultimate's level (its kind by the tier; the land found at run time)
const ULT_FOE = { 2: ['centaurBrute', L('אלוף הקנטאורים', 'Centaur Champion')], 3: ['gryphon', L('גריפון הזהב', 'Golden Gryphon')], 4: ['basilisk', L('בזיליסק עתיק', 'Ancient Basilisk')], 5: ['typhonling', L('בן טיפון', 'Spawn of Typhon')] };

// ------------------------------------------------------------------------------------------- the quests
export const AQ = [
  { id: 'q_job_arc_2', ext: true, giver: G('atalanta'), lvl: 40, noReturn: true, expMul: .8, jobs: true,
    title: L('החץ הסקיתי', 'The Scythian Arrow'),
    offer: L('הסקיתים יורים מגב סוס, ולא מחטיאים. תראי לי שגם את לא.', 'The Scythians shoot from horseback, and they do not miss. Show me you do not either.'),
    steps: [
      { k: 'kill', type: ['corax'], n: 20, at: 'delphoi', r: 800, text: L('הפילי 20 עורבים, יצורי השמיים, סביב דלפי', 'Down 20 Corax, the birds of the sky, round Delphi') },
      { k: 'chest', at: 'omphalos', r0: 18, r1: 60, guards: [{ type: 'corax', n: 3 }, { type: 'stoneborn', n: 1, elite: true }], items: [['scythian_gorytos', 1]], text: L('מצאי את הגוריטוס הסקיתי שנשכח ליד טבור העולם', 'Find the Scythian gorytos left by the Navel of the World') },
      { k: 'ext', id: 'ranged', n: 10, at: 'library', text: L('הפילי 10 בני־אבן ליד הספרייה, מטווח של יותר מ־10 מ׳', 'Down 10 Stoneborn by the Library, from more than 10 m') },
      back('atalanta'),
    ],
    reward: { items: [['potion_hp', 4], ['potion_mp', 4]] } },
  { id: 'q_job_arc_3', ext: true, giver: G('atalanta'), lvl: 80, noReturn: true, expMul: .8, jobs: true,
    title: L('החזיר מקלידון', 'The Calydonian Boar'),
    offer: L('ארטמיס שלחה חזיר ענק. פעם אחת כבר צדתי אותו.', 'Artemis sent a giant boar. I hunted it once before.'),
    steps: [
      { k: 'find', item: 'boar_track', at: 'pella', r0: 70, r1: 220, msg: L('עקבות עמוקות, ושורשים קרועים.', 'Deep tracks, and roots torn up.'), text: L('מצאי עקבות של החזיר ליד פלה', "Find the boar's tracks near Pella") },
      { k: 'find', item: 'boar_track', at: 'pella', r0: 230, r1: 420, msg: L('עץ שבור בגובה הכתף. הוא גדול.', 'A tree snapped at shoulder height. It is big.'), text: L('עקבות נוספות, דרומה מפלה', 'More tracks, south of Pella') },
      { k: 'find', item: 'boar_track', at: 'dion', r0: 230, r1: 420, msg: L('בוץ טרי. הוא עבר כאן הלילה.', 'Fresh mud. It passed here tonight.'), text: L('עקבות בדרך לדיון', 'Tracks on the way to Dion') },
      { k: 'find', item: 'boar_track', at: 'dion', r0: 70, r1: 220, msg: L('הריח של החזיר עוד באוויר.', 'The smell of the boar still hangs in the air.'), text: L('העקבות האחרונות ליד דיון', 'The last tracks near Dion') },
      { k: 'kill', type: null, n: 40, at: 'dion', r: 1100, night: true, text: L('הביסי 40 יצורים בלילה בין פלה לדיון', 'Defeat 40 creatures by night between Pella and Dion') },
      { k: 'ext', id: 'boar', at: 'dion', r0: 120, r1: 260, text: L('צודי את החזיר מקלידון, ביער ליד דיון', 'Hunt the Calydonian Boar, in the woods near Dion') },
      back('atalanta'),
    ],
    reward: { items: [['potion_hp', 5], ['potion_mp', 5]] } },
  { id: 'q_job_arc_4', ext: true, giver: G('iphigenia'), lvl: 150, noReturn: true, expMul: .8, jobs: true,
    title: L('העין של אפולו', 'The Eye of Apollo'),
    offer: L('אחיה של ארטמיס רואה הכול מהשמיים. אבני השמש שלו עומדות על הסלעים. פגעי בהן מרחוק.', "Artemis' brother sees all from the sky. His sun stones stand on the rocks. Strike them from afar."),
    steps: [
      { k: 'ext', id: 'stones', n: 3, at: 'samos', r0: 90, r1: 260, text: L('פגעי מרחוק בשלוש אבני השמש על הסלעים ליד סאמוס', 'Strike the three sun stones on the rocks by Samos from afar') },
      { k: 'kill', type: null, n: 60, at: 'ithaca', r: 1000, text: L('הביסי 60 יצורים באיתקה', 'Defeat 60 creatures on Ithaca') },
      { k: 'trial', id: 'python', at: 'delphoi', r0: 140, r1: 260, secs: 240, text: L('הנקיק הפיתי, ליד דלפי: הביסי את פיתון ואת צאצאיו בזמן', 'The Pythian cleft, by Delphi: beat Python and his brood in time') },
      { ...back('iphigenia'), text: L('חזרי לאיפיגניה: אטלנטה מחכה לך לדו־קרב', 'Go back to Iphigenia: Atalanta waits to duel you', 'Vuelve con Ifigenia: Atalanta te espera para un duelo') }, // (the duel: masterboss.js)
    ],
    reward: { items: [['potion_hp', 6], ['potion_mp', 6]] } },
  { id: 'q_job_arc_5', ext: true, giver: G('atalanta'), lvl: 200, noReturn: true, expMul: .8, jobs: true,
    title: L('צייד הכוכבים', 'The Starhunter'),
    offer: L('אוריון היה הצייד הגדול מכולם, עד שגאיה שלחה עקרב.', 'Orion was the greatest hunter of all, until Gaia sent a scorpion.'),
    steps: [
      { k: 'ext', id: 'shards', n: 7, text: L('אספי 7 רסיסי כוכב מעיליות במיטילנה ובכיוס', 'Gather 7 star shards from the elites of Mytilene and Chios') },
      { k: 'ext', id: 'cliff', at: 'thera', r0: 80, r1: 200, night: true, text: L('עמדי על הצוק בתרה, בלילה', 'Stand on the cliff on Thera, by night') },
      { k: 'ext', id: 'scorpion', from: 'prev', r0: 25, r1: 60, text: L('הביסי את העקרב של גאיה על הצוק בתרה', "Defeat Gaia's Scorpion on the cliff on Thera") },
      back('atalanta'),
    ],
    reward: { items: [['potion_hp', 8], ['potion_mp', 8]] } },
  // 15.7: the ultimates' trials
  ...[2, 3, 4, 5].map((tier) => ({ id: ARC_ULT_QUEST[tier], ext: true, giver: G('atalanta'), lvl: ARC[ULTS[tier]].lvl, noReturn: true, expMul: .5, jobs: true, ultTier: tier,
    title: L(`ניסיון האולטימייט: ${['', '', 'מטח הירח', 'הצייד הנצחי', 'הציד של אוריון', 'ציד התאומים'][tier]}`, `The Ultimate's Trial: ${['', '', 'Moonvolley', 'the Eternal Hunt', "Orion's Hunt", 'the Hunt of the Twins'][tier]}`),
    offer: L('יש עילית אחת בארץ ברמה שלך שאף צייד לא הפיל. תפילי אותה, ואיפיגניה תלמד אותך את מה שאני יודעת.', 'There is one elite in a land of your level no hunter has brought down. Bring it down, and Iphigenia will teach you what I know.'),
    steps: [
      { k: 'ext', id: 'elite', tier, text: L(`הפילי את ${ULT_FOE[tier][1].he}`, `Bring down the ${ULT_FOE[tier][1].en}`) },
      back('atalanta'),
    ],
    reward: { items: [['potion_hp', 2]] } })),
  // 15.8: the arrows
  { id: 'q_arrows_gryphon', ext: true, giver: G('teucer'), lvl: 80, noReturn: true, expMul: .8, jobs: true,
    title: L('נוצות הגריפון', 'Gryphon Feathers'),
    offer: L('גריפונים שומרים על זהב. הנוצות שלהם לא נשברות.', 'Gryphons guard gold. Their feathers do not break.'),
    steps: [
      { k: 'find', item: 'gryphon_nest', at: 'pella', r0: 150, r1: 380, msg: L('קן של ענפים ועצמות, ונוצת זהב אחת.', 'A nest of branches and bones, and one golden feather.'), text: L('מצאי קן גריפונים בהרים ליד פלה', 'Find a gryphon nest in the hills near Pella') },
      { k: 'find', item: 'gryphon_nest', at: 'dion', r0: 150, r1: 380, msg: L('הקן ריק. הם בציד.', 'The nest is empty. They are hunting.'), text: L('מצאי קן גריפונים ליד דיון', 'Find a gryphon nest near Dion') },
      { k: 'find', item: 'gryphon_nest', at: 'olympus', r0: 120, r1: 300, msg: L('קן ענק, ומשהו נוצץ בתוכו. הם יחזרו.', 'A huge nest, and something gleams inside. They will be back.'), text: L('מצאי קן גריפונים על מדרונות האולימפוס', 'Find a gryphon nest on the slopes of Olympus') },
      { k: 'kill', type: ['gryphon'], n: 20, at: 'olympus', r: 900, text: L('הפילי 20 גריפונים סביב האולימפוס', 'Down 20 gryphons round Olympus') },
      { k: 'chest', from: 'prev', r0: 30, r1: 90, rarity: 'rare', guards: [{ type: 'gryphon', n: 2 }, { type: 'gryphon', n: 1, elite: true }], items: [['gryphon_egg', 1]], text: L('קחי את ביצת הגריפון הזהובה. עילית שומרת עליה.', 'Take the golden gryphon egg. An elite guards it.') },
      back('teucer'),
    ],
    reward: { items: [['potion_hp', 3]] } },
  { id: 'q_arrows_hydra', ext: true, giver: G('teucer'), lvl: 140, noReturn: true, expMul: .8, jobs: true,
    title: L('הדם של ההידרה', "The Hydra's Blood"),
    offer: L('פילוקטטס ירש מהרקלס חצים שטבלו בדם ההידרה. הארס עוד חי על האי שאין ממנו חזרה.', "Philoctetes inherited from Heracles arrows dipped in the Hydra's blood. The venom still lives on the Island of No Return."),
    steps: [
      { k: 'collect', item: 'venom_sac', n: 25, text: L('אספי 25 שקי ארס מיצורים ברמה 130 ומעלה (קסטוריה, האי שאין ממנו חזרה, סאמוס ומעבר להם)', 'Gather 25 venom sacs from creatures of level 130 or more (Kastoria, the Island of No Return, Samos and beyond)') },
      { k: 'ext', id: 'marsh', at: 'noreturn', r0: 40, r1: 140, night: true, text: L('הגיעי לביצה על האי שאין ממנו חזרה, בלילה', 'Reach the marsh on the Island of No Return, by night') },
      { k: 'ext', id: 'hydra', from: 'prev', r0: 20, r1: 50, text: L('הביסי את בן ההידרה: אש, או הרבה מכות מהר', "Defeat the Hydra's Spawn: fire, or many quick blows") },
      back('teucer'),
    ],
    reward: { items: [['potion_hp', 4]] } },
  { id: 'q_arrows_apollo', ext: true, giver: G('atalanta'), lvl: 200, noReturn: true, expMul: .8, jobs: true,
    title: L('אש השמש', 'Fire of the Sun'),
    offer: L('אפולו לא נותן את החצים שלו. אבל הוא משאיר עקבות.', 'Apollo does not give away his arrows. But he leaves traces.'),
    steps: [
      { k: 'ext', id: 'altar1', altar: true, at: 'chios', r0: 60, r1: 200, text: L('הדליקי את מזבח השמש בכיוס, ביום', 'Light the sun altar on Chios, by day') },
      { k: 'ext', id: 'altar2', altar: true, at: 'chios', r0: 220, r1: 400, text: L('הדליקי את מזבח השמש השני בכיוס, ביום', 'Light the second sun altar on Chios, by day') },
      { k: 'ext', id: 'altar3', altar: true, at: 'mytilene', r0: 60, r1: 200, text: L('הדליקי את מזבח השמש במיטילנה, ביום', 'Light the sun altar at Mytilene, by day') },
      { k: 'ext', id: 'altar4', altar: true, at: 'mytilene', r0: 220, r1: 400, text: L('הדליקי את מזבח השמש השני במיטילנה, ביום', 'Light the second sun altar at Mytilene, by day') },
      { k: 'ext', id: 'altar5', altar: true, at: 'hephaistia', r0: 60, r1: 220, text: L('הדליקי את מזבח השמש בהפייסטיה, ביום', 'Light the sun altar at Hephaistia, by day') },
      { k: 'kill', type: ['vrykolakas', 'boneArcher', 'heroWraith', 'skeleton', 'shade'], n: 30, at: 'hephaistia', r: 1000, night: true, text: L('הביסי 30 מתים־חיים ויצורי שאול בלילה, סביב הפייסטיה', 'Defeat 30 undead and creatures of the underworld by night, round Hephaistia') },
      { k: 'ext', id: 'scorpion2', at: 'thera', r0: 80, r1: 200, text: L('הביסי את העקרב של גאיה, שקם חזק יותר', "Defeat Gaia's Scorpion, risen stronger") },
      back('atalanta'),
    ],
    reward: { items: [['potion_hp', 6]] } },
];
// the skill economy (Roy 30.10): each ultimate's trial ~2 h (ult_long.js); the elite now waits in the trial's area
for (const q of AQ) if (q.ultTier) longTrial(q, { job: 'archer', tier: q.ultTier, guard: ULT_FOE[q.ultTier][0] });
export const AQ_BY = Object.fromEntries(AQ.map((q) => [q.id, q]));
// the skill economy (Roy 30.10, skillecon.js ARROW_QUEST): the two quests also teach a skill, which Iphigenia sells after, x1.5
const TAUGHT = {
  q_arrows_gryphon: { he: 'ועוד דבר: מי שהחזיקה ביצת גריפון יודעת לזרוק את רשת הזהב. איפיגניה תלמד אותך, תמורת שכר.', en: 'And one more thing: one who has held a gryphon egg knows how to cast the Golden Net. Iphigenia will teach you, for a fee.', es: 'Y una cosa más: quien ha sostenido un huevo de grifo sabe lanzar la Red Dorada. Ifigenia te la enseñará, a cambio de un pago.' },
  q_arrows_hydra: { he: 'והארס שאספת: איפיגניה יודעת לעשות ממנו חיצי מגפה. היא תלמד אותך, תמורת שכר.', en: 'And the venom you gathered: Iphigenia knows how to make Plague Arrows of it. She will teach you, for a fee.', es: 'Y el veneno que reuniste: Ifigenia sabe hacer con él Flechas de Plaga. Te las enseñará, a cambio de un pago.' },
};
const ARROW_OF = { q_arrows_gryphon: 'arc_gryphon_arrows', q_arrows_hydra: 'arc_hydra_arrows', q_arrows_apollo: 'arc_apollo_arrows' };

// the bosses (15.3 "new, boss"; 15.8): a kind already in the game, grown, named, harder (hp: x its level's boss-scaled hit points)
const BOSS = {
  boar: { type: 'boar', scale: 2.3, hp: 10, dmg: 1.35, dl: 2, tint: '#4a3020', name: L('החזיר מקלידון', 'The Calydonian Boar'), title: L('נשלח בידי ארטמיס', 'Sent by Artemis'), roar: L('האדמה רועדת. החזיר מקלידון מסתער!', 'The ground shakes. The Calydonian Boar charges!') },
  python: { type: 'pythonling', scale: 2.4, hp: 12, dmg: 1.35, dl: 2, name: L('פיתון', 'Python'), title: L('הנחש של דלפי', 'The Serpent of Delphi'), roar: L('פיתון מתפתל מתוך הנקיק!', 'Python coils out of the cleft!') },
  scorpion: { type: 'scorpion', scale: 2.8, hp: 14, dmg: 1.4, dl: 3, tint: '#3a1810', name: L('העקרב של גאיה', "Gaia's Scorpion"), title: L('הורג אוריון', 'Slayer of Orion'), roar: L('החול נפתח. העקרב של גאיה עולה מהאדמה!', "The sand splits. Gaia's Scorpion rises from the earth!") },
  scorpion2: { type: 'scorpion', scale: 3.1, hp: 18, dmg: 1.6, dl: 6, tint: '#5a2a08', name: L('העקרב של גאיה', "Gaia's Scorpion"), title: L('קם חזק יותר', 'Risen Stronger'), roar: L('העקרב חזר, והשריון שלו בוער!', 'The scorpion is back, and its shell is burning!') },
  hydra: { type: 'hydraling', scale: 2.3, hp: 12, dmg: 1.35, dl: 3, name: L('בן ההידרה', "The Hydra's Spawn"), title: L('דם לרנה', 'Blood of Lerna'), roar: L('המים רותחים. בן ההידרה מרים את ראשיו!', "The water boils. The Hydra's Spawn raises its heads!"), regrow: true },
};

// which quest's step raises which boss (the step's id is the boss's kind); the Pythian cleft's Python is q_job_arc_4's trial. The wiki
// lists them (tools/site/wiki-extract.js, the Bosses section: Roy 29.10)
const BOSS_AT = [['q_job_arc_3', 'boar'], ['q_job_arc_5', 'scorpion'], ['q_arrows_hydra', 'hydra'], ['q_arrows_apollo', 'scorpion2']];
export const ARC_BOSSES = { kinds: BOSS, at: [...BOSS_AT, ['q_job_arc_4', 'python']] };

function addItems() {
  const reg = (id, o) => { ITEMS[id] ||= { id, kind: 'quest', stack: true, ...o }; };
  reg('scythian_gorytos', { color: '#a8743a', name: L('הגוריטוס הסקיתי', 'The Scythian Gorytos', 'El gorytos escita'), desc: L('נרתיק קשת וחצים של רוכב סקיתי. אטלנטה תרצה לראות אותו.', "A Scythian rider's case for bow and arrows. Atalanta will want to see it.", 'El estuche de arco y flechas de un jinete escita. Atalanta querrá verlo.') });
  reg('boar_track', { color: '#6a4a2a', name: L('עקבות החזיר', "The Boar's Tracks", 'Las huellas del jabalí'), desc: L('טביעה בבוץ, גדולה ככף יד של ענק.', "A print in the mud, as big as a giant's palm.", 'Una huella en el barro, grande como la palma de un gigante.') });
  reg('gryphon_nest', { color: '#d8b050', name: L('נוצה מקן גריפון', 'Feather from a Gryphon Nest', 'Pluma de un nido de grifo'), desc: L('נוצת זהב שלא מתכופפת.', 'A golden feather that will not bend.', 'Una pluma dorada que no se dobla.') });
  reg('gryphon_egg', { color: '#f0c840', name: L('ביצת גריפון זהובה', 'Golden Gryphon Egg', 'Huevo de grifo dorado'), desc: L('חמה, וכבדה כמו זהב. טאוקרוס ביקש אותה.', 'Warm, and heavy as gold. Teucer asked for it.', 'Cálido y pesado como el oro. Teucro lo pidió.') });
  reg('venom_sac', { color: '#7ac040', name: L('שק ארס', 'Venom Sac', 'Saco de veneno'), desc: L('ארס של יצור חזק. טאוקרוס ביקש עשרים וחמישה.', 'The venom of a strong creature. Teucer asked for twenty-five.', 'El veneno de una criatura fuerte. Teucro pidió veinticinco.') });
  reg('star_shard', { color: '#e8f0ff', name: L('רסיס כוכב', 'Star Shard', 'Fragmento de estrella'), desc: L('רסיס מאחת הפליאדות, שבע האחיות. אטלנטה ביקשה שבעה.', 'A shard of one of the Pleiades, the Seven Sisters. Atalanta asked for seven.', 'Un fragmento de una de las Pléyades, las Siete Hermanas. Atalanta pidió siete.') });
  reg('sun_shard', { color: '#ffd24a', name: L('רסיס שמש', 'Sun Shard', 'Fragmento de sol'), desc: L('רסיס חם של אור השמש. נופל רק מהעקרב של גאיה. טאוקרוס צריך אחד לכל אשפת חיצי שמש.', "A warm shard of sunlight. Only Gaia's Scorpion drops it. Teucer needs one for each quiver of sun arrows.", 'Un fragmento cálido de luz del sol. Solo lo deja el Escorpión de Gea. Teucro necesita uno por cada carcaj de flechas de sol.') });
}

// ------------------------------------------------------------------------------------------- install
// (before main.js makes the Quests: the quests join the table; the rest hooks itself in once g.quests is there)
export function installArcherQuests(g) {
  if (g.archerQuests) return g.archerQuests;
  addItems();
  addQuests(AQ);
  const F = () => (g.flags.arq ||= {});
  const Q = () => g.quests, act = (id) => !!Q()?.act?.[id], done = (id) => !!Q()?.done?.has(id);
  const stepOf = (id) => Q()?.extStep(id);
  const toast = (x, ms = 4000) => g.ui?.toast?.(t(x), ms);
  const sfx = (n, o) => { try { audio.sfxPlay?.(n, o); } catch { /* audio not started */ } };
  const H = () => g.hero, J = () => g.jobs;
  const isArcher = () => J()?.active === 'archer';
  const night = () => !!g.world?.sky?.isNight;
  const npcPos = (key) => g.jobPlaces?.ctx?.npcPos?.(key) || (T.PLACES.grove && { x: T.PLACES.grove.x, z: T.PLACES.grove.z }) || null;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const ground = (x, z) => g.world?.ground?.(x, z) ?? 0;
  let hooked = null, acc = 0, boss = null, trial = null, elite = null, trialN = 0, trialRest = 0, trialFails = 0; // (a failed trial rests 6 s before it starts again at the mark)
  const props = new Map(); // step props in the world (sun stones, altars): key -> {root, list}

  // the land whose monsters are nearest a level (the ultimates' elites): a place of the map, found once and kept in the save
  function levelPlace(lvl) {
    const f = F(); f.lp ||= {}; if (f.lp[lvl] && T.PLACES[f.lp[lvl]]) return f.lp[lvl];
    let best = null, bd = Infinity;
    for (const [id, p] of Object.entries(T.PLACES)) {
      if (!p || p.x == null || !['city', 'town', 'village', 'landmark', 'home'].includes(p.kind)) continue;
      const d = Math.abs(monsterLevel(p.x + 80, p.z + 80, g.stage) - lvl); if (d < bd) { bd = d; best = id; }
    }
    if (best) f.lp[lvl] = best; return best;
  }
  // where each ext / trial step is (the tracker's arrow, the map's goal)
  const where = (q, s) => {
    const Qs = Q(); if (!Qs) return null;
    if (s.id === 'back') return npcPos(s.who);
    if (s.id === 'ranged') { const p = T.PLACES[s.at]; return p && { x: p.x, z: p.z }; }
    if (s.id === 'shards') { const p = g.player?.pos, a = T.PLACES.mytilene, b = T.PLACES.chios; if (!a || !b) return null; const da = p ? Math.hypot(p.x - a.x, p.z - a.z) : 0, db = p ? Math.hypot(p.x - b.x, p.z - b.z) : 1; const c = da <= db ? a : b; return { x: c.x, z: c.z }; }
    if (s.id === 'elite') { if (!s.at) { s.at = levelPlace(ARC[ULTS[s.tier]].lvl); s.r0 = 70; s.r1 = 180; } return s.at ? Qs.spotFor(q, s) : null; }
    return Qs.spotFor(q, s);
  };

  // g.quests is made after this: hook it once it is there
  function hook(Qs) {
    if (hooked === Qs) return; hooked = Qs;
    for (const q of AQ) Qs.ext[q.id] = (s) => where(q, s);
    const complete0 = Qs.complete.bind(Qs);
    Qs.complete = (q) => {
      const r = complete0(q);
      if (ARROW_OF[q.id]) toast(L(`טאוקרוס יודע עכשיו להכין לך ${ITEMS[ARROW_OF[q.id]]?.name?.he || 'חצים חדשים'}.`, `Teucer now knows how to make you ${ITEMS[ARROW_OF[q.id]]?.name?.en || 'new arrows'}.`), 5000);
      const ult = AQ_BY[q.id]?.ultTier; if (ult) toast(L('איפיגניה תלמד אותך עכשיו את האולטימייט.', 'Iphigenia will now teach you the ultimate.'), 5000);
      return r;
    };
    const kill0 = Qs.onKill.bind(Qs);
    Qs.onKill = (e) => { kill0(e); try { onKill(Qs, e); } catch (err) { console.warn('archer quests kill', err); } };
  }
  function onKill(Qs, e) {
    const p = g.player?.pos;
    // the Stoneborn by the Library, only from afar
    if (stepOf('q_job_arc_2') === 'ranged' && e.type === 'stoneborn') {
      const far = p && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > 10;
      if (far) { const st = Qs.act.q_job_arc_2; st.n++; if (st.n >= 10) Qs.advanceExt('q_job_arc_2', 'ranged'); else { g.autosave?.(); Qs.refreshMarks(); } }
      else toast(L('קרוב מדי: רק מטווח של יותר מ־10 מ׳ זה נחשב.', 'Too close: it only counts from more than 10 m.'), 2500);
    }
    // the star shards: an elite of Mytilene or Chios
    if (stepOf('q_job_arc_5') === 'shards' && e.elite && !e.boss && nearAny(e.pos, ['mytilene', 'chios'], 900)) {
      g.dropLoot?.('star_shard', 1, e.pos.x + .5, e.pos.z + .3, true);
    }
    // the venom sacs: a creature of level 130 or more
    if (act('q_arrows_hydra') && Qs.step(AQ_BY.q_arrows_hydra)?.k === 'collect' && (e.level | 0) >= 130 && !e.animal && Math.random() < .4) g.dropLoot?.('venom_sac', 1, e.pos.x + .5, e.pos.z + .3, true);
    if (boss && e === boss.e && !e.arcTrial) bossDown();
    if (elite && e === elite.e) eliteDown();
    if (trial && e.arcTrial === trial.key) trialKill(e);
  }
  const nearAny = (pos, ids, r) => ids.some((id) => { const c = T.PLACES[id]; return c && Math.hypot(pos.x - c.x, pos.z - c.z) < r; });
  // the shards picked up count for the step
  function shardCount() {
    const Qs = Q(); if (stepOf('q_job_arc_5') !== 'shards') return;
    const n = Math.min(7, H().count('star_shard')); Qs.act.q_job_arc_5.n = n;
    if (n >= 7) { H().takeItem?.('star_shard', 7); toast(L('שבעה רסיסים. הם זוהרים כמו הפליאדות.', 'Seven shards. They glow like the Pleiades.'), 4000); Qs.advanceExt('q_job_arc_5', 'shards'); }
  }

  // ---- a boss (the Boar, the Scorpion, the Hydra's Spawn): it rises when she comes near its mark, and waits there for her
  function spawnBoss(q, s, kind, at) {
    const B = BOSS[kind], lv = Math.max(q.lvl + B.dl, (H().level | 0) + 1);
    const e = g.spawnEnemy?.(B.type, at.x, at.z, { level: lv, elite: true, boss: true, spawnFx: true }); if (!e) return null;
    e.boss = true; e.arcBoss = kind; e.name = B.name; e.noTown = true; e.lairGuard = true; e.boomed = true; // (boomed: the whelp does not split; tierOf reads e.boss)
    e.maxHp = e.hp = Math.round(e.maxHp * B.hp); e._dmg *= B.dmg;
    e.baseScale *= B.scale / 1.25; e.radius *= B.scale / 1.25; e.aggro = Math.max(e.aggro || 0, 30);
    if (B.tint) tint(e, B.tint);
    if (e.state === 'idle' || e.state === 'lurk') e.state = 'chase';
    if (B.regrow) hydraHeads(e);
    boss = { q, s, kind, e, at, ui: bossBar(B.name, L(`${t(B.title)} · רמה ${lv}`, `${t(B.title)} · Level ${lv}`)), heads: 0 };
    toast(B.roar, 4500); sfx('boss_roar'); g.shake?.(.5);
    g.fx?.spawn?.(V(at.x, ground(at.x, at.z) + .4, at.z), 40, { colors: ['#6a4a2a', '#a8884a', '#e8d9a0'], speed: 6, life: 1.2, gravity: 6, size: .25, spread: 2 });
    return boss;
  }
  function tint(e, c) { const col = new THREE.Color(c); e.rig?.root?.traverse((o) => { if (o.isMesh && o.material?.color && !o.userData.outline && !o.userData.fx) { o.material = o.material.clone(); o.material.color.lerp(col, .45); } }); }
  // 15.8 "heads that grow back: fire, or many blows fast": with no fire on it and fewer than 6 blows in 3 s, a head grows back
  // every 5 s (6% of its life); fire on it holds the heads back for 6 s
  function hydraHeads(e) {
    const dmg0 = e.damage.bind(e); e.hits = [];
    e.damage = (amount, from, o = {}) => {
      const r = dmg0(amount, from, o), now = g.time || 0;
      if (o && typeof o === 'object' && (o.el === 'fire' || o.el === 'burn' || o.dot === 'burn' || o.burn)) { if (!e.seared || e.seared < now) g.floatAt?.(e.pos, t(L('נצרב', 'SEARED')), 'crit', 3); e.seared = now + 6; }
      e.hits.push(now); return r;
    };
    e.regrowT = 5;
  }
  function tickHydra(dt) {
    const e = boss?.e; if (!e || e.dead || !BOSS[boss.kind].regrow) return;
    if ((e.regrowT -= dt) > 0) return; e.regrowT = 5;
    const now = g.time || 0; e.hits = e.hits.filter((x) => x > now - 3);
    if ((e.seared || 0) > now || e.hits.length >= 6 || e.hp >= e.maxHp) return;
    e.hp = Math.min(e.maxHp, e.hp + e.maxHp * .06); boss.heads++;
    g.floatAt?.(e.pos, t(L('ראש חדש צמח!', 'A head grows back!')), 'heal', 3.4);
    g.fx?.spawn?.(V(e.pos.x, e.pos.y + 2.4, e.pos.z), 22, { colors: ['#c8ff60', '#3a6a4a', '#ffffff'], speed: 3, life: .9, gravity: -1, size: .18, spread: 1 });
    if (boss.heads === 1) toast(L('הראשים צומחים מחדש! אש, או הרבה מכות מהר.', 'The heads grow back! Fire, or many quick blows.'), 5000);
  }
  function drawBoss() { if (!boss?.ui) return; const f = boss.ui.querySelector('.bb-fill'), gh = boss.ui.querySelector('.bb-ghost'), w = (Math.max(0, boss.e.hp / boss.e.maxHp) * 100).toFixed(1) + '%'; if (f) f.style.width = w; if (gh) gh.style.width = w; }
  function hideBar(ui) { if (!ui) return; ui.classList.add('gone'); const tok = ui.tok; setTimeout(() => { if (ui.tok === tok) ui.hidden = true; }, 900); }
  function dropBoss(why) { if (!boss) return; const { e, ui } = boss; boss = null; hideBar(ui); if (!e.dead) { e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); } if (why) toast(why, 4500); }
  function bossDown() {
    const b = boss; if (!b) return; boss = null; hideBar(b.ui);
    toast(L(`${t(BOSS[b.kind].name)} נפל!`, `${t(BOSS[b.kind].name)} has fallen!`), 5000); sfx('quest_done');
    const e = b.e;
    if (b.kind === 'scorpion2') { const f = F(); if (!f.sun) { f.sun = 1; g.dropLoot?.('sun_shard', 1, e.pos.x + .6, e.pos.z, true); } else if (Math.random() < .1) g.dropLoot?.('sun_shard', 1, e.pos.x + .6, e.pos.z, true); } // 15.8: the first time sure; then ~10% (6.2a)
    g.dropLoot?.('drachma', 60 + (e.level | 0) * 12, e.pos.x - .5, e.pos.z);
    Q().advanceExt(b.q.id, b.s.id);
  }
  // ---- the ultimate's trial (15.7): one elite waits at its mark
  function spawnElite(q, s, at) {
    const [type, name] = ULT_FOE[s.tier], lv = ARC[ULTS[s.tier]].lvl + 2;
    const e = g.spawnEnemy?.(type, at.x, at.z, { level: lv, elite: true, spawnFx: true }); if (!e) return;
    e.name = name; e.arcElite = true; e.maxHp = e.hp = Math.round(e.maxHp * 3); e.aggro = Math.max(e.aggro || 0, 22); e.lairGuard = true;
    elite = { q, s, e };
    toast(L(`${name.he} מחכה לך.`, `The ${name.en} is waiting for you.`), 4000); sfx('discover');
  }
  function eliteDown() { const x = elite; elite = null; toast(L(`${x.e.name?.he || ''} נפל. חזרי לאטלנטה.`, `The ${x.e.name?.en || 'elite'} is down. Go back to Atalanta.`), 4500); Q().advanceExt(x.q.id, x.s.id); }
  function dropElite() { if (!elite) return; const e = elite.e; elite = null; if (!e.dead) { e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); } }

  // ---- the Pythian cleft (a `trial`, 15: "waves in a limited time at a marked place; fail -> the step starts over"):
  // Python and two of his brood, then four more of the brood while he still lives; all down in 240 s
  function startTrial(q, s, at) {
    const key = q.id + ':' + (++trialN); trial = { q, s, at, key, t: s.secs || 240, foes: [], said: 0, wave: 0 };
    g.trial = true; Q().act[q.id].n = 0;
    const b = spawnBoss(q, s, 'python', { x: at.x + 4, z: at.z + 4 }); if (b) { b.e.arcTrial = key; trial.foes.push(b.e); }
    brood(2); sfx('discover');
  }
  function brood(n) {
    const T0 = trial; if (!T0) return; const lv = Math.max(1, (H().level | 0) - 2);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + T0.wave, x = T0.at.x + Math.sin(a) * 9, z = T0.at.z + Math.cos(a) * 9;
      const e = g.spawnEnemy?.('pythonling', x, z, { level: lv, spawnFx: true }); if (!e) continue;
      e.arcTrial = T0.key; e.name = L('צאצא של פיתון', "Python's Brood"); e.boomed = true; if (e.state === 'idle' || e.state === 'lurk') e.state = 'chase';
      T0.foes.push(e);
    }
  }
  function trialKill(e) {
    const T0 = trial; if (!T0) return; const st = Q().act[T0.q.id]; if (st) st.n++;
    if (boss && e === boss.e) { hideBar(boss.ui); boss = null; toast(L('פיתון נפל! עוד צאצאים בנקיק.', 'Python is down! More of his brood in the cleft.'), 3000); }
    const py = T0.foes[0];
    if (!T0.wave && py && !py.dead && py.hp < py.maxHp * .5) { T0.wave = 1; toast(L('פיתון שורק, ועוד צאצאים זוחלים מהסלעים!', 'Python hisses, and more of his brood crawl from the rocks!'), 3500); brood(4); }
    if (T0.foes.every((f) => f.dead)) endTrial(true);
  }
  function endTrial(won, why) {
    if (!trial) return; const { q, s, foes } = trial; trial = null; g.trial = false;
    if (boss && foes.includes(boss.e)) { if (won) { hideBar(boss.ui); boss = null; } else dropBoss(); }
    for (const e of foes) if (!e.dead) { e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); }
    if (won) { toast(L('פיתון נפל, כמו שנפל לחיצים של אפולו.', "Python falls, as he fell to Apollo's arrows."), 5000); sfx('quest_done'); Q().advanceExt(q.id, s.id); }
    else { trialFails++; trialRest = g.time + 6; Q().act[q.id] && (Q().act[q.id].n = 0); if (why !== '') toast(why || L('הניסיון נכשל. חזרי לסימן כדי לנסות שוב.', 'The trial failed. Go back to the mark to try again.'), 5000); Q().refreshMarks(); }
  }

  // ---- the sun stones (q_job_arc_4): three gold stones on rock columns round the mark; an arrow from 15 m or more lights one
  // (her bow reaches 16-18 m, spec 6.1: the spec's "30 m" is the line to a stone up on its rock, not the ground between)
  const STONE_MIN = 15;
  function stoneSpots(at) { const out = []; for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + .6; for (let r = 26; r < 70; r += 6) { const x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r, h = T.heightAt(x, z); if (h > 1.5 && T.waterAt(x, z, h, T.coastDist(x, z)) == null && !g.world.collide?.blocked?.(x, z, 1.2)) { out.push({ x, z }); break; } } } return out; }
  function makeStones(q, s, at) {
    const root = new THREE.Group(), list = [], rock = new THREE.MeshLambertMaterial({ color: '#8a8070' }), lit = F().stones ||= [];
    stoneSpots(at).forEach((sp, i) => {
      const gy = ground(sp.x, sp.z), H0 = 7 + i * 1.5;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, H0, 7), rock); col.position.set(sp.x, gy + H0 / 2, sp.z); root.add(col);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.2, .5, 7), rock); cap.position.set(sp.x, gy + H0 + .25, sp.z); root.add(cap);
      const on = lit.includes(i), mat = new THREE.MeshLambertMaterial({ color: on ? '#fff2a0' : '#c89a30', emissive: on ? '#ffb020' : '#3a2a08' });
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.75, 0), mat); gem.position.set(sp.x, gy + H0 + 1.4, sp.z); root.add(gem);
      const x = { i, gem, mat, dummy: true, sunStone: true, radius: 1.1, level: 1, pos: V(sp.x, gy + H0 + .7, sp.z), T: { height: 1.6 }, hit: on, dead: on, noAim: on };
      x.struck = (shot) => strikeStone(q, s, x, shot?.from); x.damage = () => strikeStone(q, s, x, null);
      list.push(x); if (!on) (g.dummies ||= []).push(x);
    });
    g.scene.add(root);
    return { root, list, key: q.id + ':stones', at };
  }
  function strikeStone(q, s, x, from) {
    if (x.hit) return false; const p = g.player?.pos, o = from || p; if (!o) return false;
    const d = Math.hypot(x.pos.x - o.x, x.pos.z - o.z);
    if (d < STONE_MIN) { toast(L(`קרוב מדי: מטווח של ${STONE_MIN} מ׳ לפחות.`, `Too close: from ${STONE_MIN} m at least.`), 2200); return false; }
    x.hit = x.dead = x.noAim = true; g.dummies = (g.dummies || []).filter((d0) => d0 !== x);
    x.mat.color.set('#fff2a0'); x.mat.emissive.set('#ffb020');
    const lit = (F().stones ||= []); if (!lit.includes(x.i)) lit.push(x.i);
    const st = Q().act[q.id]; if (st) st.n = lit.length;
    g.fx?.spawn?.(x.pos.clone().setY(x.pos.y + .7), 40, { colors: ['#fff6c0', '#ffd24a', '#ffffff'], speed: 6, life: 1.2, gravity: -.5, size: .22, spread: .6 });
    sfx('magic'); g.floatAt?.(x.pos, `${lit.length}/3`, 'exp', .3);
    if (lit.length >= 3) { toast(L('שלוש אבני השמש בוערות. אפולו ראה.', 'The three sun stones blaze. Apollo has seen.'), 4500); Q().advanceExt(q.id, 'stones'); }
    else Q().refreshMarks();
    g.autosave?.(); return true;
  }
  // ---- the sun altars (q_arrows_apollo): a stone altar at each mark; lit only by day
  function makeAltar(q, s, at) {
    const root = new THREE.Group(), stone = new THREE.MeshLambertMaterial({ color: '#d8ccb0' }), gold = new THREE.MeshLambertMaterial({ color: '#c8962a', emissive: '#3a2a08' });
    const gy = ground(at.x, at.z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, .5, 2.2), stone); base.position.set(at.x, gy + .25, at.z); root.add(base);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 1.5), stone); body.position.set(at.x, gy + 1.05, at.z); root.add(body);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.75, .45, .35, 10), gold); bowl.position.set(at.x, gy + 1.78, at.z); root.add(bowl);
    for (let k = 0; k < 8; k++) { const ray = new THREE.Mesh(new THREE.BoxGeometry(.12, .04, .5), gold); const a = k / 8 * Math.PI * 2; ray.position.set(at.x + Math.sin(a) * 1.0, gy + 1.62, at.z + Math.cos(a) * 1.0); ray.rotation.y = a; root.add(ray); }
    g.scene.add(root);
    const rec = { root, at, gy, fx: 0, it: null };
    rec.it = g.addInteract?.({ pos: { x: at.x, z: at.z }, r: 2.8, h: 2.2, kind: 'quest', label: () => t(night() ? L('המזבח מחכה לשמש', 'The altar waits for the sun') : L('להדליק את מזבח השמש', 'Light the sun altar')), onUse: () => {
      if (Q().extStep(q.id) !== s.id) return;
      if (night()) { toast(L('המזבח קר. אפולו נוסע בשמיים רק ביום: חזרי כשהשמש זורחת.', 'The altar is cold. Apollo rides the sky only by day: come back when the sun is up.'), 4000); return; }
      g.fx?.spawn?.(V(at.x, gy + 2.2, at.z), 50, { colors: ['#fff6c0', '#ffd24a', '#ff9a2a', '#ffffff'], speed: 5, life: 1.4, gravity: -2, size: .24, spread: .6 });
      sfx('bell'); toast(L('הלהבה עולה זהובה, והאוויר רועד מחום.', 'The flame rises golden, and the air shimmers with heat.'), 3500);
      Q().advanceExt(q.id, s.id);
    } });
    return rec;
  }
  function dropProp(key) { const r = props.get(key); if (!r) return; r.root?.removeFromParent(); if (r.it) g.removeInteract?.(r.it); for (const x of r.list || []) { g.dummies = (g.dummies || []).filter((d) => d !== x); } props.delete(key); }

  // ---- every quarter of a second
  g.updaters.push({ fn: (dt) => {
    const Qs = Q(); if (!Qs || !g.hero || g.state !== 'play') return;
    hook(Qs);
    if (boss) { drawBoss(); tickHydra(dt); }
    acc += dt; if (acc < .25) return; const step = acc; acc = 0;
    const p = g.player?.pos; if (!p || g.world?.realm) return;
    // the Stoneborn by the Library: a few always there while the step is on and she is near
    if (stepOf('q_job_arc_2') === 'ranged') keepFoes('stoneborn', T.PLACES.library, 260, 3);
    // the shards
    if (stepOf('q_job_arc_5') === 'shards') { shardCount(); keepElites(['mytilene', 'chios']); }
    // night visits
    for (const [qid, sid, msg] of [['q_job_arc_5', 'cliff', L('הכוכבים יורדים נמוך מעל הצוק. אוריון מחכה בשמיים, והעקרב מתחת לרגלייך.', 'The stars hang low over the cliff. Orion waits in the sky, and the scorpion under your feet.')], ['q_arrows_hydra', 'marsh', L('הביצה שקטה מדי. משהו נושם מתחת למים.', 'The marsh is too quiet. Something breathes under the water.')]]) {
      if (stepOf(qid) !== sid) continue; const q = AQ_BY[qid], s = Qs.step(q), at = Qs.spotFor(q, s); if (!at) continue;
      if (Math.hypot(p.x - at.x, p.z - at.z) < 12) { if (night()) { toast(msg, 5000); sfx('discover'); Qs.advanceExt(qid, sid); } else if ((F().dayHint || 0) < (g.time || 0)) { F().dayHint = (g.time || 0) + 20; toast(L('לא עכשיו. חזרי לכאן בלילה.', 'Not now. Come back here by night.'), 3500); } }
    }
    // the bosses: they rise within 45 m of their mark; she leaves (or falls), they sink back
    const bs = BOSS_AT.find(([qid, sid]) => stepOf(qid) === sid);
    if (bs && !trial) {
      const q = AQ_BY[bs[0]], s = Qs.step(q), at = Qs.spotFor(q, s);
      if (at && !boss && Math.hypot(p.x - at.x, p.z - at.z) < 45 && !g.cutscene) spawnBoss(q, s, bs[1], at);
      if (boss && (g.player.dead || Math.hypot(p.x - boss.e.pos.x, p.z - boss.e.pos.z) > 90)) dropBoss(L('הטרף חמק. חזרי לסימן כדי לנסות שוב.', 'The quarry slipped away. Go back to the mark to try again.'));
    } else if (boss && !trial) dropBoss();
    // the ultimates' elites
    const uq = [2, 3, 4, 5].map((tr) => ARC_ULT_QUEST[tr]).find((id) => stepOf(id) === 'elite');
    if (uq) { const q = AQ_BY[uq], s = Qs.step(q), at = where(q, s); if (at && !elite && Math.hypot(p.x - at.x, p.z - at.z) < 40) spawnElite(q, s, at); if (elite && Math.hypot(p.x - elite.e.pos.x, p.z - elite.e.pos.z) > 120) dropElite(); }
    else dropElite();
    // the Pythian cleft
    if (stepOf('q_job_arc_4') === 'python') {
      const q = AQ_BY.q_job_arc_4, s = Qs.step(q), at = Qs.spotFor(q, s);
      if (at && !trial && g.time >= trialRest && Math.hypot(p.x - at.x, p.z - at.z) < 14 && !g.cutscene) startTrial(q, s, at);
      if (trial) {
        trial.t -= step;
        if (g.player.dead) endTrial(false, L('נפלת. הניסיון מתחיל מחדש.', 'You fell. The trial starts over.'));
        else if (Math.hypot(p.x - trial.at.x, p.z - trial.at.z) > 45) endTrial(false, L('יצאת מהנקיק. הניסיון נכשל.', 'You left the cleft. The trial failed.'));
        else if (trial.t <= 0) endTrial(false, L('הזמן עבר. הניסיון נכשל.', 'Time is up. The trial failed.'));
        else if (Math.ceil(trial.t) % 30 === 0 && Math.ceil(trial.t) !== trial.said) { trial.said = Math.ceil(trial.t); toast(L(`נשארו ${trial.said} שניות`, `${trial.said} seconds left`), 1800); }
      }
    } else if (trial) endTrial(false, '');
    // the sun stones and the altars: built while she is within 200 m of the step's mark
    const want = new Set();
    if (stepOf('q_job_arc_4') === 'stones') { const q = AQ_BY.q_job_arc_4, s = Qs.step(q), at = Qs.spotFor(q, s); if (at && Math.hypot(p.x - at.x, p.z - at.z) < 200) { want.add('stones'); if (!props.has('stones')) props.set('stones', makeStones(q, s, at)); } }
    const aqS = act('q_arrows_apollo') && Qs.step(AQ_BY.q_arrows_apollo);
    if (aqS?.altar) { const q = AQ_BY.q_arrows_apollo, at = Qs.spotFor(q, aqS), key = 'altar:' + aqS.id; if (at && Math.hypot(p.x - at.x, p.z - at.z) < 200) { want.add(key); if (!props.has(key)) props.set(key, makeAltar(q, aqS, at)); } }
    for (const k of [...props.keys()]) if (!want.has(k)) dropProp(k);
  } });
  // a few of a kind kept round a place while a step needs them (they go when she leaves, like the quests' own hunters)
  const kept = [];
  function keepFoes(type, c, r, n) {
    const p = g.player.pos; if (!c) return;
    for (let i = kept.length - 1; i >= 0; i--) { const e = kept[i]; if (e.dead || Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > 160) { if (!e.dead) { e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); } kept.splice(i, 1); } }
    if (Math.hypot(p.x - c.x, p.z - c.z) > r) return;
    const near = (g.enemies || []).filter((e) => !e.dead && e.type === type && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 50).length;
    for (let k = 0, made = 0; k < 14 && near + made < n; k++) {
      const a = Math.random() * Math.PI * 2, rr = 22 + Math.random() * 10, x = p.x + Math.sin(a) * rr, z = p.z + Math.cos(a) * rr, h = T.heightAt(x, z);
      if (h < 1.5 || T.waterAt(x, z, h, T.coastDist(x, z)) != null || g.world.collide?.blocked?.(x, z, .8) || g.townAt?.(x, z, 3)) continue;
      const e = g.spawnEnemy?.(type, x, z, { spawnFx: true }); if (e) { e.questHunt = 'q_job_arc_2'; kept.push(e); made++; }
    }
  }
  // the elites of Mytilene and Chios (the shards): one elite at a time while she is in their lands
  function keepElites(ids) {
    const p = g.player.pos, c = ids.map((id) => T.PLACES[id]).find((x) => x && Math.hypot(p.x - x.x, p.z - x.z) < 700); if (!c) return;
    if ((g.enemies || []).some((e) => !e.dead && e.elite && !e.boss && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 60)) return;
    if ((F().eliteT || 0) > (g.time || 0)) return; F().eliteT = (g.time || 0) + 20;
    const kinds = ['heroWraith', 'gorgonite', 'basilisk', 'chimeraWhelp'];
    for (let k = 0; k < 12; k++) {
      const a = Math.random() * Math.PI * 2, rr = 26 + Math.random() * 8, x = p.x + Math.sin(a) * rr, z = p.z + Math.cos(a) * rr, h = T.heightAt(x, z);
      if (h < 1.5 || T.waterAt(x, z, h, T.coastDist(x, z)) != null || g.world.collide?.blocked?.(x, z, .8) || g.townAt?.(x, z, 3)) continue;
      const e = g.spawnEnemy?.(kinds[Math.floor(Math.random() * kinds.length)], x, z, { elite: true, spawnFx: true }); if (e) { e.questHunt = 'q_job_arc_5'; kept.push(e); }
      break;
    }
  }

  // ------------------------------------------------------------------ the people of the grove (jobplaces.js phase 7 hooks)
  const S = () => g.S;
  const fxAt = (pos) => g.fx?.spawn?.(V(pos.x, ground(pos.x, pos.z) + .4, pos.z), 50, { colors: ['#e8d9a0', '#c8b080', '#ffffff'], speed: 4, life: 1, gravity: -1, size: .2, spread: 1.2 });
  const begin = (id, who) => { if (Q()?.begin(id, t(who))) { Q().track(id); Q().refreshMarks(); } };
  const finish = (id) => Q()?.advanceExt(id, 'back');
  const stepIs = (id, sid) => stepOf(id) === sid;
  // the tier's own advance, once its quest is done: what talkMaster's "Advance to job N" does
  async function advanceNow(say) {
    const nt = J().nextTier(); if (!nt) return;
    if (!nt.ready) { await say(nt.primary > 0 ? L(`עכשיו את מוכנה בלב. הגוף עוד לא: צריך רמה ${nt.level} ו־${nt.primary} ${String(nt.stat).toUpperCase()}. חזרי אליי אז.`, `Now you are ready in your heart. Your body is not yet: you need level ${nt.level} and ${nt.primary} ${String(nt.stat).toUpperCase()}. Come back to me then.`) : L(`עכשיו את מוכנה בלב. הגוף עוד לא: צריך רמה ${nt.level}. חזרי אליי אז.`, `Now you are ready in your heart. Your body is not yet: you need level ${nt.level}. Come back to me then.`)); return; }
    const r = await J().chiron.advance(null);
    if (r?.ok) { fxAt(g.player.pos); await say(L('עלית בדרגה. ארטמיס רואה אותך מרחוק עכשיו.', 'You have risen. Artemis sees you from afar now.')); }
  }
  const HINT = {
    q_job_arc_2: L('עורבים סביב דלפי, הגוריטוס ליד טבור העולם, ובני האבן ליד הספרייה: רק מרחוק.', 'Corax round Delphi, the gorytos by the Navel of the World, and the Stoneborn by the Library: only from afar.'),
    q_job_arc_3: L('עקבות בין פלה לדיון, ציד בלילה, ואז החזיר עצמו. אל תעמדי מולו כשהוא מסתער.', 'Tracks between Pella and Dion, a night hunt, then the boar itself. Do not stand in front of it when it charges.'),
    q_job_arc_5: L('שבעה רסיסים מהעיליות של מיטילנה וכיוס. ואז הצוק בתרה, בלילה. העקרב יבוא אלייך.', 'Seven shards from the elites of Mytilene and Chios. Then the cliff on Thera, by night. The scorpion will come to you.'),
    q_arrows_apollo: L('חמישה מזבחות ביום, שלושים מתים בלילה, ואז העקרב שוב. הוא יהיה חזק יותר.', 'Five altars by day, thirty dead by night, then the scorpion again. It will be stronger.'),
  };
  // Atalanta's options (g.jobExt.archer.masterOptions): the tiers' quests, the ultimates' trials, the Apollo arrows
  function masterOptions({ p, add, say, key }) {
    if (key !== 'atalanta' || !isArcher()) return;
    const H0 = H(), nt = J().nextTier();
    const tq = nt && TIER_QUEST[nt.tier];
    if (tq) {
      const q = AQ_BY[tq];
      if (q.giver.role === 'atalanta') {
        if (stepIs(tq, 'back')) add(L('חזרתי מהציד', 'I am back from the hunt'), async () => { finish(tq); await say(L('ראיתי. את מוכנה לדרגה הבאה.', 'I saw. You are ready for the next rank.')); await advanceNow(say); });
        else if (act(tq)) add(L('על הציד שלי', 'About my hunt'), async () => { await say(HINT[tq] || q.offer); Q().track(tq); Q().refreshMarks(); });
        else if (!done(tq)) add(L(`הציד של עבודה ${nt.tier}`, `The hunt of job ${nt.tier}`), async () => {
          if (H0.level < q.lvl) { await say(L(`עוד מוקדם. חזרי אליי ברמה ${q.lvl}.`, `It is too early. Come back to me at level ${q.lvl}.`)); return; }
          await say(q.offer); begin(tq, p.def.n);
        });
      } else if (!done(tq) && !act(tq) && H0.level >= q.lvl) add(L(`עבודה ${nt.tier}`, `Job ${nt.tier}`), async () => { await say(L('לא אני אלמד אותך את זה. איפיגניה, הכוהנת, מחכה לך.', 'I am not the one to teach you this. Iphigenia, the priestess, is waiting for you.')); });
    }
    // 15.7: the ultimate of her tier, at its level
    for (let tr = 2; tr <= Math.min(5, J().tier | 0); tr++) {
      const id = ARC_ULT_QUEST[tr], q = AQ_BY[id];
      if (done(id)) continue;
      if (stepIs(id, 'back')) { add(L('הפלתי את העילית', 'I brought the elite down'), async () => { finish(id); await say(L(`יפה. לכי לאיפיגניה: היא תלמד אותך ${SKILL_NAME(ULTS[tr]).he}.`, `Well done. Go to Iphigenia: she will teach you ${SKILL_NAME(ULTS[tr]).en}.`)); }); break; }
      if (act(id)) { add(L('על ניסיון האולטימייט', "About the ultimate's trial"), async () => { await say(L('עילית אחת, בארץ ברמה שלך. החץ שלי מראה לך איפה.', 'One elite, in a land of your level. My arrow shows you where.')); Q().track(id); Q().refreshMarks(); }); break; }
      if (H0.level >= q.lvl) { add(L('ניסיון האולטימייט', "The ultimate's trial"), async () => { await say(q.offer); begin(id, p.def.n); }); break; }
    }
    // 15.8: the arrows of Apollo, after the Starhunter
    if (stepIs('q_arrows_apollo', 'back')) add(L('הבאתי את רסיס השמש', 'I brought the sun shard'), async () => { finish('q_arrows_apollo'); await say(L('תני אותו לטאוקרוס. הוא כבר יודע מה לעשות בו.', 'Give it to Teucer. He already knows what to do with it.')); });
    else if (act('q_arrows_apollo')) add(L('על אש השמש', 'About the fire of the sun'), async () => { await say(HINT.q_arrows_apollo); Q().track('q_arrows_apollo'); Q().refreshMarks(); });
    else if (!done('q_arrows_apollo') && done('q_job_arc_5') && H0.level >= 200) add(L('החצים של אפולו', 'The arrows of Apollo'), async () => { await say(AQ_BY.q_arrows_apollo.offer); begin('q_arrows_apollo', p.def.n); });
  }
  const SKILL_NAME = (id) => SKILLS[id]?.name || { he: 'האולטימייט', en: 'the ultimate' };
  // the next tier's "Advance to job N" waits for its quest (jobplaces.js gate)
  const tierGate = (tier) => !TIER_QUEST[tier] || done(TIER_QUEST[tier]);
  // Iphigenia (q_job_arc_4) and Teucer (the gryphon and hydra arrows): a word before the shop when there is one to say
  async function talk(p) {
    const key = p.key, s = S(); if (!s || !isArcher()) return false;
    const say = (x) => s.say(key, x), opts = [], acts = [];
    const add = (label, fn) => { opts.push(label); acts.push(fn); };
    if (key === 'iphigenia') {
      const nt = J().nextTier(), q = AQ_BY.q_job_arc_4;
      if (stepIs(q.id, 'back')) { const run = async () => { finish(q.id); await say(L('גם אני ראיתי. העין שלך עכשיו של אפולו.', 'I saw too. Your eye is Apollo’s now.')); await advanceNow(say); }; add(L('אפולו ראה', 'Apollo has seen'), () => (g.masterBoss ? g.masterBoss.gate({ job: 'archer', sayKey: key }, run) : run())); } // (job 4: Atalanta's duel first, masterboss.js)
      else if (act(q.id)) add(L('על העין של אפולו', 'About the Eye of Apollo'), async () => { await say(L('אבני השמש ליד סאמוס, שישים יצורים באיתקה, ואז הנקיק הפיתי ליד דלפי.', 'The sun stones by Samos, sixty creatures on Ithaca, then the Pythian cleft by Delphi.')); Q().track(q.id); Q().refreshMarks(); });
      else if (nt?.tier === 4 && !done(q.id)) add(L('העין של אפולו', 'The Eye of Apollo'), async () => { if (H().level < q.lvl) { await say(L(`חזרי אליי ברמה ${q.lvl}.`, `Come back to me at level ${q.lvl}.`)); return; } await say(q.offer); begin(q.id, p.def.n); });
    } else if (key === 'teucer') {
      for (const id of ['q_arrows_gryphon', 'q_arrows_hydra']) {
        const q = AQ_BY[id];
        if (stepIs(id, 'back')) { add(id === 'q_arrows_gryphon' ? L('הבאתי את הביצה', 'I brought the egg') : L('בן ההידרה מת', "The Hydra's Spawn is dead"), async () => { finish(id); await say(L('טוב. עכשיו אני יודע להכין אותם. תביאי חומרים.', 'Good. Now I know how to make them. Bring materials.')); await say(TAUGHT[id]); }); break; }
        if (act(id)) { add(L(`על ${q.title.he}`, `About ${q.title.en}`), async () => { await say(q.offer); Q().track(id); Q().refreshMarks(); }); break; }
        if (!done(id) && H().level >= q.lvl) { add(q.title, async () => { await say(q.offer); begin(id, p.def.n); }); break; }
      }
    } else return false;
    if (!opts.length) return false;
    add(key === 'teucer' ? L('לקנות חצים', 'Buy arrows') : L('ללמוד', 'Learn'), async () => { await g.shops?.open(p.shop); });
    add(L('להתראות', 'Goodbye'), async () => {});
    const c = await s.choose(key, L('מה תרצי?', 'What would you like?'), opts);
    if (c >= 0 && acts[c]) await acts[c]();
    return true;
  }
  (g.jobExt ||= {}).archer = { ...(g.jobExt.archer || {}), talk, masterOptions, tierGate };

  // (the tests: the state of the step machinery)
  const api = {
    AQ, AQ_BY, F, levelPlace, where: (id) => { const q = AQ_BY[id], s = q && Q()?.step(q); return s ? where(q, s) : null; },
    bossState: () => boss && { kind: boss.kind, hp: boss.e.hp, max: boss.e.maxHp, level: boss.e.level, heads: boss.heads, boss: !!boss.e.boss },
    boss: () => boss?.e || null, elite: () => elite?.e || null,
    trialState: () => trial && { t: trial.t, wave: trial.wave, foes: trial.foes.filter((e) => !e.dead).length, key: trial.key },
    trialFails: () => trialFails,
    trialClock: (x) => { if (trial) trial.t = x; },
    stones: () => props.get('stones')?.list || null, altar: () => [...props.entries()].find(([k]) => k.startsWith('altar:'))?.[1] || null,
    strikeStone: (i, from) => { const r = props.get('stones'), x = r?.list?.[i]; return x ? strikeStone(AQ_BY.q_job_arc_4, Q().step(AQ_BY.q_job_arc_4), x, from) : null; },
    talk, masterOptions, tierGate,
  };
  g.archerQuests = api;
  return api;
}
