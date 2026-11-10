// BETA ONLINE: Prote, the starting island (Roy 05.11, /mnt/project-files/serpents-oath/starting-island-brief.md): its words,
// its people and its quest lines. Data only: online/startisle/index.js lays out the island, places the people and runs the
// quests' ext steps; js/startisle.js has the geometry. Every line in Hebrew, English and Spanish (text.js L).
//   line 1  Elder Kleon (the tutorial, online/tutorial.js) -> q_si_masters (L1): the four masters at the Circle, then Phaedra
//           (Roy 07.11: four, not five: one master for the mage, Circe; the mage's two ways are chosen later, as ever)
//   line 2  Phaedra, the harbourmistress of Skala -> q_si_nets (L2) -> q_si_crows (L3) -> q_si_billy (L4, ends at Lykon)
//   line 3  Lykon, the old watchman -> q_si_boars (L5) -> q_si_tusk (L6) -> q_si_letter (L9: the watch-fire, his letter, the
//           boat to Elaia, and the letter into Chiron's hands on Elaia's square, where q_four_paths takes over)
// EXP: questExp(level, expMul) x1.5 online (quests.js settle). expMul is low (.26, the final .4) so that the island's quests, the
// tutorial and the kills on the way bring her to about level 9 before the last one and about 10 after it
// (tests/startisle_flow.mjs works the sum out).
import { L } from '../../text.js';
import { siteOf } from '../../startisle.js';
import * as T from '../../terrain.js';

// a raw map point of a site, for a quest step (quests.js centreOf: uv * HALF)
const uv = (k) => { const s = siteOf(k); return [s.x / T.HALF, s.z / T.HALF]; };

export const NAMES_SI = {
  prote: L('פרוטה', 'Prote', 'Prote'),
  proteSub: L('האי שבו הכול מתחיל', 'The island where it all begins', 'La isla donde todo empieza'),
  village: L('הכפר', 'The Village', 'La aldea'),
  villageSub: L('כאן התעוררת', 'Where you woke', 'Donde despertaste'),
  skala: L('סקאלה', 'Skala', 'Skala'),
  skalaSub: L('נמל הדייגים של פרוטה', "Prote's fishing harbour", 'El puerto pesquero de Prote'),
  circle: L('מעגל המדריכים', 'Circle of the Masters', 'Círculo de los Maestros'),
  circleSub: L('ארבע הדרכים, במקום אחד', 'Four paths, in one place', 'Cuatro caminos, en un solo lugar'),
  ruins: L('מגדל השמירה הישן', 'The Old Watch-Post', 'La Vieja Atalaya'),
  ruinsSub: L('על הכף המזרחי', 'On the eastern headland', 'En el cabo oriental'),
};

// the island's own people (each NAMES entry: the speaker's name and colour in the talk box)
export const FOLK = {
  si_phaedra: { n: L('פיידרה, מנהלת הנמל', 'Phaedra the Harbourmistress', 'Fedra, la capitana del puerto'), c: '#9fd0e8', site: 'skala' },
  si_lykon: { n: L('ליקון, השומר הזקן', 'Lykon the Old Watchman', 'Licón, el viejo vigía'), c: '#d8b878', site: 'masters' },
  si_boatman: { n: L('נאוסיתואוס הסירן', 'Nausithous the Boatman', 'Nausítoo el barquero'), c: '#a8c8a0', site: 'skala' },
};
// the four masters on the island (the halls' masters by Elaia, made again under their own keys: si_<hall key>), one a
// profession. Roy 07.11: "not 5, only 4; no need to show the two options of the wizard": Circe alone stands for the mage,
// and her demonstration is the mage's whole first page (Hecate's spells and the healer's light: masterdemo.js demoReel);
// Iaso is not on the island any more (the two ways of the mage are chosen later, in the halls, as ever)
export const MASTERS = [
  { key: 'kallimachos', job: 'warrior', path: null },
  { key: 'atalanta', job: 'archer', path: null },
  { key: 'autolycus', job: 'rogue', path: null },
  { key: 'circe', job: 'mage', path: null },
];

