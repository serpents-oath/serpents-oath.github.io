// WEAPONS 200, phase 1 (Roy 16.11: "new weapons: warrior 81 (with shields), archer 40, wizard 47 (with books and orbs), rogue 32;
// make sure it all makes sense, the STATS realistic and not overpowered; every job balanced: the warrior maybe weaker than the
// rogue against bosses, but very tanky"). The RULES of the 200-item catalog (his package: /mnt/project-files/serpents-oath/specs/
// weapons-v1, manifests/SerpentsOath_Weapons_v1.json), as pure data and pure functions: no DOM, no three.js, no import, so node
// (tools/weapons200_gen.mjs, tools/weapons200_sim.mjs, tests/weapons200_data.mjs) and the page read the same numbers.
// Nothing here changes the game: js/weapons200/online.js applies it only with ?weapons200=1 (flags.js), online only.
//
// THE CORRECTED STAT RULE (the balance verdict, tools/weapons200_sim.mjs prints the before / after tables)
// The package's proposed numbers (stats_normal_proposed) grow 1 + .025 (L - 1): linear. The game's items and monsters grow on
// one ladder (js/progress.js lvlGrowth: 7% a level to 100, then 1.5%): a monster's hide is built as weapon x power, so the
// package's level-100 sword (118 attack) would be 1/75 of today's level-100 sword against a level-100 monster, its level-280
// sword 1/100. So no package number is used as it is: every item's stats come from the game's own pipeline (catalog.js
// itemStats: weaponDmgRef(L) x the category's blow x rarity once), at the ITEM's level, with the category factors below.
// What the package does decide is kept: the 200 identities, classes, categories, required levels, names, looks, set links.
//   weapon   power = weaponDmgRef(L) x blowOf(category) x RARITY.power   (blowOf: the category's dps factor over its cadence)
//            atkSpeed = as x (1 + .0005 (L - 1)) x RARITY.atkSpeed      crit = cr x (1 + .001 (L - 1)) x RARITY.crit
//   off hand guard = GEAR_BAL.guardSet(L) x def share x RARITY.power, hp = hpShare(L) x maxHp(L) x hp share x RARITY.power,
//            power = (.03 + .0011 L) x power share (a fraction added to her power), block (shield) = (.01 + .0008 L) x RARITY.power
//   stat     an off hand's primary-stat bonus (charm LUK, orb / book INT) = round(.12 (L - 1)) x RARITY.power: 1.5% of the
//            points a level-L character has (8 a level), the package's own size (charm 260: 29.9 LUK -> 31)
//   needs    the job's own stat needs (js/online/balance.js gearNeeds): primary 5 x (L - 10), secondary 1.2 x L (Legendary x1.25 / 1.5)
//   window   an item exists at every level from its own to the next item of its kind (the last to MAX_LEVEL 300), like every
//            catalog base: it drops / is sold at the level of the place, and its power is that level's (the package's fixed
//            levels with the ladder would leave a level-60 sword at 54% of on-level by 69, and the 8 arrow grades far worse)
export const MAX_LEVEL = 300;
export const RARITY = { normal: { power: 1, atkSpeed: 1, crit: 1 }, epic: { power: 1.35, atkSpeed: 1.15, crit: 1.10 }, legendary: { power: 1.90, atkSpeed: 1.45, crit: 1.35 } }; // (= catalog.js RARITY_MULT, the package's own table: applied once)

