// BETA ONLINE JOBS (Roy 30.10, on the four mobility skills: "It must be obtained through a 4-stage quest combining 4 different
// cities (should take about an hour and a half in total). A mini-boss can be included, and it's no problem that all jobs do the
// same quest to get this skill"): q_herald_road, one quest for every job, the ONLY way to the job's own move
// (js/online/jobs/mobility.js; the hall no longer sells it: jobshops.js skips what js/online/questskills.js names).
// ONLINE ONLY: main.js installs it after jobs/mobility.js, only online. Its quest joins the table before the Quests are made
// (quests.js addQuests), like the other job quests; its steps are the quests' own kinds (talk, use, kill, visit, chest) and one
// `ext`, the mini-boss, run here as warrior_quests.js runs its duels. Its progress is the quests' own record in the world save
// (quests.act / done, saved to the server by save_character_world as every quest is): nothing new on the server.
//   giver    Chiron (Elaia's square, or the first job's hall), or the master of her active job: from job 2 and level 40
//   story    the Harpies, the storm's Snatchers, tore the wings from Hermes' road; mend it through four cities and Hermes, lord of
//            roads, teaches each path its own way of going
//   stage 1  Thebes     (Boeotia, 26-30)    the priest of Thebes · raise 3 roadside herms · 45 creatures on the Theban roads
//   stage 2  Delphi     (Parnassus, 36-40)  the priest of Delphi · 30 harpies · 10 of the Python's Brood · the Pythia's tripod ·
//                                            the Navel of the World (the vision: "the winds are at Naupaktos")
//   stage 3  Naupaktos  (Library, 40-45)    the shipwrights' elder · 40 creatures of the storm · Aeolus' bag of winds, a
//                                            harpy-guarded chest on the shore · back to the elder
//   stage 4  Olympia    (Elis, 44-47)       the judge of the Games · 25 creatures in the Vale of Elis · the MINI-BOSS Podarge
//                                            the Swift-foot, queen of the Harpies (an elite harpy, 2 levels over her, x10 health,
//                                            two harpies with her) · back to the judge: Hermes' altar speaks, the quest ends
//   reward   her active job's own move (questskills.js: reward.skill follows her job), draughts, drachmas, EXP x1 (as
//            q_job_war_2, the other level-40 road). A job she takes up later gets its move when it reaches job 2.
// The pace: ~88 min (22 / 21 / 21 / 24 a stage): PACE_MIN below, from the game's own numbers (tests/jobs_mobility.mjs "quest").
import * as THREE from '../../three.module.min.js';
import { t } from '../../i18n.js';
import { addQuests } from '../../quests.js';
import { audio } from '../../audio.js';
import { MOB_OF } from './mobility_data.js';
import { questSkill, skillReward } from '../questskills.js';

export const QID = 'q_herald_road';
const L = (he, en, es) => ({ he, en, es: es ?? en });
const sfx = (n, o) => { try { audio.sfxPlay?.(n, o); } catch { /* audio not started */ } };
export const STAGES = [
  { n: 1, at: 'thebai', name: L('תבאי', 'Thebes', 'Tebas') },
  { n: 2, at: 'delphoi', name: L('דלפי', 'Delphi', 'Delfos') },
  { n: 3, at: 'naupaktos', name: L('נאופקטוס', 'Naupaktos', 'Naupacto') },
  { n: 4, at: 'olympia', name: L('אולימפיה', 'Olympia', 'Olimpia') },
];
// every step's text opens with its stage: "2/4 · Delphi: ..."
const S = (n, he, en, es) => { const c = STAGES[n - 1].name; return L(`${n}/4 · ${c.he}: ${he}`, `${n}/4 · ${c.en}: ${en}`, `${n}/4 · ${c.es}: ${es}`); };
const herm = L('להקים את ההרמס', 'Raise the herm', 'Alzar la herma');

