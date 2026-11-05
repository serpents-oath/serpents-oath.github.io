// BETA ONLINE: PARTY DUNGEONS, the table (Roy 05.11, party-dungeons-brief.md: "five instanced dungeons, each with an NPC
// outside, a real route and a big unique boss; HP so that 4 players at the top of the range kill it in ~420 s").
// Plain data, no imports (node reads it: tools/dungeon_calib.mjs, tests/dungeons_*.mjs, the SQL test compares it with
// private.dungeon_config). Everything a dungeon is lives in its line:
//   id, n (1..5), lv {min, max} (the spec's ranges, kept as written), near (the online place its lobby stands by: levels.js),
//   name / boss / npc / title (he, en, es), theme, route (the rooms in order: what framework.js / realm.js build),
//   bossDef (fight parts, phases, telegraph timings: boss.js plays it), reward (what the server rolls, SQL mirrors it),
//   calib (how this boss's own pattern costs damage uptime: tools/dungeon_calib.mjs reads it), hp (the boss's hit points:
//   the calibration's answer, tools/dungeon_calib.mjs; the SQL keeps the same number), built (false: a work package of
//   Documentation/dungeons/IMPLEMENTATION_PLAN.md, not playable yet: its NPC tells so).
// DUNGEONS 1, 4 and 5 are built (4 and 5: deep.js and its files); the others carry their concept so the lobby can show them
// and the plan can cite them. refParty (4 and 5: 6, Roy 05.11's party cap) and weakCapS (a weak full party's ceiling) are the
// calibration's knobs per dungeon; loot is the roller's table (Roy 05.11).
const L = (he, en, es) => ({ he, en, es: es ?? en });

// The calibration (tools/dungeon_calib.mjs, run 2026-11-05 on master fbd0d53 + this branch; see DESIGN.md "Calibration"):
//   Boss HP = 4 x reference sustained DPS at the top of the range x 420 s (the four jobs' mean, the 05.11 skill rules,
//   the boss's own uptime). Re-run it after skills-v2 lands and paste the new hp here and in the SQL (one number each).
export const TARGET_S = 420, REF_PARTY = 4;

