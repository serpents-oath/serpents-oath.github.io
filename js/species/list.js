// Round 33 (Roy's monster-ecology spec, sections 1, 3, 6, 9, 10, 12): the new species. Each line is one species: its family
// (the environment it belongs to), its name in both languages, its body plan and the anatomy options that make it itself (kit.js),
// its combat role and size class (which give its base stats), and its ecology: humanoidness, intelligence tier, aggression
// profile, grouping, level offset, abilities (abilities.js / the engine's own T.feat moves), the leader's own move, its drops.
// Stats are level-1 bases in the ETYPES format (rpg.js scaleMonster lifts them with level), kept in line with horde.js's roles
// (swarm ~16 hp, light ~30, fighter ~45, brute ~75). Size and humanoidness change them through data (SIZE, HUMAN below), never
// through per-species exceptions.

// ------------------------------------------------------------------ size classes and roles
// sizeThreatFactor: how much more a body of this size takes and deals than a medium one of the same level and role
export const SIZE = {
  tiny: { k: .55, hp: .45, dmg: .65, r: .32, h: .75, exp: .6 },
  small: { k: .8, hp: .7, dmg: .82, r: .42, h: 1.05, exp: .8 },
  medium: { k: 1, hp: 1, dmg: 1, r: .55, h: 1.8, exp: 1 },
  large: { k: 1.35, hp: 1.65, dmg: 1.25, r: .85, h: 2.5, exp: 1.4 },
  huge: { k: 1.8, hp: 2.4, dmg: 1.5, r: 1.25, h: 3.4, exp: 1.9 },
};
export const INTEL = ['instinctive', 'animal-smart', 'cunning', 'tactical', 'intelligent'];
const R = (o) => Object.assign({ range: 1.8, windup: .5, lunge: 6, recover: .9, aggro: 13 }, o);
export const ROLE = {
  swarm: () => R({ hp: 14, dmg: 4, speed: 5.6, range: 1.3, windup: .3, lunge: 8, recover: .55, zig: 6 }),
  skirm: () => R({ hp: 26, dmg: 7, speed: 5, range: 1.6, windup: .4, lunge: 8, recover: .8, combo: .2, aggro: 14 }),
  pounce: () => R({ hp: 30, dmg: 8, speed: 5.4, range: 1.7, windup: .38, lunge: 9, recover: .8, aggro: 15, leap: { min: 3.5, max: 8, cd: 4.5, h: 1.3, r: 1.6 } }),
  charger: () => R({ hp: 44, dmg: 10, speed: 4.3, windup: .55, lunge: 12, recover: 1.1, aggro: 12, charge: true, leap: { min: 4, max: 12, cd: 5, h: .25, r: 1.8, dur: .6 } }),
  brute: () => R({ hp: 52, dmg: 12, speed: 3.7, range: 2, windup: .65, recover: 1.1, aggro: 12 }),
  tank: () => R({ hp: 70, dmg: 10, speed: 3.1, range: 1.9, windup: .7, lunge: 4, recover: 1.2, aggro: 11, guard: { arc: 1, k: .35 } }),
  ranged: () => R({ hp: 24, dmg: 7, speed: 3.9, range: 1.7, windup: .45, recover: .9, aggro: 16, ranged: { kind: 'arrow', min: 5, max: 14, cd: 3.4, windup: .75, mul: .8, kite: true } }),
  caster: () => R({ hp: 26, dmg: 8, speed: 3.6, windup: .5, aggro: 15, ranged: { kind: 'hex', min: 5, max: 13, cd: 4, windup: .9, mul: .85, kite: true } }),
  ambush: () => R({ hp: 32, dmg: 11, speed: 4.8, windup: .35, lunge: 10, aggro: 9, ambush: { r: 5 } }),
  turret: () => R({ hp: 36, dmg: 9, speed: .01, range: 2.4, windup: .5, lunge: 0, recover: 1, aggro: 9, turret: true }),
  flyer: () => R({ hp: 18, dmg: 6, speed: 5.2, range: 1.4, windup: .35, lunge: 8, recover: .7, aggro: 15, hover: 1.5, zig: 4 }),
  swimmer: () => R({ hp: 30, dmg: 8, speed: 4.4, range: 1.7, windup: .45, lunge: 9, aggro: 12, swims: true }),
};

// ------------------------------------------------------------------ the species
// S(id, family, [he, en], plan, model, role, size, meta)
// meta: hum (0..1 humanoidness), int (0..4 intelligence tier), ag (aggression profile), grp ('solo'|'pair'|'pack'|'herd'|'swarm'|'band'),
//   pk [min, max] group size, lv (level offset in its region), ab (abilities), lab (the leader's own move), st (stat overrides),
//   dr (species drops: [material, chance, min, max]), sig (its signature trophy's look: [shape, colour]), info [he, en], tags,
//   h (height), hy, swim (shallows), aquatic (water only), fly, w (spawn weight), night (night-only), biomes (extra biome ids)
export const SPECIES = [];
const S = (id, fam, n, plan, o, role, size, m = {}) => SPECIES.push({ id, fam, name: { he: n[0], en: n[1] }, plan, o, role, size, ...m });
const BL = '#c8323c', IC = '#efe6cc';

// ================================================================== FARM (fields, orchards, farmland)
S('wildGoat', 'farm', ['תיש פרא', 'Wild Billy'], 'beast', { s: .8, len: .9, w: .42, h: .55, c: '#c8b89a', d: '#8a7458', l: '#ece2cc', head: 'caprine', horns: 'spike', hornC: '#4a3a2a', hornS: 1.2, beard: true, beardC: '#5a4a3a', tail: 'stub', hoof: true, charge: true, lead: { horns: 1.6, scar: true, marks: '#a83a2a' } },
  'charger', 'small', { hum: 0, int: 1, ag: 'territorial', grp: 'herd', pk: [2, 4], lv: 0, lab: 'trample', dr: [['goat_horn', .4, 1, 1], ['raw_meat', .35, 1, 1]], sig: ['horn', '#4a3a2a'], tags: ['goat', 'hoofed'],
  info: ['תיש שהתפרא ושומר על המדרון שלו. רוקע ומסתער בראש מורכן.', 'A goat gone wild that guards its slope. It stamps, then charges head down.'] });
S('fieldMole', 'farm', ['חפרפרת ענק', 'Giant Mole'], 'beast', { s: .75, len: .9, w: .5, h: .28, c: '#3a3036', d: '#2a2228', l: '#5a4a50', head: 'rodent', headR: .19, tail: 'stub', claw: true, clawC: '#f0d8c0', legR: .1, gait: { walk: 14, run: 18, amp: .4, knee: .8 }, lead: { scar: true, marks: '#d8c090', armor: '#8a6a3a' } },
  'ambush', 'small', { hum: 0, int: 1, ag: 'defensive', grp: 'pair', pk: [1, 2], ab: ['burrow'], lab: 'quake', st: { ambush: null, aggro: 8 }, dr: [['m_hide', .35, 1, 1], ['m_claw', .25, 1, 2]], sig: ['claw', '#f0d8c0'], tags: ['burrower', 'rodent'],
  info: ['חופרת מתחת לשורות הירקות. יורדת לאדמה ועולה מתחתיך בטבעת עפר.', 'It tunnels under the vegetable rows. It goes under and comes up beneath you in a ring of earth.'] });
S('aristaeusWasp', 'farm', ['צרעת אריסטאוס', 'Hornet of Aristaeus'], 'bug', { s: .7, kind: 'wasp', c: '#d8a020', d: '#2a1a12', stripes: '#1a120c', wings: 2, wingC: '#e8f0ff', stinger: true, flyer: true, eye: '#2a1a12', glow: '#ffe04a', lead: { crest: '#c83a1a', marks: '#ffe04a' } },
  'flyer', 'tiny', { hum: 0, int: 1, ag: 'aggressive', grp: 'swarm', pk: [3, 5], fly: true, ab: [], lab: 'drop', st: { snare: [.25, 1, '#ffe04a'], hover: 1.2, zig: 8, mat: 'shell' }, dr: [['m_venom', .2, 1, 1], ['m_chitin', .2, 1, 1]], sig: ['sac', '#ffe04a'], tags: ['insect', 'flying', 'venomous'],
  info: ['צרעות הכוורת הפראית של אריסטאוס. עוקצות ומאטות.', "Hornets from Aristaeus' wild hives. Their sting slows you."] });
S('strawWatch', 'farm', ['שומר הקש', 'Straw Watchman'], 'folk', { s: 1, skin: '#d8b860', cloth: '#7a5a3a', cloth2: '#5a3a22', head: 'hood', body: 'rags', weapon: 'sickle', hunch: true, glow: '#ff8a2a', eye: '#ff8a2a', lead: { crest: '#c8a040', metal: '#7a6a5a', cape: '#5a2a2a' } },
  'ambush', 'medium', { hum: .8, int: 2, ag: 'ambush', grp: 'solo', pk: [1, 2], lab: 'spin', st: { ambush: { r: 4.5 } }, dr: [['m_fiber', .5, 1, 3], ['m_cloth', .3, 1, 1]], sig: ['bundle', '#d8b860'], tags: ['construct', 'cursed', 'humanoid'],
  info: ['דחליל שקוללה בו נשמה. עומד בלי תנועה בשדה, ואז קם עם המגל.', 'A scarecrow with a cursed soul in it. It stands still in the field, then rises with its sickle.'] });
S('templeGoose', 'farm', ['אווז המקדש', 'Temple Goose'], 'bird', { s: .9, c: '#f2eee4', l: '#ffffff', wc: '#e0dad0', beak: 'short', beakC: '#e88a2a', neck: .5, legs: 'short', legC: '#e88a2a', ground: true, tail: 'fan', eye: '#1a1418', glow: '#ffcf4a', lead: { crest: '#c83a2a', marks: '#3a3a3a' } },
  'skirm', 'small', { hum: 0, int: 1, ag: 'territorial', grp: 'herd', pk: [2, 4], lab: 'howl', st: { speed: 4.6 }, dr: [['m_feather', .5, 1, 2], ['raw_meat', .3, 1, 1]], sig: ['feather', '#f2eee4'], tags: ['bird', 'loud'],
  info: ['אווזי המקדש שמשמרים את החצר. צועקים, פורשים כנפיים ונושכים.', 'The geese that guard temple yards. They shout, spread their wings and bite.'] });
S('grainBeetle', 'farm', ['חיפושית התבואה', 'Grain Beetle'], 'bug', { s: .6, kind: 'beetle', c: '#7a4a22', d: '#4a2a12', l: '#a8763e', horn: false, mark: '#e8c060', eye: '#1a1418', glow: '#ffcf4a', lead: { crest: '#e8c060', marks: '#e8c060' } },
  'swarm', 'tiny', { hum: 0, int: 0, ag: 'opportunistic', grp: 'swarm', pk: [4, 6], lab: 'cloud', st: { mat: 'shell' }, dr: [['m_chitin', .25, 1, 1]], sig: ['plate', '#7a4a22'], tags: ['insect', 'pest'],
  info: ['זוללות אסמים. באות בעשרות, כל אחת חלשה, ביחד מסוכנות.', 'Granary eaters. They come by the dozen: each weak, together dangerous.'] });
S('muleKicker', 'farm', ['פרד בועט', 'Kicking Mule'], 'beast', { s: .95, len: 1.1, w: .5, h: .7, c: '#6a5a4a', d: '#4a3a2e', l: '#a89884', head: 'equine', tail: 'tuft', mane: '#3a2a20', hoof: true, rear: true, lead: { armor: '#7a5a3a', scar: true, mane: '#2a1a12' } },
  'brute', 'medium', { hum: 0, int: 1, ag: 'defensive', grp: 'pair', pk: [1, 2], ab: ['stomp'], lab: 'quake', dr: [['m_hide', .4, 1, 1], ['raw_meat', .3, 1, 2]], sig: ['hide', '#6a5a4a'], tags: ['hoofed', 'livestock'],
  info: ['פרד שברח מהשדה. לא יתקוף סתם, אבל אל תעמוד מאחוריו.', 'A mule that fled the plough. It will not start a fight, but never stand behind it.'] });
S('polecat', 'farm', ['חמוס', 'Polecat'], 'beast', { s: .55, len: 1.2, w: .3, h: .2, c: '#3a2a22', d: '#2a1a14', l: '#e8dcc0', head: 'mustelid', mask: '#f2eee4', tail: 'bushy', claw: true, gait: { walk: 16, run: 22, amp: .5, knee: .9 }, lead: { scar: true, marks: '#f2eee4', crest: '#e8dcc0' } },
  'skirm', 'tiny', { hum: 0, int: 2, ag: 'opportunistic', grp: 'pair', pk: [1, 3], lab: 'cloud', st: { zig: 7, speed: 6 }, dr: [['m_hide', .3, 1, 1], ['m_fang', .2, 1, 1]], sig: ['hide', '#3a2a22'], tags: ['predator', 'stink'],
  info: ['גנב הלולים. מהיר ומזגזג, תוקף כשאתה כבר פצוע.', 'The henhouse thief. Fast and weaving; it strikes when you are already hurt.'] });
