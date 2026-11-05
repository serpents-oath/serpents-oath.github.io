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
// DUNGEON 1 is the only one built in this round; 2-5 carry their concept so the lobby can show them and the plan can cite them.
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
    id: 'helike', n: 4, lv: { min: 120, max: 150 }, near: 'kastoria', built: false,
    name: L('השרידים הטבועים של הליקה', 'The Drowned Reliquary of Helike', 'El Relicario Ahogado de Hélice'),
    blurb: L('העיר שפוסידון הטביע בלילה אחד. מקדשה שקוע, ושומר התהום עוד שומר על החותם.', 'The city Poseidon drowned in one night. Its temple lies sunken, and the abyss warden still keeps its seal.', 'La ciudad que Poseidón ahogó en una noche.'),
    boss: L('קטאיוס, שומר התהום', 'Keteios, the Abyssal Warden', 'Ceteo, Guardián del Abismo'),
    title: L('בן קטו, אם מפלצות הים', 'Son of Keto, mother of sea monsters', 'Hijo de Ceto, madre de los monstruos marinos'),
    npc: L('אריסטה, ארכאולוגית הים', 'Ariste, the sea archaeologist', 'Ariste, la arqueóloga del mar'),
    difficulty: 4, recParty: '5-6', warn: [], theme: { rock: '#2a3a44', floor: '#1a2a30', light: '#5ad0e0', fog: '#020a10' }, route: [], hp: null, reward: null, bossDef: null,
  },
  {
    id: 'starfall', n: 5, lv: { min: 150, max: 200 }, near: 'chios', built: false,
    name: L('תהום נפילת הכוכבים', 'The Starfall Abyss', 'El Abismo de la Caída Estelar'),
    blurb: L('מתחת לעולם, במקום שבו נפל אורנוס: סלעים מרחפים, שברי מציאות ואור עתיק.', 'Beneath the world, where Ouranos fell: floating rocks, shards of reality, ancient light.', 'Bajo el mundo, donde cayó Urano.'),
    boss: L('אורנוס המפורק, הריבון האסטרלי', 'Ouranos Unmade, the Astral Sovereign', 'Urano Deshecho, el Soberano Astral'),
    title: L('השמיים שנפלו', 'The sky that fell', 'El cielo que cayó'),
    npc: L('שומרת השבר של אסטריה', 'The Rift-keeper of Asteria', 'La Guardiana de la Grieta de Asteria'),
    difficulty: 5, recParty: '6', warn: [], theme: { rock: '#2a2040', floor: '#1a1430', light: '#d0a0ff', fog: '#06040e' }, route: [], hp: null, reward: null, bossDef: null,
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
    body: 'troglodyte', size: 1.75, lvFrom: 'mid', blow: 22, speed: 3.4, radius: 1.3, height: 3.6, aggro: 24, gapS: [1.6, 2.4],
    parts: {
      slam: { kind: 'ring', w: 2, cd: 5, wind: 1.0, tele: 'c', r: 4.4, mul: 1.0 },
      sprout: { kind: 'roots', w: 2, cd: 8, wind: 1.3, tele: 'c', r: 2.0, n: [2, 3], linger: 3, dot: .08, mul: .7, root: .8 }, // (the boss's roots, smaller: the lesson)
      club: { kind: 'bite', w: 3, cd: 2.5, wind: .9, tele: 'o', r: 4, half: .6, mul: 1.1, single: true },
    },
    phases: [{ at: 1, parts: ['club', 'slam', 'sprout'], pace: 1, say: L('המשגיח של המכרה חוסם את הדרך!', 'The mine Overseer blocks the way!', '¡El Capataz de la mina bloquea el paso!') }],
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
  reward: L('קחו את השלל וצאו', 'Claim your reward and leave', 'Reclamad la recompensa y salid'),
};
