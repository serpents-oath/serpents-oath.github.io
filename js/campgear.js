// Roy 03.12 (Opus list items 1-4, CAMPAIGN ONLY: "אך ורק בקמפיין"): the campaign's own weapons and sets.
//   "At the start keep the spear exactly as now, but play with the campaign weapons specifically." "The campaign gets EXCLUSIVE
//   weapons, not online's: one obtained right after finishing each chapter, plus 2 more per chapter bought along the levels or
//   obtained from monsters / caves." "Sell relevant sets conveniently across the map." "The weapon numbers make little sense;
//   monsters are a bit hard to kill, fights should flow more."
// Design source: SerpentsOath_Campaign_Equipment.{md,json} (60 weapons CAM_Wxxx, 60 sets CAM_Sxxx) bound to the real campaign by
// tools/campgear_data.mjs -> js/campgear/data.js (the audit: /mnt/project-files/serpents-oath/opus-1203/AUDIT.md).
// main.js installs this on the campaign's page only (never online), before the hero is made, so a save's CAM items resolve.
//
// WEAPONS  60 records registered in weapons.js WEAPONS (not enumerable: no list of the catalog sees them), classified in
//          catalog.js HEIRLOOMS (spear2 / sword2 / dualSword: two-handed spear, great sword, a pair of short blades: what V carries;
//          only for their category: dispose.js / toss.js read camFind, so the optional ones are sold and dropped like any find; a chapter's
//          reward stays a keepsake, as the story's gifts).
//          STRENGTH: attuned. The campaign's chapters 5-20 make their foes at her own level (campaign/chapter.js C.lv), so a weapon of a
//          fixed level would go blunt as she grows; a CAM weapon's blow is a Normal catalog weapon of its category at HER level
//          (catalog.js itemStats) x its place on the ladder (TIER: the package's 15-200 levels, a later chapter's always stronger),
//          read through getters, so the tooltip, the shop and the blow always agree and follow every level-up. Its required level is
//          its chapter's level (data.js lvl): a chapter's reward never waits for a level (the package's "no story reward lockout").
//          Roy 05.12 (no levels in the campaign): that level is the hidden power of its chapter (campttk.js POWER), and her own level
//          is her chapter's power, so an item opens with its chapter ("Unlocks after chapter N") and a later chapter's is stronger.
//          rpg.js weaponEdge reads w.attune (her level), so an attuned weapon is never blunted.
// SETS     60 x 3 pieces (CAM_Sxxx_HELMET / _ARMOR / _BOOTS; no wings: her level never reaches 150) in GEAR, the same attuned
//          way (a Normal catalog piece of the slot at her level). The set's 2- and 3-piece bonuses (data.js bonus) through
//          catalog.js setEquipHook (power / defense / crit / move / regen) and the passives hooks below (the rest).
// SOURCES  (all once per save, by flags cg_*; a reload never pays twice, a missed one is paid when the poll sees its condition)
//          chapter reward  the chapter finished (story.js ran past it; chapter 20: before the last judge, at c20_stair)
//          shop            every campaign weaponsmith (weapons) and armourer (sets) sells the shop items of the chapters she reached
//          quest           chapters 5-20: the chapter's side errands (cN_q1 weapon, cN_q2 set; chapter 20: c20_q1 both);
//                          chapters 1-4: existing town quests of the chapter's level band (QUEST_SRC)
//          monster_drop    a regular monster she fells, once she is in that chapter or past it: 4% (an elite 20%), certain by the 30th
//          boss_drop       the chapter's boss (5-20: campaign/chapter.js C.boss ends; 1-4: any boss she fells from that chapter on)
//          caves           a cave chest pays a monster-drop weapon of a reached chapter she lacks (30%); the Mimic's cave always does
// SIDE     Roy 05.12 (side quests, sidequests.js): data.js X, the side quests' own pieces (5 weapons X.W, 10 capes X.C, 1 helmet
//          X.P), registered like the rest (attuned, src 'side': never in a shop, drop or chest pool; campGear.W stays the 60). A
//          weapon sits at its chapter's reward rank but one rarity under it (the story's reward stays stronger); a cape (back slot)
//          or the helmet at the chapter's shop set rank. A Heroes' Trial cape (tiers) is registered in three grades (sideId:
//          _E Epic, _L Legendary) for the save's difficulty tier. Capes are modelled by campgear/capes.js (gear_capes.js cut).
// ONLINE   untouched: nothing here runs there and every hook it sets is null online (drops.js, shops.js, passives.js, catalog.js).
// Cost (PERFORMANCE_RULES.md): no per-frame work but one compare (the roll / guard clock); the sources poll at 2 Hz on integers and
// sets; models are cut from the existing kits (one material set per item, batched like every weapon), icons are baked data URLs.
import { L } from './text.js';
import { t } from './i18n.js';
import { WEAPONS, GEAR, KIT, EXTRA_ICONS, CRIT_BASE, tierOf } from './weapons.js';
import { CATS, HEIRLOOMS, itemStats, styleRate, BLOW_SLOW, setEquipHook } from './catalog.js';
import { drachmaPrice, setCampArms } from './drops.js';
import { CAMP as PASS } from './passives.js';
import { bless } from './skillbook.js';
import { PLACES } from './terrain.js';
import { W as WD, S as SD, X as XD } from './campgear/data.js';
import { capeBuilder } from './campgear/capes.js'; // (Roy 05.12: the side quests' capes)
import { ICONS } from './campgear/icons.js';

