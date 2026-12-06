// Roy 05.11 (the skill rules, every mode: campaign and BETA ONLINE). Three requests, one place:
//  1. "Before level 10 there is only ONE skill in all, the same for every character: the CHARGE you get at the start."
//     Every other skill that opened under level 10 now opens at SKILL_MIN_LEVEL (10). Its numbers stay what they were (the
//     power its old level gave it, its mana); only the level it asks for moves (weapons.js after its tier loop, skillcat.js for
//     the Path of Ascent's skill_001 / skill_002). A skill moved like this carries `lockLvl` (= 10): a character who owns it
//     below that level (an older save, a story gift, a quest's reward) keeps it, but it stays locked (grey, "opens at level 10")
//     until she gets there (levelLocked; main.js castSkillId, the bar, the skills window).
//  2. "Remove the COOLDOWN from every skill; only BUFF skills keep theirs. Every attack skill that is not an ULTIMATE: no
//     cooldown, and 20% less damage." skillClass reads a skill's data and names it:
//       ult      an ultimate                                       cooldown and damage as they were
//       attack   it deals damage (blows or damage over time)       cooldown 0, damage x ATTACK_DMG_MUL (.8)
//       mobility a move with no damage (a dash, a blink, a leap)   cooldown 0 (an attack with no damage)
//       buff     a blessing, a shield, a stance, or a control / mark / utility skill with no damage    keeps its cooldown
//       support  a heal or a summon (even one whose summon bites) keeps its cooldown (Roy: buff-like support)
//       basic    the mage's basic spells (they replace the basic blow and never had a cooldown)   as they were
//       system   Call Mount, Switch Main (not combat skills)       as they were
//     A cooldown that stays is still read 20% shorter (CD_MUL, Roy 30.10), an ultimate's as written.
//  3. With no cooldown, a skill could be cast again before its own animation ended (a skill cuts into a skill, v31). A skill
//     whose cooldown is 0 therefore waits castGap(s) after it is cast (its pose's length, at least CAST_GAP_MIN): the bar
//     shows that wait as a short ring, the tooltip shows no cooldown line. Mana is what limits how often it is cast.
// One import (reqword.js, itself import-free): weapons.js, skillcat.js, skillcore.js, the tests and node read it as it is.
import { reqWord } from './reqword.js'; // Roy 05.12 (campaign only): a skill's level reads as the chapter that opens it
export const FIRST_SKILL = 'charge';
export const SKILL_MIN_LEVEL = 10;
export const ATTACK_DMG_MUL = .8;
export const CAST_GAP_MIN = .45; // (the online jobs see a cast as its cooldown jumping by more than .4 s: warrior.js, rogue.js, sound.js)
// the fields an old skill's damage lives in (skills.js / skillbook.js read them for every blow and burn)
export const DMG_FIELDS = ['power', 'wavePower', 'final', 'stormPower', 'pointPower', 'nova', 'burn', 'poison'];
const RAW = new WeakMap(); // a skill record -> its damage numbers as written (the getters below read them through the rule)
export const rawDmg = (s) => RAW.get(s) || s;

const tagsOf = (s) => s?.cat?.tags || s?.tags || [];
const has = (arr, ...k) => k.some((x) => arr.includes(x));
export function hasDamage(s) {
  if (!s) return false;
  const e = s.cat;
  if (e && (e.budget > 0 || (e.hits || []).some((h) => h.beu > 0) || (e.dot && e.dot.beu > 0))) return true; // (budget: a job skill whose pack strikes by hand, the mage's)
  if (e && (e.hits || e.dot)) return false; // (a catalog / job skill says it in its hits; its `power` field is only their first)
  const r = rawDmg(s);
  return DMG_FIELDS.some((f) => +r[f] > 0);
}
const MOVE_TGT = new Set(['dash', 'leap']);
export function skillClass(s) {
  if (!s) return 'none';
  if (s.ult) return 'ult';
  if (s.mount || s.switchMain) return 'system';
  const e = s.cat, tags = tagsOf(s);
  if (e?.basic || s.basic || tags.includes('basic')) return 'basic';
  if (has(tags, 'summon', 'revive')) return 'support';
  const dmg = hasDamage(s);
  if (!dmg && (s.heal || e?.heal || tags.includes('heal'))) return 'support';
  if (s.buff || tags.includes('buff') || (e?.tgt === 'self' && e?.buff)) return 'buff';
  if (dmg) return 'attack';
  if (s.mobility || has(tags, 'movement', 'mobility') || MOVE_TGT.has(e?.tgt) || (!e && (s.anim === 'dash' || s.anim === 'charge'))) return 'mobility';
  return 'buff'; // a shield, a stance, a mark, a control or utility skill with no damage: a blessing's rule (it keeps its cooldown)
}
export const keepsCd = (cls) => cls !== 'attack' && cls !== 'mobility';
// Roy 21.11 (the damage cap): a campaign skill whose one cast took more than its cap of an on-level monster carries its factor
// (dmgCap: skillcap.js, put on in the campaign only by weapons.js); read here with the attack rule, so every blow, burn and tick
// of it (the getters below, skillcore.js) takes it
export const capOf = (s) => (s && s.dmgCap > 0 ? s.dmgCap : 1);
export const dmgMulOf = (s) => (skillClass(s) === 'attack' ? ATTACK_DMG_MUL : 1) * capOf(s);
// how long a skill with no cooldown waits before it can be cast again: its own animation
export const castGap = (s) => Math.max(CAST_GAP_MIN, +s?.dur || .5);
// Roy 05.11 (B): "no cooldown, but a skill is never cast faster than the character's basic attack". One gate for every skill
// (Hero.gcd, skills.js castSkill): a cast closes it for one basic blow of the weapon in hand (attackInterval: the style's combo
// over its blows, at the weapon's pace, which carries her attack speed: gear, stats, blessings), so it opens faster as her
// attack speed grows. The mage's basic spells and Call Mount / Switch Main neither wait for it nor close it; an ultimate or a
// blessing waits for it like any skill and keeps its own cooldown besides. The basic blow keeps its own rhythm.
// style: entities.js STYLE[W.style]; pace: catalog.js paceOf(W); slow: catalog.js ATK_SLOW (a normal move x1.3 long)
export function attackInterval(style, pace, slow = 1) {
  const steps = style?.steps || []; if (!steps.length || !(pace > 0)) return .5;
  const combo = steps.reduce((a, m) => a + (m.dur || 0), 0);
  return combo / steps.length * slow / pace;
}
export const gcdExempt = (s) => { const k = skillClass(s); return k === 'basic' || k === 'system' || !!s?.onCast; };
// rule 1: the level a skill under 10 opens at now (Charge stays at 1; ultimates have their own levels)
export const minLevelFor = (id, lvl) => (id === FIRST_SKILL || !(lvl < SKILL_MIN_LEVEL) ? lvl : SKILL_MIN_LEVEL);
export const levelLocked = (s, level) => !!s?.lockLvl && (level | 0) < s.lockLvl;
export const lockLvlText = (s) => { const n = s?.lockLvl || SKILL_MIN_LEVEL; const w = reqWord(n); if (w) return w; /* (Roy 05.12: the campaign names the chapter: reqword.js) */ return { he: `הכישור הזה נפתח ברמה ${n}`, en: `This skill opens at level ${n}`, es: `Esta habilidad se abre en el nivel ${n}` }; };