// the mini-boss (stage 4)
export const PODARGE = { type: 'harpy', dl: 2, hp: 10, escorts: 2, tint: '#5a7ad8',
  name: L('פודרגה קלת הרגליים', 'Podarge the Swift-foot', 'Podarge la de Pies Veloces'),
  title: L('מלכת ההרפיות', 'Queen of the Harpies', 'Reina de las Harpías') };
// the road opens at job tier HERALD_TIER and level HQ.lvl, with a job sworn; Chiron's words when it is closed (Roy 08.11: say why)
export const HERALD_TIER = 2;
export function heraldWhy(st) {
  const need = { job: !st.job, tier: (st.tier || 1) < HERALD_TIER, level: (st.level || 0) < HQ.lvl };
  const lv = (lg) => ({ he: `רמה ${HQ.lvl} (את ברמה ${st.level})`, en: `level ${HQ.lvl} (you are level ${st.level})`, es: `nivel ${HQ.lvl} (eres de nivel ${st.level})` })[lg];
  const parts = (lg) => [
    need.job && { he: 'שבועה ראשונה לאחת מארבע הדרכים (ברמה 10)', en: 'a first oath to one of the four paths (at level 10)', es: 'un primer juramento a uno de los cuatro caminos (en el nivel 10)' }[lg],
    need.tier && { he: `עבודה ${HERALD_TIER} (את בעבודה ${st.tier || 1})`, en: `job ${HERALD_TIER} (you are job ${st.tier || 1})`, es: `oficio de rango ${HERALD_TIER} (eres de rango ${st.tier || 1})` }[lg],
    need.level && lv(lg)].filter(Boolean);
  const list = (lg) => { const a = parts(lg), and = { he: ' ו', en: ' and ', es: ' y ' }[lg]; return a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + and + a[a.length - 1]; };
  if (!need.job && !need.tier && !need.level) return HQ.offer;
  return L(`דרכו של הכרוז עוד סגורה בפנייך. צריך: ${list('he')}. כשיהיה לך הכול, חזרי אליי או אל המדריך שלך, והרמס ילמד אותך את התנועה של הדרך שלך.`,
    `The Herald's Road is still closed to you. You need: ${list('en')}. When you have all of it, come back to me or to your own master, and Hermes will teach you the movement of your path.`,
    `El camino del heraldo aún está cerrado para ti. Necesitas: ${list('es')}. Cuando lo tengas todo, vuelve conmigo o con tu maestro, y Hermes te enseñará el movimiento de tu camino.`);
}
let G = null; // (the reward's skill follows the game's hero: questskills.js)