// what each master says before the demonstration: who they are, the path, and "watch"
export const MASTER_TELL = {
  kallimachos: [
    L('נפלתי בשדה מרתון, כשהבאתי את האמזונות שלי לאטיקה, ומעולם לא עזבתי אותו. לוחם עומד מקדימה, כדי שהאחרים יוכלו לעמוד מאחוריו.', 'I fell on the plain of Marathon, when I brought my Amazons into Attica, and never left it. A warrior stands in front, so that the others can stand behind.', 'Caí en la llanura de Maratón, cuando traje a mis amazonas al Ática, y nunca me fui. El guerrero se planta delante, para que los demás puedan plantarse detrás.'),
    L('חנית, חרב, גרזן ומגן. הכוח מכה, והאומץ מחזיק.', 'Spear, sword, axe and shield. Strength strikes, courage holds.', 'Lanza, espada, hacha y escudo. La fuerza golpea, el valor aguanta.'),
  ],
  atalanta: [
    L('אף אחד לא עוקף אותי בריצה, ושום דבר לא בורח מהחץ שלי. קשתית מנצחת בקרב עוד לפני שהוא מתחיל.', 'Nobody outruns me, and nothing outruns my arrow. An archer wins the fight before it begins.', 'Nadie me alcanza corriendo, y nada escapa a mi flecha. Una arquera gana la pelea antes de que empiece.'),
    L('זריזות ועין חדה. מסמנים את החשוב באמת, ומדללים את העדר מרחוק.', 'Quickness and a sharp eye. Mark the one that matters, then thin the herd from afar.', 'Rapidez y buen ojo. Marca al que importa y aclara la manada desde lejos.'),
  ],
  autolycus: [
    L('מזל וידיים מהירות. נוכלת אף פעם לא נמצאת איפה שהמכה נוחתת.', 'Luck and quick hands. A rogue is never where the blow lands.', 'Suerte y manos rápidas. Una pícara nunca está donde cae el golpe.'),
    L('תסתכלי על הידיים שלי. או לא, ותשמרי על הארנק.', 'Keep your eyes on my hands. Or do not, and keep your purse.', 'Mira mis manos. O no, y cuida tu bolsa.'),
  ],
  circe: [
    L('להקטה שלוש דרכים ושלושה פנים. אשפית לא מנפנפת על העולם: היא מבקשת ממנו להשתנות.', 'Hecate keeps three roads and three faces. A mage does not swing at the world: she asks it to change.', 'Hécate guarda tres caminos y tres rostros. Una maga no golpea al mundo: le pide que cambie.'),
    L('אש, קרח וברק, וגם אור שמרפא. איזו מהן תהיה הדרך שלך, תבחרי מאוחר יותר.', 'Fire, frost and lightning, and the light that heals too. Which of them is your way, you choose later on.', 'Fuego, escarcha y rayo, y también la luz que cura. Cuál de ellas es tu camino, lo eliges más adelante.'),
  ],
};