// ---------------------------------------------------------------------------------------------- the numbers (campgear E)
// TIER: a weapon's blow over a Normal catalog weapon of her level. rank 0 (the first chapter's first item) .. 1 (the last chapter's
// best). The chapter's reward (a relic) a step over its two optional ones. Tuned by tests/campgear_ttk.mjs (the before / after table
// is in the ledger): before, the story's own weapons ran out at chapter 4 (the Tide Trident: 7.6 blows for a regular monster of her
// level at 14, 10.8 at 20, 30 at 36); now a regular monster of her level falls in about 2-3 blows on HERO to the weapon of her chapter
// all the way, as an on-level weapon of the old shops did. Not slower: chapter 1's weapons start just over the story's first sword
// (Roy 27.11: every weapon she gets is a bit stronger than the one before), and a later chapter's is always the stronger at any level.
export const TIER = { base: .94, span: .08, rarity: { legendary: .04, epic: .02, rare: 0 } };
export const tierK = (d) => TIER.base + TIER.span * d.rank + (TIER.rarity[d.rarity] || 0);
// Roy 05.12 ("the weapon she gets is necessarily better than the one before"): a pair of short blades strikes about 12% less a
// second than a spear or a great sword of the same level and place (catalog.js, its quicker, lighter blows), so a chapter's paired
// reward fell under the one before it. Its blows x CAT_DPS bring the three families level (tests/camp_ttk2.mjs D: every chapter's
// weapon hits harder a second than the last). tierK (the ladder) is unchanged.
export const CAT_DPS = { dualSword: 1.14 };
const ARM_TIER = { base: 1, span: .35 }; // a set piece over a Normal catalog piece of her level (shop .. boss)
const RAR_SET = { shop: 'rare', quest: 'epic', monster_drop: 'epic', boss_drop: 'epic' };
const PIECES = [['HELMET', 'helmet', 'head'], ['ARMOR', 'body', 'body'], ['BOOTS', 'boots', 'feet']];
export const CHANCE = { kill: .04, elite: .2, pity: 30, cave: .3, boss: .35 };
const DROP_WINDOW = 1; // Roy 10.12: monster and cave drops of the chapter she is in and the one before it (the older ones stay in the shops)
// chapters 1-4 have no side errands of their own: their quest items come with a town quest of the chapter's level band, once
export const QUEST_SRC = { 1: { set: 'q_lyre' }, 2: { weapon: 'q_rose', set: 'q_snakes' }, 3: { set: 'q_spring' }, 4: { weapon: 'q_nestor', set: 'q_games' } };

const WBY = new Map(WD.map((d) => [d.id, d])), SBY = new Map(SD.map((d) => [d.id, d]));
const mix = (a, b, k) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
// the kits' palette (gearkit.js: m main, mL light, mD dark, a accent, aL accent light, c cloth, l leather, g glow) from the four colours
const palOf = ([m, a, c, g]) => ({ m, mL: mix(m, '#ffffff', .35), mD: mix(m, '#000000', .4), a, aL: mix(a, '#ffffff', .4), c, l: mix(c, '#1a120c', .55), g });
const FAM_HE = { spear: 'חנית', greatsword: 'חרב גדולה', dual_blades: 'זוג להבים קצרים' }, FAM_EN = { spear: 'Spear', greatsword: 'Greatsword', dual_blades: 'Paired short blades' };
const ON = { nth: L('כל מכה שלישית שפוגעת', 'Every third landed blow'), roll: L('המכה הראשונה אחרי גלגול', 'The first blow after a roll'), hurt: L('המכה הראשונה אחרי שספגת מכה או הגנת', 'The first blow after you are struck or guard'),
  heavy: L('מכה כבדה או מכת סיום', 'A heavy or finishing blow'), first: L('המכה הראשונה באויב חדש', 'The first blow on a new foe'), flank: L('מכה מהצד או מאחור', 'A blow from the side or behind'),
  same: L('מכה שלישית ברצף באותו אויב', 'A third blow in a row on one foe'), alt: L('כל מכה שנייה', 'Every second blow'), crit: L('מכה קריטית', 'A critical blow'), low: L('מכה באויב שנותרו לו מעט חיים', 'A blow on a foe low on life') };
const FX = { strike: L('משחררת מכה נוספת', 'releases an extra strike'), burn: L('מציתה את האויב', 'sets the foe burning'), slow: L('מאטה את האויב לרגע', 'slows the foe a moment'), heal: L('מרפאת אותך מעט', 'heals you a little'),
  haste: L('מאיצה את צעדייך לרגע', 'quickens your step a moment'), ward: L('מקטינה לרגע את הנזק שתספגי', 'softens the next blows you take'), bleed: L('פותחת פצע מדמם', 'opens a bleeding wound') };
const SRC_TX = { chapter_reward: (ch) => L(`פרס סיום פרק ${ch}`, `Reward for finishing chapter ${ch}`), shop: (ch) => L(`נמכר אצל הנפחים מפרק ${ch}`, `Sold by the weaponsmiths from chapter ${ch}`),
  quest: (ch) => L(`פרס משימת צד של פרק ${ch}`, `A side errand's reward in chapter ${ch}`), monster_drop: (ch) => L(`נופל ממפלצות ובמערות מפרק ${ch}`, `Dropped by monsters and found in caves from chapter ${ch}`),
  boss_drop: (ch) => L(`שלל הבוס של פרק ${ch}`, `The spoils of chapter ${ch}'s boss`),
  side: (ch) => L(ch >= 20 ? 'פרס משימת רשות אחרי פרק 20' : `פרס משימת רשות אחרי פרק ${ch - 1}`, ch >= 20 ? 'An optional story quest after chapter 20' : `An optional story quest after chapter ${ch - 1}`) }; // (Roy 05.12: the side quests, js/sidequests.js)
const SET_SRC_TX = { ...SRC_TX, shop: (ch) => L(`נמכר אצל השריונאים מפרק ${ch}`, `Sold by the armourers from chapter ${ch}`), monster_drop: (ch) => L(`נופל ממפלצות מפרק ${ch}`, `Dropped by monsters from chapter ${ch}`) };
const BONUS_TX = { atk: ['נזק', 'damage'], stagger: ['נזק במכות כבדות', 'heavy-blow damage'], def: ['הגנה', 'defense'], guardDr: ['פחות נזק נספג', 'less damage taken'], move: ['מהירות תנועה', 'move speed'],
  dodgeRec: ['מהירות אחרי גלגול', 'speed after a roll'], regen: ['התחדשות חיים', 'life regeneration'], healIn: ['ריפוי שמתקבל', 'healing received'], crit: ['סיכוי קריטי', 'crit chance'],
  critDmg: ['נזק קריטי', 'crit damage'], heavy: ['נזק במכות כבדות', 'heavy-blow damage'], counter: ['נזק במכת נגד', 'counter-blow damage'], flank: ['נזק מהצד', 'flank damage'], lowDr: ['הגנה כשהחיים נמוכים', 'defense at low life'], postDodge: ['נזק אחרי גלגול', 'damage after a roll'] };