S('warRooster', 'farm', ['תרנגול קרב', 'Fighting Cock'], 'bird', { s: .7, c: '#a83a1a', l: '#e8a040', wc: '#2a4a3a', beak: 'short', beakC: '#e8c060', neck: .3, legs: 'short', legC: '#e8c060', ground: true, crest: '#e83030', wattle: '#e83030', tail: 'long', eye: '#e8c040', glow: '#ff6a2a', lead: { crest: '#ffd04a', marks: '#ffd04a' } },
  'pounce', 'tiny', { hum: 0, int: 1, ag: 'aggressive', grp: 'pair', pk: [1, 3], lab: 'gust', st: { leap: { min: 2.5, max: 6, cd: 3.5, h: 1.6, r: 1.3 } }, dr: [['m_feather', .5, 1, 2]], sig: ['feather', '#a83a1a'], tags: ['bird', 'loud'],
  info: ['תרנגולי הקרב של בעלי האחוזות שברחו. קופצים עם הדורבנות קדימה.', "The estates' fighting cocks, run wild. They leap in spurs first."] });

// ================================================================== FOREST (forest, pine)
S('artemisStag', 'forest', ['איל ארטמיס', "Artemis' Stag"], 'beast', { s: 1.05, len: 1.15, w: .5, h: .85, c: '#a86a3a', d: '#7a4a28', l: '#ecd8b8', head: 'caprine', horns: 'branch', hornC: '#e8dcc0', hornS: 1.1, tail: 'stub', hoof: true, spots: '#ecd8b8', charge: true, lead: { horns: 1.5, crest: '#c8a040', marks: '#ffffff' } },
  'charger', 'large', { hum: 0, int: 1, ag: 'defensive', grp: 'herd', pk: [1, 3], lab: 'trample', dr: [['m_antler', .35, 1, 1], ['deer_hide', .4, 1, 1], ['raw_meat', .3, 1, 2]], sig: ['horn', '#e8dcc0'], tags: ['hoofed', 'sacred'],
  info: ['האיילים המקודשים לארטמיס. בורחים ממך, עד שאתה מתקרב מדי לעדר.', 'Stags sacred to Artemis. They flee, until you come too close to the herd.'] });
S('badger', 'forest', ['גירית', 'Old Badger'], 'beast', { s: .7, len: .95, w: .5, h: .25, c: '#7a7a7a', d: '#3a3a3a', l: '#d8d8d0', head: 'mustelid', mask: '#f2f2ea', stripes: '#f2f2ea', tail: 'stub', claw: true, deep: .9, lead: { scar: true, armor: '#6a4a2a', marks: '#c83a2a' } },
  'tank', 'small', { hum: 0, int: 1, ag: 'defensive', grp: 'solo', pk: [1, 1], ab: ['burrow'], lab: 'quake', st: { guard: null }, dr: [['m_hide', .4, 1, 1], ['m_claw', .3, 1, 2]], sig: ['claw', '#d8d8d0'], tags: ['burrower', 'predator'],
  info: ['גירית ותיקה ועקשנית. עור עבה, טפרים חפרניים, ולא בורחת.', 'An old, stubborn badger. Thick hide, digging claws, and it does not run.'] });
S('brambleLash', 'forest', ['שוט הקוצים', 'Bramble Lash'], 'plant', { s: 1, kind: 'thorn', c: '#3a5a2a', d: '#2a3a1a', bloom: '#7a2a5a', glow: '#ff4a8a', lead: { crest: '#ff6ab0', marks: '#ff6ab0' } },
  'turret', 'medium', { hum: 0, int: 0, ag: 'territorial', grp: 'pack', pk: [2, 3], ab: ['spin'], lab: 'pull', st: { range: 3, snare: [.4, 1.5, '#5a8a3a'], ranged: { kind: 'roots', min: 3.5, max: 9, cd: 3.6, windup: .8, mul: .7 } }, dr: [['m_fiber', .5, 1, 3], ['m_resin', .25, 1, 1]], sig: ['bundle', '#7a2a5a'], tags: ['plant', 'rooted'],
  info: ['שיח קוצים שלמד לצוד. שורשים זוחלים מתחת לאדמה ושוט שמכה מסביב.', 'A thornbush that learned to hunt. Roots that creep under the ground and a lash that sweeps around it.'] });
S('toadstool', 'forest', ['פטריית ההולכים', 'Toadstool Walker'], 'plant', { s: .85, kind: 'shroom', capC: '#c83a2a', stalk: '#e8dcc0', glow: '#c8ff60', lead: { crest: '#f4efe2', marks: '#c8ff60' } },
  'skirm', 'small', { hum: .2, int: 0, ag: 'passive', grp: 'pack', pk: [2, 4], ab: ['spores'], lab: 'spores', st: { speed: 3.4 }, dr: [['m_spore', .55, 1, 2]], sig: ['mushroom', '#c83a2a'], tags: ['fungus', 'spores'],
  info: ['פטריות שקמו על רגליים. לא מחפשות קרב; כשמכים אותן, משחררות ענן נבגים.', 'Toadstools that stood up. They seek no fight; struck, they burst into a cloud of spores.'] });
S('lynx', 'forest', ['לינקס', 'Lynx of Lynceus'], 'beast', { s: .8, len: .95, w: .4, h: .5, c: '#b8a07a', d: '#7a6448', l: '#ece2cc', head: 'feline', spots: '#5a4430', tail: 'stub', claw: true, gait: { walk: 9, run: 14, amp: .55, knee: .9 }, lead: { scar: true, mane: '#ece2cc', marks: '#2a1a12' } },
  'pounce', 'small', { hum: 0, int: 2, ag: 'ambush', grp: 'solo', pk: [1, 2], lab: 'howl', st: { ambush: { r: 6 } }, dr: [['m_hide', .35, 1, 1], ['m_fang', .3, 1, 1]], sig: ['hide', '#b8a07a'], tags: ['feline', 'predator'],
  info: ['החתול שרואה בחושך, כמו לינקאוס הארגונאוט. מחכה בשקט וקופץ.', 'The cat that sees in the dark, like Lynceus the Argonaut. It waits in silence and pounces.'] });
S('stagBeetle', 'forest', ['חיפושית איל', 'Stag Beetle'], 'bug', { s: .95, kind: 'beetle', c: '#3a1a12', d: '#1a0c08', l: '#7a3a22', mand: 1.9, eye: '#e8c040', glow: '#ff8a2a', lead: { crest: '#c8a040', marks: '#c8a040' } },
  'tank', 'medium', { hum: 0, int: 0, ag: 'territorial', grp: 'pair', pk: [1, 2], lab: 'shell', st: { mat: 'shell', guard: { arc: 1.1, k: .3 } }, dr: [['m_chitin', .5, 1, 2], ['m_horn', .15, 1, 1]], sig: ['horn', '#3a1a12'], tags: ['insect', 'armoured'],
  info: ['חיפושית בגודל כלב עם מלתעות כקרני צבי. מכה קלה מלפנים מחליקה על השריון.', 'A beetle the size of a dog, with jaws like antlers. A light blow from in front glances off its shell.'] });

// ================================================================== BEACH (shore, coast)
S('shellHermit', 'beach', ['סרטן נזיר', 'Shell Hermit'], 'crust', { s: .9, kind: 'hermit', c: '#c86a3a', shellC: '#e8d8b0', claw: 1.1, eye: '#1a1418', glow: '#ff8a4a', lead: { crest: '#c8a070', marks: '#7a5a3a' } },
  'tank', 'small', { hum: 0, int: 0, ag: 'defensive', grp: 'pack', pk: [2, 3], swim: true, ab: ['shell'], lab: 'shell', st: { guard: { arc: 1.2, k: .3 } }, dr: [['m_shell', .45, 1, 2], ['m_pincer', .2, 1, 1]], sig: ['plate', '#e8d8b0'], tags: ['crustacean', 'armoured'],
  info: ['סרטן נזיר שגר בקונכייה של מישהו אחר. נסגר בתוכה ואז צובט.', "A hermit crab living in someone else's shell. It shuts itself in, then pinches."] });
S('fiddlerBrute', 'beach', ['כנר הגאות', 'Fiddler Brute'], 'crust', { s: 1.1, kind: 'crab', c: '#5a7a9a', claw: .8, clawL: 2.2, eye: '#1a1418', glow: '#9ff0ff', barnacles: '#d8d0c0', lead: { crest: '#e8e0d0', marks: '#e8c060' } },
  'brute', 'medium', { hum: 0, int: 1, ag: 'territorial', grp: 'pack', pk: [1, 3], swim: true, ab: ['slam'], lab: 'shell', st: { heavy: true }, dr: [['m_shell', .45, 1, 2], ['m_pincer', .35, 1, 1]], sig: ['claw', '#5a7a9a'], tags: ['crustacean'],
  info: ['סרטן עם צבת אחת ענקית. מניף אותה כמו פטיש.', 'A crab with one huge claw. It swings it like a hammer.'] });
S('plunderGull', 'beach', ['שחף שודד', 'Plunder Gull'], 'bird', { s: .85, c: '#f2f2ea', l: '#ffffff', wc: '#8a8a92', beak: 'hook', beakC: '#e8c040', span: 1.1, legs: 'short', legC: '#e8a040', tail: 'fan', tips: '#1a1418', eye: '#e8c040', glow: '#ffef6a', lead: { crest: '#1a1418', marks: '#c83a2a' } },
  'flyer', 'small', { hum: 0, int: 1, ag: 'opportunistic', grp: 'swarm', pk: [2, 4], fly: true, ab: ['dive'], lab: 'gust', dr: [['m_feather', .5, 1, 2]], sig: ['feather', '#8a8a92'], tags: ['bird', 'flying'],
  info: ['שחפים שגונבים דגים, ואם אתה פצוע, גם אותך. צוללים בקו ישר.', 'Gulls that steal fish, and, if you are hurt, you. They dive in a straight lane.'] });
S('snapTurtle', 'beach', ['צב נושך', 'Snapping Turtle'], 'saurian', { s: 1.1, len: 1.1, w: .55, h: .25, c: '#5a6a3a', shell: '#4a5a3a', head: 'turtle', tailN: 3, tailL: .6, spines: 5, spineC: '#3a4a2a', lead: { crest: '#c8a040', armor: '#7a5a3a', marks: '#e8e0c0' } },
  'tank', 'medium', { hum: 0, int: 0, ag: 'defensive', grp: 'solo', pk: [1, 2], swim: true, ab: ['shell'], lab: 'quake', st: { speed: 2.4, guard: { arc: 1.4, k: .25 } }, dr: [['m_shell', .55, 1, 2], ['raw_meat', .3, 1, 2]], sig: ['plate', '#4a5a3a'], tags: ['reptile', 'armoured'],
  info: ['צב ישן ועצבני עם מקור שובר עצמות. נכנס לשריון כשמכים בו מלפנים.', 'An old, bad-tempered turtle with a bone-breaking beak. It pulls into its shell when struck from the front.'] });
S('sandEel', 'beach', ['צלופח החול', 'Sand Eel'], 'worm', { s: .9, n: 10, r: .16, c: '#c8b080', d: '#a89060', l: '#ece2c8', head: 'eel', fins: '#a89060', glow: '#ffcf4a', lead: { rings: '#7a5a3a', crest: '#e8c060' } },
  'ambush', 'small', { hum: 0, int: 1, ag: 'ambush', grp: 'pack', pk: [2, 3], ab: ['burrow'], lab: 'pull', st: { ambush: { r: 4 } }, dr: [['m_scale', .4, 1, 2], ['raw_meat', .25, 1, 1]], sig: ['scale', '#c8b080'], tags: ['eel', 'burrower'],
  info: ['צלופחים שקבורים בחול הלח. רק העיניים בחוץ, עד שאתה דורך.', 'Eels buried in the wet sand. Only their eyes show, until you step close.'] });
S('wrecker', 'beach', ['שודד חופים', 'Wrecker'], 'folk', { s: 1, skin: '#b88a6a', cloth: '#3a5a7a', cloth2: '#2a3a4a', head: 'goblin', hair: '#2a1a12', body: 'rags', weapon: 'net', bracers: '#5a3a22', glow: '#ffcf4a', lead: { crest: '#c83a2a', metal: '#8a7a6a', cape: '#2a3a5a' } },
  'skirm', 'medium', { hum: 1, int: 3, ag: 'opportunistic', grp: 'band', pk: [2, 3], ab: ['net'], lab: 'rally', st: { ranged: { kind: 'web', min: 4, max: 10, cd: 5, windup: .8, mul: .5 }, snare: [.4, 1.5, '#d8c8a0'] }, dr: [['m_cloth', .4, 1, 1], ['drachma', .5, 2, 6]], sig: ['bundle', '#3a5a7a'], tags: ['humanoid', 'bandit'],
  info: ['מדליקי משואות שקר שמפילים ספינות על הסלעים. זורקים רשת ואז דוקרים.', 'They light false beacons to wreck ships on the rocks. They throw a net, then stab.'] });