// package category -> the game's category. crossbow, orb and book are new kinds (NEW_CATS); the rest exist today
export const CAT_OF = {
  one_hand_sword: 'sword1', one_hand_axe: 'axe1', two_hand_sword: 'sword2', two_hand_axe: 'axe2', shield: 'shield',
  bow: 'bow', crossbow: 'crossbow', arrow_stack: 'arrows', dagger: 'dagger', charm: 'charm',
  wand: 'wand', staff: 'staff', energy_orb: 'orb', levitating_book: 'book',
};
export const CLASS_JOB = { warrior: 'warrior', archer: 'archer', rogue: 'rogue', wizard: 'mage' }; // (the game's job ids)
export const OFF_CATS = new Set(['shield', 'arrows', 'charm', 'orb', 'book']);
// the category factors (dps relative to a one-handed sword; as / cr at item level 1). Every existing row is TODAY's
// (catalog.js CATS, online/jobarms.js JOB_CATS): the verdict found them right. The three new kinds:
//   crossbow  the greatbow's cadence (tempo .6, heavy slow bolts): sustained .98 of a bow, burst from the bolt's size (x1.5 a shot
//             of a bow's), pierce .15 (the share of a foe's guard its bolt ignores: a rule for when monsters carry armour)
//   orb       the damage wizard's off hand from 40: the focus's numbers (+0.5-1% power, a little crit) + INT; NOT the package's
//             +32% magic power (the shield gives the warrior no damage, the charm the rogue ~1%)
//   book      the support wizard's off hand from 40: the same size, its share as healing (heal) instead of crit
export const NEW_CATS = {
  crossbow: { hands: 2, offs: ['arrows'], style: 'greatbow', ranged: true, tempoOf: 'greatbow', reach: 20, dps: .98, as: .03, cr: .05, cleave: 1, pierce: .15, burst: 1.5,
    name: { he: 'קשת צולבת', en: 'Crossbow', es: 'Ballesta' } },
  orb: { hands: 'off', style: null, def: .05, power: .35, crit: .006, name: { he: 'כדור אנרגיה', en: 'Energy Orb', es: 'Orbe de energía' } },
  book: { hands: 'off', style: null, def: .06, power: .35, heal: .08, name: { he: 'ספר מרחף', en: 'Levitating Book', es: 'Libro levitante' } },
};
// the off hands' own shares (today's CATS / JOB_CATS rows, copied so node needs no page): def, hp, power, crit
// THE SHIELD AS THE WARRIOR'S TANK PIECE (the verdict: with today's shield the rogue's LUK evasion makes her the tankier of the two
// against bosses, and the guard cap .6 swallows the shield's guard from ~level 230). Proposed, with a shield in hand (warrior only):
//   hp      its share of the set's health x SHIELD.hp (today .2: +1.8% max HP; proposed 1.0: ~+9%)
//   block   the package's passive block chance, a blow stopped at SHIELD.stop without guarding: .025 + .0002 L (2.7% at 10, 8.1% at
//           280, the package's own curve) x rarity, to SHIELD.cap. Guarding (holding block) stays today's .85 + the shield's bonus
//   cap     her guard cap SHIELD.guardCap instead of catalog.js CAPS.guard .6
export const SHIELD = { hp: 1.0, stop: .85, cap: .12, guardCap: .7, blockChance: (lvl, rarity = 'normal') => Math.min(.12, (.025 + .0002 * lvl) * (RARITY[rarity] || RARITY.normal).power) };
export const OFF_SHARE = {
  shield: { def: .22, hp: .2, block: true }, charm: { def: .05, power: .35, crit: .006 }, arrows: { def: 0, power: .5 },
  orb: NEW_CATS.orb, book: NEW_CATS.book,
};
// ------------------------------------------------------------------ basic-attack parity (Roy 16.11, wsys item 4)
// Roy: "every job except the wizard should hit about the same with a normal attack; each job has its own strengths and weaknesses
// ... the wizard won't hit much with a normal blow, she attacks with a magic hit, a skill that needs very little mana". The reference
// is MapleStory's damage formula: max = (1 + (primary x k + secondary + ATT) / 100) x WeaponAttack x skill%, where each weapon TYPE
// carries a multiplier (classic table, swing / stab: 1H sword 1.5, 2H sword 2.5, 1H axe 2.0 / 1.0, 2H axe 3.0 / 2.0, spear 1.5 /
// 3.5, polearm 3.5 / 1.5, dagger 1.0 / 2.0, claw 2.5, bow 2.5, crossbow 2.5) chosen with the weapon's SPEED so that a slow heavy
// weapon hits harder per blow and the classes' damage over time comes out comparable, and a magician's weapon blow is weak (her
// basic attack is a cheap spell, Magic Claw). Our cadence model already sizes each category's blow from its own combo (catalog.js
// blowOf: a slower combo hits harder), so the per-type multiplier left to set is only what the cadence does not cover:
//   WEAPON_MUL  on the 200's own blow (its catalog base's quality, online.js; tools/weapons200_gen.mjs: data.js st.power), x every
//               blow and skill that rides that weapon (as MapleStory's multiplier). Measured with each job's on-level stats (75% of the
//               points in the primary, 17% in the secondary: DEX gives crit, balance.js STATS) and its off hand (charm / arrows power),
//               a job's simple loadout against the warrior's two-hander (tools/weapons200_sim.mjs table D, levels 10-280):
//                 before   2H sword 1.00, 2H axe 1.01, dagger + charm 1.00-1.01, bow + arrows .91-.98, crossbow + arrows .90-.97 (it
//                          plays as the greatbow: registry.js PLAYS_AS; the DEX crit grows with the level, hence the range)
//                 after    bow x1.06 -> .97-1.04, crossbow x1.07 -> .96-1.04: every simple loadout within +-5% of the two-hander.
//               The trade-offs stay as they are: the 1H sword + shield .93 (less damage, the shield's guard and HP), two one-handers
//               from 70 1.16 x one, two daggers from 110 1.12 x dagger + charm, the heavy shield .95, two two-handers 1.05 (LOADOUTS)
//   BASIC_SPELL the wizard's "normal attack" is her tier's basic spell (online/jobs/mage.js fireBasic: the spark, then Twin Bolt /
//               Triad Bolt / Moonfire / Chaos Shard, or the support path's darts; skills v4 keeps the spark as her basic attack:
//               skillsv4/legacy.js NOT_A_SLOT). It rides the wand's combo (one a blow, ~.99 s, not the .75 s its weight assumes) and the
//               job's knob by tier (magedata.js TIER_MUL: 1 / 1.10 / .80 / .61 / .40, tuned for the skills' growth by tier, which a
//               basic spell does not get), so against the warrior's two-hander it fell from .68 (tier 1) to .36 (tier 5); the support
//               path's .43 to .22. x BASIC_SPELL[tier] (online.js: a basic spell's blow while she holds one of the 200). Roy keeps the
//               wizard out of the parity ("the wizard won't hit much with a normal blow") and the rogue ahead at bosses (the
//               coordinator 16.11; Roy 16.11 18:27: the archer and the rogue the strongest at bosses): each tier's factor is the
//               largest (to the ~.95 parity value) that keeps the damage wizard's solo boss DPS at or under .90 of the rogue's (dagger +
//               charm) at 10 30 50 70 110 180 250 280, her spell counted at its real cadence (tools/weapons200_sim.mjs bossSolo). Her
//               basic spell then: .88 (tier 1), .95 (tiers 2-3), .70 (tier 4), .38 (tier 5) of the two-hander; the support path keeps its share of it. Her wand's own swing stays weak (.40 of the two-hander: the wand's
//               dps .45). Its mana is today's (3 / 4 / 5 / 6 / 7 a cast)
export const WEAPON_MUL = { sword1: 1, axe1: 1, sword2: 1, axe2: 1, dagger: 1, bow: 1.06, crossbow: 1.07, wand: 1, staff: 1 };
export const BASIC_SPELL = { 1: 1.29, 2: 1.17, 3: 1.51, 4: 1.37, 5: 1.08 };
//   ARCHER_BOSS Roy 16.11 18:27: "the archer and the rogue the strongest against bosses, weaker at AOE; the boss strength from the
//               single-target attacks". Her bow / crossbow's blows (basic and skill) against a boss or an elite only x this factor by
//               her level (linear between the anchors; online.js: the items' per-target pre, so a pack of trash is as before). Each
//               anchor puts her solo boss DPS with the bow on the rogue's (dagger + charm) at that level (tools/weapons200_sim.mjs
//               table D: 10 30 50 70 110 180 250 280, and 40 / 300 for the ends of the band); the crossbow keeps its trade-off
//               (x1.07 a blow, the greatbow's cadence: ~.95 of the bow at bosses). The warrior stays under both
//               Folded into skills v4 (the coordinator 16.11: one owner, no double boost): the archer's boss strength is the skills'
//               level curve's (js/skillsv4/curve.js V4_K, decisions.js ROLE), so this stays 1 at every level (the hook in online.js kept)
export const ARCHER_BOSS = [[10, 1], [300, 1]];
export function archerBossK(level) {
  const L = Math.max(1, +level || 1), A = ARCHER_BOSS;
  if (L <= A[0][0]) return A[0][1];
  for (let i = 1; i < A.length; i++) if (L <= A[i][0]) { const [l0, k0] = A[i - 1], [l1, k1] = A[i]; return k0 + (k1 - k0) * (L - l0) / (l1 - l0); }
  return A[A.length - 1][1];
}
export const isBossFoe = (e) => !!e && !!(e.boss || e.elite || e.T?.boss || e.T?.elite);
export const weaponMul = (cat) => WEAPON_MUL[cat] ?? 1;
export const basicSpellK = (tier) => BASIC_SPELL[Math.max(1, Math.min(5, tier | 0))] || 1;
export const STAT_BONUS = { charm: 'luk', orb: 'int', book: 'int' }; // the off hand's stat (the package's charm DEX is folded into LUK: the rogue's primary)
export const statBonus = (lvl, rarity = 'normal') => Math.round(.12 * (Math.max(1, lvl) - 1) * (RARITY[rarity] || RARITY.normal).power);