export const TX = {
  talkTo: (n) => L(`לדבר עם ${n.he}`, `Talk to ${n.en}`, `Hablar con ${n.es || n.en}`),
  watch: L('לראות הדגמה', 'Watch a demonstration', 'Ver una demostración'),
  again: L('לראות שוב', 'Watch it again', 'Verla otra vez'),
  bye: L('להתראות', 'Goodbye', 'Hasta luego'),
  ask: L('מה תרצי?', 'What would you like?', '¿Qué deseas?'),
  masterBye: L('ברמה 10 תבחרי דרך, בהיכל של המדריך שתבחרי ליד אליאה. עד אז, תסתכלי גם אצל האחרים.', 'At level 10 you choose a path, at the hall of the master you pick, near Elaia. Until then, look at the others too.', 'A nivel 10 eliges camino, en la sala del maestro que elijas, cerca de Elaia. Hasta entonces, mira también a los demás.'),
  mastersAll: L('פגשת את ארבעת המדריכים. עכשיו לנמל, אל פיידרה בסקאלה.', 'You have met all four masters. Now to the harbour, to Phaedra in Skala.', 'Has conocido a los cuatro maestros. Ahora al puerto, con Fedra en Skala.'),
  metN: (n, of = MASTERS.length) => L(`פגשת ${n} מתוך ${of} מדריכים`, `Masters met: ${n} of ${of}`, `Maestros conocidos: ${n} de ${of}`),
  // the demonstration window
  demoTitle: (n) => L(`הדגמה: ${n.he}`, `Demonstration: ${n.en}`, `Demostración: ${n.es || n.en}`),
  demoSub: L('הדף הראשון של הדרך, בתנועה. רק להצגה: אין צורך לבחור עכשיו.', 'The first page of the path, in motion. Only a show: no need to choose now.', 'La primera página del camino, en movimiento. Solo una muestra: no hay que elegir ahora.'),
  basic: L('מכה רגילה', 'Basic attack', 'Ataque básico'),
  basicDesc: L('המכה של הנשק עצמו, בלי מאנה. שלוש מכות ברצף.', "The weapon's own blow, no mana. Three in a row.", 'El golpe del propio arma, sin maná. Tres seguidos.'),
  lvl: (n) => L(`רמת מקצוע ${n}`, `Job level ${n}`, `Nivel de clase ${n}`),
  prev: L('הקודם', 'Previous', 'Anterior'),
  next: L('הבא', 'Next', 'Siguiente'),
  replay: L('שוב', 'Replay', 'Repetir'),
  pause: L('השהיה', 'Pause', 'Pausa'),
  play: L('המשך', 'Play', 'Seguir'),
  mute: L('השתקה', 'Mute', 'Silenciar'),
  unmute: L('צליל', 'Sound', 'Sonido'),
  close: L('סגירה', 'Close', 'Cerrar'),
  pupil: L('את, בעוד כמה רמות', 'You, a few levels from now', 'Tú, dentro de unos niveles'),
  // the boat
  boatLabel: L('להפליג לאליאה', 'Sail to Elaia', 'Zarpar hacia Elaia'),
  boatNotYet: L('הסירה שלי יוצאת רק עם מכתב של ליקון. הוא יודע מתי מישהי מוכנה.', 'My boat only sails with a letter from Lykon. He knows when someone is ready.', 'Mi barca solo zarpa con una carta de Licón. Él sabe cuándo alguien está lista.'),
  boatAsk: L('אליאה, מעבר לים. ברגע שנפליג, לא נחזור לכאן. מוכנה?', 'Elaia, across the sea. Once we sail, we do not come back here. Ready?', 'Elaia, al otro lado del mar. Una vez zarpemos, no volveremos aquí. ¿Lista?'),
  boatGo: L('להפליג', 'Sail', 'Zarpar'),
  boatWait: L('עוד לא', 'Not yet', 'Todavía no'),
  boatBusy: L('רגע, הסירה עוד לא מוכנה.', 'A moment, the boat is not ready yet.', 'Un momento, la barca aún no está lista.'),
  // the early crossing (Roy 07.11): before the quests are done, the boat sails for a fare (voyage.js EARLY_FARE)
  boatEarlyLabel: (n) => L(`להפליג לאליאה (${n} דרכמות)`, `Sail to Elaia (${n} drachma)`, `Zarpar hacia Elaia (${n} dracmas)`),
  boatEarlyAsk: (n) => L(`בלי מכתב? אפשר. ${n} דרכמות, והים ייקח אותך לאליאה. אבל מי שמפליגה לא חוזרת לפרוטה: מה שלא סיימת כאן יישאר כאן. מוכנה?`,
    `Without a letter? It can be done. ${n} drachma, and the sea takes you to Elaia. But whoever sails does not come back to Prote: what you have not finished here stays here. Ready?`,
    `¿Sin carta? Se puede. ${n} dracmas, y el mar te lleva a Elaia. Pero quien zarpa no vuelve a Prote: lo que no hayas terminado aquí se queda aquí. ¿Lista?`),
  boatEarlyGo: (n) => L(`לשלם ${n} דרכמות ולהפליג`, `Pay ${n} drachma and sail`, `Pagar ${n} dracmas y zarpar`),
  boatEarlyPoor: (n) => L(`אין לך ${n} דרכמות. תחזרי כשהארנק יהיה מלא יותר, או כשליקון ייתן לך מכתב: אז ההפלגה חינם.`,
    `You do not have ${n} drachma. Come back with a fuller purse, or with Lykon's letter: then the crossing is free.`,
    `No tienes ${n} dracmas. Vuelve con la bolsa más llena, o con la carta de Licón: entonces el viaje es gratis.`),
  boatEarlyPaid: (n) => L(`${n} דרכמות שולמו לנאוסיתואוס.`, `${n} drachma paid to Nausithous.`, `${n} dracmas pagadas a Nausítoo.`),
  boatRefused: L('הנמל לא נותן לצאת עכשיו. נסי שוב בעוד רגע.', 'The harbour will not let you sail just now. Try again in a moment.', 'El puerto no te deja zarpar ahora mismo. Inténtalo de nuevo en un momento.'),
  arrived: L('אליאה. כירון מחכה בכיכר עם המכתב של ליקון.', "Elaia. Chiron waits on the square for Lykon's letter.", 'Elaia. Quirón espera en la plaza la carta de Licón.'),
  boatLines: [
    L('תחזיקי חזק. הים בין פרוטה לאליאה שקט, רוב הזמן.', 'Hold on. The sea between Prote and Elaia is calm, most of the time.', 'Agárrate. El mar entre Prote y Elaia está en calma, casi siempre.'),
  ],
  // after the tutorial (online/tutorial.js asks for these when she started on the island)
  kleonEnd: [
    L('את מוכנה לצעד הבא. קחי את השיקויים האלה.', 'You are ready for the next step. Take these potions.', 'Estás lista para el siguiente paso. Toma estas pociones.'),
    L('במורד הדרך, בין הכפר לנמל, עומד מעגל המדריכים. ארבע דרכים, וכל מדריך יראה לך את שלו. לכי לראות את כולם.', 'Down the road, between the village and the harbour, stands the Circle of the Masters. Four paths, and each master will show you theirs. Go and see them all.', 'Camino abajo, entre la aldea y el puerto, está el Círculo de los Maestros. Cuatro caminos, y cada maestro te mostrará el suyo. Ve a verlos a todos.'),
  ],
  wake: L('פרוטה, אי ירוק בים הצפוני־מזרחי. אף מפה לא מכירה אותו.', 'Prote, a green island in the north-eastern sea. No map knows it.', 'Prote, una isla verde en el mar del nordeste. Ningún mapa la conoce.'),
  fireLabel: L('להדליק את משואת השמירה', 'Light the watch-fire', 'Encender la hoguera de la atalaya'),
  fireLit: L('האש עולה מעל הכף. בסקאלה רואים אותה.', 'The fire climbs above the headland. In Skala they can see it.', 'El fuego sube sobre el cabo. En Skala lo ven.'),
  chironTake: L('לתת לכירון את המכתב של ליקון', "Give Chiron Lykon's letter", 'Darle a Quirón la carta de Licón'),
};