export const DUNGEONS = [
  {
    id: 'rootbound', n: 1, lv: { min: 20, max: 30 }, near: 'stymphalos', built: true,
    name: L('מחילת השורשים של סטימפלוס', 'The Rootbound Delve', 'La Galería Enraizada'),
    blurb: L('מכרה כסף עתיק שנחפר עמוק מדי, עד שורשיה של גאיה. משהו ענק נובר שם בחושך ואוכל את האדמה.',
      'An old silver mine dug too deep, down into the roots of Gaia. Something vast burrows there in the dark, eating the earth.',
      'Una vieja mina de plata cavada demasiado hondo, hasta las raíces de Gea. Algo enorme excava allí en la oscuridad.'),
    boss: L('לוע השורשים', 'Rootmaw', 'Fauce de Raíces'),
    title: L('הזחל של גאיה שמתחת למכרות', 'Gaia-spawn beneath the mines', 'Engendro de Gea bajo las minas'),
    npc: L('דאיוקוס, שומר המכרה', 'Deiokos, the mine warden', 'Deíoco, guardián de la mina'),
    difficulty: 1, recParty: '3-5',
    warn: [
      L('כשהאדמה רועדת מתחתייך, זוזי: עיגול אדום מסמן איפה הוא יפרוץ.', 'When the ground shakes under you, move: a red circle marks where it will burst out.', 'Cuando el suelo tiemble, muévete: un círculo rojo marca por dónde saldrá.'),
      L('הנשיכה שלו קשה מאוד. לחסום, להתגלגל או להתרחק.', 'Its bite is very hard. Block, roll or step away.', 'Su mordisco es muy duro. Bloquea, rueda o apártate.'),
      L('בשלב השני הוא מסתער אל הקיר ונתקע: הליבה נחשפת. זה הרגע להכות.', 'In its second phase it charges into the wall and gets stuck: its core is exposed. That is the moment to strike.', 'En la segunda fase embiste el muro y se atasca: su núcleo queda expuesto.'),
      L('מנוף כפול בחדר המנגנון: שני שחקנים יחד, או שחקן אחד מהר.', 'A double winch in the mechanism hall: two players together, or one player quickly.', 'Un doble torno en la sala del mecanismo: dos jugadores a la vez, o uno rápido.'),
    ],
    theme: { rock: '#4a3a2c', floor: '#3a2e22', root: '#6a4a2a', rootGlow: '#e0a040', light: '#ffb070', fog: '#0a0705', moss: '#4a6a2a', crystal: '#d0d8e0' },
    // the route: in order, along the realm's spine (realm.js lays the rooms north from the entry; each gate opens on its room's goal)
    route: [
      { id: 'entry', kind: 'entry', len: 14, w: 9, goal: null },
      { id: 'hall', kind: 'combat', len: 26, w: 16, goal: 'clear', waves: [
        { foes: [['kobalos', 3], ['trapdoorSpider', 1]] },
        { foes: [['troglodyte', 2], ['kobalos', 2]] },
        { foes: [['troglodyte', 1, { elite: true }], ['sporeling', 2]] }, // (the hall's elite)
      ] },
      { id: 'sluice', kind: 'mechanic', len: 24, w: 18, goal: 'winches', mech: { kind: 'twin', n: 2, partyWindow: 6, soloWindow: 0, hazardEvery: 4.2, adds: [['kobalos', 2]] } },
      { id: 'overseer', kind: 'miniboss', len: 22, w: 20, goal: 'kill', mini: 'overseer' },
      { id: 'gate', kind: 'gate', len: 10, w: 10, goal: 'ready' },
      { id: 'arena', kind: 'arena', r: 19, goal: 'boss', pillars: 4 },
      { id: 'reward', kind: 'reward', len: 12, w: 12, goal: null },
    ],
    hp: 519000,       // tools/dungeon_calib.mjs 2026-11-05: 4 x 308.9 sustained DPS at level 30 x 420 s (DESIGN.md, Calibration)
    miniHp: 55600, miniS: 45, // the Overseer: ~45 s for four at 30, ~3 min alone (the same tool)
    reward: { exp: 5200, drachma: 900, potions: 3, relics: 2, gearLv: 30, epic: .30, legendary: .04 },
    // tools/dungeon_calib.mjs: what this fight costs a player in damage time (melee / ranged), beyond the pattern it plays
    calib: { reposition: .07, transitionS: 3.5, breakEvery: 0, exposedMul: 1.6 },
    bossDef: 'rootmaw',
  },
  {
    id: 'kabeiroi', n: 2, lv: { min: 40, max: 60 }, near: 'pylos', built: false,
    name: L('כבשן הקבירים', 'The Kabeiroi Furnace', 'El Horno de los Cabiros'),
    blurb: L('בית היציקה של עוזרי הפייסטוס, בתוך מערת לבה. המכונות יצאו משליטה.', 'The foundry of Hephaestus\' helpers, inside a lava cave. Its engines have run wild.', 'La fundición de los ayudantes de Hefesto, en una cueva de lava.'),
    boss: L('אקמון, ענק הכבשן', 'Akmon, the Furnace Colossus', 'Acmón, el Coloso del Horno'),
    title: L('הסדן שקם לחיים', 'The anvil that woke', 'El yunque que despertó'),
    npc: L('קדמילוס, המהנדס שנשאר', 'Kadmilos, the last engineer', 'Cadmilo, el último ingeniero'),
    difficulty: 2, recParty: '4-6', warn: [], theme: { rock: '#3a2620', floor: '#2a1a14', light: '#ff8a3a', fog: '#120604' }, route: [], hp: null, reward: null, bossDef: null,
  },
  {
    id: 'anemoi', n: 3, lv: { min: 80, max: 100 }, near: 'rhodos', built: false,
    name: L('כספת הרוחות', 'The Vault of the Anemoi', 'La Bóveda de los Anemoi'),
    blurb: L('מקדש סערה עתיק, פתוח לשמיים, גבישי ברק ורוחות שמזיזות את הרצפה.', 'An ancient storm temple open to the sky: lightning crystals and winds that move the floor.', 'Un antiguo templo de la tormenta, abierto al cielo.'),
    boss: L('תיאלה, כבולת הסערה', 'Thyella, the Stormbound', 'Tiela, la Atada a la Tormenta'),
    title: L('מלכת ההרפיות של איאולוס', 'Harpy-queen of Aeolus', 'Reina arpía de Eolo'),
    npc: L('כוהן איאולוס', 'The priest of Aeolus', 'El sacerdote de Eolo'),
    difficulty: 3, recParty: '4-6', warn: [], theme: { rock: '#5a5a70', floor: '#40405a', light: '#b0c0ff', fog: '#080a14' }, route: [], hp: null, reward: null, bossDef: null,
  },
  {
    // WP4 (Documentation/dungeons/IMPLEMENTATION_PLAN.md): a sunken temple; its mechanic is the tide locks (three valves under a
    // current that drags the swimmer off course), its boss a coiled warden with breakable parts that floods its own arena
    id: 'helike', n: 4, lv: { min: 120, max: 150 }, near: 'kastoria', built: true,
    name: L('השרידים הטבועים של הליקה', 'The Drowned Reliquary of Helike', 'El Relicario Ahogado de Hélice'),
    blurb: L('העיר שפוסידון הטביע בלילה אחד. מקדשה שקוע, ושומר התהום עוד שומר על החותם.', 'The city Poseidon drowned in one night. Its temple lies sunken, and the abyss warden still keeps its seal.', 'La ciudad que Poseidón ahogó en una noche. Su templo yace hundido, y el guardián del abismo aún custodia su sello.'),
    boss: L('קטאיוס, שומר התהום', 'Keteios, the Abyssal Warden', 'Ceteo, Guardián del Abismo'),
    title: L('בן קטו, אם מפלצות הים', 'Son of Keto, mother of sea monsters', 'Hijo de Ceto, madre de los monstruos marinos'),
    npc: L('אריסטה, ארכאולוגית הים', 'Ariste, the sea archaeologist', 'Ariste, la arqueóloga del mar'),
    difficulty: 4, recParty: '5-6',
    warn: [
      L('הוא לא זז מהמזבח, אבל ידו מגיעה לכל הזירה: חנית ארוכה, סחרור זנב עם פרוסה בטוחה אחת, וזרועות תהום מתחת לרגליים.', 'It never leaves its altar, but it reaches the whole temple: a long trident, a tail sweep with one safe slice, and abyssal arms under your feet.', 'No deja su altar, pero alcanza todo el templo: un tridente largo, un barrido de cola con una sola franja segura y brazos del abismo bajo tus pies.'),
      L('כשהפנס שלו מתמלא אור — להסתובב ממנו! מי שמביט בו מואט.', 'When its lantern fills with light, turn away from it! Whoever looks at it is slowed.', '¡Cuando su linterna se llene de luz, date la vuelta! Quien la mira queda ralentizado.'),
      L('שלוש נקודות תורפה: הפנס מלפנים, וזימי השריון משני הצדדים. לשבור אותן מערער אותו.', 'Three weak points: the lantern in front and the armoured gills on either side. Breaking them staggers it.', 'Tres puntos débiles: la linterna delante y las branquias acorazadas a cada lado. Romperlas lo aturde.'),
      L('מהשלב השני הים פורץ פנימה: חצי מהזירה מוצף, וזרמים מושכים אל הלוע שלו.', 'From its second phase the sea pours in: half the temple floods, and currents drag you to its maw.', 'Desde su segunda fase entra el mar: medio templo se inunda y las corrientes te arrastran a sus fauces.'),
      L('שערי הגאות: שלושה ברזים, בכל סדר, לפני שהגאות חוזרת. לבד — הגאות מחכה יותר.', 'The tide locks: three valves, in any order, before the tide returns. Alone, the tide waits longer.', 'Las esclusas: tres válvulas, en cualquier orden, antes de que vuelva la marea. En solitario la marea espera más.'),
    ],
    theme: { style: 'drowned', rock: '#3a4a52', floor: '#2a3a40', marble: '#b8c4c0', moss: '#3a6a5a', water: '#1a6a7a', light: '#5ad0e0', glow: '#7af0ff', rootGlow: '#5ad0e0', fog: '#03141c', crystal: '#9ff0e8' },
    route: [
      { id: 'h_stair', kind: 'entry', len: 14, w: 10, goal: null },
      { id: 'h_streets', kind: 'combat', len: 28, w: 18, goal: 'h_clear', waves: [
        { foes: [['obDrowned', 3], ['obDelosCrab', 2]] },
        { foes: [['obDrownedGuard', 2], ['obReefSiren', 2]] },
        { foes: [['obKarkinos', 1, { elite: true }], ['obMykDrowned', 2]] }, // (the streets' elite: a giant crab)
      ] },
      { id: 'h_locks', kind: 'mechanic', len: 26, w: 22, goal: 'h_valves', mech: { kind: 'valves', n: 3, partyWindow: 9, soloWindow: 0, hazardEvery: 3.6, current: 2.2, adds: [['obGytTriton', 2]] } },
      { id: 'h_strategos', kind: 'miniboss', len: 24, w: 22, goal: 'h_kill', mini: 'strategos' },
      { id: 'h_seal', kind: 'gate', len: 10, w: 12, goal: 'h_ready' },
      { id: 'h_temple', kind: 'arena', r: 23, goal: 'h_boss', pillars: 6 },
      { id: 'h_vault', kind: 'reward', len: 12, w: 14, goal: null },
    ],
    bossOff: 0,      // (it is coiled round the altar pool in the temple's middle: realm.js arena centre)
    hp: 1334563500, miniHp: 158876600, miniS: 50, // (tools/dungeon_calib.mjs: 6 at 150 ~7:00, 6 at 120 ~14:15, alone at 150 ~43 min)
    refParty: 6, weakCapS: 900, // (Roy 05.11: a party of up to 6 inside; HP = 6 x the reference DPS at the top x 420 s: a strong full party ~7 min)
    reward: { exp: 432000, drachma: 6000, potion: 'potion_hp7', potions: 4, relics: 4, gearLv: 150, epic: .03, legendary: .002 },
    // Roy 05.11 (the loot roller's shape): everyone who clears gets the sure rows (chance 1); gear of the band now and then, epic
    // very rare, legendary extremely rare; existing items only (the craft's own materials of these levels, relics, draughts)
    loot: {
      etc: [['relic', 1, 2, 4], ['cm_moonsilver', .6, 2, 5], ['cm_ichor', .35, 1, 3], ['serpent_scale', .5, 1, 3], ['cm_phoenix', .02, 1, 1], ['treasure_map', .08, 1, 1]],
      potions: [['potion_hp7', 1, 2, 4], ['potion_mp7', .7, 2, 3]],
      gear: { lvl: [130, 150], chance: .35, rarity: { common: .78, rare: .19, epic: .028, legendary: .002 } },
    },
    calib: { reposition: .08, transitionS: 0, breakEvery: 0, exposedMul: 1.5 },
    bossDef: 'keteios',
    // its own words where dungeon 1's are about roots and a mine (instance.js tx(): these first, then texts.js DX)
    lines: {
      winch: L('לפתוח את הברז', 'Open the valve', 'Abrir la válvula'),
      winchHeld: L('הברז פתוח. עוד {n} לפני שהגאות חוזרת!', 'Valve open. {n} more before the tide returns!', '¡Válvula abierta! Faltan {n} antes de que vuelva la marea.'),
      winchBack: L('הגאות חזרה והברזים נסגרו. שוב — הפעם הגאות מחכה יותר.', 'The tide came back and closed the valves. Again: this time it waits longer.', 'La marea volvió y cerró las válvulas. Otra vez: ahora espera más.'),
      sluiceOpen: L('שערי הגאות נפתחו! המים יורדים.', 'The tide locks open! The water drains.', '¡Las esclusas se abren! El agua baja.'),
      sealOpen: L('חותם המקדש נשבר. קטאיוס מתעורר.', 'The temple seal breaks. Keteios wakes.', 'El sello del templo se rompe. Ceteo despierta.'),
      wipe: L('כל הקבוצה נפלה. קטאיוס שוקע בחזרה למזבח. נסו שוב!', 'The whole party has fallen. Keteios sinks back to its altar. Try again!', 'Todo el grupo ha caído. Ceteo vuelve a hundirse en su altar. ¡Otra vez!'),
      exposed: L('הוא מתנודד! הכו עכשיו!', 'It reels! Strike now!', '¡Se tambalea! ¡Golpea ya!'),
      claim: L('לפתוח את ארון השרידים', 'Open the reliquary', 'Abrir el relicario'),
    },
  },
  {
    // WP5: the endgame. Floating isles under a broken sky; its mechanic is the orrery (three rings to align); its boss is a
    // constellation-giant in four phases with hands that leave its body, a sweeping starbeam, wells, falling plates
    id: 'starfall', n: 5, lv: { min: 150, max: 200 }, near: 'chios', built: true,
    name: L('תהום נפילת הכוכבים', 'The Starfall Abyss', 'El Abismo de la Caída Estelar'),
    blurb: L('מתחת לעולם, במקום שבו נפל אורנוס: סלעים מרחפים, שברי מציאות ואור עתיק.', 'Beneath the world, where Ouranos fell: floating rocks, shards of reality, ancient light.', 'Bajo el mundo, donde cayó Urano: rocas flotantes, esquirlas de realidad, luz antigua.'),
    boss: L('אורנוס המפורק, הריבון האסטרלי', 'Ouranos Unmade, the Astral Sovereign', 'Urano Deshecho, el Soberano Astral'),
    title: L('השמיים שנפלו', 'The sky that fell', 'El cielo que cayó'),
    npc: L('שומרת השבר של אסטריה', 'The Rift-keeper of Asteria', 'La Guardiana de la Grieta de Asteria'),
    difficulty: 5, recParty: '6',
    warn: [
      L('ארבעה שלבים. בכל שלב הוא משתנה, והזירה איתו: לוחות מסתובבים, נסדקים ונופלים לתהום.', 'Four phases. Each one changes it, and the arena with it: plates turn, crack and fall into the abyss.', 'Cuatro fases. Cada una lo cambia, y la arena con él: las placas giran, se agrietan y caen al abismo.'),
      L('הידיים שלו עוזבות את הגוף ומוחצות את מי שמתחת. העיגול האדום הוא היד.', 'Its hands leave its body and crush whoever is under them. The red circle is the hand.', 'Sus manos dejan el cuerpo y aplastan a quien esté debajo. El círculo rojo es la mano.'),
      L('קרן הכוכבים מסתובבת: המניפה האדומה מראה לאן. לעמוד מחוץ לה.', 'The starbeam turns: the red fan shows where. Stand outside it.', 'El rayo estelar gira: el abanico rojo muestra hacia dónde. Quédate fuera.'),
      L('נקודות תורפה נחשפות עם ההתקדמות: הלב אחרי הקרן, הידיים כשהן נחות, הכתר באור האחרון.', 'Weak points show as the fight goes on: its heart after a beam, its hands while they rest, its crown in the last light.', 'Los puntos débiles aparecen con el combate: su corazón tras un rayo, sus manos al reposar, su corona en la última luz.'),
      L('האורררי: שלוש טבעות ליישר. בקבוצה הן נודדות בחזרה; לבד הן נשארות במקום ורמז מראה את הסיבוב הבא.', 'The orrery: three rings to align. With a party they drift back; alone they stay put and a hint shows the next turn.', 'El planetario: tres anillos que alinear. En grupo se desvían; en solitario se quedan y una pista muestra el siguiente giro.'),
    ],
    theme: { style: 'starfall', rock: '#4a3e66', floor: '#3a2e58', marble: '#6a5a8a', light: '#c0a0ff', glow: '#f0e0ff', star: '#fff2c0', rootGlow: '#b090ff', fog: '#05030c', crystal: '#d8c8ff' },
    route: [
      { id: 's_rift', kind: 'entry', len: 14, w: 10, goal: null },
      { id: 's_isles', kind: 'combat', len: 30, w: 20, goal: 's_clear', waves: [
        { foes: [['obTitanThrall', 2], ['obAshWraith', 2]] },
        { foes: [['obPhlegra', 2], ['obEcholing', 3]] },
        { foes: [['obTyphonSpawn', 1, { elite: true }], ['obHeroWraith', 2]] },
      ] },
      { id: 's_orrery', kind: 'mechanic', len: 26, w: 24, goal: 's_orrery', mech: { kind: 'orrery', n: 3, steps: 6, driftS: 7, hazardEvery: 3.2, adds: [['obAshWraith', 2]] } },
      { id: 's_shade', kind: 'miniboss', len: 24, w: 24, goal: 's_kill', mini: 'shade' },
      { id: 's_gate', kind: 'gate', len: 10, w: 12, goal: 's_ready' },
      { id: 's_throne', kind: 'arena', r: 25, goal: 's_boss', pillars: 0 },
      { id: 's_hoard', kind: 'reward', len: 12, w: 14, goal: null },
    ],
    bossOff: .3,
    hp: 2284871700, miniHp: 272008500, miniS: 50, // (the weak party's ceiling: 6 at 150 ~15:00, 6 at 200 ~5:13; DESIGN.md 7)
    refParty: 6, weakCapS: 900,
    reward: { exp: 723000, drachma: 10000, potion: 'potion_hp8', potions: 5, relics: 6, gearLv: 200, epic: .035, legendary: .005 },
    // the endgame's: more of everything and the Titans' metal, still not a shortcut (a run is 7-15 min)
    loot: {
      etc: [['relic', 1, 3, 6], ['cm_ichor', .6, 2, 5], ['cm_adamant', .3, 1, 3], ['golden_apple', .1, 1, 1], ['cm_phoenix', .03, 1, 1], ['cm_titan_ember', .02, 1, 1]],
      potions: [['potion_hp8', 1, 3, 5], ['potion_mp8', .8, 2, 4]],
      gear: { lvl: [160, 200], chance: .45, rarity: { common: .72, rare: .24, epic: .035, legendary: .005 } },
    },
    calib: { reposition: .10, transitionS: 0, breakEvery: 0, exposedMul: 1.5 },
    bossDef: 'ouranos',
    lines: {
      winch: L('לסובב את הטבעת', 'Turn the ring', 'Girar el anillo'),
      winchHeld: L('הטבעות: עוד {n} לא במקומן', 'Rings: {n} still out of line', 'Anillos: {n} aún desalineados'),
      winchBack: L('הכוכבים נדדו: טבעת זזה בחזרה.', 'The stars drift: a ring slips back.', 'Las estrellas se desvían: un anillo retrocede.'),
      sluiceOpen: L('האורררי מיושר! קרן אור פותחת את הדרך.', 'The orrery aligns! A beam of light opens the way.', '¡El planetario se alinea! Un rayo de luz abre el camino.'),
      sealOpen: L('שער השבר נפתח. אורנוס מתאסף מן הכוכבים.', 'The rift gate opens. Ouranos gathers itself from the stars.', 'La puerta de la grieta se abre. Urano se reúne de las estrellas.'),
      wipe: L('כל הקבוצה נפלה. אורנוס מתפזר וחוזר להתאסף. נסו שוב!', 'The whole party has fallen. Ouranos scatters and gathers again. Try again!', 'Todo el grupo ha caído. Urano se dispersa y vuelve a reunirse. ¡Otra vez!'),
      exposed: L('האור שלו מהבהב! הכו עכשיו!', 'Its light gutters! Strike now!', '¡Su luz parpadea! ¡Golpea ya!'),
      claim: L('לאסוף את אוצר הכוכבים', 'Gather the star hoard', 'Recoger el tesoro estelar'),
    },
  },
];
export const byId = (id) => DUNGEONS.find((d) => d.id === id) || null;