S('urchinRoller', 'beach', ['קיפוד ים מתגלגל', 'Rolling Urchin'], 'fish', { s: .75, kind: 'urchin', c: '#3a1a3a', spikes: '#5a2a5a', glow: '#ff6ad8', float: .4, lead: { crest: '#ff6ad8' } },
  'charger', 'tiny', { hum: 0, int: 0, ag: 'defensive', grp: 'swarm', pk: [3, 5], swim: true, lab: 'spin', st: { snare: [.3, 1, '#c86ad8'], leap: { min: 3, max: 9, cd: 4, h: .2, r: 1.4, dur: .5 } }, dr: [['m_shell', .3, 1, 1], ['m_venom', .15, 1, 1]], sig: ['plate', '#3a1a3a'], tags: ['echinoderm', 'spiked'],
  info: ['קיפודי ים שמתגלגלים על החוף. קוצים ארסיים; אל תתן לכמה לגלגל אליך.', 'Sea urchins that roll along the beach. Poisoned spines: do not let several roll into you.'] });
S('tideLouse', 'beach', ['כינת הגאות', 'Tide Louse'], 'crust', { s: .8, kind: 'isopod', c: '#8a8a7a', eye: '#1a1418', glow: '#c8ff60', lead: { crest: '#e8e0c0', marks: '#5a6a5a' } },
  'swarm', 'small', { hum: 0, int: 0, ag: 'opportunistic', grp: 'swarm', pk: [3, 5], swim: true, lab: 'shell', dr: [['m_shell', .3, 1, 1]], sig: ['plate', '#8a8a7a'], tags: ['crustacean', 'scavenger'],
  info: ['איזופודים בגודל חתול שאוכלים כל מה שהים מפליט, כולל את מי שנפל.', "Cat-sized isopods that eat whatever the sea throws up, including whoever falls."] });
S('coralWarden', 'beach', ['שומר האלמוג', 'Coral Warden'], 'golem', { s: 1.05, mat: 'coral', c: '#e8d8c8', d: '#c8a890', coralC: '#e86a6a', head: 'rock', core: '#9ff0ff', glow: '#9ff0ff', arms: 'fists', lead: { crest: '#ff8a8a', metal: '#e8c060', marks: '#9ff0ff' } },
  'brute', 'large', { hum: .6, int: 1, ag: 'territorial', grp: 'solo', pk: [1, 1], swim: true, ab: ['slam'], lab: 'quake', st: { heavy: true, noStagger: true, mat: 'stone' }, dr: [['m_coral', .45, 1, 2], ['m_salt', .4, 1, 3], ['m_pearl', .04, 1, 1]], sig: ['branch', '#e86a6a'], tags: ['construct', 'sea'],
  info: ['ריף אלמוגים שהנריאידות העירו לשמור על המפרץ. איטי ומוחץ.', 'A coral reef the Nereids woke to guard the bay. Slow and crushing.'] });
S('mantisShrimp', 'beach', ['שרימפס גמל-שלמה', 'Mantis Shrimp'], 'crust', { s: .85, kind: 'shrimp', c: '#3ab08a', claw: .9, eye: '#e83a8a', glow: '#ff6ad8', lead: { crest: '#ffd04a', marks: '#e83a8a' } },
  'pounce', 'small', { hum: 0, int: 1, ag: 'aggressive', grp: 'pair', pk: [1, 2], swim: true, lab: 'quake', st: { dmg: 11, windup: .3, leap: { min: 2.5, max: 6, cd: 4, h: .6, r: 1.3 } }, dr: [['m_shell', .35, 1, 1], ['m_pincer', .3, 1, 1]], sig: ['claw', '#3ab08a'], tags: ['crustacean'],
  info: ['שרימפס צבעוני שמכה באגרוף מהיר ממהלומת קשת. קטן, אבל כואב.', 'A gaudy shrimp that punches faster than a bowshot. Small, but it hurts.'] });

// ================================================================== SEA (shallows, reefs: water only)
S('lanternAngler', 'sea', ['דג הפנס', 'Lantern Angler'], 'fish', { s: 1, kind: 'angler', c: '#3a3048', len: 1, teeth: true, lureC: '#9ff0ff', glow: '#9ff0ff', lead: { crest: '#ffd04a' } },
  'ambush', 'medium', { hum: 0, int: 1, ag: 'ambush', grp: 'solo', pk: [1, 1], aquatic: true, lab: 'pull', st: { ambush: { r: 4.5 } }, dr: [['m_fang', .35, 1, 2], ['raw_meat', .3, 1, 1]], sig: ['orb', '#9ff0ff'], tags: ['fish', 'lure'],
  info: ['פנס קטן מרחף מעל המים. מתחתיו פה מלא שיניים.', 'A small lantern floats over the water. Under it, a mouth full of teeth.'] });
S('stingRay', 'sea', ['טריגון', 'Sting Ray'], 'fish', { s: 1.05, kind: 'ray', c: '#6a6a5a', l: '#e8e0d0', glow: '#c8ff60', lead: { crest: '#e8c060' } },
  'skirm', 'medium', { hum: 0, int: 1, ag: 'defensive', grp: 'pair', pk: [1, 2], aquatic: true, lab: 'cloud', st: { snare: [.35, 1.6, '#c8ff60'] }, dr: [['m_venom', .3, 1, 1], ['m_hide', .3, 1, 1]], sig: ['sac', '#6a6a5a'], tags: ['fish', 'venomous'],
  info: ['טריגון ששוכב בחול הרדוד. דורכים עליו, והזנב הארסי מצליף.', 'A ray lying in the shallow sand. Step on it and the venomous tail lashes.'] });
S('puffer', 'sea', ['דג נפוח', 'Spine Puffer'], 'fish', { s: .8, kind: 'puffer', c: '#d8b860', spikes: '#7a5a3a', glow: '#ffef6a', lead: { crest: '#c83a2a' } },
  'skirm', 'small', { hum: 0, int: 0, ag: 'defensive', grp: 'swarm', pk: [2, 4], aquatic: true, ab: ['burst'], lab: 'burst', dr: [['m_venom', .35, 1, 1]], sig: ['sac', '#d8b860'], tags: ['fish', 'venomous'],
  info: ['כשמאיימים עליו, מתנפח עד שהוא מתפוצץ בקוצים. תתרחק מהטבעת.', 'Threatened, it swells until it bursts in spines. Get out of the ring.'] });
S('medusaJelly', 'sea', ['מדוזת גורגונה', 'Gorgon Jelly'], 'fish', { s: 1, kind: 'jelly', c: '#c8a0e8', tent: 8, tentC: '#e8c0ff', glow: '#e8c0ff', float: .7, lead: { crest: '#ffd04a' } },
  'skirm', 'medium', { hum: 0, int: 0, ag: 'passive', grp: 'swarm', pk: [2, 4], aquatic: true, ab: ['spin'], lab: 'cloud', st: { speed: 2.6, snare: [.4, 1.4, '#e8c0ff'] }, dr: [['m_slime', .45, 1, 2], ['m_venom', .2, 1, 1]], sig: ['orb', '#c8a0e8'], tags: ['jelly', 'venomous'],
  info: ['נולדה מטיפת דם של מדוזה שנפלה לים. נסחפת, ומי שנוגע בזרועות נעקץ.', "Born of a drop of Medusa's blood that fell in the sea. It drifts, and whoever touches its arms is stung."] });
S('reefSquid', 'sea', ['דיונון השונית', 'Reef Squid'], 'fish', { s: .95, kind: 'squid', c: '#c86a5a', tent: 8, tentC: '#e88a7a', glow: '#ffcf4a', lead: { crest: '#ffd04a' } },
  'skirm', 'medium', { hum: 0, int: 2, ag: 'opportunistic', grp: 'pair', pk: [1, 3], aquatic: true, ab: ['ink'], lab: 'pull', dr: [['m_ink', .5, 1, 2], ['raw_meat', .3, 1, 1]], sig: ['sac', '#1a1418'], tags: ['cephalopod'],
  info: ['דיונון חכם שמעוור בדיו ואז תופס בזרועות.', 'A clever squid that blinds you with ink, then grabs with its arms.'] });
S('seaKrait', 'sea', ['נחש ים מטבעות', 'Sea Krait'], 'worm', { s: .9, n: 11, r: .14, c: '#2a3a5a', d: '#1a2440', l: '#e8e0d0', head: 'viper', rings: '#e8e0d0', fins: '#3a4a6a', glow: '#9ff0ff', lead: { rings: '#ffd04a', crest: '#ffd04a' } },
  'skirm', 'small', { hum: 0, int: 1, ag: 'defensive', grp: 'pack', pk: [2, 3], aquatic: true, lab: 'pull', st: { snare: [.3, 1.5, '#9ff0ff'] }, dr: [['m_venom', .4, 1, 1], ['m_scale', .3, 1, 2]], sig: ['scale', '#2a3a5a'], tags: ['snake', 'venomous'],
  info: ['נחש פסים שחי בשוניות. ארס חזק, ולא עוזב בקלות.', 'A banded snake of the reefs. Strong venom, and it does not let go easily.'] });
S('spinyLobster', 'sea', ['לובסטר קוצני', 'Spiny Lobster'], 'crust', { s: 1, kind: 'lobster', c: '#a83a2a', claw: 1.3, eye: '#1a1418', glow: '#ff8a4a', spikes: '#e8c0a0', lead: { crest: '#ffd04a', marks: '#3a2a2a' } },
  'brute', 'medium', { hum: 0, int: 1, ag: 'territorial', grp: 'pair', pk: [1, 2], swim: true, ab: ['spin'], lab: 'shell', dr: [['m_shell', .45, 1, 2], ['m_pincer', .3, 1, 2], ['raw_meat', .3, 1, 1]], sig: ['claw', '#a83a2a'], tags: ['crustacean'],
  info: ['לובסטר בגודל של כלב גדול. מסתובב עם הצבתות פתוחות.', 'A lobster the size of a big dog. It spins with its claws wide.'] });

// ================================================================== DESERT (scrub, sand, dry rock)
S('jackalRaider', 'desert', ['פושט התן', 'Jackal Raider'], 'folk', { s: 1, skin: '#a8804a', cloth: '#d8c8a0', cloth2: '#a8905a', head: 'jackal', body: 'rags', lower: 'digi', weapon: 'spear', shield: 'pelta', shieldC: '#8a5a2a', tail: '#a8804a', glow: '#ffcf4a', lead: { crest: '#2a3a8a', metal: '#c8a040', cape: '#2a3a8a' } },
  'skirm', 'medium', { hum: .9, int: 3, ag: 'pack', grp: 'band', pk: [2, 4], lab: 'rally', st: { range: 2.3, ranged: { kind: 'spear', min: 6, max: 13, cd: 5, windup: .8, mul: .8 } }, dr: [['m_hide', .3, 1, 1], ['m_cloth', .3, 1, 1], ['drachma', .45, 2, 5]], sig: ['tooth', '#a8804a'], tags: ['humanoid', 'beastfolk'],
  info: ['בני-תן שפושטים על שיירות. זורקים חנית, ואז מקיפים בלהקה.', 'Jackal-men who raid caravans. They throw a spear, then close in as a pack.'] });
S('stripedHyena', 'desert', ['צבוע מפוספס', 'Striped Hyena'], 'beast', { s: .9, len: 1, w: .44, h: .6, c: '#b8a07a', d: '#5a4a3a', l: '#d8c8a8', head: 'hyena', stripes: '#3a2a20', mane: '#3a2a20', tail: 'brush', claw: true, lead: { scar: true, mane: '#1a120c', marks: '#c83a2a' } },
  'skirm', 'medium', { hum: 0, int: 2, ag: 'opportunistic', grp: 'pack', pk: [2, 4], lab: 'howl', st: { combo: .35 }, dr: [['m_hide', .35, 1, 1], ['m_fang', .3, 1, 1], ['m_bone', .2, 1, 1]], sig: ['tooth', '#b8a07a'], tags: ['canid', 'scavenger'],
  info: ['צבועים שעוקבים אחרי חלשים. כשאתה פצוע, כל הלהקה באה.', 'Hyenas that follow the weak. When you are hurt, the whole pack comes.'] });
S('sunSpider', 'desert', ['עכביש השמש', 'Sun Spider'], 'bug', { s: .85, kind: 'spider', c: '#c8985a', d: '#8a6438', hair: true, mand: 1.6, legs: 5, eye: '#1a1418', glow: '#ff8a2a', lead: { crest: '#c83a2a', marks: '#2a1a12' } },
  'pounce', 'small', { hum: 0, int: 1, ag: 'aggressive', grp: 'pair', pk: [1, 3], lab: 'cloud', st: { speed: 6.2, zig: 6 }, dr: [['m_chitin', .35, 1, 1], ['m_fang', .25, 1, 1]], sig: ['claw', '#c8985a'], tags: ['arachnid'],
  info: ['עכביש מדבר מהיר, שעיר, עם מלתעות כפולות. רץ אליך בזיגזג.', 'A fast, hairy desert spider with double jaws. It runs at you in a zigzag.'] });