export const HQ = {
  id: QID, ext: true, giver: { place: 'elaia', role: 'chiron' }, lvl: 40, noReturn: true, expMul: 1, jobs: true, tier: 2, herald: true,
  title: L('דרכו של הכרוז', "The Herald's Road", 'El camino del heraldo'),
  offer: L('הרמס, אדון הדרכים, נותן לכל דרך את התנועה שלה. אבל ההרפיות, החוטפות של הסערה, תלשו את הכנפיים מהדרך שלו. ארבע ערים: תבאי, דלפי, נאופקטוס ואולימפיה. תקני את הדרך, והוא ילמד אותך ללכת כמו שהדרך שלך הולכת.',
    'Hermes, lord of roads, gives every path its own way of moving. But the Harpies, the Snatchers of the storm, have torn the wings from his road. Four cities: Thebes, Delphi, Naupaktos and Olympia. Mend the road, and he will teach you to move as your path moves.',
    'Hermes, señor de los caminos, da a cada senda su propia forma de moverse. Pero las Harpías, las Raptoras de la tormenta, arrancaron las alas de su camino. Cuatro ciudades: Tebas, Delfos, Naupacto y Olimpia. Repara el camino y él te enseñará a moverte como se mueve tu senda.'),
  said: [L('כל דרך זזה אחרת. הלוחמת פורצת קדימה, הקשתת נמשכת אחרי החץ שלה, הנוכלת מחליקה, והאשפית עפה.', 'Every path moves its own way. The warrior breaks forward, the archer is drawn after her arrow, the rogue slides, the mage flies.', 'Cada senda se mueve a su manera. La guerrera irrumpe, la arquera sigue a su flecha, la pícara se desliza, la maga vuela.'),
    L('את התנועה הזאת נותן רק הרמס, ורק למי שהלכה בדרך שלו. אבל ההרפיות תלשו ממנה את הכנפיים.', 'That movement only Hermes gives, and only to one who has walked his road. But the Harpies have torn its wings away.', 'Ese movimiento solo lo da Hermes, y solo a quien ha recorrido su camino. Pero las Harpías le arrancaron las alas.'),
    L('לכי לכוהן של תבאי. משם הדרך תוביל אותך לדלפי, לנאופקטוס ולאולימפיה.', 'Go to the priest of Thebes. From there the road will lead you to Delphi, Naupaktos and Olympia.', 'Ve al sacerdote de Tebas. Desde allí el camino te llevará a Delfos, Naupacto y Olimpia.')],
  steps: [
    // ---- stage 1: Thebes
    { stage: 1, k: 'talk', who: { place: 'thebai', role: 'priest' }, text: S(1, 'דברי עם הכוהן של תבאי', 'Talk to the priest of Thebes', 'Habla con el sacerdote de Tebas'),
      line: L('ההרמסים בדרכים של תבאי קרים. ההרפיות תלשו את הכנפיים מהראשים שלהם. הקימי אותם שוב, ונקי את הדרכים ממה שאורב עליהן.', "The herms on the Theban roads stand cold: the Harpies tore the wings from their heads. Raise them again, and clear the roads of what lurks on them.", 'Las hermas de los caminos de Tebas están frías: las Harpías les arrancaron las alas. Vuelve a alzarlas y limpia los caminos de lo que acecha en ellos.') },
    { stage: 1, k: 'use', at: 'thebai', r0: 120, r1: 210, shrine: true, label: herm, msg: L('ההרמס עומד שוב. רוח קלה עוברת בדרך.', 'The herm stands again. A light wind runs down the road.', 'La herma vuelve a estar en pie. Un viento ligero recorre el camino.'), text: S(1, 'הקימי את ההרמס הראשון בדרך ליד תבאי', 'Raise the first herm on a road by Thebes', 'Alza la primera herma en un camino junto a Tebas') },
    { stage: 1, k: 'use', at: 'thebai', r0: 220, r1: 320, shrine: true, label: herm, msg: L('ההרמס השני. הרוח מתחזקת.', 'The second herm. The wind grows.', 'La segunda herma. El viento crece.'), text: S(1, 'הקימי את ההרמס השני', 'Raise the second herm', 'Alza la segunda herma') },
    { stage: 1, k: 'use', at: 'thebai', r0: 330, r1: 440, shrine: true, label: herm, msg: L('שלושה הרמסים. הדרך לדלפי פתוחה.', 'Three herms. The road to Delphi is open.', 'Tres hermas. El camino a Delfos está abierto.'), text: S(1, 'הקימי את ההרמס השלישי', 'Raise the third herm', 'Alza la tercera herma') },
    { stage: 1, k: 'kill', type: null, hunt: ['obThebCrow', 'obFox', 'obSpartos', 'obThebCentaur'], n: 45, at: 'thebai', r: 480, text: S(1, 'הביסי 45 יצורים בדרכים של תבאי', 'Defeat 45 creatures on the Theban roads', 'Derrota a 45 criaturas en los caminos de Tebas') },
    // ---- stage 2: Delphi
    { stage: 2, k: 'talk', who: { place: 'delphoi', role: 'priest' }, text: S(2, 'דברי עם הכוהן של דלפי', 'Talk to the priest of Delphi', 'Habla con el sacerdote de Delfos'),
      line: L('הפיתיה ראתה את זה בעשן: ההרפיות מקננות על הפרנסוס, ובמקום שבו הרוחות מתו זוחלים החוצה צאצאי הפיתון. גרשי אותם, והדליקי את החצובה שלה.', "The Pythia saw it in the smoke: the Harpies nest on Parnassus, and where the winds died the Python's brood crawls out. Drive them off, and light her tripod.", 'La Pitia lo vio en el humo: las Harpías anidan en el Parnaso, y donde murieron los vientos sale arrastrándose la prole de Pitón. Expúlsalas y enciende su trípode.') },
    { stage: 2, k: 'kill', type: ['harpy'], n: 30, at: 'delphoi', r: 600, text: S(2, 'גרשי 30 הרפיות מהמורדות של הפרנסוס', 'Drive 30 harpies off the slopes of Parnassus', 'Expulsa a 30 harpías de las laderas del Parnaso') },
    { stage: 2, k: 'kill', type: ['obPythonBrood'], n: 10, at: 'delphoi', r: 600, text: S(2, 'הביסי 10 מצאצאי הפיתון', "Defeat 10 of the Python's Brood", 'Derrota a 10 de la Prole de Pitón') },
    { stage: 2, k: 'use', at: 'delphoi', r0: 60, r1: 160, shrine: true, label: L('להדליק את החצובה', 'Light the tripod', 'Encender el trípode'), msg: L('עשן הדפנה עולה. הפיתיה מחכה לך בטבור העולם.', 'The laurel smoke rises. The Pythia waits for you at the Navel of the World.', 'Sube el humo de laurel. La Pitia te espera en el Ombligo del Mundo.'), text: S(2, 'הדליקי את החצובה של הפיתיה', "Light the Pythia's tripod", 'Enciende el trípode de la Pitia') },
    { stage: 2, k: 'visit', at: 'omphalos', msg: L('האבן מזמזמת. קול הפיתיה: "השקים של הרוחות נפלו בנאופקטוס."', 'The stone hums. The Pythia\'s voice: "The bag of the winds fell at Naupaktos."', 'La piedra zumba. La voz de la Pitia: "El odre de los vientos cayó en Naupacto."'), text: S(2, 'שמעי את החזון בטבור העולם', 'Hear the vision at the Navel of the World', 'Escucha la visión en el Ombligo del Mundo') },
    // ---- stage 3: Naupaktos
    { stage: 3, k: 'talk', who: { place: 'naupaktos', role: 'elder' }, text: S(3, 'דברי עם זקן בוני הספינות בנאופקטוס', 'Talk to the elder of the shipwrights at Naupaktos', 'Habla con el anciano de los carpinteros de Naupacto'),
      line: L('ספינה שלנו נשאה את המתנה של איאולוס, נאד הרוחות, לאולימפיה. ההרפיות קרעו אותו מהסיפון והפילו אותו על החוף. והסערה שלהן השאירה כאן יצורים.', "One of our ships carried Aeolus' gift, the bag of the winds, to Olympia. The Harpies tore it from the deck and dropped it on the shore. And their storm left creatures here.", 'Uno de nuestros barcos llevaba el regalo de Eolo, el odre de los vientos, a Olimpia. Las Harpías lo arrancaron de cubierta y lo dejaron caer en la costa. Y su tormenta dejó criaturas aquí.') },
    { stage: 3, k: 'kill', type: null, hunt: ['obNaupGull', 'obScrollThief', 'obShipwright'], n: 40, at: 'naupaktos', r: 520, text: S(3, 'הביסי 40 יצורים של הסערה סביב נאופקטוס', 'Defeat 40 creatures of the storm round Naupaktos', 'Derrota a 40 criaturas de la tormenta alrededor de Naupacto') },
    { stage: 3, k: 'chest', at: 'naupaktos', r0: 120, r1: 260, coast: true, rarity: 'rare', guards: [{ type: 'harpy', n: 3 }], items: [['potion_mp', 2]], text: S(3, 'מצאי את נאד הרוחות של איאולוס, בתיבה שהרפיות שומרות עליה על החוף', "Find Aeolus' bag of winds, in a harpy-guarded chest on the shore", 'Encuentra el odre de los vientos de Eolo, en un cofre custodiado por harpías en la costa') },
    { stage: 3, k: 'talk', who: { place: 'naupaktos', role: 'elder' }, text: S(3, 'החזירי את הנאד לזקן בוני הספינות', 'Bring the bag back to the elder of the shipwrights', 'Devuelve el odre al anciano de los carpinteros'),
      line: L('הוא שלם! הרוחות בפנים עוד מתווכחות. קחי אותן לאולימפיה, למזבח של הרמס ליד האצטדיון.', "It is whole! The winds inside are still arguing. Take them to Olympia, to Hermes' altar by the stadium.", '¡Está entero! Los vientos de dentro aún discuten. Llévalos a Olimpia, al altar de Hermes junto al estadio.') },
    // ---- stage 4: Olympia (the mini-boss)
    { stage: 4, k: 'talk', who: { place: 'olympia', role: 'elder' }, text: S(4, 'דברי עם שופט המשחקים באולימפיה', 'Talk to the judge of the Games at Olympia', 'Habla con el juez de los Juegos en Olimpia'),
      line: L('המזבח של הרמס שותק. פודרגה קלת הרגליים, מלכת ההרפיות, אמם של סוסי אכילס, בנתה לה קן מעל האלפאוס. העמק מלא בצאן שלה.', "Hermes' altar is silent. Podarge the Swift-foot, queen of the Harpies, mother of Achilles' horses, has built her roost above the Alpheios. The vale is full of her flock.", 'El altar de Hermes calla. Podarge la de Pies Veloces, reina de las Harpías, madre de los caballos de Aquiles, anida sobre el Alfeo. El valle está lleno de su bandada.') },
    { stage: 4, k: 'kill', type: null, hunt: ['obElisHind', 'obCentaur', 'obAthlete'], n: 25, at: 'olympia', r: 520, text: S(4, 'הביסי 25 יצורים בעמק אליס', 'Defeat 25 creatures in the Vale of Elis', 'Derrota a 25 criaturas en el valle de Élide') },
    { stage: 4, k: 'ext', id: 'podarge', at: 'olympia', r0: 130, r1: 250, boss: true,
      start: L('משב רוח קורע את העננים. פודרגה צוללת אלייך!', 'A gust tears the clouds apart. Podarge dives at you!', '¡Una ráfaga desgarra las nubes. Podarge se lanza sobre ti!'),
      text: S(4, 'הביסי את פודרגה קלת הרגליים, מלכת ההרפיות (מיני־בוס)', 'Defeat Podarge the Swift-foot, queen of the Harpies (mini-boss)', 'Derrota a Podarge la de Pies Veloces, reina de las Harpías (minijefe)') },
    { stage: 4, k: 'talk', who: { place: 'olympia', role: 'elder' }, text: S(4, 'חזרי לשופט, אל המזבח של הרמס', "Go back to the judge, at Hermes' altar", 'Vuelve con el juez, al altar de Hermes'),
      line: L('המזבח בוער! והאיש שעומד לידו, עם הכובע המכונף... זה לא אחד מהשופטים שלי.', "The altar burns! And the man beside it, with the winged hat... that is not one of my judges.", '¡El altar arde! Y el hombre a su lado, con el sombrero alado... ese no es uno de mis jueces.') },
  ],
  reward: null, // (below: its skill follows her job)
};
HQ.reward = skillReward(() => G, QID, { items: [['potion_hp', 4], ['potion_mp', 4], ['drachma', 1500]] });
// Hermes' word to each path, as the quest ends
export const HERMES = {
  warrior: L('הרמס: "את הולכת כמו שאייאקס הלך מול הספינות: מאחורי המגן, דרכם."', 'Hermes: "You go as Ajax went before the ships: behind your shield, through them."', 'Hermes: "Vas como iba Áyax ante las naves: tras tu escudo, a través de ellos."'),
  archer: L('הרמס: "חבל הזהב של האיילת. החץ שלך יגיע ראשון, ואת אחריו."', 'Hermes: "The Golden Hind\'s cord. Your arrow gets there first, and you after it."', 'Hermes: "La cuerda de la Cierva Dorada. Tu flecha llega primero, y tú tras ella."'),
  rogue: L('הרמס: "נמוך כמו אכידנה, מתחת לרגליים שלהם. הם לא יראו אותך עוברת."', 'Hermes: "Low as Echidna, under their legs. They will not see you pass."', 'Hermes: "Baja como Equidna, bajo sus piernas. No te verán pasar."'),
  mage: L('הרמס: "איריס משאילה לך את הגשר שלה. שבעה צבעים, ואף מכה לא תגיע אלייך באוויר."', 'Hermes: "Iris lends you her bridge. Seven colours, and no blow reaches you in the air."', 'Hermes: "Iris te presta su puente. Siete colores, y ningún golpe te alcanza en el aire."'),
};
questSkill(QID, MOB_OF, { tier: 2 }); // the only way to the four moves (questskills.js: the hall's trainer skips them)

