// BETA ONLINE: PARTY DUNGEONS, the table (Roy 05.11, party-dungeons-brief.md: "five instanced dungeons, each with an NPC
// outside, a real route and a big unique boss"; Roy 05.11: six at most inside, HP so that six at the top of the range kill
// it in ~420 s, six at the middle in ~12-15 min).
// Plain data, no imports (node reads it: tools/dungeon_calib.mjs, tests/dungeons_*.mjs, the SQL test compares it with
// private.dungeon_config). Everything a dungeon is lives in its line:
//   id, n (1..5), lv {min, max} (the spec's ranges, kept as written), near (the online place its lobby stands by: levels.js),
//   name / boss / npc / title (he, en, es), theme, route (the rooms in order: what framework.js / realm.js build),
//   bossDef (fight parts, phases, telegraph timings: boss.js plays it), reward (what the server rolls, SQL mirrors it),
//   calib (how this boss's own pattern costs damage uptime: tools/dungeon_calib.mjs reads it), hp (the boss's hit points:
//   the calibration's answer, tools/dungeon_calib.mjs; the SQL keeps the same number), built (false: a work package of
//   Documentation/dungeons/IMPLEMENTATION_PLAN.md, not playable yet: its NPC tells so).
// Dungeons 1-3 are built (1: Rootbound Delve; 2: Kabeiroi Furnace, kabeiroi.js; 3: Vault of the Anemoi, anemoi.js); 4-5 carry
// their concept so the lobby can show them and the plan can cite them. loot: what every clearer gets (DESIGN.md, Loot).
const L = (he, en, es) => ({ he, en, es: es ?? en });