// the record's cooldown and damage, read through the rules. cdMul: the older rule (non-ultimate cooldowns x .8, Roy 30.10).
// The numbers stay as written (a job's tier, a mastery, the online refresh set them as before); only reading applies the rule.
// Roy 06.12 (campsta.js campCd, CAMPAIGN ONLY): the campaign sets CD_RULE (cooldowns x .7, rounded) on top; a system skill (Call Mount,
// Switch Main) keeps its own. Never set online.
let CD_RULE = null;
export const setCdRule = (fn) => { CD_RULE = fn; };
const cdRule = (v, s) => (CD_RULE && v > 0 && skillClass(s) !== 'system' ? CD_RULE(v) : v);
export function ruleCd(s, cdMul = 1) {
  if (!s || typeof s !== 'object') return s;
  if (!Object.getOwnPropertyDescriptor(s, 'cd')?.get) {
    let base = s.cd;
    Object.defineProperty(s, 'cd', { get() { if (base == null || this.ult) return cdRule(base, this); return keepsCd(skillClass(this)) ? cdRule(base * cdMul, this) : 0; }, set(v) { base = v; }, enumerable: true, configurable: true });
    Object.defineProperty(s, 'cdWritten', { get() { return base; }, enumerable: false, configurable: true });
  }
  return s;
}
// Roy 08.11 ("skills can cost at least 2x less mana, i.e. we can cast at least twice as many per amount of mana"): ONE multiplier
// on every skill's mana, old tables, the jobs' tiers, the v2 catalog and the ultimates (250 -> 125) alike. The numbers stay as
// written (manaFor, ULT_MANA, a job's refresh set them as before); only reading applies the rule, as for the cooldown above.
// The mage's BASIC spells (skillClass 'basic', they replace the basic blow and give mana back) and anything that costs nothing
// are left as they are: a basic attack stays as free as it was.
export const MANA_MUL = .5;
// Roy 03.12 (campsta.js, CAMPAIGN ONLY): the campaign sets a rule here that turns the written mana into the skill's STAMINA cost, so every
// screen that reads s.mana shows and uses stamina there. Never set online (online keeps mana as written above).
let STA_RULE = null;
export const setStaRule = (fn) => { STA_RULE = fn; };
export const manaCost = (written, s) => (written > 0 && skillClass(s) !== 'basic' ? Math.max(1, Math.round(written * MANA_MUL)) : written);
export function ruleMana(s) {
  if (!s || typeof s !== 'object') return s;
  if (!Object.getOwnPropertyDescriptor(s, 'mana')?.get) {
    let base = s.mana;
    Object.defineProperty(s, 'mana', { get() { return typeof base === 'number' ? (STA_RULE && skillClass(this) !== 'basic' ? STA_RULE(base, this) : manaCost(base, this)) : base; }, set(v) { base = v; }, enumerable: true, configurable: true });
    Object.defineProperty(s, 'manaWritten', { get() { return base; }, enumerable: false, configurable: true });
  }
  return s;
}
export function ruleDmg(s) {
  if (!s || typeof s !== 'object' || RAW.has(s)) return s;
  const raw = {}; RAW.set(s, raw);
  for (const f of DMG_FIELDS) {
    raw[f] = s[f];
    Object.defineProperty(s, f, { get() { const v = raw[f]; return typeof v === 'number' && v ? v * dmgMulOf(this) : v; }, set(v) { raw[f] = v; }, enumerable: true, configurable: true });
  }
  return s;
}