// ------------------------------------------------------------------------------------------- the pace (Roy: "about an hour and a half")
// An estimate for a typical level-40 player at job 2, on foot (no fast travel), from the game's own numbers:
//   run      entities.js BASE_SPEED 5.4 m/s x 1.65 running = 8.9 m/s; roads wind, so a straight line x 1.3
//   a kill   tests/pacing_sim.mjs: ~5 blows a level-matched foe at 1 blow/s, 300 kills an hour (12 s a kill with the walking);
//            online foes have x1.5 health (online/mobs.js HP_MUL): ~7.5 s of blows, ~14 s a kill on-level. The quest's hunters
//            (quests.js: up to 3 of the quarry, a new one every 5-8 s) keep the next one close. By the area's level against hers
//            (online/levels.js ANCHORS, online/bestiary.js bands): Boeotia (26-30) 10 s, Parnassus' harpies (a light foe) 12 s,
//            the library's (40-45) 18 s, Elis (44-47) 21 s; an elite (the Python's Brood: 19 blows x1.5) 40 s
//   a talk   1 min (the lines, finding the person in town); a herm / the tripod: the walk out, 1.5 min of packs met on the way, the use
//   the boss Podarge: an elite harpy (26 health of a common 40: ~12 blows) x10 x1.5 online = ~185 blows at ~1.3 a second with
//            skills, her two harpies, her kiting: ~4 min, and one failed try allowed (+4 min)
const RUN = 8.9, WIND = 1.3, KILL_S = { thebai: 10, harpy: 12, delphoi: 14, naupaktos: 18, olympia: 21, elite: 40 };
export function PACE_MIN() {
  const P = (id) => PLACE_XY[id], far = (a, b) => Math.hypot(P(a).u - P(b).u, P(a).v - P(b).v) * 5018 * WIND / RUN / 60;
  const ring = (r) => r * WIND / RUN / 60 + 1.5 + .3;
  const kills = (s) => s.n * (s.type?.[0] === 'harpy' ? KILL_S.harpy : s.type?.[0] === 'obPythonBrood' ? KILL_S.elite : KILL_S[s.at]) / 60;
  const step = (s, prev) => s.k === 'talk' ? 1 : s.k === 'use' ? ring((s.r0 + s.r1) / 2 - (prev?.k === 'use' ? (prev.r0 + prev.r1) / 2 * .2 : 0)) : s.k === 'kill' ? kills(s) + 1
    : s.k === 'visit' ? ring(170) - 1 : s.k === 'chest' ? ring((s.r0 + s.r1) / 2) + 1 : s.id === 'podarge' ? ring((s.r0 + s.r1) / 2) - 1.5 + 8 : 0;
  const from = { 1: 'elaia', 2: 'thebai', 3: 'delphoi', 4: 'naupaktos' };
  const stages = STAGES.map((st) => { const ss = HQ.steps.filter((s) => s.stage === st.n); return Math.round(far(from[st.n], st.at) + ss.reduce((a, s, i) => a + step(s, ss[i - 1]), 0)); });
  return { stages, total: stages.reduce((a, b) => a + b, 0) };
}
const PLACE_XY = { elaia: { u: .228, v: -.035 }, thebai: { u: -.12, v: -.235 }, delphoi: { u: -.245, v: -.17 }, naupaktos: { u: -.45, v: -.05 }, olympia: { u: -.43, v: .2 } }; // (terrain.js PLACES u, v: kept here so node can read the pace without the world)