export const isCam = (id) => typeof id === 'string' && /^CAM_[WS]\d{3}/.test(id);
export const setOf = (id) => (isCam(id) ? SBY.get(id.replace(/_(HELMET|ARMOR|BOOTS)$/, '')) || null : null);

let G = null; // the game (set by installCampGear)
const heroL = () => Math.max(1, G?.hero?.level || 1);

// ---------------------------------------------------------------------------------------------- weapon records
// (camFind: sold and dropped like any find; a chapter's reward is a keepsake, as the story's gifts)
function weaponRecord(d) {
  const C = CATS[d.cat], K = tierK(d) * (CAT_DPS[d.cat] || 1), cache = { L: -1 };
  const at = () => { const lv = Math.max(d.lvl, heroL()); if (cache.L !== lv) { const st = itemStats({ cat: d.cat }, lv, 'normal'); cache.L = lv; cache.dmg = Math.round(st.power * K * 10) / 10; cache.as = st.atkSpeed; cache.cr = st.crit; } return cache; };
  const pas = { he: `${ON[d.pas.on].he}: ${FX[d.pas.fx].he}.`, en: `${ON[d.pas.on].en} ${FX[d.pas.fx].en}.` };
  const w = { id: d.id, cat: true, camGear: true, camFind: !d.reward, base: d.id, model: d.id, baseId: d.id, family: null, weaponType: d.cat, grade: 0, rarity: d.rarity, origin: d.rarity,
    minLevel: d.lvl, ilvl: d.lvl, style: C.style, reach: C.reach, element: null, trail: [d.pal[3], d.pal[1]], specials: [], twoHanded: C.hands !== 1, shield: null, cleave: C.cleave + (d.rarity === 'legendary' ? 1 : 0),
    special: { type: 'family', he: pas.he, en: pas.en }, chapter: d.ch,
    name: L(d.he, d.en), desc: L(`${FAM_HE[d.family]} מפרק ${d.ch}. ${pas.he}`, `${FAM_EN[d.family]} of chapter ${d.ch}. ${pas.en}`),
    source: (d.reward ? SRC_TX.chapter_reward : SRC_TX[d.src])(d.ch) };
  Object.defineProperties(w, {
    attune: { get: () => Math.max(d.lvl, heroL()), enumerable: true },
    tier: { get: () => tierOf(Math.max(d.lvl, heroL())), enumerable: true },
    dmg: { get: () => at().dmg, enumerable: true },
    speed: { get: () => Math.round(C.tempo * (1 + at().as) * 1e4) / 1e4, enumerable: true },
    crit: { get: () => Math.round((CRIT_BASE + at().cr) * 1e4) / 1e4, enumerable: true },
    dps: { get: () => Math.round(at().dmg * styleRate(C.style, C.tempo * (1 + at().as)) * 1e4) / 1e4, enumerable: true },
    skill: { get: () => Math.round(at().dmg * styleRate(C.style, C.tempo, BLOW_SLOW) / styleRate('blade', 1, BLOW_SLOW) * (C.skillK || 1) * 1e4) / 1e4, enumerable: true },
  });
  return w;
}
function pieceRecord(s, [suf, cat, slot]) {
  const id = `${s.id}_${suf}`, K = ARM_TIER.base + ARM_TIER.span * Math.min(1, (s.rec - 20) / 180), cache = { L: -1 };
  const x = { id, slot, camGear: true, camFind: true, camSet: s.id, base: id, model: id, baseId: id, grade: 0, rarity: RAR_SET[s.src], minLevel: s.lvl, ilvl: s.lvl, color: s.pal[0], tint: null, affixes: [], authBonus: {}, chapter: s.ch,
    name: L(`${s.he}: ${{ HELMET: 'קסדה', ARMOR: 'שריון', BOOTS: 'מגפיים' }[suf]}`, `${s.en.replace(/ Set$/, '')} ${{ HELMET: 'Helm', ARMOR: 'Armor', BOOTS: 'Boots' }[suf]}`),
    desc: L(`חלק מ${s.he} (פרק ${s.ch}). ${setText(s).he}`, `A piece of the ${s.en} (chapter ${s.ch}). ${setText(s).en}`), source: SET_SRC_TX[s.src](s.ch) };
  Object.defineProperty(x, 'bonus', { enumerable: true, get: () => { const lv = Math.max(s.lvl, heroL()); if (cache.L !== lv) { const st = itemStats({ cat }, lv, 'normal'); cache.L = lv; cache.b = {}; if (st.defense) cache.b.guard = st.defense * K; if (st.hp) cache.b.hp = Math.round(st.hp * K); if (st.power) cache.b.power = st.power * K; if (st.move) cache.b.speed = st.move * K; if (st.crit) cache.b.crit = st.crit * K; if (st.atkSpeed) cache.b.atkSpeed = st.atkSpeed * K; } return cache.b; } });
  return x;
}
// Roy 05.12 (side quests): a side quest's cape or single piece (data.js X.C / X.P). Attuned like a set piece (a Normal catalog piece of
// its slot at her level, never under its own chapter's), x its chapter's place on the ladder (the chapter's shop set's rank, so it is no
// stronger than what that chapter sells), plus its own perk (catalog.js itemStats perk: a cape's small extra). A Heroes' Trial cape
// (tiers) is made in three grades, ids <id>, <id>_E, <id>_L (sidequests.js picks one by the save's difficulty tier: N5).
const GRADE_SUF = ['', '_E', '_L'], GRADE_RAR = ['normal', 'epic', 'legendary'], GRADE_OLD = ['rare', 'epic', 'legendary'];
export const sideId = (id, gr = 0) => id + GRADE_SUF[gr | 0];
const SLOT_OF = { wings: 'back', helmet: 'head' }, SLOT_HE = { wings: 'גלימה', helmet: 'כובע' }, SLOT_EN = { wings: 'A cape', helmet: 'A hat' };
function sideRecord(d, cat, gr) {
  const id = sideId(d.id, gr), K = ARM_TIER.base + ARM_TIER.span * d.rank, def = { cat, tilt: d.tilt || {}, perk: d.perk ? { [d.perk]: 1 } : null }, cache = { L: -1 };
  const x = { id, slot: SLOT_OF[cat], camGear: true, camFind: true, camSide: d.id, base: id, model: id, baseId: id, grade: gr, rarity: GRADE_OLD[gr], origin: GRADE_OLD[gr], minLevel: d.lvl, ilvl: d.lvl,
    color: d.pal[0], tint: null, affixes: [], authBonus: {}, chapter: d.ch, name: L(d.he, d.en),
    desc: L(`${SLOT_HE[cat]} ממשימת רשות של הסיפור.`, `${SLOT_EN[cat]} from an optional story quest.`), source: SRC_TX.side(d.ch) };
  Object.defineProperty(x, 'bonus', { enumerable: true, get: () => {
    const lv = Math.max(d.lvl, heroL()); if (cache.L === lv) return cache.b;
    const st = itemStats(def, lv, GRADE_RAR[gr]), b = {}; cache.L = lv; cache.b = b;
    if (st.defense) b.guard = st.defense * K; if (st.hp) b.hp = Math.round(st.hp * K); if (st.power) b.power = st.power * K; if (st.crit) b.crit = st.crit * K;
    if (st.atkSpeed) b.atkSpeed = st.atkSpeed * K; if (st.move) b.speed = st.move * K; if (st.block) b.block = st.block * K;
    for (const [k, v] of Object.entries(st.extra)) b[k] = (b[k] || 0) + v;
    return b;
  } });
  return x;
}
export function setText(s) {
  const he = s.bonus.map(([n, k, v]) => `${n} חלקים: ${BONUS_TX[k][0]} +${v}%`).join(' · '), en = s.bonus.map(([n, k, v]) => `${n} pieces: ${BONUS_TX[k][1]} +${v}%`).join(' · ');
  return { he, en };
}