// ------------------------------------------------------------------ the bosses' fight scripts (boss.js plays them)
// A part: kind (what boss.js does), w (weight in its phase's pick), cd (s before it is picked again), wind (s of telegraph before
// it lands: never under MIN_WIND), r / len / width / half (the shape), mul (x the boss's blow), tele ('c' circle, 'o' cone,
// 'l' lane), single (a dangerous single-target blow), moves (it changes positions in the arena), extra.
// A phase: at (HP fraction it starts at), parts (its pick list), pace (x every recovery gap), say (the line on the phase banner).
export const MIN_WIND = .8; // s: the shortest warning any dangerous blow gets (spec 8: "no unavoidable attack without warning")
export const BOSSES = {
  rootmaw: {
    body: 'rootmaw', size: 1, lvFrom: 'min', // its level for the level gates: the range's floor (DESIGN.md: no level-gap penalty for a party in range)
    blow: 34,         // its blow at level 25 before pacing (boss.js: x underLevelMul like any monster); ~45% of a level-25 hero for the bite
    speed: 3.1, radius: 2.4, height: 6.2, aggro: 40,
    gapS: [1.8, 2.8], // s of recovery between two parts (x the phase's pace)
    parts: {
      maw: { kind: 'bite', w: 3, cd: 4, wind: 1.1, tele: 'o', r: 6.2, half: .55, mul: 1.45, single: true },
      upheaval: { kind: 'burrow', w: 2, cd: 14, wind: 1.6, tele: 'c', r: 4.2, mul: 1.1, moves: true, track: .55 },
      roots: { kind: 'roots', w: 2, cd: 11, wind: 1.4, tele: 'c', r: 2.3, n: [3, 5], linger: 6, dot: .12, mul: .7, root: 1.2 },
      thrash: { kind: 'ring', w: 1.5, cd: 9, wind: 1.0, tele: 'c', r: 7.2, mul: .9, when: 'crowd' }, // (three or more within 6 m)
      charge: { kind: 'charge', w: 3, cd: 14, wind: 1.3, tele: 'l', width: 4.2, mul: 1.3, moves: true, stuck: 5.5, exposed: 1.6 },
      roar: { kind: 'roar', w: 0, cd: 99, wind: 1.2, adds: [['sporeling', 2]] },
    },
    phases: [
      { at: 1, parts: ['maw', 'upheaval', 'roots', 'thrash'], pace: 1, say: L('לוע השורשים פורץ מן האדמה!', 'Rootmaw bursts from the earth!', '¡Fauce de Raíces surge de la tierra!') },
      { at: .55, parts: ['maw', 'upheaval', 'roots', 'thrash', 'charge'], pace: .85, say: L('השריון נסדק: הוא מסתער אל הקירות!', 'Its shell cracks: it charges the walls!', '¡Su caparazón se agrieta: embiste los muros!'), transition: 3.5 },
      { at: .22, parts: ['maw', 'upheaval', 'roots', 'thrash', 'charge'], pace: .7, enrage: true, say: L('לוע השורשים משתולל!', 'Rootmaw is enraged!', '¡Fauce de Raíces enfurece!'), transition: 2.5 },
    ],
    // soft enrage: from this many seconds of fight, its blows grow by rate a minute up to max (solo stays possible, only harder)
    soft: { from: 600, rate: .05, max: .5 },
  },
  overseer: {
    body: 'troglodyte', size: 1.75, lvFrom: 'min', blow: 22, speed: 3.4, radius: 1.3, height: 3.6, aggro: 24, gapS: [1.6, 2.4],
    parts: {
      slam: { kind: 'ring', w: 2, cd: 5, wind: 1.0, tele: 'c', r: 4.4, mul: 1.0 },
      sprout: { kind: 'roots', w: 2, cd: 8, wind: 1.3, tele: 'c', r: 2.0, n: [2, 3], linger: 3, dot: .08, mul: .7, root: .8 }, // (the boss's roots, smaller: the lesson)
      club: { kind: 'bite', w: 3, cd: 2.5, wind: .9, tele: 'o', r: 4, half: .6, mul: 1.1, single: true },
    },
    phases: [{ at: 1, parts: ['club', 'slam', 'sprout'], pace: 1, say: L('המשגיח של המכרה חוסם את הדרך!', 'The mine Overseer blocks the way!', '¡El Capataz de la mina bloquea el paso!') }],
  },
  // ---------------------------------------------------------------- dungeon 4: Keteios and its mini-boss (deepboss.js plays them)
  // New part kinds (deepboss.js): thrust (a long lane, no move), sweep (a 270 degree cone: one safe slice; it throws you out),
  // quake (a slam round itself, then a shockwave ring further out), gaze (its lantern: whoever faces it is slowed), flood (half
  // the arena drowns for a while: deep water hurts and slows), wave (a wall of water across the arena with one gap: it throws
  // you along), pull (an undertow drags everyone near towards its maw, then it crushes the middle).
  // weak: its breakable parts (deepboss.js): blows from that side of it (at: angle off its facing, half) wear the part down
  // (share of its HP); broken: a stagger (stun s), then vuln s of mul damage, armor: x more damage taken for good,
  // off: parts it cannot use for offS s, from: the phase it shows from
  keteios: {
    body: 'keteios', size: 1, lvFrom: 'min', blow: 36, speed: 0, radius: 4.6, height: 13, aggro: 60, gapS: [1.6, 2.6], turn: 1.6,
    parts: {
      thrust: { kind: 'thrust', w: 3, cd: 4.5, wind: 1.0, tele: 'l', len: 26, width: 3.4, mul: 1.4, single: true, aim: .5 },
      sweep: { kind: 'sweep', w: 2, cd: 10, wind: 1.4, tele: 'o', r: 15, half: 2.36, mul: 1.1, kb: 10 },
      grasp: { kind: 'roots', w: 2, cd: 12, wind: 1.3, tele: 'c', r: 2.6, n: [3, 6], linger: 5, dot: .1, mul: .8, root: 1.4 },
      quake: { kind: 'quake', w: 2, cd: 9, wind: 1.1, tele: 'c', r: 8, r2: 17, wind2: .9, mul: 1.0, mul2: .8, kb: 8 },
      lure: { kind: 'gaze', w: 1.6, cd: 22, wind: 1.6, tele: 'g', r: 40, mul: .35, slow: .6, slowS: 4 },
      flood: { kind: 'flood', w: 1.6, cd: 20, wind: 2.5, tele: 'f', dur: 11, dot: .18, slow: .35 },
      surge: { kind: 'wave', w: 2, cd: 12, wind: 1.5, tele: 'l', gap: 6, mul: 1.15, kb: 13 },
      undertow: { kind: 'pull', w: 1.5, cd: 17, wind: 1.2, tele: 'c', r: 7, pullR: 21, pull: 3.4, dur: 3.4, mul: 1.3 },
      roar: { kind: 'roar', w: 0, cd: 99, wind: 1.2, adds: [['obGytTriton', 2]] },
    },
    weak: {
      lure: { at: 0, half: .7, share: .035, stun: 4, vuln: 5, mul: 1.5, off: ['lure'], offS: 45, from: 0 },
      gillL: { at: -1.57, half: .85, share: .045, stun: 3, armor: .12, from: 0 },
      gillR: { at: 1.57, half: .85, share: .045, stun: 3, armor: .12, from: 0 },
    },
    phases: [
      { at: 1, parts: ['thrust', 'sweep', 'grasp', 'quake', 'lure'], pace: 1, say: L('קטאיוס עולה מבריכת המזבח!', 'Keteios rises from the altar pool!', '¡Ceteo surge del estanque del altar!') },
      { at: .6, parts: ['thrust', 'sweep', 'grasp', 'quake', 'lure', 'flood', 'surge', 'undertow'], pace: .9, transition: 4, cine: true,
        say: L('החותם נסדק: הים פורץ פנימה!', 'The seal cracks: the sea pours in!', '¡El sello se agrieta: el mar entra!') },
      { at: .25, parts: ['thrust', 'sweep', 'grasp', 'quake', 'lure', 'flood', 'surge', 'undertow'], pace: .72, enrage: true, chain: .45, transition: 3, cine: true,
        say: L('התהום עונה: קטאיוס משתולל!', 'The abyss answers: Keteios is enraged!', '¡El abismo responde: Ceteo enfurece!') },
    ],
    soft: { from: 600, rate: .05, max: .5 },
  },
  strategos: {
    body: 'obDrownedGuard', fallback: 'skeleton', size: 2.2, lvFrom: 'min', blow: 30, speed: 3.2, radius: 1.4, height: 4.6, aggro: 26, gapS: [1.4, 2.2],
    parts: {
      spear: { kind: 'thrust', w: 3, cd: 3, wind: .9, tele: 'l', len: 13, width: 2.4, mul: 1.2, single: true, aim: .5 },
      shield: { kind: 'sweep', w: 2, cd: 7, wind: 1.1, tele: 'o', r: 6.5, half: 2.0, mul: 1.0, kb: 7 }, // (the warden's sweep, smaller: the lesson)
      stamp: { kind: 'quake', w: 2, cd: 8, wind: 1.0, tele: 'c', r: 4.5, r2: 9.5, wind2: .85, mul: .9, mul2: .7, kb: 6 },
    },
    phases: [{ at: 1, parts: ['spear', 'shield', 'stamp'], pace: 1, say: L('הסטרטגוס הטבוע חוסם את המקדש!', 'The Drowned Strategos bars the temple!', '¡El Estratego Ahogado cierra el templo!') }],
  },
  // ---------------------------------------------------------------- dungeon 5: Ouranos Unmade and Asteria's Shade
  // New part kinds: hand (a hand leaves the body and slams a circle; both: two at once; it rests there rest s), meteor (waves of
  // small circles), beam (a lane from its core that turns through `sweep` radians in dur s: the red fan shows the whole sweep),
  // well (a point that drags everyone near into it, then implodes), shatter (plates of the floor crack, then fall for down s).
  // weak (revealed by progress, from: the phase): heart (in front, open only after a beam), its hands (near: while one rests on
  // the floor), crown (from every side, in the last phase)
  ouranos: {
    body: 'ouranos', size: 1, lvFrom: 'min', blow: 38, speed: 1.2, radius: 4.2, height: 18, aggro: 70, gapS: [1.5, 2.4], turn: 1.2,
    parts: {
      hand: { kind: 'hand', w: 3, cd: 3.5, wind: 1.3, tele: 'c', r: 4.6, mul: 1.45, single: true, rest: 2.5 },
      twin: { kind: 'hand', w: 2.5, cd: 9, wind: 1.4, tele: 'c', r: 4.6, mul: 1.3, both: true, rest: 2.5 },
      meteors: { kind: 'meteor', w: 2, cd: 11, wind: 1.2, tele: 'c', r: 2.8, n: [5, 8], waves: 3, every: .7, mul: .9 },
      beam: { kind: 'beam', w: 2, cd: 13, wind: 1.5, tele: 'o', len: 28, width: 3.6, sweep: 2.1, dur: 3.2, tick: .4, mul: .5 },
      well: { kind: 'well', w: 1.6, cd: 15, wind: 1.2, tele: 'c', r: 5.5, pullR: 18, pull: 3.4, dur: 4, mul: 1.3 },
      shatter: { kind: 'shatter', w: 1.6, cd: 16, wind: 2.4, tele: 'c', n: [2, 3], mul: 1.1, down: 9 },
      roar: { kind: 'roar', w: 0, cd: 99, wind: 1.2, adds: [['obAshWraith', 2]] },
    },
    weak: {
      heart: { at: 0, half: .8, share: .04, stun: 3.5, vuln: 5, mul: 1.5, from: 1, open: 'beam' },
      handL: { near: 0, r: 6, share: .03, stun: 3, off: ['hand0'], offS: 25, from: 2, open: 'rest' },
      handR: { near: 1, r: 6, share: .03, stun: 3, off: ['hand1'], offS: 25, from: 2, open: 'rest' },
      crown: { all: true, share: .05, stun: 6, vuln: 6, mul: 1.5, from: 3 },
    },
    phases: [
      { at: 1, parts: ['hand', 'meteors', 'beam'], pace: 1, say: L('אורנוס מתאסף מן הכוכבים הנופלים!', 'Ouranos gathers itself from the falling stars!', '¡Urano se reúne de las estrellas que caen!') },
      { at: .66, parts: ['hand', 'meteors', 'beam', 'well'], pace: .92, transition: 4.5, cine: true,
        say: L('הכתר מסתובב: הזירה זזה, והלב נחשף אחרי כל קרן!', 'The crown turns: the arena shifts, and its heart shows after every beam!', '¡La corona gira: la arena se mueve y su corazón asoma tras cada rayo!') },
      { at: .33, parts: ['hand', 'twin', 'meteors', 'beam', 'well', 'shatter'], pace: .85, transition: 4.5, cine: true,
        say: L('מפורק: הידיים עוזבות, והרצפה נשברת!', 'Unmade: its hands break free, and the floor shatters!', '¡Deshecho: sus manos se liberan y el suelo se quiebra!') },
      { at: .1, parts: ['hand', 'twin', 'meteors', 'beam', 'well', 'shatter'], pace: .7, enrage: true, chain: .55, transition: 4, cine: true,
        say: L('האור האחרון: הכתר שלו פגיע — עכשיו או לעולם לא!', 'The last light: its crown is bare. Now or never!', '¡La última luz: su corona está expuesta. Ahora o nunca!') },
    ],
    soft: { from: 720, rate: .05, max: .5 },
  },
  shade: {
    body: 'obGiantShade', fallback: 'shade', size: 2.3, lvFrom: 'min', blow: 32, speed: 3, radius: 1.6, height: 5, aggro: 26, gapS: [1.4, 2.2],
    parts: {
      stars: { kind: 'meteor', w: 2, cd: 8, wind: 1.1, tele: 'c', r: 2.4, n: [3, 4], waves: 2, every: .7, mul: .8 }, // (the sovereign's meteors and beam, smaller: the lessons)
      ray: { kind: 'beam', w: 2, cd: 9, wind: 1.3, tele: 'o', len: 16, width: 2.6, sweep: 1.4, dur: 2.4, tick: .4, mul: .45 },
      pit: { kind: 'well', w: 1.5, cd: 11, wind: 1.1, tele: 'c', r: 4, pullR: 12, pull: 2.8, dur: 3, mul: 1.1 },
      claw: { kind: 'thrust', w: 3, cd: 3, wind: .9, tele: 'l', len: 9, width: 2.6, mul: 1.15, single: true, aim: .5 },
    },
    phases: [{ at: 1, parts: ['claw', 'stars', 'ray', 'pit'], pace: 1, say: L('הצל של אסטריה יורד מן השבר!', 'Asteria\'s Shade descends from the rift!', '¡La Sombra de Asteria desciende de la grieta!') }],
  },
};

