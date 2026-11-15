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
// Dungeons 1-5 are built (1: Rootbound Delve; 2: Kabeiroi Furnace, kabeiroi.js; 3: Vault of the Anemoi, anemoi.js; 4: the
// Drowned Reliquary of Helike and 5: the Starfall Abyss, deep.js and its files). loot: what every clearer gets (DESIGN.md,
// Loot). weakCapS (4 and 5) is the calibration's ceiling for six at the floor (tools/dungeon_calib.mjs).
import { CONTENT, PQ_BOSSES } from './content.js';

const L = (he, en, es) => ({ he, en, es: es ?? en });

// The calibration (tools/dungeon_calib.mjs, run 2026-11-05 on master fbd0d53 + this branch; see DESIGN.md "Calibration"):
//   Boss HP = 6 x reference sustained DPS at the top of the range x 420 s (the four jobs' mean, the 05.11 skill rules,
//   the boss's own uptime). Re-run it after skills-v2 lands and paste the new hp here and in the SQL (one number each).
export const TARGET_S = 420, REF_PARTY = 6;

export const DUNGEONS = [{ id: "rootbound", n: 1, lv: { min: 20, max: 30 }, near: "stymphalos", built: true, ...CONTENT.rootbound, hp: 801500, hpSolo: 0.12, hpX: 4.5, miniHp: 85900, miniS: 45, reward: { exp: 5200, drachma: 900, potion: "potion_hp3", potions: 3, relics: 2, gearLv: 30, epic: 0.3, legendary: 0.04 }, loot: { etc: [["m_stone", 0.6, 2, 4], ["m_iron", 0.5, 1, 3], ["m_spore", 0.4, 1, 3], ["m_crystal", 0.1, 1, 1], ["relic", 0.5, 1, 2]], potions: [["potion_hp3", 0.85, 2, 4], ["potion_mp3", 0.6, 2, 3]], gear: { lvl: [24, 30], chance: 0.55, rarity: { common: 0.83, rare: 0.15, epic: 0.02, legendary: 0 } } }, calib: { reposition: 0.07, transitionS: 3.5, breakEvery: 0, exposedMul: 1.6 } }, { id: "kabeiroi", n: 2, lv: { min: 40, max: 60 }, near: "pylos", built: true, ...CONTENT.kabeiroi, hp: 13885500, hpSolo: 0.06, hpX: 3, miniHp: 1487700, miniS: 45, reward: { exp: 28200, drachma: 1450, potion: "potion_hp4", potions: 3, relics: 3, gearLv: 60, epic: 0.3, legendary: 0.04 }, loot: { etc: [["m_bronze", 0.6, 2, 4], ["m_ember", 0.5, 1, 3], ["m_obsidian", 0.4, 1, 2], ["m_sulfur", 0.45, 2, 4], ["relic", 0.55, 1, 3]], potions: [["potion_hp4", 0.85, 2, 4], ["potion_mp4", 0.65, 2, 3]], gear: { lvl: [52, 60], chance: 0.6, rarity: { common: 0.8, rare: 0.155, epic: 0.04, legendary: 5e-3 } } }, calib: { reposition: 0.08, transitionS: 3.5, breakEvery: 0, exposedMul: 1.6 } }, { id: "anemoi", n: 3, lv: { min: 80, max: 100 }, near: "rhodos", built: true, ...CONTENT.anemoi, hp: 269531600, hpSolo: 0.065, hpX: 3, miniHp: 28878400, miniS: 45, reward: { exp: 189500, drachma: 2550, potion: "potion_hp5", potions: 3, relics: 4, gearLv: 100, epic: 0.32, legendary: 0.05 }, loot: { etc: [["m_feather", 0.6, 2, 5], ["m_ecto", 0.45, 1, 3], ["m_crystal", 0.3, 1, 2], ["m_soul", 0.06, 1, 1], ["m_eye", 0.05, 1, 1], ["relic", 0.6, 2, 3]], potions: [["potion_hp5", 0.85, 2, 4], ["potion_mp5", 0.65, 2, 3], ["potion_hp6", 0.15, 1, 2]], gear: { lvl: [90, 100], chance: 0.65, rarity: { common: 0.78, rare: 0.16, epic: 0.05, legendary: 0.01 } } }, calib: { reposition: 0.1, transitionS: 3.5, breakEvery: 0, exposedMul: 1.5 } }, { id: "helike", n: 4, lv: { min: 120, max: 150 }, near: "kastoria", built: true, ...CONTENT.helike, hp: 1334563500, miniHp: 158876600, miniS: 50, hpSolo: 0.16, hpX: 3, weakCapS: 900, reward: { exp: 432e3, drachma: 6e3, potion: "potion_hp7", potions: 4, relics: 4, gearLv: 150, epic: 0.03, legendary: 2e-3 }, loot: { etc: [["relic", 1, 2, 4], ["cm_moonsilver", 0.6, 2, 5], ["cm_ichor", 0.35, 1, 3], ["serpent_scale", 0.5, 1, 3], ["cm_phoenix", 0.02, 1, 1], ["treasure_map", 0.08, 1, 1]], potions: [["potion_hp7", 1, 2, 4], ["potion_mp7", 0.7, 2, 3]], gear: { lvl: [130, 150], chance: 0.75, rarity: { common: 0.77, rare: 0.177, epic: 0.045, legendary: 8e-3 } } }, calib: { reposition: 0.08, transitionS: 0, breakEvery: 0, exposedMul: 1.5 } }, { id: "starfall", n: 5, lv: { min: 150, max: 200 }, near: "chios", built: true, ...CONTENT.starfall, hp: 2284871700, miniHp: 272008500, miniS: 50, hpSolo: 0.14, hpX: 3, weakCapS: 900, reward: { exp: 723e3, drachma: 1e4, potion: "potion_hp8", potions: 5, relics: 6, gearLv: 200, epic: 0.035, legendary: 5e-3 }, loot: { etc: [["relic", 1, 3, 6], ["cm_ichor", 0.6, 2, 5], ["cm_adamant", 0.3, 1, 3], ["golden_apple", 0.1, 1, 1], ["cm_phoenix", 0.03, 1, 1], ["cm_titan_ember", 0.02, 1, 1]], potions: [["potion_hp8", 1, 3, 5], ["potion_mp8", 0.8, 2, 4]], gear: { lvl: [160, 200], chance: 0.8, rarity: { common: 0.74, rare: 0.202, epic: 0.048, legendary: 0.01 } } }, calib: { reposition: 0.1, transitionS: 0, breakEvery: 0, exposedMul: 1.5 } }];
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
Object.assign(BOSSES, PQ_BOSSES);
for (let c of Object.values(CONTENT)) Object.assign(OBJ, c.obj || {});