// ---- the people's lines, by quest and moment
export const SAY = {
  phaedra: {
    hello: [
      L('עוד אחת שקלאון שלח? יופי. אני פיידרה, ואני מנהלת את הנמל הזה. כלומר, את הסירות, את הרשתות ואת הצרות.', 'Another one Kleon sent? Good. I am Phaedra, and I run this harbour. That is, the boats, the nets and the trouble.', '¿Otra que manda Kleon? Bien. Soy Fedra y llevo este puerto. Es decir, las barcas, las redes y los problemas.'),
    ],
    nets: [
      L('עכברושים וחיפושיות בורחים לנו לתוך הרשתות והמחסנים, וגנבי התרנגולות כבר לקחו חצי לול.', 'Rats and beetles get into our nets and stores, and the hen thieves have taken half a coop already.', 'Ratas y escarabajos se meten en las redes y los almacenes, y los ladrones de gallinas ya se han llevado medio gallinero.'),
      L('תנקי לנו את השדות סביב סקאלה, ונדבר.', 'Clear the fields round Skala for us, and we will talk.', 'Límpianos los campos alrededor de Skala y hablaremos.'),
    ],
    netsDone: L('הרשתות שלמות, הלול שקט. עבודה טובה.', 'The nets are whole, the coop is quiet. Good work.', 'Las redes están enteras, el gallinero tranquilo. Buen trabajo.'),
    crows: [
      L('העורבים מנקרים את הזיתים במזרח, והאווזים של האחוזה הישנה תוקפים כל מי שעובר שם.', 'The crows peck the olives in the east, and the old estate\'s geese go for anyone passing.', 'Los cuervos picotean las aceitunas al este, y los gansos de la vieja finca atacan a quien pasa.'),
      L('הכרי האחרון שלנו שם. שמרי עליו.', 'Our last harvest is out there. Keep it safe.', 'Nuestra última cosecha está allí. Protégela.'),
    ],
    crowsDone: L('יופי. עוד מעט תהיי חזקה מדי לאי הקטן שלנו.', 'Good. Soon you will be too strong for our little island.', 'Bien. Pronto serás demasiado fuerte para nuestra islita.'),
    billy: [
      L('תיישי המדרון ירדו מהרכס הצפוני ושוברים לנו את גדרות האבן. הם עקשנים, כמו כל מי שגר כאן.', 'The slope billies came down from the northern ridge and break our stone walls. They are stubborn, like everyone who lives here.', 'Los machos cabríos bajaron de la cresta norte y nos rompen los muros de piedra. Son tercos, como todos los de aquí.'),
      L('אחר כך לכי לליקון, השומר הזקן בדרך למגדל הישן. הוא ביקש לפגוש אותך.', 'Then go to Lykon, the old watchman on the road to the old tower. He asked to meet you.', 'Después ve con Licón, el viejo vigía en el camino a la vieja torre. Pidió conocerte.'),
    ],
    after: L('ליקון מחכה לך, לא אני. ואם את מחפשת את הסירה, היא של נאוסיתואוס, במעגן שמתחת למגדל הישן.', 'Lykon is waiting for you, not me. And if you are after the boat, it is Nausithous\', at the landing below the old tower.', 'Licón te espera, no yo. Y si buscas la barca, es de Nausítoo, en el embarcadero bajo la vieja torre.'),
    notYet: (n) => L(`תחזרי אליי ברמה ${n}, יהיה לי משהו בשבילך.`, `Come back at level ${n}, I will have something for you.`, `Vuelve a nivel ${n}, tendré algo para ti.`),
    busy: L('השדות עוד לא נקיים. החץ יראה לך לאן.', 'The fields are not clear yet. The arrow will show you where.', 'Los campos aún no están limpios. La flecha te mostrará adónde.'),
  },
  lykon: {
    hello: [
      L('אז את זאת שפיידרה שולחת. אני ליקון. שמרתי על הכף המזרחי ארבעים שנה, עד שהמגדל נפל.', 'So you are the one Phaedra sends. I am Lykon. I watched the eastern headland for forty years, until the tower fell.', 'Así que tú eres la que manda Fedra. Soy Licón. Vigilé el cabo oriental cuarenta años, hasta que cayó la torre.'),
    ],
    boars: [
      L('חזירי הזיתים חופרים בדרך למגדל הישן. אף אחד לא יכול לעבור שם.', 'The olive-grove boars dig up the road to the old tower. Nobody can get through.', 'Los jabalíes del olivar levantan el camino a la vieja torre. Nadie puede pasar.'),
      L('תגרשי אותם, ותחזרי. נראה ממה את עשויה.', 'Drive them off, and come back. We will see what you are made of.', 'Ahuyéntalos y vuelve. Veremos de qué estás hecha.'),
    ],
    boarsDone: L('לא רע. בכלל לא רע.', 'Not bad. Not bad at all.', 'Nada mal. Nada mal.'),
    tusk: [
      L('ליד ההריסות חי חזיר אחד שכולם כאן מכירים: הניב הזקן. הוא שבר לי את הרגל לפני עשר שנים.', 'By the ruins lives one boar everyone here knows: Old Tusk. He broke my leg ten years ago.', 'Junto a las ruinas vive un jabalí que todos aquí conocen: Colmillo Viejo. Me rompió la pierna hace diez años.'),
      L('תביסי אותו ואת החזירים שסביבו. הכף צריך להיות שוב שלנו.', 'Defeat him and the boars round him. The headland must be ours again.', 'Derrótalo a él y a los jabalíes que lo rodean. El cabo debe volver a ser nuestro.'),
    ],
    tuskDone: L('הניב הזקן? באמת? אז את מוכנה כמעט לכל דבר.', 'Old Tusk? Really? Then you are ready for nearly anything.', '¿Colmillo Viejo? ¿De verdad? Entonces estás lista para casi todo.'),
    letter: [
      L('לפני שאת עוזבת אותנו, עוד דבר אחד. המשואה על המגדל הישן כבתה כשהמגדל נפל.', 'Before you leave us, one more thing. The watch-fire on the old tower went out when the tower fell.', 'Antes de que nos dejes, una cosa más. La hoguera de la vieja torre se apagó cuando cayó la torre.'),
      L('תדליקי אותה שוב, ותחזרי אליי. יש לי מכתב בשבילך, אל מישהו שמחכה לך מעבר לים.', 'Light it again, and come back to me. I have a letter for you, to someone who waits for you across the sea.', 'Enciéndela de nuevo y vuelve conmigo. Tengo una carta para ti, para alguien que te espera al otro lado del mar.'),
      L('המכתב הוא לכירון, באליאה שביבשה. לשם מגיעים רק בסירה של נאוסיתואוס, מהמעגן שמתחת למגדל הישן. היא מפליגה פעם אחת: מי שעולה עליה לא חוזר לפרוטה.', 'The letter is for Chiron, in Elaia on the mainland. The only way there is Nausithous\' boat, from the landing below the old tower. It sails once: whoever boards it does not come back to Prote.', 'La carta es para Quirón, en Elaia, en tierra firme. Solo se llega en la barca de Nausítoo, desde el embarcadero bajo la vieja torre. Zarpa una vez: quien sube no vuelve a Prote.'),
    ],
    letterGive: [
      L('ראיתי את האש מכאן. אחרי כל כך הרבה שנים.', 'I saw the fire from here. After so many years.', 'Vi el fuego desde aquí. Después de tantos años.'),
      L('הנה המכתב. תני אותו לכירון, בכיכר של אליאה. הוא לימד את אכילס, והוא ילמד גם אותך לבחור דרך.', 'Here is the letter. Give it to Chiron, on Elaia\'s square. He taught Achilles, and he will teach you to choose a path.', 'Aquí está la carta. Dásela a Quirón, en la plaza de Elaia. Enseñó a Aquiles, y te enseñará a ti a elegir camino.'),
      L('נאוסיתואוס יקח אותך בסירה שלו מהמעגן שמתחת למגדל. שמרי על עצמך, נוסעת.', 'Nausithous will take you in his boat from the landing below the tower. Look after yourself, traveller.', 'Nausítoo te llevará en su barca desde el embarcadero bajo la torre. Cuídate, viajera.'),
    ],
    notYet: (n) => L(`עוד מוקדם. תחזרי אליי ברמה ${n}.`, `It is too early. Come back to me at level ${n}.`, `Aún es pronto. Vuelve conmigo a nivel ${n}.`),
    busy: L('המשימה עוד מחכה. החץ יראה לך לאן.', 'The task still waits. The arrow will show you where.', 'La tarea aún espera. La flecha te mostrará adónde.'),
    after: L('הסירה מחכה במעגן. כירון מחכה באליאה.', 'The boat waits at the landing. Chiron waits in Elaia.', 'La barca espera en el embarcadero. Quirón espera en Elaia.'),
    early: L('פיידרה עוד צריכה אותך. תחזרי אליי אחר כך.', 'Phaedra still needs you. Come back to me afterwards.', 'Fedra aún te necesita. Vuelve conmigo después.'),
  },
  boatman: {
    idle: L('הים רגוע היום. מחר, מי יודע.', 'The sea is calm today. Tomorrow, who knows.', 'El mar está en calma hoy. Mañana, quién sabe.'),
  },
  chiron: [
    L('מכתב מליקון? הזקן עוד שומר על הכף שלו, אני רואה.', 'A letter from Lykon? The old man still keeps his headland, I see.', '¿Una carta de Licón? El viejo aún guarda su cabo, ya veo.'),
    L('הוא כותב שאת מוכנה. אז בואי נדבר על הדרכים שלפנייך.', 'He writes that you are ready. Then let us talk about the paths before you.', 'Escribe que estás lista. Entonces hablemos de los caminos que tienes delante.'),
  ],
};