// the lines of the route's objectives (ui.js shows the current one)
export const OBJ = {
  entry: L('היכנסו פנימה', 'Head inside', 'Entrad'),
  clear: L('הביסו את יושבי האולם', 'Defeat the hall\'s dwellers', 'Derrotad a los moradores de la sala'),
  winches: L('סובבו את שני המנופים יחד (או אחד אחרי השני, מהר)', 'Turn both winches together (or one after the other, fast)', 'Girad ambos tornos a la vez (o uno tras otro, rápido)'),
  kill: L('הביסו את המשגיח', 'Defeat the Overseer', 'Derrotad al Capataz'),
  ready: L('התכוננו ליד שער השורשים', 'Prepare at the Root Seal', 'Preparaos ante el Sello de Raíces'),
  boss: L('הביסו את לוע השורשים', 'Defeat Rootmaw', 'Derrotad a Fauce de Raíces'),
  // dungeons 4 and 5 (their route's goal keys)
  h_clear: L('הביסו את הטבועים ברחובות', 'Defeat the drowned in the streets', 'Derrotad a los ahogados de las calles'),
  h_valves: L('פתחו את שלושת הברזים לפני שהגאות חוזרת (בכל סדר)', 'Open all three valves before the tide returns (any order)', 'Abrid las tres válvulas antes de que vuelva la marea (cualquier orden)'),
  h_kill: L('הביסו את הסטרטגוס הטבוע', 'Defeat the Drowned Strategos', 'Derrotad al Estratego Ahogado'),
  h_ready: L('התכוננו ליד חותם המקדש', 'Prepare at the temple seal', 'Preparaos ante el sello del templo'),
  h_boss: L('הביסו את קטאיוס, שומר התהום', 'Defeat Keteios, the Abyssal Warden', 'Derrotad a Ceteo, Guardián del Abismo'),
  s_clear: L('נקו את האיים המרחפים', 'Clear the floating isles', 'Despejad las islas flotantes'),
  s_orrery: L('יישרו את שלוש הטבעות של האורררי', 'Align the orrery\'s three rings', 'Alinead los tres anillos del planetario'),
  s_kill: L('הביסו את הצל של אסטריה', 'Defeat Asteria\'s Shade', 'Derrotad a la Sombra de Asteria'),
  s_ready: L('התכוננו ליד שער השבר', 'Prepare at the rift gate', 'Preparaos ante la puerta de la grieta'),
  s_boss: L('הביסו את אורנוס המפורק', 'Defeat Ouranos Unmade', 'Derrotad a Urano Deshecho'),
  reward: L('קחו את השלל וצאו', 'Claim your reward and leave', 'Reclamad la recompensa y salid'),
};