S('asp', 'desert', ['אספיס', 'Spitting Asp'], 'worm', { s: .9, n: 10, r: .15, c: '#c8a060', d: '#8a6a3a', l: '#ecdcb0', head: 'cobra', hood: '#b08a50', stripe: '#5a3a1a', glow: '#c8ff60', lead: { crest: '#ffd04a', marks: '#2a1a12' } },
  'ranged', 'small', { hum: 0, int: 1, ag: 'defensive', grp: 'pair', pk: [1, 2], ab: ['venomSpray'], lab: 'pull', st: { ranged: { kind: 'venom', min: 4, max: 10, cd: 3.4, windup: .7, mul: .8, kite: true } }, dr: [['m_venom', .45, 1, 1], ['m_scale', .3, 1, 2]], sig: ['scale', '#c8a060'], tags: ['snake', 'venomous'],
  info: ['קוברת המדבר של מצרים. פורשת ברדס ויורקת ארס לעיניים.', 'The desert cobra of Egypt. It spreads its hood and spits venom at the eyes.'] });
S('desertMonitor', 'desert', ['כוח המדבר', 'Desert Monitor'], 'saurian', { s: 1.1, len: 1.3, w: .45, h: .3, c: '#8a7a4a', d: '#5a4a2a', l: '#c8b880', head: 'monitor', tailN: 7, tailL: 1.1, spines: 0, claw: true, lead: { crest: '#e8c060', marks: '#c83a2a', armor: '#7a5a3a' } },
  'brute', 'medium', { hum: 0, int: 1, ag: 'territorial', grp: 'solo', pk: [1, 2], ab: ['spin'], lab: 'pull', st: { snare: [.25, 1.2, '#c8ff60'] }, dr: [['m_scale', .45, 1, 2], ['raw_meat', .3, 1, 1]], sig: ['scale', '#8a7a4a'], tags: ['reptile'],
  info: ['לטאה ארוכה שמצליפה בזנב סביבה ונושכת ברוק מורעל.', 'A long lizard that lashes its tail around it and bites with poisoned spit.'] });
S('dustWraith', 'desert', ['רוח האבק', 'Dust Devil'], 'blob', { s: 1, kind: 'whirl', c: '#c8b080', d: '#a89060', bits: '#8a7050', glow: '#ffcf4a', lead: { crest: '#e8c060', marks: '#ff8a2a' } },
  'skirm', 'medium', { hum: 0, int: 1, ag: 'aggressive', grp: 'solo', pk: [1, 2], ab: ['spin', 'sand'], lab: 'gust', st: { speed: 5.4, zig: 3, mat: 'stone', noStagger: true }, dr: [['m_sand', .5, 1, 3], ['m_crystal', .06, 1, 1]], sig: ['pile', '#c8b080'], tags: ['elemental', 'wind'],
  info: ['ילדי האנמוי, רוחות שנשכחו במדבר. מערבולת חול שמסנוורת ושורטת.', 'Children of the Anemoi, winds forgotten in the desert. A whirl of sand that blinds and scours.'] });
S('thornPillar', 'desert', ['עמוד הקוצים', 'Thorn Pillar'], 'plant', { s: 1.05, kind: 'cactus', c: '#5a8a4a', d: '#3a5a2a', bloom: '#e85a8a', glow: '#ffcf4a', lead: { crest: '#ffd04a', marks: '#e85a8a' } },
  'ranged', 'medium', { hum: .3, int: 0, ag: 'territorial', grp: 'pack', pk: [2, 3], lab: 'volley', st: { speed: 2.6, ranged: { kind: 'sting', min: 4, max: 11, cd: 3.2, windup: .8, mul: .45, count: 3, spread: .22, kite: false } }, dr: [['m_fiber', .45, 1, 2], ['m_resin', .3, 1, 1]], sig: ['bundle', '#5a8a4a'], tags: ['plant', 'spiked'],
  info: ['קקטוס שהולך על שורשיו. יורה מניפת קוצים.', 'A cactus that walks on its roots. It fires a fan of spines.'] });
S('boneVulture', 'desert', ['נשר העצמות', 'Bone Vulture'], 'bird', { s: 1.1, c: '#3a2a22', l: '#d8c8b0', wc: '#2a1e18', beak: 'hook', beakC: '#e8d8c0', span: 1.4, neck: .45, legs: 'short', tail: 'fan', crest: '#e8b8a8', eye: '#c83a2a', glow: '#ff6a2a', lead: { crest: '#ffffff', marks: '#c83a2a' } },
  'flyer', 'medium', { hum: 0, int: 2, ag: 'opportunistic', grp: 'pair', pk: [1, 3], fly: true, ab: ['drop'], lab: 'dive', st: { hover: 2.2 }, dr: [['m_feather', .45, 1, 2], ['m_bone', .35, 1, 2]], sig: ['feather', '#3a2a22'], tags: ['bird', 'flying', 'scavenger'],
  info: ['נשרים שמפילים עצמות על סלעים כדי לשבור אותן. גם עליך.', 'Vultures that drop bones on rocks to crack them. On you, too.'] });
S('sandMaw', 'desert', ['לוע החול', 'Sand Maw'], 'worm', { s: 1.2, n: 9, r: .3, c: '#c8a878', d: '#a88858', l: '#e8d0a8', head: 'maw', rings: '#8a6a40', glow: '#ff8a2a', lead: { crest: '#e8d8b0', marks: '#c83a2a' } },
  'ambush', 'large', { hum: 0, int: 0, ag: 'ambush', grp: 'solo', pk: [1, 1], ab: ['burrow'], lab: 'quake', st: { heavy: true, ambush: { r: 5 } }, dr: [['m_hide', .4, 1, 2], ['m_fang', .35, 1, 3], ['m_sand', .3, 1, 2]], sig: ['tooth', '#c8a878'], tags: ['worm', 'burrower'],
  info: ['תולעת ענקית שחיה מתחת לדיונות. האדמה רועדת רגע לפני.', 'A huge worm that lives under the dunes. The ground shakes just before.'] });
S('sandSeer', 'desert', ['רואת החולות', 'Sand Seer'], 'folk', { s: .95, skin: '#8a6a4a', cloth: '#5a3a6a', cloth2: '#3a2448', head: 'hood', body: 'robe', weapon: 'staff', glowC: '#ffcf4a', lantern: null, glow: '#ffcf4a', lead: { crest: '#ffd04a', metal: '#c8a040', cape: '#2a1a3a' } },
  'caster', 'medium', { hum: 1, int: 4, ag: 'patrol', grp: 'band', pk: [1, 2], ab: ['sand', 'blink'], lab: 'reinforce', st: { ranged: { kind: 'spark', min: 5, max: 13, cd: 3.6, windup: .85, mul: .85, kite: true } }, dr: [['m_cloth', .4, 1, 1], ['m_crystal', .1, 1, 1], ['drachma', .5, 3, 7]], sig: ['orb', '#ffcf4a'], tags: ['humanoid', 'mage'],
  info: ['כוהנת עיוורת של אורקל נשכח. נעלמת בענן חול ומופיעה מאחוריך.', 'A blind priestess of a forgotten oracle. She vanishes in a puff of sand and appears behind you.'] });
S('scarab', 'desert', ['חיפושית קדושה', 'Sacred Scarab'], 'bug', { s: .65, kind: 'beetle', c: '#2a5a5a', d: '#1a3a3a', l: '#4a8a7a', horn: .8, mark: '#e8c060', eye: '#e8c040', glow: '#ffd04a', lead: { crest: '#ffd04a', marks: '#ffd04a' } },
  'swarm', 'tiny', { hum: 0, int: 0, ag: 'aggressive', grp: 'swarm', pk: [4, 6], lab: 'cloud', st: { mat: 'shell' }, dr: [['m_chitin', .3, 1, 1], ['m_crystal', .03, 1, 1]], sig: ['plate', '#2a5a5a'], tags: ['insect', 'sacred'],
  info: ['חיפושיות זפת ירוקות-מתכת. נחיל שמכסה את החול.', 'Metal-green dung beetles. A swarm that covers the sand.'] });
S('thornyDevil', 'desert', ['שד הקוצים', 'Thorny Devil'], 'saurian', { s: .8, len: .9, w: .5, h: .22, c: '#c87a3a', d: '#8a4a22', l: '#e8b878', head: 'horned', spines: 9, spineC: '#e8c090', tailN: 4, tailL: .7, lead: { crest: '#ffd04a', marks: '#2a1a12' } },
  'tank', 'small', { hum: 0, int: 0, ag: 'defensive', grp: 'pair', pk: [1, 2], ab: ['spin'], lab: 'shell', st: { guard: { arc: 3.2, k: .45 } }, dr: [['m_scale', .4, 1, 2], ['m_quill', .3, 1, 2]], sig: ['scale', '#c87a3a'], tags: ['reptile', 'spiked'],
  info: ['לטאה מכוסה קוצים מכל צד. כל מכה קלה פוגעת גם בך.', 'A lizard spiked on every side. Every light blow costs you too.'] });

// ================================================================== MOUNTAIN (rock, snow, high passes)
S('rockRam', 'mountain', ['איל הסלעים', 'Crag Ram'], 'beast', { s: 1.05, len: 1.05, w: .52, h: .7, c: '#8a8070', d: '#5a5046', l: '#d8d0c0', head: 'caprine', horns: 'curl', hornC: '#c8b898', hornS: 1.5, beard: true, hump: .6, tail: 'stub', hoof: true, charge: true, lead: { horns: 1.9, armor: '#5a4a3a', scar: true } },
  'charger', 'medium', { hum: 0, int: 1, ag: 'territorial', grp: 'herd', pk: [2, 4], lab: 'trample', st: { heavy: true }, dr: [['m_horn', .3, 1, 1], ['wool', .4, 1, 2], ['raw_meat', .3, 1, 1]], sig: ['horn', '#c8b898'], tags: ['hoofed', 'goat'],
  info: ['איל הרים עם קרניים מסולסלות כבדות. מסתער גם במורד תלול.', 'A mountain ram with heavy curling horns. It charges even down a steep slope.'] });
S('boneBreaker', 'mountain', ['שובר העצמות', 'Bone-Breaker'], 'bird', { s: 1.25, c: '#c88a4a', l: '#e8c890', wc: '#3a3030', beak: 'hook', beakC: '#c8c0b0', span: 1.6, neck: .35, legs: 'short', tail: 'forked', wattle: '#c83a2a', eye: '#ffd04a', glow: '#ff6a2a', lead: { crest: '#1a1418', marks: '#ffd04a' } },
  'flyer', 'large', { hum: 0, int: 2, ag: 'territorial', grp: 'solo', pk: [1, 1], fly: true, ab: ['drop', 'dive'], lab: 'gust', st: { hover: 2.6, ranged: { kind: 'bone', min: 5, max: 13, cd: 4, windup: .8, mul: .9 } }, dr: [['m_feather', .5, 1, 3], ['m_bone', .3, 1, 2]], sig: ['feather', '#3a3030'], tags: ['bird', 'flying'],
  info: ['הפרס, הנשר שהרג את איסכילוס בצב שהפיל. מפיל אבנים ועצמות מלמעלה.', 'The lammergeier, said to have killed Aeschylus with a dropped tortoise. It drops stones and bones from above.'] });
S('screeGolem', 'mountain', ['גולם המפולת', 'Scree Golem'], 'golem', { s: 1.1, mat: 'stone', c: '#8a8278', d: '#5a544a', moss: '#5a7a3a', head: 'rock', core: '#ffb03a', arms: 'fists', lead: { crest: '#c8c0b0', marks: '#ffb03a', metal: '#7a6a5a' } },
  'brute', 'large', { hum: .6, int: 0, ag: 'territorial', grp: 'solo', pk: [1, 2], ab: ['slam'], lab: 'quake', st: { heavy: true, noStagger: true, speed: 3, mat: 'stone', ranged: { kind: 'rock', min: 6, max: 14, cd: 5, windup: .9, mul: .9 } }, dr: [['m_stone', .55, 1, 3], ['m_crystal', .08, 1, 1]], sig: ['shard', '#8a8278'], tags: ['construct', 'stone'],
  info: ['ערמת סלעים שהתעוררה. זורקת אבנים ומוחצת מקרוב.', 'A heap of scree that woke. It throws rocks and crushes up close.'] });
S('pardus', 'mountain', ['נמר ההרים', 'Mountain Leopard'], 'beast', { s: .95, len: 1.15, w: .42, h: .58, c: '#e0d8c8', d: '#9a9080', l: '#f4f0e8', head: 'feline', spots: '#4a4a48', tail: 'bushy', claw: true, gait: { walk: 9, run: 14, amp: .55, knee: .9 }, lead: { scar: true, marks: '#2a2a2a', mane: '#e0d8c8' } },
  'pounce', 'medium', { hum: 0, int: 2, ag: 'ambush', grp: 'solo', pk: [1, 2], lab: 'trample', st: { ambush: { r: 6 }, leap: { min: 3.5, max: 10, cd: 4, h: 1.6, r: 1.7 } }, dr: [['m_hide', .45, 1, 1], ['m_fang', .3, 1, 1]], sig: ['hide', '#e0d8c8'], tags: ['feline', 'predator'],
  info: ['נמר שלג שקופץ מצוקים. לא שומעים אותו עד שהוא באוויר.', 'A snow leopard that leaps from the cliffs. You do not hear it until it is in the air.'] });