// ---------------------------------------------------------------------------------------------- models (in the game's procedural style)
// A weapon is cut from one of the catalog's set kits (gearkit.js: blade, guard, pommel, spear head, haft in that kit's language)
// in the item's OWN colours, plus its own motif parts from the package's description (a pennant, laurel, prongs, a halberd blade,
// wings, a crescent, rings, a crown ...). Built once per item and batched like every weapon (rigbatch.js), no new material kinds.
const SWORD_K = { sword2: { len: 1.28, w: .074, gl: 1.9, gs: 1.35, two: true }, dualSword: { len: .62, w: .042, gl: .9, gs: .9, dual: true } };
function motif(g, d, P) {
  const { box, ball, cone, seg, flat, glowPlate, torusGeo, M, noOL, leafAt, HP } = KIT, spear = d.cat === 'spear2', two = d.cat === 'sword2';
  const zH = spear ? 1.45 : two ? 1.45 : .7, zG = spear ? 1.4 : .17, s = two ? 1.3 : spear ? 1 : .8; // the head's root / the guard, and the scale
  const few = d.cat === 'dualSword'; // (a pair is built twice: half the small parts, PERFORMANCE_RULES.md)
  for (const m of d.motifs) switch (m) {
    case 'pennant': if (spear) { const f = flat(g, [[0, 0], [.34, -.06], [.28, .02], [.36, .1], [0, .12]], .012, P.c); f.position.set(.03, 0, zG - .18); } else flat(g, [[0, 0], [.16, -.2], [.22, -.4], [.06, -.3]], .012, P.c).position.set(.04 * s, 0, zG - .02); break;
    case 'ribbon': for (const sx of [-1, 1]) seg(g, [0, 0, zG - .02], [sx * .1 * s, -.03, zG - .3 * s], .012, .02, P.c, 4); break;
    case 'laurel': case 'leaf': for (let i = 0; i < (few ? 2 : 4); i++) for (const sx of [-1, 1]) leafAt(g, sx * .03, 0, zG - .05 - i * .05 * s, sx * .9, .5, .09 * s, m === 'laurel' ? '#6a9a44' : P.a); break;
    case 'thorn': for (let i = 0; i < (few ? 3 : 6); i++) { const a = i * 2.1; cone(g, .012, .06 * s, P.a, Math.cos(a) * .04, Math.sin(a) * .04, zG - .1 - i * .08 * s, 4).rotation.set(HP, 0, a); } break;
    case 'chain': for (let i = 0; i < (few ? 3 : 5); i++) { const r = M(g, torusGeo(.025 * s, .007), P.mD, .05 * s, -.02, zG - .06 - i * .045 * s); r.rotation.y = i % 2 ? HP : 0; } break;
    case 'crown': for (let i = 0; i < (few ? 3 : 5); i++) { const a = few ? -.5 + i * .5 : -1 + i * .5; cone(g, .016 * s, .07 * s, P.a, Math.sin(a) * .12 * s, 0, zG + .02 + Math.cos(a) * .03, 4).rotation.x = -HP; } break;
    case 'prongs': if (spear) for (const sx of [-1, 1]) { seg(g, [0, 0, zH], [sx * .1, 0, zH + .14], .016, .014, P.m, 5); seg(g, [sx * .1, 0, zH + .14], [sx * .1, 0, zH + .42], .014, .004, P.mL, 5); } break;
    case 'halberd': if (spear) { const b = flat(g, [[0, -.02], [.24, -.1], [.3, .06], [.2, .16], [0, .1]], .02, P.mL); b.position.set(.02, 0, zH + .06); cone(g, .02, .14, P.a, -.08, 0, zH + .1, 4).rotation.z = HP; } break;
    case 'wing': for (const sx of [-1, 1]) { const w = flat(g, [[0, 0], [.12, -.04], [.2, .03], [.12, .05], [.05, .08]], .012, P.mL); w.position.set(sx * .04 * s, 0, zG); w.scale.set(sx * s, 1, s); } break;
    case 'crescent': { const c = M(g, torusGeo(.09 * s, .016, Math.PI * 1.3), P.mL, 0, 0, zG + (spear ? .2 : .05)); c.rotation.x = HP; } break;
    case 'orb': noOL(ball(g, .045 * s, P.g, 0, 0, zG + (spear ? .2 : .05), 1, { basic: true, noShadow: true })); break;
    case 'rings': for (let i = 0; i < 3; i++) { const r = M(g, torusGeo(.06 + i * .025, .008), P.a, 0, 0, zH + .05 + i * .1); r.rotation.x = HP + i * .4; } break;
    case 'disc': { const c = ball(g, .05 * s, P.a, 0, 0, zG + .01, 1); c.scale.set(1, .35, 1); noOL(ball(g, .022 * s, P.g, 0, .02, zG + .01, 1, { basic: true, noShadow: true })); } break;
    case 'gem': noOL(ball(g, .028 * s, P.g, 0, .02, zG, 1, { basic: true, noShadow: true })); break;
    case 'head': { const h = ball(g, .045 * s, P.a, 0, 0, zG - .03, 1); h.scale.set(1, .9, 1.2); for (const sx of [-1, 1]) cone(g, .014 * s, .05 * s, P.a, sx * .03 * s, .03, zG - .02, 4).rotation.x = -.6; } break;
    case 'shell': { const sh = flat(g, [[0, 0], [.07, .05], [.06, .1], [0, .12], [-.06, .1], [-.07, .05]], .014, P.aL); sh.position.set(0, .02, zG - .04); sh.scale.setScalar(s); } break;
    case 'star': for (let i = 0; i < 3; i++) noOL(cone(g, .02, .05, P.g, (i - 1) * .06 * s, .02, zH - .2 + i * .1, 4, { basic: true, noShadow: true })); break;
    case 'flower': for (let i = 0; i < 5; i++) { const a = i * 1.257; ball(g, .016 * s, P.a, Math.cos(a) * .03 * s, .01, zG + Math.sin(a) * .03 * s, 0); } break;
    case 'flame': for (let i = 0; i < 3; i++) noOL(cone(g, .02 * s, .1 * s, P.g, (i - 1) * .04, .02, zG + .06, 4, { basic: true, noShadow: true })); break;
    case 'column': box(g, .06 * s, .06 * s, .24 * s, P.mL, 0, 0, zG - .14 * s); break;
    case 'crystal': noOL(cone(g, .03 * s, .16 * s, P.g, 0, .03, zG + .1, 5, { basic: true, noShadow: true })).rotation.x = -HP; break;
    case 'lantern': { const l = ball(g, .035 * s, P.g, .08 * s, -.04, zG - .1, 1, { basic: true, noShadow: true }); noOL(l); seg(g, [.02, 0, zG - .04], [.08 * s, -.02, zG - .08], .006, .006, P.mD, 4); } break;
    case 'meander': for (let i = 0; i < 4; i++) box(g, .02, .03, .035, P.a, i % 2 ? .025 : -.025, 0, zG - .3 - i * .05); break;
  }
  void glowPlate;
}
function weaponBuilder(d) {
  const P = palOf(d.pal), kit = () => KIT.SET_KITS[d.kit](P);
  const fn = (g) => {
    if (d.cat === 'spear2') kit().spear(g, {});
    else kit().sword(g, { ...SWORD_K[d.cat] }); // (the kit's own grip, long for a two-hander: k.gl)
    motif(g, d, P);
  };
  return d.cat === 'dualSword' ? { right: fn } : fn; // (makeWeapon builds the left blade as its mirror: W028 reads as a pair)
}
function pieceBuilder(s, fn) {
  const P = palOf(s.pal), kit = () => KIT.ARM_KITS[s.kit](P);
  return fn === 'helmet' ? (h) => kit().helmet(h) : fn === 'body' ? (tt, b) => kit().body(tt, b) : (tt, b) => kit().boots(tt, b);
}