// ------------------------------------------------------------------ the loadouts (the package's equip_rules, checked against the game)
// A loadout = what is in each hand. K: what it deals over a fight against the same items held the simple way (the weapon's own
// blow x K at the loadout's cadence). The live ones (marked live) are today's numbers (catalog.js DUAL_EDGE_1H, MASTERY_DMG,
// DUAL_EDGE_DAGGER). The levels are the PACKAGE's; where the game has another today it is in `live` (Roy decides: see the report).
export const UNLOCK = {
  dual1h: 70,           // warrior: two one-handers, one in each hand (package 70 = today's GRIP_LEVEL 70)
  heavyShield: 180,     // warrior: a two-hander in one hand beside a shield (package 180; TODAY 70, combat93, Roy 11.11)
  dual2h: 180,          // warrior: a two-hander in each hand (package 180; does not exist today)
  dualDagger: 110,      // rogue: two daggers (package 110; TODAY 70, combat93)
  wizardOff: 40,        // wizard: an off hand (orb / book) and the path split (package 40 = the second job's level today)
};
export const LIVE_UNLOCK = { dual1h: 70, heavyShield: 70, dual2h: null, dualDagger: 70, wizardOff: null };
// sustained damage of a loadout relative to the class's simple loadout of the same level (the verdict's targets, Roy's roles:
// the rogue's dual daggers are the strongest single-target loadout of all; the warrior's best stays under it and keeps a shield
// option that trades ~10% for the most survivability in the game)
export const LOADOUTS = {
  warrior: {
    sword_shield: { main: ['sword1', 'axe1'], off: ['shield'], from: 1, edge: 1, live: true },
    two_hand: { main: ['sword2', 'axe2'], off: [], from: 1, edge: 1, live: true },
    dual_1h: { main: ['sword1', 'axe1'], off: ['sword1', 'axe1'], from: UNLOCK.dual1h, edge: 1.16, vs: 'sword_shield', live: true }, // (catalog.js DUAL_EDGE_1H: two equal one-handers = 1.16 x one)
    heavy_shield: { main: ['sword2', 'axe2'], off: ['shield'], from: UNLOCK.heavyShield, edge: .95, vs: 'two_hand', live: false }, // TODAY: MASTERY_DMG .85 in a one-hander's rhythm = .79 of a sword + shield (weaker than the simple loadout); proposed .95 x the two-hander held in both hands
    dual_2h: { main: ['sword2', 'axe2'], off: ['sword2', 'axe2'], from: UNLOCK.dual2h, edge: 1.05, vs: 'two_hand', live: false }, // NEW: +5% over the two-hander held in both hands (package: +12-25%)
  },
  rogue: {
    dagger_charm: { main: ['dagger'], off: ['charm'], from: 10, edge: 1, live: true },
    dual_dagger: { main: ['dagger'], off: ['dagger'], from: UNLOCK.dualDagger, edge: 1.15, vs: 'dagger_charm', live: true }, // (today 1.12: DUAL_EDGE_DAGGER; package: "higher than dagger + charm")
  },
  archer: {
    bow: { main: ['bow'], off: ['arrows'], from: 10, edge: 1, live: true },
    crossbow: { main: ['crossbow'], off: ['arrows'], from: 10, edge: 1, live: false },
  },
  wizard: {
    free: { main: ['wand', 'staff'], off: [], from: 10, to: UNLOCK.wizardOff - 1, edge: 1, live: true },
    damage: { main: ['wand'], off: ['orb'], from: UNLOCK.wizardOff, path: 'damage', edge: 1, live: false },
    support: { main: ['staff'], off: ['book'], from: UNLOCK.wizardOff, path: 'support', edge: 1, live: false },
  },
};
// the ONE arrow pool of bow and crossbow (the package's 8 grades). The shot's power is the BOW's (combined, as today: a bow alone
// is 15%, weaponstats.js BOW_OWN); the arrow's grade takes ARROW.step off for each grade it is under the best one the
// archer's level allows (floor ARROW.floor), so arrows matter but never decide the fight. Consumption: today arrows never run
// out (jobs spec 6.2a); the package asks 1 a shot and stacks of 500, a server-side count. Phase 2 (decided 16.11): the 200's own
// arrows are counted so (play.js; migration 20261219100000_weapons200_arrows.sql), today's arrows are not
export const ARROW = { grades: [10, 20, 40, 60, 100, 140, 200, 260], step: .03, floor: .85, stack: 500, perShot: 1 };
// wsys (the coordinator 16.11): the 200's arrows are SOLD for drachmas, server-checked (migration 20261221100000_weapons200_arrows_shop.sql
// private.w200_arrow_price: the same rule), where the weapons of their level are sold (sources.js). An arrow of a kind of level L costs
// max(1, round(1 + L / 25)) drachmas (1 at 10, 3 at 40, 5 at 100, 11 at 260; a full stack of 500 at 260: 5500), about what a kill of
// that level pays for the shots it takes (monsterdb.js: a kill's coin grows 1 + .08 L); Roy may move it
export const arrowPrice = (lvl) => Math.max(1, Math.round(1 + Math.max(1, lvl | 0) / 25));
export function arrowFactor(arrowLvl, heroLvl) {
  if (!arrowLvl) return 0; // (no arrows: the bow's own 15% close blow, as today)
  const G = ARROW.grades, best = G.filter((g) => g <= heroLvl).length, mine = G.filter((g) => g <= arrowLvl).length;
  return Math.max(ARROW.floor, 1 - ARROW.step * Math.max(0, best - mine));
}