S('frostShade', 'mountain', ['צל הכפור', 'Frost Shade'], 'wraith', { s: 1, c: '#a8c8e0', d: '#7a98b8', face: 'woman', skinC: '#e8f4ff', hair: '#c8e8ff', hands: 'claws', glow: '#cfefff', tatters: 11, lead: { crest: '#ffffff' } },
  'caster', 'medium', { hum: .8, int: 2, ag: 'aggressive', grp: 'solo', pk: [1, 2], fly: true, night: false, ab: ['frost'], lab: 'phase', st: { hover: .6, ranged: { kind: 'icicle', min: 5, max: 12, cd: 3.4, windup: .8, mul: .8, kite: true }, snare: [.35, 1.5, '#cfefff'] }, dr: [['m_ecto', .4, 1, 1], ['m_crystal', .1, 1, 1]], sig: ['orb', '#cfefff'], tags: ['spirit', 'ice'],
  info: ['מטפסים שקפאו במעבר וחזרו כרוחות. נשימה קרה שמאטה.', 'Climbers who froze on the pass and came back as ghosts. A cold breath that slows.'] });
S('marmot', 'mountain', ['מרמיטה שורקת', 'Whistling Marmot'], 'beast', { s: .6, len: .9, w: .48, h: .2, c: '#8a6a4a', d: '#5a4430', l: '#c8a880', head: 'rodent', tail: 'bushy', claw: true, deep: 1.1, lead: { scar: true, marks: '#e8e0d0', crest: '#c8a880' } },
  'swarm', 'small', { hum: 0, int: 1, ag: 'passive', grp: 'pack', pk: [2, 4], ab: ['burrow'], lab: 'howl', dr: [['m_hide', .35, 1, 1], ['raw_meat', .25, 1, 1]], sig: ['hide', '#8a6a4a'], tags: ['rodent', 'burrower'],
  info: ['שורקות כשמתקרבים. לא יתקפו, אלא אם נוגעים במשפחה.', 'They whistle when you come near. They will not attack, unless you touch the family.'] });

// ================================================================== CAVE (caves, dungeons, under the ground)
S('troglodyte', 'cave', ['טרוגלודיט', 'Troglodyte Miner'], 'folk', { s: .9, skin: '#a8a0a8', cloth: '#5a4a3a', head: 'goblin', body: 'rags', weapon: 'pick', hunch: true, lantern: '#ffcf4a', eye: '#e8e0f0', glow: '#ffcf4a', lead: { crest: '#ffcf4a', metal: '#7a6a5a', marks: '#ffcf4a' } },
  'brute', 'small', { hum: .9, int: 2, ag: 'territorial', grp: 'band', pk: [2, 3], ab: ['quake'], lab: 'reinforce', dr: [['m_stone', .4, 1, 2], ['m_iron', .25, 1, 1], ['m_crystal', .08, 1, 1]], sig: ['shard', '#ffcf4a'], tags: ['humanoid', 'miner'],
  info: ['בני מערות חיוורים עם מכושים ופנסים. מכים בקיר והתקרה נופלת.', 'Pale cave-folk with picks and lanterns. They strike the wall and the roof comes down.'] });
S('caveOoze', 'cave', ['רפש המערה', 'Cave Ooze'], 'blob', { s: .9, kind: 'ooze', c: '#6aa04a', d: '#4a7a3a', bits: '#d8d0c0', eyesN: 3, glow: '#c8ff60', lead: { crest: '#c8ff60', marks: '#e8ff90' } },
  'brute', 'small', { hum: 0, int: 0, ag: 'aggressive', grp: 'pack', pk: [1, 3], ab: ['burst'], lab: 'cloud', st: { speed: 3, split: { type: 'caveOozelet', n: 2 } }, dr: [['m_slime', .55, 1, 2], ['m_bone', .15, 1, 1]], sig: ['orb', '#6aa04a'], tags: ['ooze'],
  info: ['ג׳לי ירוק שבולע עצמות וממיס אותן. נחצה לשניים כשהוא מת.', 'A green jelly that swallows bones and melts them. It splits in two when it dies.'] });
S('caveOozelet', 'cave', ['רפשון', 'Ooze Droplet'], 'blob', { s: .5, kind: 'ooze', c: '#7ab05a', d: '#5a8a4a', eyesN: 1, glow: '#c8ff60' },
  'swarm', 'tiny', { hum: 0, int: 0, ag: 'aggressive', grp: 'swarm', pk: [2, 3], spawn: false, dr: [['m_slime', .3, 1, 1]], sig: ['orb', '#7ab05a'], tags: ['ooze'],
  info: ['חתיכה של רפש שעדיין זוחלת.', 'A piece of ooze that still crawls.'] });
S('glowLeech', 'cave', ['עלוקה זוהרת', 'Glow Leech'], 'worm', { s: .8, n: 7, r: .18, c: '#4a3a5a', d: '#2a2040', l: '#7a6a9a', head: 'leech', rings: '#9ff0ff', glow: '#9ff0ff', lead: { crest: '#9ff0ff', marks: '#e8ffff' } },
  'skirm', 'small', { hum: 0, int: 0, ag: 'opportunistic', grp: 'swarm', pk: [2, 4], lab: 'pull', st: { drain: .5, speed: 3.8 }, dr: [['m_slime', .35, 1, 1], ['m_ecto', .1, 1, 1]], sig: ['orb', '#9ff0ff'], tags: ['worm', 'drinker'],
  info: ['עלוקות שזוהרות בחושך. כל נשיכה מחזירה להן כוח.', 'Leeches that glow in the dark. Every bite gives them back strength.'] });
S('sporeling', 'cave', ['איש הנבגים', 'Sporeling'], 'folk', { s: .85, skin: '#d8c8b0', cloth: '#7a5a8a', head: 'fungus', capC: '#7a3a8a', body: 'bark', bodyC: '#c8b8a0', weapon: 'claws', glow: '#c8ff60', lead: { crest: '#c8ff60', marks: '#c8ff60' } },
  'skirm', 'small', { hum: .7, int: 1, ag: 'pack', grp: 'pack', pk: [2, 4], ab: ['spores'], lab: 'reinforce', st: { snare: [.3, 1.2, '#c8ff60'] }, dr: [['m_spore', .5, 1, 2]], sig: ['mushroom', '#7a3a8a'], tags: ['fungus', 'humanoid'],
  info: ['פטריות שלמדו ללכת בצורת אדם. נושפות נבגים מטשטשים.', 'Mushrooms that learned to walk like men. They breathe out dizzying spores.'] });
S('bloodTick', 'cave', ['קרצית הדם', 'Blood Tick'], 'bug', { s: .7, kind: 'tick', c: '#5a2a3a', d: '#3a1a22', l: '#8a4a5a', eye: '#1a1418', glow: '#ff4a4a', lead: { crest: '#ff6a6a', marks: '#ff6a6a' } },
  'pounce', 'tiny', { hum: 0, int: 0, ag: 'ambush', grp: 'swarm', pk: [3, 5], lab: 'pull', st: { drain: .6, ambush: { r: 3.5 }, leap: { min: 2.5, max: 6, cd: 4, h: 1.2, r: 1.2 } }, dr: [['m_chitin', .25, 1, 1], ['m_venom', .15, 1, 1]], sig: ['sac', '#5a2a3a'], tags: ['arachnid', 'drinker'],
  info: ['קרציות שנתלות מהתקרה וקופצות על חום. שותות דם.', 'Ticks that hang from the roof and jump at warmth. They drink blood.'] });
S('crystalGolem', 'cave', ['גולם הבדולח', 'Crystal Golem'], 'golem', { s: 1.05, mat: 'stone', c: '#7a7a9a', d: '#4a4a6a', head: 'rock', core: '#c8a0ff', arms: 'blades', bladeC: '#c8a0ff', glow: '#c8a0ff', lead: { crest: '#e8d0ff', marks: '#c8a0ff', metal: '#8a8aaa' } },
  'brute', 'large', { hum: .6, int: 1, ag: 'patrol', grp: 'solo', pk: [1, 1], ab: ['spin'], lab: 'quake', st: { heavy: true, noStagger: true, mat: 'stone', guard: { arc: .9, k: .4 } }, dr: [['m_crystal', .45, 1, 2], ['m_stone', .4, 1, 2]], sig: ['shard', '#c8a0ff'], tags: ['construct', 'crystal'],
  info: ['גולם שגדל מעורק בדולח. זרועותיו להבים חותכים.', 'A golem grown from a crystal vein. Its arms are cutting blades.'] });
S('olm', 'cave', ['פרוטאוס עיוור', 'Blind Olm'], 'saurian', { s: .95, len: 1.2, w: .32, h: .2, c: '#e8c8c0', d: '#c8a8a0', l: '#f4e8e4', head: 'lizard', tailN: 6, tailL: 1.2, flippers: false, eye: '#e8c8c0', glow: '#ffb0b0', lead: { crest: '#ff8a8a', marks: '#ff8a8a' } },
  'skirm', 'small', { hum: 0, int: 0, ag: 'defensive', grp: 'pack', pk: [2, 3], swim: true, lab: 'cloud', st: { aggro: 7 }, dr: [['m_hide', .35, 1, 1], ['m_slime', .25, 1, 1]], sig: ['hide', '#e8c8c0'], tags: ['amphibian', 'blind'],
  info: ['זוחל ורוד ועיוור מהמים התת-קרקעיים. מוצא אותך לפי הצעדים.', 'A pink, blind crawler from the underground waters. It finds you by your footsteps.'] });
S('trapdoorSpider', 'cave', ['עכביש הדלת', 'Trapdoor Spider'], 'bug', { s: 1, kind: 'spider', c: '#2a2228', d: '#1a141a', l: '#4a3a40', mand: 1.4, abd: 1.3, mark: '#c83a2a', eye: '#c83a2a', glow: '#ff3a2a', lead: { crest: '#c83a2a', marks: '#ffd04a' } },
  'ambush', 'medium', { hum: 0, int: 2, ag: 'ambush', grp: 'solo', pk: [1, 1], ab: ['web'], lab: 'pull', st: { ambush: { r: 4 }, ranged: { kind: 'web', min: 4, max: 10, cd: 5, windup: .7, mul: .4 } }, dr: [['m_silk', .5, 1, 2], ['m_venom', .3, 1, 1], ['m_chitin', .25, 1, 1]], sig: ['spool', '#2a2228'], tags: ['arachnid', 'venomous'],
  info: ['מכסה של עפר נפתח ברצפה. מתחתיו, עכביש בגודל של שולחן.', 'A lid of earth opens in the floor. Under it, a spider the size of a table.'] });
S('kobalos', 'cave', ['קובלוס', 'Kobalos'], 'folk', { s: .7, skin: '#8a9a5a', cloth: '#7a3a2a', head: 'goblin', body: 'rags', weapon: 'dagger', hair: '#3a2a1a', glow: '#ffcf4a', lead: { crest: '#ffd04a', metal: '#8a7a6a', cape: '#5a1a1a' } },
  'skirm', 'small', { hum: 1, int: 3, ag: 'pack', grp: 'band', pk: [3, 5], ab: ['blink'], lab: 'reinforce', st: { speed: 5.6, zig: 5, ranged: { kind: 'rock', min: 4, max: 11, cd: 4, windup: .6, mul: .55, kite: true } }, dr: [['m_cloth', .3, 1, 1], ['drachma', .55, 1, 5], ['m_iron', .15, 1, 1]], sig: ['tooth', '#8a9a5a'], tags: ['humanoid', 'trickster'],
  info: ['הקובלוי, שדונים נוכלים מליווי של דיוניסוס. גונבים, זורקים אבנים ובורחים.', "The Kobaloi, rogue sprites of Dionysus' train. They steal, throw stones and run."] });
S('pitchOoze', 'cave', ['רפש הזפת', 'Pitch Ooze'], 'blob', { s: 1.05, kind: 'tar', c: '#2a2228', d: '#1a141a', bits: '#5a4a3a', eyesN: 2, glow: '#ff8a2a', lead: { crest: '#ff8a2a', marks: '#ffcf4a' } },
  'tank', 'medium', { hum: 0, int: 0, ag: 'territorial', grp: 'solo', pk: [1, 2], ab: ['cloud'], lab: 'pull', st: { speed: 2.6, snare: [.45, 1.8, '#3a3038'], guard: null }, dr: [['m_slime', .45, 1, 2], ['m_resin', .3, 1, 1]], sig: ['orb', '#2a2228'], tags: ['ooze', 'sticky'],
  info: ['זפת שחורה ודביקה שזוחלת. מי שנוגע בה נתקע.', 'Black, sticky pitch that crawls. Whoever touches it gets stuck.'] });