// ---------------------------------------------------------------------------------------------- install (before the hero is made)
let done = false;
export function installCampGear(g) {
  if (done) return g.campGear; done = true; G = g;
  for (const d of WD) {
    const w = weaponRecord(d);
    Object.defineProperty(WEAPONS, d.id, { value: w, enumerable: false, configurable: true, writable: true });
    HEIRLOOMS[d.id] = { cat: d.cat, family: null };
    KIT.BUILD[d.id] = weaponBuilder(d); KIT.PXACC[d.id] = d.pal[1];
    const u = ICONS[d.art]; if (u) EXTRA_ICONS[d.id] = Object.assign(() => u, { baked: true });
  }
  for (const s of SD) for (const P of PIECES) {
    const x = pieceRecord(s, P);
    Object.defineProperty(GEAR, x.id, { value: x, enumerable: false, configurable: true, writable: true });
    HEIRLOOMS[x.id] = { cat: P[1] };
    KIT.GEAR_BUILD[x.id] = pieceBuilder(s, P[1]); KIT.PXACC[x.id] = s.pal[1];
    // set icons are emblems (the package): the pieces are drawn from their own models by iconFor; the emblem marks the set's rows
  }
  for (const s of SD) { const u = ICONS[s.art]; if (u) EXTRA_ICONS[s.id] = Object.assign(() => u, { baked: true }); }
  // Roy 05.12 (side quests, js/sidequests.js): their named rewards, the same way (data.js X: weapons, capes, single pieces)
  for (const d of XD.W) {
    Object.defineProperty(WEAPONS, d.id, { value: weaponRecord(d), enumerable: false, configurable: true, writable: true });
    HEIRLOOMS[d.id] = { cat: d.cat, family: null }; KIT.BUILD[d.id] = weaponBuilder(d); KIT.PXACC[d.id] = d.pal[1];
  }
  for (const d of XD.C) for (const gr of d.tiers ? [0, 1, 2] : [0]) {
    const x = sideRecord(d, 'wings', gr);
    Object.defineProperty(GEAR, x.id, { value: x, enumerable: false, configurable: true, writable: true });
    HEIRLOOMS[x.id] = { cat: 'wings' }; KIT.GEAR_BUILD[x.id] = capeBuilder(d); KIT.PXACC[x.id] = d.pal[3];
  }
  for (const d of XD.P) {
    const x = sideRecord(d, d.slot, 0);
    Object.defineProperty(GEAR, x.id, { value: x, enumerable: false, configurable: true, writable: true });
    HEIRLOOMS[x.id] = { cat: d.slot }; KIT.GEAR_BUILD[x.id] = pieceBuilder(d, d.slot); KIT.PXACC[x.id] = d.pal[1];
  }
  setEquipHook(equipHook);
  setCampArms({ chest: chestArms });
  Object.assign(PASS, { pre: passPre, post: passPost, hurt: passHurt, critAdd: passCrit, onKill });
  const api = g.campGear = { W: WD, S: SD, X: XD, sideId, WBY, SBY, isCam, setOf, tierK, TIER, CHANCE, QUEST_SRC, setText, state: () => g.flags?.cg || null,
    shopWeapons, shopSets, chapter, reached, owned, grant, poll, bossDone, onKill, probeList, wornSets, priceOf, mimicCave: () => mimicC, log: [] };
  g.updaters?.push?.({ fn: tick });
  return api;
}