// ------------------------------------------------------------------------------------------- install
export function installMobilityQuest(g, { ui } = {}) {
  if (g.heraldRoad) return g.heraldRoad;
  G = g;
  addQuests([HQ]);
  const Q = () => g.quests, act = () => !!Q()?.act?.[QID], done = () => !!Q()?.done?.has(QID);
  const toast = (x, ms = 4000) => (ui || g.ui)?.toast?.(t(x), ms);
  const F = () => (g.flags.herald ||= {});
  let hooked = null, acc = 0, fight = null;
  const stageOf = () => { const s = Q()?.step(HQ); return s?.stage || 0; };
  const eligible = () => { const J = g.jobs, H = g.hero; return !!J?.active && (J.tier || 1) >= HERALD_TIER && (H?.level || 0) >= HQ.lvl && !done() && !act(); };

  function hook(Qs) {
    if (hooked === Qs) return; hooked = Qs;
    Qs.ext[QID] = (s) => Qs.spotFor(HQ, s);
    const complete0 = Qs.complete.bind(Qs);
    Qs.complete = (q) => {
      const got = q.id === QID ? q.reward.skill : null, job = g.jobs?.active;
      const r = complete0(q);
      if (q.id === QID) { endFight(true); if (got && HERMES[job]) setTimeout(() => toast(HERMES[job], 7000), 1200); }
      return r;
    };
  }

  // ---- the mini-boss: she rises when V comes near her mark; she falls, the step ends; V leaves or falls, the fight is off
  function spawnPodarge(at) {
    const lv = Math.max(1, (g.hero?.level || 40) + PODARGE.dl), P0 = PODARGE;
    const e = g.spawnEnemy?.(P0.type, at.x + 8, at.z + 6, { level: lv, elite: true, spawnFx: true }); if (!e) return [];
    e.maxHp = e.hp = Math.round(e.maxHp * P0.hp); e.baseMaxHp = e.maxHp; e.name = P0.name; e.lairGuard = true; e.state = 'chase'; e.podarge = true; e.miniBoss = true;
    const sc = (e.rig?.root?.scale?.x || 1) * 1.35; e.rig?.root?.scale?.setScalar?.(sc);
    if (e.rig?.root) e.rig.root.traverse((o) => { if (o.isMesh && o.material?.color && !Array.isArray(o.material)) { o.material = o.material.clone(); o.material.color.lerp(new THREE.Color(P0.tint), .45); } });
    const out = [e];
    for (let i = 0; i < P0.escorts; i++) { const a = i * Math.PI + .7, x = at.x + 8 + Math.sin(a) * 5, z = at.z + 6 + Math.cos(a) * 5; const h = g.spawnEnemy?.(P0.type, x, z, { level: g.hero?.level || 40, spawnFx: true }); if (h) { h.lairGuard = true; h.state = 'chase'; out.push(h); } }
    return out;
  }
  function tickFight(s, p) {
    const at = Q().spotFor(HQ, s); if (!at) return;
    const d = Math.hypot(p.x - at.x, p.z - at.z);
    if (!fight) {
      if (d > 30 || g.cutscene || g.player.dead) return;
      fight = { s, at, foes: spawnPodarge(at) }; if (!fight.foes.length) { fight = null; return; }
      toast(s.start, 4500); sfx('boss_roar', { vol: .7 }); g.shake?.(.4);
      return;
    }
    if (fight.foes[0].dead) { endFight(true); toast(L('פודרגה נפלה. הרוחות חוזרות לעמק.', 'Podarge has fallen. The winds come back to the vale.', 'Podarge ha caído. Los vientos vuelven al valle.'), 4500); sfx('quest_done'); Q().advanceExt(QID, 'podarge'); return; }
    if (d > 70 || g.player.dead) { endFight(true); toast(g.player.dead ? L('נפלת. חזרי לסימן כדי לנסות שוב.', 'You fell. Go back to the mark to try again.', 'Caíste. Vuelve a la marca para intentarlo de nuevo.') : L('התרחקת, ופודרגה עפה. חזרי לסימן כדי לנסות שוב.', 'You went too far and Podarge flew off. Go back to the mark to try again.', 'Te alejaste demasiado y Podarge se fue volando. Vuelve a la marca para intentarlo de nuevo.'), 4500); }
  }
  function endFight(drop) {
    if (!fight) return;
    if (drop) for (const e of fight.foes) if (!e.dead) { e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); }
    fight = null;
  }

  g.updaters.push({ fn: (dt) => {
    const Qs = Q(); if (!Qs || !g.hero || g.state !== 'play') return;
    hook(Qs);
    acc += dt; if (acc < .25) return; acc = 0;
    // once, when the road opens to her: Chiron (or her master) has word of it
    if (eligible() && !F().told) { F().told = 1; toast(L('כירון שולח מילה: הרמס יכול ללמד אותך את התנועה של הדרך שלך. דברי איתו, או עם המדריך שלך.', 'Chiron sends word: Hermes can teach you the movement of your path. Talk to him, or to your master.', 'Quirón te manda aviso: Hermes puede enseñarte el movimiento de tu senda. Habla con él o con tu maestro.'), 7000); g.autosave?.(); }
    const p = g.player?.pos; if (!p || g.world?.realm) { if (fight) endFight(true); return; }
    if (Qs.extStep(QID) === 'podarge') tickFight(Qs.step(HQ), p); else if (fight) endFight(true);
  } });

  // ---- who gives it: Chiron, and the master of her active job (jobplaces.js talkChiron / talkMaster ask here)
  const hint = () => { const n = stageOf(), st = STAGES[n - 1]; return st ? L(`השלב ה־${n} מתוך 4, ב${st.name.he}. הדרך מסומנת לך.`, `Stage ${n} of 4, in ${st.name.en}. Your road is marked.`, `Etapa ${n} de 4, en ${st.name.es}. Tu camino está marcado.`) : HQ.offer; };
  function option(p, always) { // (always: Chiron's menu, Roy 08.11: the entry is there even while the road is closed, and says why)
    const S0 = g.S, key = p?.key || 'chiron', name = p?.def?.n || null;
    if (act()) return { label: L('על דרכו של הכרוז', "About the Herald's Road", 'Sobre el camino del heraldo'), run: async () => { await S0.say(key, hint()); if (Q().track(QID)) Q().refreshMarks(); } };
    if (!eligible()) {
      if (!always || done()) return null;
      return { locked: true, label: L('דרכו של הכרוז (נעולה)', "The Herald's Road (locked)", 'El camino del heraldo (bloqueado)'), run: async () => { await S0.say(key, heraldWhy({ job: g.jobs?.active, tier: g.jobs?.tier || 1, level: g.hero?.level || 0 })); } };
    }
    return { label: L('דרכו של הכרוז', "The Herald's Road", 'El camino del heraldo'), run: async () => {
      await S0.talk(HQ.said.map((l) => [key, l]));
      const ok = await Q().offer(QID, key, name);
      if (ok) { Q().track(QID); Q().refreshMarks(); g.autosave?.(); }
    } };
  }

  return (g.heraldRoad = { HQ, QID, STAGES, PODARGE, HERMES, option, eligible, stage: stageOf,
    fightState: () => fight && { foes: fight.foes.filter((e) => !e.dead).length, boss: !fight.foes[0].dead, hp: fight.foes[0].hp, maxHp: fight.foes[0].maxHp, name: fight.foes[0].name?.en, elite: !!fight.foes[0].elite, level: fight.foes[0].level },
    fightFoes: () => fight?.foes || [] });
}