// The calibration (tools/dungeon_calib.mjs, run 2026-11-05 on master fbd0d53 + this branch; see DESIGN.md "Calibration"):
//   Boss HP = 6 x reference sustained DPS at the top of the range x 420 s (the four jobs' mean, the 05.11 skill rules,
//   the boss's own uptime). Re-run it after skills-v2 lands and paste the new hp here and in the SQL (one number each).
export const TARGET_S = 420, REF_PARTY = 6;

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
    hp: 801500,       // tools/dungeon_calib.mjs 2026-11-05 (cap 6): 6 x 318.0 sustained DPS at level 30 x 420 s (DESIGN.md, Calibration)
    miniHp: 85900, miniS: 45, // the Overseer: ~45 s for six at 30 (the same tool)
    reward: { exp: 5200, drachma: 900, potion: 'potion_hp3', potions: 3, relics: 2, gearLv: 30, epic: .30, legendary: .04 },
    // Roy 05.11: every clearer gets something (DESIGN.md "Loot"): the mine's own spoils, potions of the band, and a gear roll
    // (mostly a Normal piece of levels 24-30, any class; Epic rare, no Legendary at this level)
    loot: {
      etc: [['m_stone', .6, 2, 4], ['m_iron', .5, 1, 3], ['m_spore', .4, 1, 3], ['m_crystal', .1, 1, 1], ['relic', .5, 1, 2]],
      potions: [['potion_hp3', .85, 2, 4], ['potion_mp3', .6, 2, 3]],
      gear: { lvl: [24, 30], chance: .55, rarity: { common: .83, rare: .15, epic: .02, legendary: 0 } },
    },
    // tools/dungeon_calib.mjs: what this fight costs a player in damage time (melee / ranged), beyond the pattern it plays
    calib: { reposition: .07, transitionS: 3.5, breakEvery: 0, exposedMul: 1.6 },
    bossDef: 'rootmaw',
  },
  {
    // WP2 (IMPLEMENTATION_PLAN.md): built in round dungeon23. A lava foundry: bronze automata, fire jets, a mechanical colossus.
    id: 'kabeiroi', n: 2, lv: { min: 40, max: 60 }, near: 'pylos', built: true, npcRig: 'weaponsmith',
    name: L('כבשן הקבירים', 'The Kabeiroi Furnace', 'El Horno de los Cabiros'),
    blurb: L('בית היציקה של עוזרי הפייסטוס, בתוך מערת לבה. המכונות יצאו משליטה, והסדן הגדול קם על רגליו.',
      'The foundry of Hephaestus\' helpers, inside a lava cave. Its engines have run wild, and the great anvil has stood up.',
      'La fundición de los ayudantes de Hefesto, en una cueva de lava. Sus máquinas se desbocaron y el gran yunque se ha puesto en pie.'),
    boss: L('אקמון, ענק הכבשן', 'Akmon, the Furnace Colossus', 'Acmón, el Coloso del Horno'),
    title: L('הסדן שקם לחיים', 'The anvil that woke', 'El yunque que despertó'),
    npc: L('קדמילוס, המהנדס שנשאר', 'Kadmilos, the last engineer', 'Cadmilo, el último ingeniero'),
    difficulty: 2, recParty: '4-6',
    warn: [
      L('הפטיש שלו נופל לאט וחזק: כשהזרועות עולות, לצאת מהמשולש האדום.', 'His hammer falls slow and hard: when the arms go up, step out of the red wedge.', 'Su martillo cae lento y fuerte: cuando alza los brazos, sal de la cuña roja.'),
      L('גלי הלם יוצאים מהסדן אחד אחרי השני: להתגלגל דרכם או לעמוד רחוק.', 'Shockwaves roll out of the anvil one after another: roll through them or stand far.', 'Las ondas salen del yunque una tras otra: rueda a través o aléjate.'),
      L('השרשרת גוררת את הרחוק ביותר אל הפטיש. גלגול משתחרר ממנה.', 'The chain drags the farthest player to the hammer. A roll slips free.', 'La cadena arrastra al más lejano hacia el martillo. Una voltereta te libera.'),
      L('אחרי שהוא שופך מתכת, התנור שבחזה נפתח: זה הרגע להכות.', 'After he pours metal, the furnace in his chest opens: that is the moment to strike.', 'Tras verter metal, el horno de su pecho se abre: es el momento de golpear.'),
      L('בחדר המפוחים: שני מנופים יחד, או אחד ואז השני מהר, בין סילוני אש.', 'In the bellows hall: two levers together, or one then the other quickly, between jets of fire.', 'En la sala de fuelles: dos palancas a la vez, o una y luego la otra rápido, entre chorros de fuego.'),
    ],
    theme: { kind: 'forge', rock: '#3a2620', floor: '#2a1c16', root: '#5a3a24', rootGlow: '#ff7a2a', light: '#ff9a4a', fog: '#140604', crystal: '#ffb060', lava: '#ff5a10', bronze: '#b07a3a', iron: '#3a3438', sign: '#ff7a2a' },
    route: [
      { id: 'kb_mouth', kind: 'entry', len: 14, w: 10, goal: null },
      { id: 'kb_foundry', kind: 'combat', len: 28, w: 18, goal: 'clear', waves: [
        { foes: [['kourai', 3], ['salamander', 3]] },
        { foes: [['tripod', 2], ['emberHound', 3]] },
        { foes: [['telchine', 1, { elite: true }], ['kourai', 2], ['salamander', 2]] }, // (the foundry's elite: a Telchine smith)
      ] },
      { id: 'kb_bellows', kind: 'mechanic', len: 24, w: 20, goal: 'levers', mech: { kind: 'levers', n: 2, partyWindow: 6, soloWindow: 0, hazard: 'jet', hazardEvery: 3.4, adds: [['salamander', 3]] } },
      { id: 'kb_warden', kind: 'miniboss', len: 24, w: 22, goal: 'kill', mini: 'forgewarden' },
      { id: 'kb_crucible', kind: 'gate', len: 10, w: 10, goal: 'ready' },
      { id: 'kb_anvil', kind: 'arena', r: 22, goal: 'boss', pillars: 0, channels: 4 },
      { id: 'kb_hoard', kind: 'reward', len: 12, w: 12, goal: null },
    ],
    hp: 13885500,     // tools/dungeon_calib.mjs 2026-11-05 (cap 6): 6 x 5510.1 sustained DPS at level 60 x 420 s (DESIGN.md 7)
    miniHp: 1487700, miniS: 45, // the Forge Warden: ~45 s for six at 60 (the same tool)
    reward: { exp: 28200, drachma: 1450, potion: 'potion_hp4', potions: 3, relics: 3, gearLv: 60, epic: .30, legendary: .04 },
    // the forge's spoils (embers, bronze, obsidian, sulphur), potions of 45-69, gear 52-60 (a little better: Epic now and then)
    loot: {
      etc: [['m_bronze', .6, 2, 4], ['m_ember', .5, 1, 3], ['m_obsidian', .4, 1, 2], ['m_sulfur', .45, 2, 4], ['relic', .55, 1, 3]],
      potions: [['potion_hp4', .85, 2, 4], ['potion_mp4', .65, 2, 3]],
      gear: { lvl: [52, 60], chance: .6, rarity: { common: .80, rare: .155, epic: .04, legendary: .005 } },
    },
    calib: { reposition: .08, transitionS: 3.5, breakEvery: 0, exposedMul: 1.6 },
    bossDef: 'akmon',
    // this dungeon's own lines where dungeon 1's would name the mine (instance.js dx())
    obj: {
      kill: L('הביסו את שומר הכבשן', 'Defeat the Forge Warden', 'Derrotad al Guardián de la Forja'),
      ready: L('התכוננו ליד שער הכור', 'Prepare at the Crucible Gate', 'Preparaos ante la Puerta del Crisol'),
      boss: L('הביסו את אקמון', 'Defeat Akmon', 'Derrotad a Acmón'),
    },
    dx: {
      sealOpen: L('שער הכור נפתח. אקמון מתעורר על הסדן.', 'The Crucible Gate opens. Akmon wakes on the anvil.', 'La Puerta del Crisol se abre. Acmón despierta sobre el yunque.'),
      wipe: L('כל הקבוצה נפלה. אקמון מתקרר בחזרה על הסדן. נסו שוב!', 'The whole party has fallen. Akmon cools back onto his anvil. Try again!', 'Todo el grupo ha caído. Acmón se enfría sobre su yunque. ¡Otra vez!'),
      rise: L('קמת ליד שער הכור. אפשר לחזור לקרב.', 'You rise by the Crucible Gate. You may rejoin the fight.', 'Te levantas junto a la Puerta del Crisol. Puedes volver a la lucha.'),
      claim: L('לפתוח את אוצר הנפחים', 'Open the smiths\' hoard', 'Abrir el tesoro de los herreros'),
      exposed: L('התנור שבחזה פתוח! הכו עכשיו!', 'The furnace in his chest is open! Strike now!', '¡El horno de su pecho está abierto! ¡Golpea ya!'),
    },
  },
  {
    // WP3 (IMPLEMENTATION_PLAN.md): built in round dungeon23. A storm temple open to the sky: winds, ordered pylons, a harpy-queen.
    id: 'anemoi', n: 3, lv: { min: 80, max: 100 }, near: 'rhodos', built: true, npcRig: 'templePriest',
    name: L('כספת הרוחות', 'The Vault of the Anemoi', 'La Bóveda de los Anemoi'),
    blurb: L('מקדש סערה עתיק, פתוח לשמיים: גבישי ברק, גשרים תלויים ורוחות שדוחפות את מי שעומד עליהם. מלכת ההרפיות של איאולוס שוכנת בראשו.',
      'An ancient storm temple open to the sky: lightning crystals, hanging bridges and winds that shove whoever stands on them. Aeolus\' harpy-queen nests at its top.',
      'Un antiguo templo de la tormenta abierto al cielo: cristales de rayo, puentes colgantes y vientos que empujan. La reina arpía de Eolo anida en su cima.'),
    boss: L('תיאלה, כבולת הסערה', 'Thyella, the Stormbound', 'Tiela, la Atada a la Tormenta'),
    title: L('מלכת ההרפיות של איאולוס', 'Harpy-queen of Aeolus', 'Reina arpía de Eolo'),
    npc: L('כוהן איאולוס', 'The priest of Aeolus', 'El sacerdote de Eolo'),
    difficulty: 3, recParty: '4-6',
    warn: [
      L('היא צוללת מהשמיים אל עיגול אדום: לצאת ממנו לפני שהיא נוחתת.', 'She dives from the sky onto a red circle: be out of it before she lands.', 'Se lanza desde el cielo sobre un círculo rojo: sal antes de que aterrice.'),
      L('משב רוח דוחף את כל מי שבנתיב. בשלב השני שפת הרציף נופלת: לא לעמוד בקצה.', 'A gale shoves everyone in its lane. In the second half the platform\'s rim falls away: do not stand at the edge.', 'Una ráfaga empuja a todos en su franja. Más tarde el borde de la plataforma cae: no te quedes al borde.'),
      L('ברק שרשרת מסמן שניים: להתרחק זה מזה יותר מ-6 מטרים.', 'Chain lightning marks two of you: spread more than 6 metres apart.', 'El rayo en cadena marca a dos: separaos más de 6 metros.'),
      L('כשהיא עולה לאוויר, להאריק את ארבעת מוטות הברק (לעמוד על כל אחד) כדי להפיל אותה.', 'When she rises into the air, ground the four lightning rods (stand on each) to bring her down.', 'Cuando se eleve, pon a tierra las cuatro varas de rayo (párate en cada una) para derribarla.'),
      L('על הגשר: ארבעה גבישים לפי הסדר. לבד, הסדר נשאר מואר והמטען דועך לאט.', 'On the bridge: four crystals in order. Alone, the order stays lit and the charge fades slowly.', 'En el puente: cuatro cristales en orden. Solo, el orden queda iluminado y la carga se desvanece despacio.'),
    ],
    theme: { kind: 'storm', rock: '#8a8ea0', floor: '#a8acb8', root: '#6a6e80', rootGlow: '#8ad0ff', light: '#c8dcff', fog: '#9aaccc', crystal: '#a8e0ff', marble: '#d8dce4', bolt: '#e8f4ff', sign: '#8ad0ff' },
    route: [
      { id: 'an_propylon', kind: 'entry', len: 14, w: 10, goal: null },
      { id: 'an_colonnade', kind: 'combat', len: 30, w: 16, goal: 'clear', waves: [
        { foes: [['harpy', 3], ['stymphalian', 3]] },
        { foes: [['boread', 2], ['keres', 3]] },
        { foes: [['aethon', 1, { elite: true }], ['harpy', 2], ['strix', 2]] }, // (the colonnade's elite: an Aethon eagle)
      ] },
      { id: 'an_bridge', kind: 'mechanic', len: 30, w: 14, goal: 'pylons', mech: { kind: 'pylons', n: 4, partyHold: 9, soloHold: 0, hazard: 'gust', hazardEvery: 3.8, adds: [['stymphalian', 3]] } },
      { id: 'an_herald', kind: 'miniboss', len: 24, w: 22, goal: 'kill', mini: 'galeherald' },
      { id: 'an_eye', kind: 'gate', len: 10, w: 10, goal: 'ready' },
      { id: 'an_tholos', kind: 'arena', r: 23, goal: 'boss', pillars: 0, rods: 4, rimR: 16 },
      { id: 'an_aerie', kind: 'reward', len: 12, w: 12, goal: null },
    ],
    hp: 269531600,    // tools/dungeon_calib.mjs 2026-11-05 (cap 6): 6 x 106957.0 sustained DPS at level 100 x 420 s (DESIGN.md 7)
    miniHp: 28878400, miniS: 45, // the Gale Herald: ~45 s for six at 100 (the same tool)
    reward: { exp: 189500, drachma: 2550, potion: 'potion_hp5', potions: 3, relics: 4, gearLv: 100, epic: .32, legendary: .05 },
    // the vault's spoils (plumes, ghost dew, crystal; a soul spark or a glowing eye rarely), potions of 70-99 (a 100+ one now
    // and then), gear 90-100 (Epic rare, Legendary very rare: under 120, DESIGN.md "Loot")
    loot: {
      etc: [['m_feather', .6, 2, 5], ['m_ecto', .45, 1, 3], ['m_crystal', .3, 1, 2], ['m_soul', .06, 1, 1], ['m_eye', .05, 1, 1], ['relic', .6, 2, 3]],
      potions: [['potion_hp5', .85, 2, 4], ['potion_mp5', .65, 2, 3], ['potion_hp6', .15, 1, 2]],
      gear: { lvl: [90, 100], chance: .65, rarity: { common: .78, rare: .16, epic: .05, legendary: .01 } },
    },
    calib: { reposition: .1, transitionS: 3.5, breakEvery: 0, exposedMul: 1.5 },
    bossDef: 'thyella',
    obj: {
      kill: L('הביסו את מבשר הסערה', 'Defeat the Gale Herald', 'Derrotad al Heraldo del Vendaval'),
      ready: L('התכוננו ליד שער העין', 'Prepare at the Eye Gate', 'Preparaos ante la Puerta del Ojo'),
      boss: L('הביסו את תיאלה', 'Defeat Thyella', 'Derrotad a Tiela'),
    },
    dx: {
      sealOpen: L('שער העין נפתח. תיאלה יורדת מן העננים.', 'The Eye Gate opens. Thyella descends from the clouds.', 'La Puerta del Ojo se abre. Tiela desciende de las nubes.'),
      wipe: L('כל הקבוצה נפלה. תיאלה חוזרת אל העננים. נסו שוב!', 'The whole party has fallen. Thyella returns to the clouds. Try again!', 'Todo el grupo ha caído. Tiela vuelve a las nubes. ¡Otra vez!'),
      rise: L('קמת ליד שער העין. אפשר לחזור לקרב.', 'You rise by the Eye Gate. You may rejoin the fight.', 'Te levantas junto a la Puerta del Ojo. Puedes volver a la lucha.'),
      claim: L('לפתוח את קן הסערה', 'Open the storm-nest', 'Abrir el nido de la tormenta'),
      exposed: L('היא נפלה לקרקע! הכו עכשיו!', 'She has crashed down! Strike now!', '¡Ha caído a tierra! ¡Golpea ya!'),
    },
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
    body: 'troglodyte', size: 1.75, lvFrom: 'min', blow: 22, speed: 3.4, radius: 1.3, height: 3.6, aggro: 24, gapS: [1.6, 2.4],
    parts: {
      slam: { kind: 'ring', w: 2, cd: 5, wind: 1.0, tele: 'c', r: 4.4, mul: 1.0 },
      sprout: { kind: 'roots', w: 2, cd: 8, wind: 1.3, tele: 'c', r: 2.0, n: [2, 3], linger: 3, dot: .08, mul: .7, root: .8 }, // (the boss's roots, smaller: the lesson)
      club: { kind: 'bite', w: 3, cd: 2.5, wind: .9, tele: 'o', r: 4, half: .6, mul: 1.1, single: true },
    },
    phases: [{ at: 1, parts: ['club', 'slam', 'sprout'], pace: 1, say: L('המשגיח של המכרה חוסם את הדרך!', 'The mine Overseer blocks the way!', '¡El Capataz de la mina bloquea el paso!') }],
  },
  // ---------------- dungeon 2: Akmon, the Furnace Colossus (akmon.js: body and fight; the new kinds:
  //   shockwave  rings that roll out from it one after another (every page runs them against its own hero: instance.js waves)
  //   pour       molten lanes towards the players that stay hot a while (lane patches), then its chest furnace opens (expose)
  //   pull       a chain down a lane to the farthest player, who is dragged in unless she rolls
  //   vent       a cone of fire out of its back (only when someone stands behind it)
  //   slag       burning slag rained round the players (circles, a short burn left)
  // lost: [melee, ranged] seconds of damage time a part costs a player (tools/dungeon_calib.mjs reads it for the new kinds)
  akmon: {
    body: 'akmon', size: 1, lvFrom: 'min', blow: 36, speed: 2.6, radius: 3.4, height: 9.6, aggro: 44,
    gapS: [1.9, 2.9],
    parts: {
      hammer: { kind: 'bite', w: 3, cd: 4.5, wind: 1.2, tele: 'o', r: 7.2, half: .5, mul: 1.6, single: true },
      shockwave: { kind: 'shockwave', w: 2, cd: 13, wind: 1.0, tele: 'c', r: 17, n: 3, gap: .75, band: 2.2, speed: 10, mul: .8, lost: [1.4, .7] },
      chain: { kind: 'pull', w: 2, cd: 10, wind: 1.1, tele: 'l', width: 2.6, mul: .8, to: 3.2, root: .8, lost: [0, 1.2] },
      vent: { kind: 'vent', w: 1.5, cd: 7, wind: 1.0, tele: 'o', r: 9.5, half: .7, mul: 1.1, when: 'behind', lost: [.8, 0] },
      pour: { kind: 'pour', w: 2, cd: 12, wind: 1.4, tele: 'l', n: 3, width: 3, len: 20, linger: 6, dot: .15, mul: .9, expose: 3.5, exposeFrom: 1, lost: [1.0, 1.0] },
      slag: { kind: 'roots', root: .4, w: 1.5, cd: 11, wind: 1.3, tele: 'c', r: 2.6, n: [4, 6], linger: 3, dot: .1, mul: .7, lost: [.9, .9] },
      roar: { kind: 'roar', w: 0, cd: 99, wind: 1.2, adds: [['salamander', 2]] },
    },
    exposedMul: 1.6, // (its chest furnace open after a pour: damage taken x this)
    phases: [
      { at: 1, parts: ['hammer', 'shockwave', 'chain', 'vent'], pace: 1, say: L('אקמון קם מן הסדן!', 'Akmon rises from the anvil!', '¡Acmón se alza del yunque!') },
      { at: .7, parts: ['hammer', 'shockwave', 'chain', 'vent', 'pour'], pace: .9, transition: 3.5, say: L('התנור נפתח: אחרי כל יציקה הליבה חשופה!', 'The furnace opens: after every pour its core is bare!', '¡El horno se abre: tras cada colada su núcleo queda al descubierto!') },
      { at: .4, parts: ['hammer', 'shockwave', 'chain', 'vent', 'pour', 'slag'], pace: .82, transition: 3, say: L('השרשראות משתחררות: גשם של סיגים!', 'The chains break loose: a rain of slag!', '¡Las cadenas se sueltan: lluvia de escoria!') },
      { at: .18, parts: ['hammer', 'shockwave', 'chain', 'vent', 'pour', 'slag'], pace: .7, enrage: true, overheat: true, transition: 3, say: L('התחממות־יתר! תעלות הלבה מתמלאות!', 'Overheat! The lava channels are filling!', '¡Sobrecalentamiento! ¡Los canales de lava se llenan!') },
    ],
    soft: { from: 600, rate: .05, max: .5 },
  },
  // its mini-boss: the Forge Warden, a bronze bull of Hephaestus (the khalkotauros' own body, much bigger): the lesson for the
  // hammer (gore), the shockwave (one ring) and the vent (its breath)
  forgewarden: {
    body: 'khalkotauros', size: 1.9, lvFrom: 'min', blow: 24, speed: 3.6, radius: 1.8, height: 4.4, aggro: 26, gapS: [1.6, 2.4],
    parts: {
      gore: { kind: 'bite', w: 3, cd: 2.8, wind: .95, tele: 'o', r: 4.6, half: .55, mul: 1.15, single: true },
      stomp: { kind: 'shockwave', w: 2, cd: 8, wind: 1.0, tele: 'c', r: 10, n: 1, gap: .7, band: 2, speed: 9, mul: .9 },
      breath: { kind: 'vent', w: 2, cd: 7, wind: 1.1, tele: 'o', r: 8, half: .45, mul: 1.0, front: true },
    },
    phases: [{ at: 1, parts: ['gore', 'stomp', 'breath'], pace: 1, say: L('שומר הכבשן חוסם את הדרך!', 'The Forge Warden blocks the way!', '¡El Guardián de la Forja bloquea el paso!') }],
  },
  // ---------------- dungeon 3: Thyella, the Stormbound (thyella.js: body and fight; the new kinds:
  //   dive      a circle under a player; she rises, follows it for half the wind-up, and lands there (she moves)
  //   push      a gale down a wide lane: everyone in it is shoved along it (each page moves its own hero)
  //   cyclone   a moving circle that crosses the arena, hurting and shoving what it passes (every page runs it)
  //   spread    chain lightning: two players marked (a circle follows each); standing within 6 m of each other doubles it.
  //             Alone: one strike.
  //   storm     a circle on every lightning rod and in the middle, safe ground between (in the last phase: one rod after another)
  //   ascend    she rises out of reach (x .3 damage taken) and the four rods charge: standing on a rod for a second grounds it;
  //             all four grounded and she crashes down, stunned and bare (x exposedMul). Never stuck: she comes down by herself
  //             after `aloft` seconds. Alone, the grounded rods stay grounded.
  thyella: {
    body: 'thyella', size: 1, lvFrom: 'min', blow: 38, speed: 4.4, radius: 3.0, height: 8.4, aggro: 48,
    gapS: [1.7, 2.6],
    parts: {
      rake: { kind: 'bite', w: 3, cd: 4, wind: 1.0, tele: 'o', r: 6.6, half: .6, mul: 1.5, single: true },
      dive: { kind: 'dive', w: 2, cd: 11, wind: 1.2, tele: 'c', r: 4.6, mul: 1.25, moves: true, track: .5, lost: [1.6, .8] },
      gale: { kind: 'push', w: 2, cd: 10, wind: 1.1, tele: 'l', width: 7, mul: .6, kb: 8, lost: [1.0, .6] },
      cyclone: { kind: 'cyclone', w: 1.5, cd: 16, wind: 1.0, tele: 'l', r: 3.2, speed: 7, dur: 6, dot: .25, mul: .5, kb: 3, lost: [1.2, 1.0] },
      chain: { kind: 'spread', w: 2, cd: 14, wind: 1.6, tele: 'c', r: 3, n: 2, mul: 1.1, lost: [.8, .8] },
      storm: { kind: 'storm', w: 1.5, cd: 15, wind: 1.6, tele: 'c', r: 4.6, mul: 1.2, lost: [1.0, 1.0] },
      ascend: { kind: 'ascend', w: 4, cd: 45, wind: 1.2, aloft: 22, rods: 4, stand: 1, stun: 5, aloftMul: .3, lost: [11, 5], expose: 5 },
      roar: { kind: 'roar', w: 0, cd: 99, wind: 1.2, adds: [['stymphalian', 2]] },
    },
    aloftParts: ['storm', 'chain', 'gale'],
    exposedMul: 1.5,
    phases: [
      { at: 1, parts: ['rake', 'dive', 'gale', 'storm'], pace: 1, say: L('תיאלה יורדת מן הסערה!', 'Thyella descends from the storm!', '¡Tiela desciende de la tormenta!') },
      { at: .75, parts: ['rake', 'dive', 'gale', 'storm', 'cyclone'], pace: .92, transition: 3, say: L('הרוחות קמות: סופות טורפות את הרציף!', 'The winds rise: cyclones tear across the platform!', '¡Se alzan los vientos: ciclones cruzan la plataforma!') },
      { at: .5, parts: ['rake', 'dive', 'gale', 'storm', 'cyclone', 'chain'], pace: .86, transition: 4, rim: true, say: L('השמיים נשברים: שפת הרציף נופלת!', 'The sky breaks: the platform\'s rim falls away!', '¡El cielo se rompe: el borde de la plataforma cae!') },
      { at: .3, parts: ['rake', 'dive', 'gale', 'cyclone', 'chain', 'ascend'], pace: .8, transition: 3, say: L('היא עולה אל העין: להאריק את המוטות!', 'She rises into the eye: ground the rods!', '¡Se eleva hacia el ojo: poned a tierra las varas!') },
      { at: .12, parts: ['rake', 'dive', 'gale', 'cyclone', 'chain', 'storm', 'ascend'], pace: .68, enrage: true, transition: 3, say: L('עין הסערה! תיאלה משתוללת!', 'The eye of the storm! Thyella is enraged!', '¡El ojo de la tormenta! ¡Tiela enfurece!') },
    ],
    soft: { from: 600, rate: .05, max: .5 },
  },
  // its mini-boss: the Gale Herald, a Boread of the north wind (the boread's own body, much bigger): the lesson for the gale
  // (gust) and the dive (swoop)
  galeherald: {
    body: 'boread', size: 2.0, lvFrom: 'min', blow: 25, speed: 4.2, radius: 1.6, height: 4.4, aggro: 26, gapS: [1.5, 2.3],
    parts: {
      talon: { kind: 'bite', w: 3, cd: 2.6, wind: .9, tele: 'o', r: 4.4, half: .6, mul: 1.1, single: true },
      gust: { kind: 'push', w: 2, cd: 8, wind: 1.0, tele: 'l', width: 5, mul: .6, kb: 6 },
      swoop: { kind: 'dive', w: 2, cd: 9, wind: 1.1, tele: 'c', r: 3.6, mul: 1.0, moves: true, track: .5 },
    },
    phases: [{ at: 1, parts: ['talon', 'gust', 'swoop'], pace: 1, say: L('מבשר הסערה חוסם את הדרך!', 'The Gale Herald blocks the way!', '¡El Heraldo del Vendaval bloquea el paso!') }],
  },
};