// ---------------------------------------------------------------------------------------------- saved state: g.flags.cg
// { r: {chapter: 1} rewards paid, got: {id: 1} optional items paid, pity: kills since the last monster drop }
const S0 = () => { const f = G.flags || (G.flags = {}); return f.cg || (f.cg = { r: {}, got: {}, pity: 0 }); };
const chapter = () => { const n = G.story?.chN?.(); return Number.isFinite(n) ? Math.max(0, n) : 0; }; // 0 prologue .. 20
// a chapter counts as reached once she plays it (her current chapter) or past it
const reached = (ch) => chapter() >= ch;
function owned(id) {
  const H = G.hero; if (!H) return false;
  if (WEAPONS[id] && WBY.has(id)) return H.weapons.includes(id) || H.spare?.[id] > 0;
  const s = SBY.get(id); if (s) return PIECES.every(([suf]) => H.gearOwned.includes(`${id}_${suf}`));
  return H.gearOwned.includes(id);
}
// pay an item once: a weapon or a whole set (its three pieces); kind of message: 'reward' a chapter's, else a find
function grant(id, why, at) {
  const st = S0(); if (st.got[id]) return false;
  const ids = SBY.has(id) ? PIECES.map(([suf]) => `${id}_${suf}`) : [id];
  if (!at && !fits(ids[0], ids.length)) { waitRoom(id); return false; } // (handed to her, not dropped: it waits for room, below)
  st.got[id] = 1;
  for (const x of ids) { if (at && G.dropLoot) G.dropLoot(x, 1, at.x, at.z, true); else G.give?.(x, 1); }
  waiting.delete(id); G.campGear.log.push(`${why}:${id}`);
  G.autosave?.();
  return true;
}
// the chapter reward: the chapter's one guaranteed weapon, once per save (flag first, then the weapon: a reload never pays twice)
// (quiet: an older save that reaches several at once gets one line for them all, after)
function reward(ch, quiet = false) {
  const st = S0(); if (st.r[ch]) return null;
  const d = WD.find((w) => w.ch === ch && w.reward); if (!d) return null;
  if (!fits(d.id, 1)) { waitRoom(d.id); return null; }
  st.r[ch] = 1; st.got[d.id] = 1;
  G.give?.(d.id, 1);
  if (!quiet) G.ui?.toast?.(t(L(`<b>פרס פרק ${ch}:</b> ${d.he}. נשק שגדל איתך.`, `<b>Chapter ${ch} reward:</b> ${d.en}. A weapon that grows with you.`)), 6500);
  waiting.delete(d.id); G.campGear.log.push('reward:' + d.id); G.autosave?.();
  return d;
}
// cgverify (05.12): a full satchel tab. give() leaves what does not fit on the ground at her feet, and the ground is not saved, so a
// reward paid into a full tab (flag first) was lost for good on the next reload (an older save with 48 weapons got its chapter rewards
// on the ground). A reward or errand item handed to her now waits until the tab has room: not flagged, the 2 Hz poll pays it then;
// she is told once a session which items wait. (Drops at a place, a monster's or a boss's, lie on the ground like any loot, as before.)
const fits = (id, n) => !G.satchelFits || G.satchelFits(id, n);
const waiting = new Set(); let waitT = -99;
function waitRoom(id) {
  if (waiting.has(id)) return; waiting.add(id);
  if (G.time - waitT < 1) return; waitT = G.time ?? 0; // (one line for all that wait at once: the poll's next pass names them)
  setTimeout(() => { const names = [...waiting].map((x) => WBY.get(x) || SBY.get(x)).filter(Boolean);
    G.ui?.toast?.(t(L(`<b>מחכה לך כשיתפנה מקום בתרמיל:</b> ${names.map((d) => d.he).join(', ')}`, `<b>Waiting for room in your satchel:</b> ${names.map((d) => d.en).join(', ')}`)), 7000); }, 0);
}
const QUEST_ITEMS = [...WD, ...SD].filter((d) => !d.reward && d.src === 'quest'); // (the poll's list, made once: nothing allocated at 2 Hz)
const chDone = (ch) => { const s = G.story; if (!s) return false; if (ch === 20) return s.done?.has?.('c20_stair') || s.done?.has?.('c20_end'); return chapter() > ch || s.done?.has?.(`c${ch}_end`); };
const sideDone = (k) => !!G.story?.done?.has?.(k);
const questDone = (q) => !!G.quests?.done?.has?.(q);
// the sources the 2 Hz poll pays: chapter rewards, chapter side errands, chapters 1-4's town quests
let seenHero = null;
function poll() {
  if (!mimicC) markMimicCave();
  if (!G.hero || !G.story || !G.flags) return;
  // cgverify (05.12): a save loads her worn pieces before G.hero is set, so their attuned numbers were first read at level 1 (each
  // piece at its own required level) and catalog.js kept that sum until her equipment or level changed. Read again once she is here.
  if (seenHero !== G.hero) { seenHero = G.hero; G.hero._eqK = null; G.hero._wK = null; }
  const st = S0();
  let due = 0; for (let ch = 1; ch <= 20; ch++) if (!st.r[ch] && chDone(ch)) due++;
  if (due) {
    const got = []; for (let ch = 1; ch <= 20; ch++) if (!st.r[ch] && chDone(ch)) { const d = reward(ch, due > 1); if (d) got.push(d); }
    if (got.length === 1 && due > 1) G.ui?.toast?.(t(L(`<b>פרס פרק ${got[0].ch}:</b> ${got[0].he}. נשק שגדל איתך.`, `<b>Chapter ${got[0].ch} reward:</b> ${got[0].en}. A weapon that grows with you.`)), 6500); // (the others wait for room)
    if (got.length > 1) G.ui?.toast?.(t(L(`<b>פרסי הפרקים שעברת:</b> ${got.map((d) => d.he).join(', ')}. נשקים שגדלים איתך.`, `<b>Rewards of the chapters behind you:</b> ${got.map((d) => d.en).join(', ')}. Weapons that grow with you.`)), 8000);
  }
  for (const d of QUEST_ITEMS) {
    if (st.got[d.id]) continue;
    const isW = WBY.has(d.id);
    let ok = false;
    if (d.ch >= 5) ok = d.ch === 20 ? sideDone('c20_q1') : sideDone(`c${d.ch}_${isW ? 'q1' : 'q2'}`) || (isW ? false : sideDone(`c${d.ch}_q1`) && !WD.some((w) => w.ch === d.ch && w.src === 'quest'));
    else { const q = QUEST_SRC[d.ch]?.[isW ? 'weapon' : 'set']; ok = !!q && questDone(q); }
    if (ok && grant(d.id, 'quest')) G.ui?.toast?.(t(L(`<b>פרס משימה:</b> ${d.he}`, `<b>Errand reward:</b> ${d.en}`)), 5000);
  }
}
let acc = 0, rollAt = -99, hurtAt = -99;
function tick(dt) {
  const p = G.player; if (p) { if (p.roll >= 0) rollAt = G.time; if (p.block) hurtAt = G.time; }
  acc += dt; if (acc < .5) return true; acc = 0; poll(); return true;
}
// a chapter's story boss is over (campaign/chapter.js C.boss: dead or yielded): its boss-drop weapon and set, once
function bossDone(ch, at) {
  for (const d of [...WD, ...SD]) if (d.ch === ch && d.src === 'boss_drop') grant(d.id, 'boss', at);
}
// a foe she felled (main.js onKill -> passives CAMP.onKill): monster drops, and the boss drops of chapters 1-4
function onKill(e) {
  if (!G.hero || !e || e.animal) return;
  const st = S0(), ch = chapter(), at = { x: e.pos.x, z: e.pos.z };
  const boss = !!(e.boss || e.T?.boss || e.T?.bossScale);
  if (boss) {
    if (e.story && ch >= 5) return; // (chapters 5-20: C.boss pays its own, bossDone)
    const left = [...WD, ...SD].filter((d) => d.src === 'boss_drop' && d.ch <= Math.min(4, ch) && !st.got[d.id]);
    if (left.length && (e.story || Math.random() < CHANCE.boss)) grant(left[0].id, 'boss', at);
    return;
  }
  const left = [...WD, ...SD].filter((d) => d.src === 'monster_drop' && d.ch <= ch && d.ch >= ch - DROP_WINDOW && !st.got[d.id]); if (!left.length) return; // (Roy 10.12: only this chapter's and the last one's drops fall, not every chapter behind her at once)
  st.pity = (st.pity | 0) + 1;
  if (Math.random() < (e.elite ? CHANCE.elite : CHANCE.kill) || st.pity >= CHANCE.pity) { st.pity = 0; left.sort((a, b) => a.ch - b.ch); grant(left[0].id, 'monster', at); }
}
// a chest (drops.js chestWeapon in the campaign): a monster-drop weapon of a reached chapter she lacks, or nothing (the chest's
// drachmas, draught and the rest are paid as before). The Mimic's cave (def.mimicDen) always pays one when one is left.
function chestArms(lvl, rnd, heroLvl, rich, def) {
  const st = S0(), ch = chapter(), left = WD.filter((d) => d.src === 'monster_drop' && d.ch <= Math.max(1, ch) && (def?.mimicDen || d.ch >= ch - DROP_WINDOW) && !st.got[d.id]).sort((a, b) => a.ch - b.ch);
  if (!left.length) return null;
  if (!def?.mimicDen && rnd() >= CHANCE.cave * (rich ? 1.5 : 1)) return null;
  st.got[left[0].id] = 1; G.campGear.log.push('cave:' + left[0].id);
  return left[0].id;
}