S('caveIsopod', 'cave', ['איזופוד המערות', 'Cave Isopod'], 'crust', { s: 1.15, kind: 'isopod', c: '#8a8aa0', eye: '#1a1418', glow: '#c8a0ff', lead: { crest: '#c8a0ff', marks: '#e8d0ff' } },
  'tank', 'medium', { hum: 0, int: 0, ag: 'passive', grp: 'pair', pk: [1, 2], ab: ['shell'], lab: 'quake', st: { guard: { arc: 1.4, k: .3 } }, dr: [['m_shell', .45, 1, 2]], sig: ['plate', '#8a8aa0'], tags: ['crustacean', 'armoured'],
  info: ['פשפש שריון בגודל של סלע. מתגלגל לכדור כשמכים בו.', 'An armoured bug the size of a boulder. It rolls into a ball when struck.'] });

// ================================================================== SWAMP (marsh, bog, reed-beds)
S('marshCroc', 'swamp', ['תנין הביצה', 'Marsh Crocodile'], 'saurian', { s: 1.25, len: 1.5, w: .5, h: .28, c: '#4a5a3a', d: '#2a3a22', l: '#a8a880', head: 'croc', spines: 8, spineC: '#3a4a2a', tailN: 7, tailL: 1.2, claw: true, lead: { crest: '#c8a040', armor: '#7a5a3a', marks: '#c83a2a' } },
  'ambush', 'large', { hum: 0, int: 1, ag: 'ambush', grp: 'solo', pk: [1, 2], swim: true, lab: 'pull', st: { heavy: true, ambush: { r: 5 }, speed: 4.2 }, dr: [['m_scale', .5, 1, 3], ['m_fang', .3, 1, 2], ['raw_meat', .3, 1, 2]], sig: ['scale', '#4a5a3a'], tags: ['reptile', 'swimmer'],
  info: ['תנין ששוכב כמו בול עץ במים העכורים. גוזל ומושך מתחת.', 'A crocodile that lies like a log in the murky water. It snatches and drags under.'] });
S('giantLeech', 'swamp', ['עלוקת הביצה', 'Bog Leech'], 'worm', { s: 1.1, n: 8, r: .24, c: '#3a3a2a', d: '#2a2a1a', l: '#6a6a4a', head: 'leech', stripe: '#c8a040', glow: '#c83a2a', lead: { crest: '#c8a040', marks: '#c83a2a' } },
  'brute', 'medium', { hum: 0, int: 0, ag: 'opportunistic', grp: 'pair', pk: [1, 2], swim: true, lab: 'pull', st: { drain: .7, speed: 3.2 }, dr: [['m_slime', .45, 1, 2], ['m_hide', .25, 1, 1]], sig: ['orb', '#c83a2a'], tags: ['worm', 'drinker'],
  info: ['עלוקה באורך של אדם. נצמדת ושותה, וחוזרת לכוחה.', "A leech as long as a man. It clings and drinks, and grows strong again."] });
S('marshGnat', 'swamp', ['יתוש הביצה', 'Marsh Gnat'], 'bug', { s: .55, kind: 'cicada', c: '#5a5a3a', d: '#3a3a22', wings: 2, wingC: '#e8f0e0', flyer: true, stinger: true, eye: '#c83a2a', glow: '#ff6a4a', lead: { crest: '#c83a2a', marks: '#c83a2a' } },
  'flyer', 'tiny', { hum: 0, int: 0, ag: 'aggressive', grp: 'swarm', pk: [4, 6], fly: true, lab: 'cloud', st: { drain: .3, hover: 1.1, zig: 9 }, dr: [['m_venom', .12, 1, 1], ['m_chitin', .12, 1, 1]], sig: ['sac', '#5a5a3a'], tags: ['insect', 'flying', 'drinker'],
  info: ['ענן יתושים גדולים כאגרוף. כל אחד חלש, ביחד ממוצים.', 'A cloud of fist-sized gnats. Each one weak; together they bleed you dry.'] });
S('batrachian', 'swamp', ['איש הצפרדע', 'Bog Batrachian'], 'folk', { s: 1, skin: '#5a8a4a', cloth: '#6a5a3a', head: 'frog', body: 'bare', lower: 'digi', weapon: 'trident', shield: 'buckler', shieldC: '#7a6a4a', glow: '#c8ff60', lead: { crest: '#e8c060', metal: '#7a8a6a', cape: '#3a4a2a' } },
  'skirm', 'medium', { hum: .8, int: 2, ag: 'pack', grp: 'band', pk: [2, 3], swim: true, ab: ['tongue'], lab: 'rally', st: { leap: { min: 3, max: 8, cd: 5, h: 1.8, r: 1.6 }, range: 2.2 }, dr: [['m_hide', .35, 1, 1], ['m_slime', .3, 1, 1], ['drachma', .3, 1, 4]], sig: ['hide', '#5a8a4a'], tags: ['humanoid', 'amphibian'],
  info: ['הלוקיים שלטו הפכה לצפרדעים, ועכשיו הם צדים עם קלשון. קופצים ויורים לשון.', 'The Lycians Leto turned into frogs, now hunting with tridents. They leap and shoot their tongues.'] });
S('bogMound', 'swamp', ['גבעת הבוץ', 'Bog Mound'], 'blob', { s: 1.1, kind: 'mud', c: '#5a4a32', d: '#3a3020', bits: '#4a6a3a', eyesN: 2, glow: '#c8ff60', lead: { crest: '#7a9a4a', marks: '#c8ff60' } },
  'tank', 'large', { hum: 0, int: 0, ag: 'territorial', grp: 'solo', pk: [1, 1], swim: true, ab: ['slam'], lab: 'cloud', st: { speed: 2.4, heavy: true, snare: [.4, 1.6, '#5a4a32'], guard: null }, dr: [['m_slime', .4, 1, 2], ['m_fiber', .4, 1, 2]], sig: ['pile', '#5a4a32'], tags: ['ooze', 'mud'],
  info: ['ערמת בוץ וקנים שקמה. מכה כבדה ומשאירה אותך תקוע.', 'A heap of mud and reeds that rose up. A heavy blow that leaves you stuck.'] });
S('marshSnapper', 'swamp', ['טורף הביצה', 'Marsh Snapper'], 'plant', { s: 1.1, kind: 'snapper', c: '#3a6a3a', d: '#2a4a2a', bloom: '#a8324a', spines: true, glow: '#c8ff60', lead: { crest: '#ffd04a', marks: '#c8ff60' } },
  'turret', 'medium', { hum: 0, int: 0, ag: 'territorial', grp: 'pack', pk: [2, 3], ab: ['spores'], lab: 'pull', st: { range: 2.8, dmg: 12, ranged: { kind: 'spore', min: 3.5, max: 10, cd: 4, windup: .8, mul: .6 } }, dr: [['m_fiber', .45, 1, 2], ['m_resin', .3, 1, 1], ['m_spore', .2, 1, 1]], sig: ['bundle', '#a8324a'], tags: ['plant', 'rooted'],
  info: ['צמח טורף בגודל אדם. לא זז, אבל נוגס בכל מי שמתקרב.', 'A man-sized carnivorous plant. It never moves, but it bites anyone who comes close.'] });
S('spearHeron', 'swamp', ['אנפת החנית', 'Spear Heron'], 'bird', { s: 1, c: '#8a9aa8', l: '#e8ecf0', wc: '#5a6a7a', beak: 'spear', beakC: '#e8c040', span: 1.2, neck: .7, legs: 'long', legC: '#c8a040', ground: true, crest: '#1a1418', tail: 'fan', eye: '#ffd04a', glow: '#ffef6a', lead: { crest: '#ffd04a', marks: '#1a1418' } },
  'skirm', 'medium', { hum: 0, int: 1, ag: 'defensive', grp: 'pair', pk: [1, 2], swim: true, lab: 'gust', st: { range: 2.4, windup: .55, lunge: 11, dmg: 9 }, dr: [['m_feather', .5, 1, 2]], sig: ['feather', '#5a6a7a'], tags: ['bird', 'wader'],
  info: ['אנפה גבוהה כאדם. עומדת בלי לזוז ודוקרת במקור כמו חנית.', 'A heron as tall as a man. It stands still and stabs with its beak like a spear.'] });
S('marshLight', 'swamp', ['אור הביצה', 'Marsh Light'], 'wraith', { s: .8, c: '#3a4a3a', d: '#2a3a2a', face: 'flame', hands: 'lantern', glow: '#c8ff60', tatters: 7, hover: .7, lead: { crest: '#ffef6a' } },
  'caster', 'small', { hum: .4, int: 2, ag: 'ambush', grp: 'solo', pk: [1, 2], fly: true, ab: ['blink'], lab: 'phase', st: { hover: .9, ambush: { r: 6 }, ranged: { kind: 'wisp', min: 5, max: 12, cd: 3.4, windup: .8, mul: .8, kite: true } }, dr: [['m_ecto', .4, 1, 1], ['m_soul', .05, 1, 1]], sig: ['orb', '#c8ff60'], tags: ['spirit', 'light'],
  info: ['אור קטן שמושך מטיילים לתוך הביצה. מאחוריו, נשמה טובעת.', 'A small light that leads travellers into the bog. Behind it, a drowned soul.'] });

// ================================================================== RUINS (old temples, tombs, fallen cities)
S('hollowHoplite', 'ruins', ['ההופליט החלול', 'Hollow Hoplite'], 'golem', { s: 1, mat: 'hollow', c: '#a87a3a', d: '#7a5428', l: '#e8c070', head: 'helm', crest: '#c8323c', arms: 'shield', glow: '#7dffd8', build: 1, lead: { crest: '#ffd04a', marks: '#7dffd8', metal: '#d8b860' } },
  'tank', 'medium', { hum: .9, int: 2, ag: 'patrol', grp: 'band', pk: [2, 3], ab: ['wall'], lab: 'reinforce', st: { mat: 'metal', guard: { arc: 1, k: .25 }, range: 2 }, dr: [['m_bronze', .5, 1, 2], ['m_iron', .25, 1, 1]], sig: ['shard', '#a87a3a'], tags: ['construct', 'undead', 'humanoid'],
  info: ['שריון ברונזה ריק שממשיך לשמור על חומה שכבר נפלה. נסגר מאחורי המגן.', 'Empty bronze armour still guarding a wall that already fell. It closes up behind its shield.'] });
S('amphoraGolem', 'ruins', ['גולם הכד', 'Amphora Golem'], 'golem', { s: 1, mat: 'pot', c: '#c86a3a', d: '#1a1418', head: 'jar', core: '#ffcf4a', arms: 'fists', build: 1.1, lead: { crest: '#1a1418', marks: '#ffcf4a', metal: '#c8a040' } },
  'brute', 'medium', { hum: .5, int: 0, ag: 'territorial', grp: 'pair', pk: [1, 2], ab: ['burst'], lab: 'quake', st: { mat: 'stone', heavy: true }, dr: [['m_clay', .55, 1, 3], ['drachma', .4, 3, 8], ['m_resin', .1, 1, 1]], sig: ['shard', '#c86a3a'], tags: ['construct', 'pottery'],
  info: ['כד ענק מצויר שקם על רגליו. כשהוא נשבר, הוא מתפוצץ ברסיסים.', 'A huge painted jar that stood up. When it breaks, it bursts into shards.'] });
S('bronzeAutomaton', 'ruins', ['אוטומט ברונזה', 'Bronze Automaton'], 'golem', { s: 1.05, mat: 'bronze', c: '#b4822e', d: '#7a5a22', l: '#e8c070', head: 'mask', core: '#ff8a2a', vents: true, arms: 'hammer', hammerC: '#7a5a22', glow: '#ff8a2a', lead: { crest: '#ff8a2a', marks: '#ffcf4a', metal: '#e8c070' } },
  'brute', 'large', { hum: .8, int: 2, ag: 'patrol', grp: 'solo', pk: [1, 1], ab: ['slam', 'fire'], lab: 'quake', st: { heavy: true, noStagger: true, mat: 'metal', speed: 3.2 }, dr: [['m_bronze', .6, 1, 3], ['m_ember', .15, 1, 1], ['m_iron', .3, 1, 1]], sig: ['shard', '#e8c070'], tags: ['construct', 'bronze'],
  info: ['מכונה של הפייסטוס שנשכחה במקדש. לב של גחלים ופטיש כבד.', 'A machine of Hephaestus forgotten in a temple. A heart of embers and a heavy hammer.'] });
S('tragicMask', 'ruins', ['המסכה הטרגית', 'Tragic Mask'], 'wraith', { s: .95, c: '#5a3a5a', d: '#3a2440', face: 'mask', maskC: '#e8e0c8', hands: 'claws', glow: '#ff8ad8', tatters: 9, lead: { crest: '#ffd04a' } },
  'caster', 'medium', { hum: .9, int: 3, ag: 'ambush', grp: 'pair', pk: [1, 2], fly: true, ab: ['gaze'], lab: 'phase', st: { hover: .5, ambush: { r: 7 }, ranged: { kind: 'song', min: 5, max: 12, cd: 4.5, windup: .9, mul: .7, kite: true } }, dr: [['m_ecto', .4, 1, 1], ['m_cloth', .3, 1, 1], ['m_soul', .05, 1, 1]], sig: ['orb', '#ff8ad8'], tags: ['spirit', 'theatre'],
  info: ['רוח של שחקן שמת על הבמה ולא סיים את התפקיד. השירה שלו מאטה.', 'The ghost of an actor who died on stage mid-role. Its song slows you.'] });