// the lines of the route's objectives (ui.js shows the current one)
export const OBJ = {
  entry: L('היכנסו פנימה', 'Head inside', 'Entrad'),
  clear: L('הביסו את יושבי האולם', 'Defeat the hall\'s dwellers', 'Derrotad a los moradores de la sala'),
  winches: L('סובבו את שני המנופים יחד (או אחד אחרי השני, מהר)', 'Turn both winches together (or one after the other, fast)', 'Girad ambos tornos a la vez (o uno tras otro, rápido)'),
  levers: L('משכו את שתי הידיות יחד (או אחת אחרי השנייה, מהר)', 'Pull both levers together (or one after the other, fast)', 'Tirad de ambas palancas a la vez (o una tras otra, rápido)'),
  pylons: L('טענו את ארבעת הגבישים לפי הסדר, לפני שהמטען דועך', 'Charge the four crystals in order, before the charge fades', 'Cargad los cuatro cristales en orden, antes de que la carga se desvanezca'),
  kill: L('הביסו את המשגיח', 'Defeat the Overseer', 'Derrotad al Capataz'),
  ready: L('התכוננו ליד שער השורשים', 'Prepare at the Root Seal', 'Preparaos ante el Sello de Raíces'),
  boss: L('הביסו את לוע השורשים', 'Defeat Rootmaw', 'Derrotad a Fauce de Raíces'),
  reward: L('קחו את השלל וצאו', 'Claim your reward and leave', 'Reclamad la recompensa y salid'),
};