// what may be held: { ok, why } for a class at a level (path: the wizard's 'damage' | 'support' from 40). cat ids are the game's.
// The level rules are the package's (UNLOCK). Phase 2 (the coordinator's decisions 16.11) applies them in play, for a hold with one of
// the 200 in it, through catalog.js setHands (hands.js); today's items held together keep the game's own rules (LIVE_UNLOCK).
export function canHold(cls, level, main, off = null, path = null) {
  const L = level | 0, H = LOADOUTS[cls]; if (!H) return { ok: false, why: 'class' };
  const mine = Object.entries(H).filter(([, x]) => x.main.includes(main));
  if (!mine.length) return { ok: false, why: 'kind' };
  if (!off) return { ok: true, loadout: mine[0][0] }; // (an empty off hand is always allowed; the item's own level is canWield's)
  let fail = null;
  for (const [id, x] of mine) {
    if (!x.off.includes(off)) continue;
    if (L < x.from) { fail ||= { ok: false, why: 'level', need: x.from, loadout: id }; continue; }
    if (x.to && L > x.to) continue;
    if (x.path && path && x.path !== path) { fail ||= { ok: false, why: 'path', loadout: id }; continue; }
    return { ok: true, loadout: id };
  }
  return fail || { ok: false, why: 'kind' };
}

// the package's set links (levels 200+): kept as data only, no armour is made in this phase
export const setLinkOk = (row) => row.lvl < 200 ? !row.set : !!row.set && +row.set.split('-').pop() === row.lvl;