S('tombRobber', 'ruins', ['שודד קברים', 'Tomb Robber'], 'folk', { s: .95, skin: '#c89a7a', cloth: '#4a3a2a', cloth2: '#2a2018', head: 'hood', body: 'rags', weapon: 'dagger', quiver: true, glow: '#ffcf4a', lead: { crest: '#c83a2a', metal: '#7a6a5a', cape: '#2a1a12' } },
  'skirm', 'medium', { hum: 1, int: 4, ag: 'opportunistic', grp: 'band', pk: [2, 3], ab: ['blink', 'cloud'], lab: 'reinforce', st: { combo: .4, speed: 5.2 }, dr: [['m_cloth', .35, 1, 1], ['drachma', .6, 3, 9], ['m_bronze', .2, 1, 1]], sig: ['bundle', '#4a3a2a'], tags: ['humanoid', 'bandit'],
  info: ['גנבים שחופרים בקברי גיבורים. זורקים אבק, נעלמים ודוקרים מאחור.', 'Thieves who dig in heroes\' graves. They throw dust, vanish and stab from behind.'] });

// ================================================================== VOLCANIC (ash, lava, the forge isles)
S('lavaSpawn', 'volcanic', ['ולד הלבה', 'Lava Spawn'], 'blob', { s: 1, kind: 'magma', c: '#3a2420', d: '#2a1a18', core: '#ff8a2a', eyesN: 2, eye: '#ffef6a', glow: '#ffb04a', lead: { crest: '#ffcf4a', marks: '#ff6a1a' } },
  'brute', 'medium', { hum: 0, int: 0, ag: 'aggressive', grp: 'pack', pk: [1, 3], ab: ['burst'], lab: 'cloud', st: { mat: 'stone', speed: 3.2 }, dr: [['m_ember', .45, 1, 1], ['m_obsidian', .3, 1, 1], ['m_ash', .4, 1, 2]], sig: ['orb', '#ff8a2a'], tags: ['elemental', 'fire'],
  info: ['טיפת לבה שהתקררה רק מבחוץ. כשהיא נסדקת, היא מתפוצצת.', 'A blob of lava cooled only on the outside. When it cracks, it bursts.'] });
S('emberFrill', 'volcanic', ['צווארון הגחלים', 'Ember Frill'], 'saurian', { s: 1, len: 1.1, w: .4, h: .3, c: '#5a3a2a', d: '#3a2418', l: '#a86a3a', head: 'frill', frillC: '#ff6a1a', tailN: 6, spines: 6, spineC: '#ff8a2a', lead: { crest: '#ffcf4a', marks: '#ff6a1a', armor: '#3a2a2a' } },
  'skirm', 'medium', { hum: 0, int: 1, ag: 'territorial', grp: 'pair', pk: [1, 3], ab: ['fire'], lab: 'gust', dr: [['m_scale', .45, 1, 2], ['m_ember', .15, 1, 1]], sig: ['scale', '#ff6a1a'], tags: ['reptile', 'fire'],
  info: ['לטאה שפורשת צווארון בוער ונושפת אש קצרה.', 'A lizard that spreads a burning frill and breathes a short gout of fire.'] });
S('ashSmith', 'volcanic', ['נפח האפר', 'Ash Smith'], 'folk', { s: 1.1, skin: '#4a3a3a', cloth: '#3a2a22', head: 'ash', body: 'armor', metal: '#5a4a42', weapon: 'hammer', wMetal: '#3a3030', bracers: '#7a5a3a', build: 1.15, glow: '#ff8a2a', lead: { crest: '#ff6a1a', metal: '#b4822e', cape: '#5a1a12' } },
  'brute', 'medium', { hum: 1, int: 3, ag: 'patrol', grp: 'band', pk: [1, 3], ab: ['slam'], lab: 'rally', st: { heavy: true, ranged: { kind: 'ember', min: 5, max: 12, cd: 5, windup: .9, mul: .8 } }, dr: [['m_ash', .4, 1, 2], ['m_iron', .35, 1, 2], ['m_ember', .12, 1, 1]], sig: ['shard', '#ff8a2a'], tags: ['humanoid', 'fire', 'smith'],
  info: ['עוזרי הפייסטוס שנשרפו בכבשן ונשארו לעבוד. פטיש כבד ונתזי גחלים.', 'Helpers of Hephaestus burned in the furnace who stayed on to work. A heavy hammer and flung embers.'] });
S('obsidianBrute', 'volcanic', ['גולם הזכוכית השחורה', 'Obsidian Brute'], 'golem', { s: 1.15, mat: 'obsidian', c: '#2a2030', d: '#1a141e', l: '#4a3a5a', head: 'rock', core: '#ff6a1a', vents: true, arms: 'fists', glow: '#ff6a1a', lead: { crest: '#ff8a2a', marks: '#ffcf4a', metal: '#5a4a5a' } },
  'brute', 'huge', { hum: .6, int: 0, ag: 'territorial', grp: 'solo', pk: [1, 1], ab: ['slam'], lab: 'quake', st: { heavy: true, noStagger: true, mat: 'stone', speed: 2.8 }, dr: [['m_obsidian', .55, 1, 3], ['m_ember', .2, 1, 1]], sig: ['shard', '#2a2030'], tags: ['construct', 'fire'],
  info: ['זכוכית הר געש שהתעבתה לגוף. כל מכה שלה רועדת באדמה.', 'Volcanic glass grown into a body. Every blow of it shakes the ground.'] });
S('fireBeetle', 'volcanic', ['חיפושית האש', 'Fire Beetle'], 'bug', { s: .8, kind: 'beetle', c: '#5a1a12', d: '#2a0c08', l: '#a83a1a', horn: 1, mark: '#ff8a2a', eye: '#ffef6a', glow: '#ff8a2a', lead: { crest: '#ffcf4a', marks: '#ffcf4a' } },
  'charger', 'small', { hum: 0, int: 0, ag: 'aggressive', grp: 'swarm', pk: [2, 4], ab: ['fire'], lab: 'burst', st: { mat: 'shell' }, dr: [['m_chitin', .35, 1, 1], ['m_ember', .1, 1, 1], ['m_sulfur', .3, 1, 1]], sig: ['plate', '#a83a1a'], tags: ['insect', 'fire'],
  info: ['חיפושיות שזוללות גופרית ויורקות אש. מסתערות בקרן.', 'Beetles that eat sulphur and spit fire. They charge horn first.'] });
S('cinderHawk', 'volcanic', ['נץ הרמץ', 'Cinder Hawk'], 'bird', { s: .95, c: '#3a2a2a', l: '#c86a3a', wc: '#2a1a1a', beak: 'hook', beakC: '#e8c040', span: 1.2, neck: .3, tail: 'forked', tips: '#ff6a1a', eye: '#ffef6a', glow: '#ff8a2a', lead: { crest: '#ff6a1a', marks: '#ffcf4a' } },
  'flyer', 'small', { hum: 0, int: 2, ag: 'aggressive', grp: 'pair', pk: [1, 3], fly: true, ab: ['dive'], lab: 'drop', st: { ranged: { kind: 'ember', min: 5, max: 12, cd: 4, windup: .7, mul: .7 } }, dr: [['m_feather', .45, 1, 2], ['m_ash', .3, 1, 1]], sig: ['feather', '#ff6a1a'], tags: ['bird', 'flying', 'fire'],
  info: ['נצים שמקננים על פי הר הגעש. מפילים גחלים וצוללים.', 'Hawks that nest on the volcano\'s lip. They drop embers and dive.'] });
S('smokeShade', 'volcanic', ['צל העשן', 'Smoke Shade'], 'wraith', { s: 1.05, c: '#3a3434', d: '#2a2424', face: 'void', hands: 'claws', glow: '#ff8a2a', tatters: 10, horns: '#5a4a4a', lead: { crest: '#ff6a1a' } },
  'skirm', 'medium', { hum: .6, int: 2, ag: 'opportunistic', grp: 'solo', pk: [1, 2], fly: true, ab: ['cloud'], lab: 'phase', st: { hover: .5, burnHit: true }, dr: [['m_ash', .5, 1, 2], ['m_ecto', .25, 1, 1]], sig: ['pile', '#3a3434'], tags: ['spirit', 'fire'],
  info: ['עשן שחור עם עיניים בוערות. חונק אותך בענן לפני שהוא שורט.', 'Black smoke with burning eyes. It chokes you in a cloud before it claws.'] });
S('cinderViper', 'volcanic', ['צפע הרמץ', 'Cinder Viper'], 'worm', { s: .9, n: 10, r: .16, c: '#2a1a1a', d: '#1a1010', l: '#5a2a1a', head: 'viper', rings: '#ff6a1a', rattle: '#4a3020', glow: '#ff8a2a', lead: { crest: '#ffcf4a', marks: '#ff6a1a' } },
  'skirm', 'small', { hum: 0, int: 1, ag: 'ambush', grp: 'pair', pk: [1, 2], ab: ['venomSpray'], lab: 'pull', st: { ambush: { r: 4 } }, dr: [['m_scale', .4, 1, 2], ['m_venom', .3, 1, 1], ['m_ember', .05, 1, 1]], sig: ['scale', '#ff6a1a'], tags: ['snake', 'fire', 'venomous'],
  info: ['נחש שחור עם טבעות בוערות. מרעיש ברעשן לפני שהוא יורק.', 'A black snake with glowing rings. It rattles before it spits.'] });

// ================================================================== UNDERWORLD (the dark lands, the heroes' fields, the dead)
S('eurynomos', 'underworld', ['אאורינומוס', 'Eurynomos'], 'folk', { s: 1.05, skin: '#3a4a6a', cloth: '#1a1a2a', head: 'skull', body: 'fur', cloth2: '#2a2a3a', weapon: 'claws', hunch: true, lower: 'digi', glow: '#7dffd8', lead: { crest: '#7dffd8', metal: '#4a4a5a', cape: '#1a1a2a' } },
  'brute', 'medium', { hum: .8, int: 2, ag: 'aggressive', grp: 'pack', pk: [1, 3], ab: ['pull'], lab: 'reinforce', st: { drain: .4, combo: .4 }, dr: [['m_bone', .45, 1, 2], ['m_ecto', .25, 1, 1], ['m_fang', .2, 1, 1]], sig: ['tooth', '#3a4a6a'], tags: ['undead', 'ghoul'],
  info: ['השד שאוכל את בשר המתים עד העצם, בעור כחול-שחור כמו זבוב. נגיסה שמחזירה לו כוח.', 'The daemon that eats the flesh of the dead to the bone, blue-black like a fly. Its bite heals it.'] });
S('mourner', 'underworld', ['המקוננת', 'Mourner'], 'wraith', { s: 1, c: '#2a2a3a', d: '#1a1a2a', face: 'woman', skinC: '#b8c0d8', hair: '#1a1a2a', hands: 'urn', glow: '#9ff0ff', tatters: 11, lead: { crest: '#c8d0ff' } },
  'caster', 'medium', { hum: .9, int: 3, ag: 'territorial', grp: 'pair', pk: [1, 2], fly: true, ab: ['howl'], lab: 'reinforce', st: { hover: .5, ranged: { kind: 'song', min: 5, max: 12, cd: 4.2, windup: .9, mul: .65, kite: true } }, dr: [['m_ecto', .5, 1, 1], ['m_soul', .07, 1, 1], ['m_cloth', .3, 1, 1]], sig: ['orb', '#9ff0ff'], tags: ['spirit', 'wail'],
  info: ['צל של אישה שמקוננת על קבר. הקינה שלה מחזקת את המתים סביבה.', "A woman's shade keening over a grave. Her lament strengthens the dead around her."] });
S('boneAsp', 'underworld', ['צפע העצמות', 'Bone Asp'], 'worm', { s: 1, n: 12, r: .16, c: '#e6dec8', d: '#c8bea8', l: '#f4efe2', head: 'viper', rings: '#2a2a3a', glow: '#7dffd8', lead: { crest: '#7dffd8', marks: '#2a2a3a' } },
  'skirm', 'small', { hum: 0, int: 1, ag: 'aggressive', grp: 'pair', pk: [1, 3], ab: ['venomSpray'], lab: 'pull', st: { mat: 'bone' }, dr: [['m_bone', .5, 1, 2], ['m_venom', .2, 1, 1]], sig: ['bone', '#e6dec8'], tags: ['undead', 'snake'],
  info: ['שלד של נחש שממשיך לזחול. הארס עדיין עובד.', 'The skeleton of a snake that keeps crawling. The venom still works.'] });