// ---------------------------------------------------------------------------------------------- the Mimic's cave (campgear C)
// Roy 03.12: "the cave of the mimic (the running chest) must exist in the campaign". mimic.js already lets any cave chest run
// (30%); one cave of the world is now the Mimic's own: named so on the map and at its door, its chest always runs (mimic.js reads
// def.mimicDen) and, caught or opened, it always pays a campaign weapon (chestArms). The plain cave nearest Elaia (the same one
// on every save: the caves are planned from the world's seed), so it is there from the first chapter.
let mimicC = null;
const MIMIC_NAME = L('מערת המימיק', "The Mimic's Cave");
function markMimicCave() {
  const caves = (G.caves || []).filter((c) => !c.den && !c.bossCave && !c.minLv), E = PLACES.elaia;
  if (!caves.length || E?.x == null) return;
  const c = caves.reduce((a, b) => (Math.hypot(b.x - E.x, b.z - E.z) < Math.hypot(a.x - E.x, a.z - E.z) ? b : a));
  const old = c.name; c.mimicDen = true; c.name = MIMIC_NAME; mimicC = c;
  for (const it of G.interactables || []) if (it.door === old && Math.hypot(it.pos.x - c.x, it.pos.z - c.z) < 8) it.door = MIMIC_NAME;
}

// ---------------------------------------------------------------------------------------------- shops (shops.js asks these)
const priceOf = (d, gear = false) => Math.round(drachmaPrice(Math.max(d.lvl, Math.min(heroL(), d.lvl + 6)), { gear }) * (1 + d.rank * 1.2 || 1) / 5) * 5;
// the weaponsmith: the shop weapons of every chapter she reached, the newest first (up to 4)
function shopWeapons() { const ch = Math.max(1, chapter()); return WD.filter((d) => d.src === 'shop' && d.ch <= ch).sort((a, b) => b.ch - a.ch).slice(0, 4); }
// the armourer: the shop sets of the chapters she reached, newest first (up to 3 sets = 9 pieces)
function shopSets() { const ch = Math.max(1, chapter()); return SD.filter((d) => d.src === 'shop' && d.ch <= ch).sort((a, b) => b.ch - a.ch).slice(0, 3).map((s) => ({ s, pieces: PIECES.map(([suf]) => `${s.id}_${suf}`) })); }
SD.forEach((s) => { s.rank = Math.min(1, (s.rec - 20) / 180); });