// ---- the quests (quests.js addQuests, before the Quests are made; `ext` steps run by index.js)
const REW = (hp, mp, dr) => ({ items: [['potion_hp', hp], ['potion_mp', mp], ['drachma', dr]] });
export function islandQuests() {
  return [
    { id: 'q_si_masters', ext: true, isle: true, giver: { place: 'prote', role: 'si_kleon' }, lvl: 1, noReturn: true, expMul: .26,
      title: L('ארבע דרכים', 'Four Paths', 'Cuatro caminos'),
      offer: L('במעגל המדריכים עומדים ארבעה מדריכים. כל אחד יראה לך את הדרך שלו.', 'Four masters stand in the Circle of the Masters. Each will show you their path.', 'Cuatro maestros esperan en el Círculo de los Maestros. Cada uno te mostrará su camino.'),
      steps: [
        { k: 'ext', id: 'masters', text: L('פגשי את ארבעת המדריכים במעגל וראי את ההדגמות שלהם', 'Meet the four masters at the Circle and watch their demonstrations', 'Conoce a los cuatro maestros del Círculo y mira sus demostraciones') },
        { k: 'ext', id: 'phaedra', text: L('דברי עם פיידרה בנמל של סקאלה', "Talk to Phaedra at Skala's harbour", 'Habla con Fedra en el puerto de Skala') },
      ],
      reward: REW(2, 1, 60) },
    { id: 'q_si_nets', ext: true, isle: true, giver: { place: 'prote', role: 'si_phaedra' }, lvl: 2, takeLvl: 1, noReturn: true, expMul: .26,
      title: L('רשתות ולולים', 'Nets and Coops', 'Redes y gallineros'),
      offer: SAY.phaedra.nets[1],
      steps: [
        { k: 'kill', type: ['obFieldRat', 'obGrainBeetle'], n: 6, uv: uv('skala'), r: 110, text: L('גרשי 6 עכברושים וחיפושיות סביב סקאלה', 'Drive off 6 rats and beetles round Skala', 'Ahuyenta 6 ratas y escarabajos alrededor de Skala') },
        { k: 'kill', type: ['obHenThief'], n: 3, uv: uv('skala'), r: 110, text: L('תפסי 3 גנבי תרנגולות', 'Catch 3 hen thieves', 'Atrapa a 3 ladrones de gallinas') },
        { k: 'ext', id: 'phaedra', text: L('חזרי אל פיידרה בסקאלה', 'Go back to Phaedra in Skala', 'Vuelve con Fedra en Skala') },
      ],
      reward: REW(2, 1, 90) },
    { id: 'q_si_crows', ext: true, isle: true, giver: { place: 'prote', role: 'si_phaedra' }, lvl: 3, takeLvl: 2, noReturn: true, expMul: .26,
      title: L('הכרי האחרון', 'The Last Harvest', 'La última cosecha'),
      offer: SAY.phaedra.crows[1],
      steps: [
        { k: 'kill', type: ['obOliveCrow'], n: 5, uv: uv('east'), r: 125, text: L('הבריחי 5 עורבי זיתים באחו המזרחי', 'Scare off 5 olive crows in the eastern meadows', 'Espanta a 5 cuervos del olivar en los prados del este') },
        { k: 'kill', type: ['obGoose'], n: 3, uv: uv('east'), r: 125, text: L('הרגיעי 3 אווזי אחוזה', 'Calm 3 estate geese', 'Calma a 3 gansos de la finca') },
        { k: 'ext', id: 'phaedra', text: L('חזרי אל פיידרה בסקאלה', 'Go back to Phaedra in Skala', 'Vuelve con Fedra en Skala') },
      ],
      reward: REW(2, 2, 120) },
    { id: 'q_si_billy', ext: true, isle: true, giver: { place: 'prote', role: 'si_phaedra' }, lvl: 4, takeLvl: 3, noReturn: true, expMul: .26,
      title: L('גדרות האבן', 'The Stone Walls', 'Los muros de piedra'),
      offer: SAY.phaedra.billy[0],
      steps: [
        { k: 'kill', type: ['obBilly'], n: 6, uv: uv('ridge'), r: 120, text: L('גרשי 6 תיישי מדרון ברכס הצפוני', 'Drive off 6 slope billies on the northern ridge', 'Ahuyenta a 6 machos cabríos en la cresta norte') },
        { k: 'ext', id: 'lykon', text: L('לכי אל ליקון, השומר הזקן בדרך למגדל הישן', 'Go to Lykon, the old watchman on the road to the old tower', 'Ve con Licón, el viejo vigía en el camino a la vieja torre') },
      ],
      reward: REW(3, 2, 150) },
    { id: 'q_si_boars', ext: true, isle: true, giver: { place: 'prote', role: 'si_lykon' }, lvl: 5, takeLvl: 4, noReturn: true, expMul: .26,
      title: L('הדרך למגדל', 'The Road to the Tower', 'El camino a la torre'),
      offer: SAY.lykon.boars[0],
      steps: [
        { k: 'kill', type: ['obOliveBoar'], n: 6, uv: uv('road'), r: 100, text: L('גרשי 6 חזירי זיתים מהדרך למגדל', 'Drive 6 olive-grove boars off the road to the tower', 'Echa a 6 jabalíes del olivar del camino a la torre') },
        { k: 'ext', id: 'lykon', text: L('חזרי אל ליקון', 'Go back to Lykon', 'Vuelve con Licón') },
      ],
      reward: REW(3, 2, 180) },
    { id: 'q_si_tusk', ext: true, isle: true, giver: { place: 'prote', role: 'si_lykon' }, lvl: 6, takeLvl: 5, noReturn: true, expMul: .26,
      title: L('הניב הזקן', 'Old Tusk', 'Colmillo Viejo'),
      offer: SAY.lykon.tusk[1],
      steps: [
        { k: 'kill', type: ['obOldTusk'], n: 1, uv: uv('ruins'), r: 120, text: L('הביסי את הניב הזקן ליד ההריסות', 'Defeat Old Tusk by the ruins', 'Derrota a Colmillo Viejo junto a las ruinas') },
        { k: 'kill', type: ['obOliveBoar'], n: 3, uv: uv('ruins'), r: 160, text: L('ואת 3 החזירים שסביבו', 'And 3 of the boars round him', 'Y a 3 de los jabalíes que lo rodean') },
        { k: 'ext', id: 'lykon', text: L('חזרי אל ליקון', 'Go back to Lykon', 'Vuelve con Licón') },
      ],
      reward: { items: [['potion_hp', 3], ['potion_mp', 2], ['drachma', 220]], forge: 1 } },
    { id: 'q_si_letter', ext: true, isle: true, giver: { place: 'prote', role: 'si_lykon' }, lvl: 9, takeLvl: 8, noReturn: true, expMul: .4,
      title: L('מכתב לכירון', 'A Letter for Chiron', 'Una carta para Quirón'),
      offer: L('הדליקי את משואת השמירה, קחי מליקון מכתב לכירון, והפליגי בסירה של נאוסיתואוס מהמעגן שמתחת למגדל הישן אל אליאה שביבשה. שם, בכיכר, מחכה כירון. ההפלגה בכיוון אחד בלבד.',
        "Light the watch-fire, take Lykon's letter for Chiron, and sail in Nausithous' boat from the landing below the old tower to Elaia on the mainland. Chiron waits there, on the square. The crossing is one way only.",
        'Enciende la hoguera, toma la carta de Licón para Quirón y zarpa en la barca de Nausítoo desde el embarcadero bajo la vieja torre hacia Elaia, en tierra firme. Allí, en la plaza, espera Quirón. El viaje es solo de ida.'),
      steps: [
        { k: 'ext', id: 'fire', text: L('הדליקי את משואת השמירה במגדל הישן', 'Light the watch-fire at the old tower', 'Enciende la hoguera de la vieja atalaya') },
        { k: 'ext', id: 'lykon', text: L('חזרי אל ליקון לקחת את המכתב', 'Go back to Lykon for the letter', 'Vuelve con Licón por la carta') },
        { k: 'ext', id: 'boat', text: L('לכי למעגן שמתחת למגדל הישן ודברי עם נאוסיתואוס: הסירה שלו תיקח אותך לאליאה שביבשה (בלי דרך חזרה)', "Go to the landing below the old tower and talk to Nausithous: his boat takes you to Elaia on the mainland (no way back)", 'Ve al embarcadero bajo la vieja torre y habla con Nausítoo: su barca te lleva a Elaia, en tierra firme (sin vuelta)') },
        { k: 'ext', id: 'chiron', text: L('ביבשה: תני את המכתב לכירון בכיכר של אליאה, והוא יראה לך את הדרכים', "On the mainland: give the letter to Chiron on Elaia's square, and he will show you the paths", 'En tierra firme: entrega la carta a Quirón en la plaza de Elaia, y él te mostrará los caminos') },
      ],
      reward: { items: [['potion_hp', 4], ['potion_mp', 3], ['drachma', 400]], forge: 1 } },
  ];
}
// the order of the island's quests (each one opens the next; tests/startisle_flow.mjs walks it)
export const CHAIN = ['q_si_masters', 'q_si_nets', 'q_si_crows', 'q_si_billy', 'q_si_boars', 'q_si_tusk', 'q_si_letter'];
export const GIVER = { q_si_nets: 'si_phaedra', q_si_crows: 'si_phaedra', q_si_billy: 'si_phaedra', q_si_boars: 'si_lykon', q_si_tusk: 'si_lykon', q_si_letter: 'si_lykon' };