S('miasma', 'underworld', ['מיאזמה', 'Miasma'], 'blob', { s: 1, kind: 'gas', c: '#4a5a3a', d: '#2a3a22', tendrils: 6, glow: '#c8ff60', lead: { crest: '#c8ff60', marks: '#7dffd8' } },
  'skirm', 'medium', { hum: 0, int: 0, ag: 'aggressive', grp: 'solo', pk: [1, 2], fly: true, ab: ['cloud', 'burst'], lab: 'cloud', st: { hover: 1, speed: 3.2, mat: 'spirit' }, dr: [['m_ecto', .45, 1, 1], ['m_sulfur', .3, 1, 1]], sig: ['orb', '#4a5a3a'], tags: ['spirit', 'plague'],
  info: ['ענן הטומאה שעולה מנהר הקוקיטוס. מרעיל את האוויר סביבו.', 'The pollution that rises from the Cocytus. It poisons the air around it.'] });
S('reaper', 'underworld', ['קוצר הצללים', 'Reaper Shade'], 'wraith', { s: 1.15, c: '#1a1a24', d: '#0c0c14', face: 'skull', hands: 'scythe', glow: '#7dffd8', tatters: 12, lead: { crest: '#7dffd8' } },
  'brute', 'large', { hum: .9, int: 3, ag: 'patrol', grp: 'solo', pk: [1, 1], fly: true, ab: ['spin', 'blink'], lab: 'phase', st: { hover: .5, range: 2.6, heavy: true }, dr: [['m_ecto', .5, 1, 2], ['m_soul', .1, 1, 1], ['m_iron', .25, 1, 1]], sig: ['orb', '#7dffd8'], tags: ['spirit', 'death'],
  info: ['משרת של תנטוס שאסף יותר מדי נשמות. חרמש רחב ומעגל קר.', 'A servant of Thanatos who gathered too many souls. A wide scythe and a cold sweep.'] });
S('cerberusWhelp', 'underworld', ['גור קרברוס', 'Cerberus Whelp'], 'beast', { s: .95, len: 1.05, w: .48, h: .6, c: '#2a2224', d: '#1a1416', l: '#4a3a3a', head: 'canid', heads: 3, mane: '#3a1a1a', tail: 'whip', claw: true, eye: '#ff4a2a', glow: '#ff4a2a', lead: { scar: true, armor: '#4a3a3a', mane: '#7a1a1a', marks: '#ff6a1a' } },
  'pounce', 'medium', { hum: 0, int: 2, ag: 'pack', grp: 'pack', pk: [1, 3], ab: ['fire'], lab: 'howl', st: { combo: .5 }, dr: [['m_fang', .4, 1, 3], ['m_hide', .3, 1, 1], ['m_ember', .1, 1, 1]], sig: ['tooth', '#2a2224'], tags: ['canid', 'hellhound'],
  info: ['גור מהמלטה של קרברוס. שלושה ראשים, שלוש נשיכות, ונשימת אש.', "A pup from Cerberus' litter. Three heads, three bites, and a breath of fire."] });
S('fetteredShade', 'underworld', ['הצל הכבול', 'Fettered Shade'], 'wraith', { s: 1, c: '#3a3a4a', d: '#2a2a38', face: 'void', hands: 'chains', glow: '#c8a0ff', tatters: 9, lead: { crest: '#c8a0ff' } },
  'skirm', 'medium', { hum: .7, int: 2, ag: 'patrol', grp: 'pair', pk: [1, 2], fly: true, ab: ['pull'], lab: 'phase', st: { hover: .5, snare: [.35, 1.5, '#c8a0ff'] }, dr: [['m_ecto', .4, 1, 1], ['m_iron', .35, 1, 2]], sig: ['orb', '#c8a0ff'], tags: ['spirit', 'chained'],
  info: ['חוטא מהטרטרוס שעדיין גורר את השרשראות. משליך אותן ומושך אליו.', 'A sinner from Tartarus still dragging his chains. He throws them and pulls you in.'] });
S('asphodelCreeper', 'underworld', ['זוחל העירית', 'Asphodel Creeper'], 'plant', { s: 1, kind: 'mandrake', c: '#8a8a7a', d: '#5a5a4a', bloom: '#e8e0f0', glow: '#7dffd8', lead: { crest: '#e8e0f0', marks: '#7dffd8' } },
  'caster', 'small', { hum: .4, int: 1, ag: 'defensive', grp: 'pack', pk: [2, 4], ab: ['spores'], lab: 'pull', st: { ranged: { kind: 'roots', min: 4, max: 10, cd: 4, windup: .8, mul: .6 } }, dr: [['m_fiber', .45, 1, 2], ['m_ecto', .15, 1, 1]], sig: ['bundle', '#e8e0f0'], tags: ['plant', 'underworld'],
  info: ['שורשי עירית משדות האספודלוס שהלכו לשוטט. שורשים שמחזיקים ברגליים.', 'Asphodel roots from the Fields that went wandering. Roots that hold your feet.'] });

// ================================================================== PLAINS (meadows, roads, open grassland)
S('diomedesMare', 'plains', ['סוסת דיומדס', 'Mare of Diomedes'], 'beast', { s: 1.1, len: 1.25, w: .5, h: .85, c: '#2a2224', d: '#1a1416', l: '#4a3a3a', head: 'equine', mane: '#7a1a1a', tail: 'tuft', hoof: true, eye: '#ff4a2a', glow: '#ff4a2a', rear: true, lead: { armor: '#5a4a3a', mane: '#c83a1a', scar: true, marks: '#ff6a1a' } },
  'charger', 'large', { hum: 0, int: 1, ag: 'aggressive', grp: 'herd', pk: [2, 3], ab: ['stomp'], lab: 'trample', st: { dmg: 12 }, dr: [['m_hide', .45, 1, 2], ['m_fang', .25, 1, 1], ['raw_meat', .3, 1, 2]], sig: ['hide', '#2a2224'], tags: ['hoofed', 'maneater'],
  info: ['הסוסות אוכלות האדם של המלך דיומדס. נושכות, רוקעות ומסתערות.', 'King Diomedes\' man-eating mares. They bite, stamp and charge.'] });
S('aurochs', 'plains', ['שור בר', 'Aurochs'], 'beast', { s: 1.25, len: 1.35, w: .65, h: .75, c: '#3a2a22', d: '#2a1a14', l: '#7a5a3a', head: 'bovine', horns: 'lyre', hornC: '#e8dcc0', hornS: 1.2, hump: .8, tail: 'tuft', hoof: true, charge: true, lead: { horns: 1.5, scar: true, armor: '#7a5a3a', marks: '#e8dcc0' } },
  'charger', 'huge', { hum: 0, int: 0, ag: 'defensive', grp: 'herd', pk: [2, 4], ab: ['stomp'], lab: 'trample', st: { heavy: true, noStagger: true }, dr: [['m_hide', .5, 1, 2], ['m_horn', .3, 1, 1], ['raw_meat', .5, 1, 3]], sig: ['horn', '#e8dcc0'], tags: ['hoofed', 'cattle'],
  info: ['שור הבר הקדום, גבוה כאדם בכתפיים. משאיר אותך במנוחה, עד שאתה קרוב לעדר.', 'The ancient wild ox, as tall as a man at the shoulder. It leaves you alone, until you come near the herd.'] });
S('roadBandit', 'plains', ['שודד דרכים', 'Road Bandit'], 'folk', { s: 1, skin: '#c89a7a', cloth: '#7a3a2a', cloth2: '#5a2a1a', head: 'helm', metal: '#8a7a6a', body: 'rags', weapon: 'sword', shield: 'round', shieldC: '#6a4a2a', shieldF: '#c83a2a', glow: '#ffcf4a', lead: { crest: '#ffd04a', metal: '#c8a040', cape: '#5a1a1a' } },
  'skirm', 'medium', { hum: 1, int: 3, ag: 'opportunistic', grp: 'band', pk: [2, 3], ab: ['wall'], lab: 'rally', st: { guard: { arc: .9, k: .45 }, combo: .35 }, dr: [['m_cloth', .35, 1, 1], ['m_iron', .25, 1, 1], ['drachma', .7, 3, 10]], sig: ['shard', '#8a7a6a'], tags: ['humanoid', 'bandit'],
  info: ['שודדים בקסדות גנובות. מתקפים מאחורי המגן ומכים יחד.', 'Robbers in stolen helmets. They close up behind their shields and strike together.'] });
S('banditSlinger', 'plains', ['קלע השודדים', 'Bandit Slinger'], 'folk', { s: .95, skin: '#b8865a', cloth: '#6a5a3a', cloth2: '#4a3a22', head: 'hood', body: 'rags', weapon: 'sling', glow: '#ffcf4a', lead: { crest: '#c83a2a', metal: '#7a6a5a', cape: '#3a2a1a' } },
  'ranged', 'medium', { hum: 1, int: 3, ag: 'opportunistic', grp: 'band', pk: [1, 3], ab: ['volley'], lab: 'volley', st: { ranged: { kind: 'rock', min: 5, max: 14, cd: 3, windup: .7, mul: .75, kite: true } }, dr: [['m_cloth', .35, 1, 1], ['drachma', .6, 2, 7], ['m_stone', .2, 1, 1]], sig: ['bundle', '#6a5a3a'], tags: ['humanoid', 'bandit', 'ranged'],
  info: ['קלעים שמחפים על השודדים מרחוק. שומרים מרחק ומכוונים לרגליים.', 'Slingers who cover the bandits from afar. They keep their distance and aim for the legs.'] });
S('deserter', 'plains', ['הופליט עריק', 'Deserter Hoplite'], 'folk', { s: 1.05, skin: '#c8987a', cloth: '#8a2a2a', cloth2: '#5a1a1a', head: 'helm', metal: '#a87a3a', body: 'armor', weapon: 'spear', shield: 'tower', shieldC: '#a87a3a', glow: '#ffcf4a', crest: '#c83a2a', lead: { crest: '#ffd04a', metal: '#d8b860', cape: '#8a1a1a' } },
  'tank', 'medium', { hum: 1, int: 3, ag: 'patrol', grp: 'band', pk: [2, 3], ab: ['wall'], lab: 'reinforce', st: { range: 2.4, guard: { arc: 1, k: .3 } }, dr: [['m_bronze', .4, 1, 2], ['m_iron', .3, 1, 1], ['drachma', .5, 3, 8]], sig: ['shard', '#a87a3a'], tags: ['humanoid', 'soldier'],
  info: ['חיילים שברחו ממלחמה והפכו לשודדים. חומת מגנים וחניתות ארוכות.', 'Soldiers who fled a war and turned to robbery. A wall of shields and long spears.'] });
S('plainsAdder', 'plains', ['אפעה השדות', 'Field Adder'], 'worm', { s: .8, n: 9, r: .13, c: '#7a6a3a', d: '#4a3a1a', l: '#c8b880', head: 'viper', stripe: '#3a2a12', glow: '#c8ff60', lead: { crest: '#ffd04a', marks: '#c83a2a' } },
  'ambush', 'tiny', { hum: 0, int: 0, ag: 'defensive', grp: 'pair', pk: [1, 2], lab: 'pull', st: { ambush: { r: 3 }, snare: [.3, 1.5, '#c8ff60'] }, dr: [['m_venom', .35, 1, 1], ['m_scale', .3, 1, 1]], sig: ['scale', '#7a6a3a'], tags: ['snake', 'venomous'],
  info: ['אפעה קטן בעשב הגבוה. נושך כשדורכים עליו, והארס מאט.', 'A small adder in the tall grass. It bites when stepped on, and its venom slows.'] });
S('locust', 'plains', ['ארבה', 'Locust Swarm'], 'bug', { s: .55, kind: 'cicada', c: '#8a8a3a', d: '#5a5a22', l: '#c8c060', wings: 2, wingC: '#e8e8c8', flyer: true, eye: '#c83a2a', glow: '#ffef6a', lead: { crest: '#c83a2a', marks: '#c83a2a' } },
  'flyer', 'tiny', { hum: 0, int: 0, ag: 'aggressive', grp: 'swarm', pk: [4, 6], fly: true, lab: 'cloud', st: { hover: 1.1, zig: 8 }, dr: [['m_chitin', .2, 1, 1]], sig: ['plate', '#8a8a3a'], tags: ['insect', 'flying', 'pest'],
  info: ['ארבה ענק שאוכל את השדות ואת מי שבדרך.', 'Giant locusts that eat the fields and whoever is in the way.'] });
S('grassHare', 'plains', ['ארנבת הערבה', 'Jackalope Hare'], 'beast', { s: .55, len: .8, w: .32, h: .32, c: '#a8906a', d: '#7a6448', l: '#ece2cc', head: 'rodent', horns: 'branch', hornS: .5, hornC: '#d8c8a8', tail: 'stub', lead: { horns: 1.3, marks: '#c83a2a', scar: true } },
  'pounce', 'tiny', { hum: 0, int: 1, ag: 'passive', grp: 'pack', pk: [2, 3], lab: 'howl', st: { leap: { min: 2.5, max: 7, cd: 3, h: 1.6, r: 1.1 } }, dr: [['m_hide', .3, 1, 1], ['raw_meat', .3, 1, 1], ['m_antler', .15, 1, 1]], sig: ['horn', '#d8c8a8'], tags: ['rodent', 'horned'],
  info: ['ארנבות עם קרניים קטנות מסיפורי הרועים. ביישניות, אבל בועטות.', "Little horned hares from the shepherds' tales. Shy, but they kick."] });