// ---------------------------------------------------------------------------------------------- set bonuses
// catalog.js heroEquip calls this after the worn pieces and the catalog's sets: b (flat bonus), pkg (power / defense / crit shares)
function wornSets(hero) {
  const n = {}; for (const id of Object.values(hero.gear || {})) { const s = setOf(id); if (s) n[s.id] = (n[s.id] || 0) + 1; }
  const out = {}; for (const [sid, c] of Object.entries(n)) { const s = SBY.get(sid); for (const [k, stat, v] of s.bonus) if (c >= k) out[stat] = (out[stat] || 0) + v / 100; }
  return out;
}
let SB = {}; // the worn sets' bonuses, refreshed with the equipment (the passives hooks read it)
function equipHook(hero, b, pkg) {
  SB = wornSets(hero);
  if (SB.atk) pkg.power += SB.atk;
  if (SB.def) pkg.defense += SB.def;
  if (SB.crit) pkg.crit += SB.crit;
  if (SB.move) b.speed += SB.move;
  if (SB.dodgeRec) b.speed += SB.dodgeRec / 2; // (no roll-recovery stat: half of it as move speed)
  if (SB.regen) b.hpRegen += (100 + 48 * ((hero.level || 1) - 1)) * SB.regen * .02 * (1 + (SB.healIn || 0)); // (of max health a second; healing received raises it)
}

// ---------------------------------------------------------------------------------------------- passives (passives.js CAMP hooks)
// The weapon's own (data.js pas: trigger x effect, cooldown cd, bonus k of the trigger hit) and the sets' combat bonuses. Procs
// follow the passives.js safeguards: an internal cooldown on the hero, a proc never procs again (procHit), half on bosses.
const PS = { hits: 0, foe: null, row: 0, alt: 0, cd: 0, rollUsed: -1, hurtUsed: -1, ward: 0 };
const campW = () => { const id = G.hero?.weapon; return id && WBY.get(id) || null; };
const isBoss = (e) => !!(e?.boss || e?.T?.boss || e?.T?.bossScale || e?.story);
function flankOf(e) { const p = G.player; if (!p || !e?.pos) return false; const f = e.facing ?? e.rig?.root?.rotation?.y; if (f == null) return false; const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1; return (Math.sin(f) * dx + Math.cos(f) * dz) / d < .2; }
function passPre(R, e, info) {
  let mul = 1; const n = R.now();
  if (SB.critDmg && info.crit) mul *= 1 + SB.critDmg;
  if ((SB.stagger || SB.heavy) && (info.heavy || info.fin)) mul *= 1 + (SB.stagger || 0) + (SB.heavy || 0);
  if (SB.flank && flankOf(e)) mul *= 1 + SB.flank;
  if (SB.postDodge && n - rollAt < 1.5) mul *= 1 + SB.postDodge;
  if (SB.counter && n - hurtAt < 1.5) mul *= 1 + SB.counter;
  return mul;
}
function trig(d, e, info) {
  const n = G.time;
  switch (d.pas.on) {
    case 'nth': return PS.hits % 3 === 0;
    case 'alt': return PS.hits % 2 === 0;
    case 'same': return PS.foe === e && PS.row >= 3;
    case 'roll': if (n - rollAt < 1.5 && PS.rollUsed !== rollAt) { PS.rollUsed = rollAt; return true; } return false;
    case 'hurt': if (n - hurtAt < 2.5 && PS.hurtUsed !== hurtAt) { PS.hurtUsed = hurtAt; return true; } return false;
    case 'heavy': return !!(info.heavy || info.fin);
    case 'first': return PS.row === 1;
    case 'flank': return flankOf(e);
    case 'crit': return !!info.crit;
    case 'low': return e.maxHp > 0 && e.hp / e.maxHp < .35;
  }
  return false;
}
function passPost(R, e, amount, info) {
  if (info.skill) return;
  if (PS.foe === e) PS.row++; else { PS.foe = e; PS.row = 1; } PS.hits++;
  const d = campW(); if (!d || !trig(d, e, info)) return;
  if (!R.ready('cam:' + d.id, d.pas.cd)) return;
  const boss = isBoss(e), base = amount / R.pm(), k = d.pas.k * (boss ? .5 : 1), P = palOf(d.pal), at = { x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * .55, z: e.pos.z };
  R.count('cam:' + d.pas.fx);
  switch (d.pas.fx) {
    case 'strike': R.procHit(e, base * k, null); break;
    case 'burn': e.addDot?.('burn', base * k / 2, 2); break;
    case 'bleed': e.addDot?.('poison', base * k / 2, 2); break;
    case 'slow': e.slowBy?.(boss ? .15 : .3, 1.5); R.procHit(e, base * k * .3, 'frost'); break;
    case 'heal': R.heal((G.hero.maxHp || 100) * .03 * (1 + (SB.healIn || 0)), .05, true); break;
    case 'haste': bless(G, 'cam:haste', { speed: .15 }, 1.5, P.g); break;
    case 'ward': PS.ward = G.time + 2; break;
  }
  G.fx?.spawn?.(at, 10, { colors: [P.g, P.a, '#ffffff'], speed: 3.5, life: .4, gravity: 2, size: .11 }); // (the hit sparks' pool: no new draw)
}
function passHurt(R, amount) {
  const n = G.time; hurtAt = n;
  if (n < PS.ward) amount *= .8;
  if (SB.guardDr) amount *= 1 - SB.guardDr;
  if (SB.lowDr && G.player && G.hero && G.player.hp / G.hero.maxHp < .35) amount *= 1 - SB.lowDr;
  return amount;
}
const passCrit = () => 0;

// ---------------------------------------------------------------------------------------------- the TTK probe (tests/campgear_ttk.mjs)
// the weapons a hero of level L would hold "on par": the chapters she plays at that level, each with its reward and its two optional
// ones. Chapters 1-4 at their own levels; a story-only player plays 5-20 at 14-16 (the bot: 14 at chapter 5, 16 by chapter 20);
// a player who did the town quests too finishes at 20-27, and the skills run on to 36 (chapter 20's weapons still in hand)
const PROBE_CH = { 1: [1], 3: [1], 6: [2], 10: [4], 14: [8], 16: [10], 20: [14], 28: [20], 36: [20] }; // (Roy 05.12: the chapter whose power is that level, campttk.js POWER)
function probeList(lv) {
  return (PROBE_CH[lv] || []).flatMap((ch) => WD.filter((d) => d.ch === ch).map((d) => [d.id, (d.reward ? 'par-reward' : 'par-' + d.src) + ' ch' + d.ch]));
}
