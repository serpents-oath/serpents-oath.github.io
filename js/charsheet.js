// panels83 (Roy 11.11: "show how strong the character is overall and its stats (speed, power...), and a section that sums up all
// the stats and describes the character's state, like MapleStory"): the stats window's numbers, read from the game's own maths.
// Nothing here is a rule of its own: every number is the one combat uses.
//   * the totals: rpg.js Hero.stats (level -> pacing.js heroStats; worn gear -> catalog.js heroEquip bonus + set package; short
//     blessings -> hero.temp; online stat points -> rpg.js statLayerOf), and the weapon as held (Hero.W)
//   * a basic blow: main.js hitEnemy -> rpg.js swingDamage: W.dmg x power x the job's correction (g.statDamage) x .92-1.08
//   * a skill's blow: rpg.js skillBase(W) (the sword-equal blow skills ride) in place of W.dmg, with the skill's correction
//   * the cadence: entities.js plays a basic combo at catalog.js paceOf(W) / ATK_SLOW, which catalog.js comboTime counts
//     (styleRate: the blow's weight a second, hitsPerSec: hits a second)
//   * crits: rpg.js swingDamage (chance max(CRIT_BASE, the weapon's) + her crit, x1.75 or the weapon's own crit special)
//   * move speed: entities.js Player.speed x speedK
// Combat Power (MapleStory's one number for "how strong"): her expected damage a second, with power, attack speed and crits,
// the higher of her basic blows and the sword-equal skill blow at a sword's cadence (so a mage, whose basic blow is weak by
// design, is measured by her spells). It is shown as a whole number; it moves with every stat, piece of gear and blessing.
import { statLayerOf, statsFor, skillBase } from './rpg.js';
import { CRIT_BASE } from './weapons.js';
import { styleRate, hitsPerSec, paceOf, CAPS, BLOW_SLOW } from './catalog.js';

const critMultOf = (W) => { const c = (W?.specials || []).find((s) => s.type === 'crit'); return c ? c.mult : 1.75; };
const n0 = (v) => (Number.isFinite(+v) ? +v : 0);

// g: the game (g.hero, g.player, g.statDamage, g.onlineStats). Returns null without a hero
export function heroSheet(g) {
  const H = g?.hero; if (!H) return null;
  const st = H.stats, W = H.W, eq = H.equip, P = eq.pkg || {}, gear = eq.bonus || {}, temp = H.temp || {}, X = statLayerOf(H);
  const L = statsFor(H.level, X.job);
  const corr = (x) => { try { const k = g.statDamage ? g.statDamage(x) : 1; return Number.isFinite(k) ? k : 1; } catch { return 1; } };
  const kBlow = corr({}), kSkill = corr({ skill: true });
  // crits (swingDamage)
  const wCrit = Math.max(CRIT_BASE, n0(W.crit)), critCh = Math.min(1, wCrit + n0(st.crit)), critX = critMultOf(W);
  const critExp = 1 + critCh * (critX - 1);
  // a basic blow and a skill's sword-equal blow, before the roll (.92 - 1.08) and crits
  const blow = n0(W.dmg) * st.power * kBlow, skill = skillBase(W) * st.power * kSkill;
  const pace = paceOf(W), rate = styleRate(W.style, pace), hits = hitsPerSec(W.style, pace);
  const dpsBlow = blow * rate * critExp, dpsSkill = skill * styleRate('blade', 1, BLOW_SLOW) * critExp;
  const P0 = g.player, moveMs = P0 ? n0(P0.speed) * n0(P0.speedK || 1) : null;
  const evade = g.onlineStats?.evade ? n0(g.onlineStats.evade()) : null;
  // the breakdown: where each total comes from (level / gear / set / blessings / stat points), in the total's own unit
  const basePow = X.power ?? L.power, b3 = basePow + n0(gear.power) + n0(temp.power);
  const hpBase = L.maxHp + n0(gear.hp) + n0(temp.hp), mpBase = L.maxMp + n0(gear.mp) + n0(temp.mp);
  const gBase = L.guard + n0(gear.guard) + n0(temp.guard);
  const rows = [
    { k: 'power', unit: 'pct', total: st.power, parts: { [X.power != null ? 'points' : 'level']: basePow, gear: n0(gear.power), buff: n0(temp.power), set: b3 * n0(P.power) } },
    { k: 'maxHp', unit: 'num', total: st.maxHp, parts: { level: L.maxHp, gear: n0(gear.hp), buff: n0(temp.hp), points: hpBase * n0(X.hp) } },
    { k: 'maxMp', unit: 'num', total: st.maxMp, parts: { level: L.maxMp, gear: n0(gear.mp), buff: n0(temp.mp), points: mpBase * n0(X.mp) } },
    { k: 'guard', unit: 'pct', total: st.guard, cap: CAPS.guard, parts: { level: L.guard, gear: n0(gear.guard), buff: n0(temp.guard), set: gBase * n0(P.defense), points: n0(X.guard) } },
    { k: 'crit', unit: 'pct', total: critCh, cap: null, parts: { weapon: wCrit, gear: n0(gear.crit) + n0(eq.famStatic?.crit), set: n0(P.crit), buff: n0(temp.crit), points: n0(X.crit) } },
    { k: 'critDmg', unit: 'mul', total: critX, parts: {} },
    { k: 'atkSpeed', unit: 'pct', total: n0(st.atkSpeed), cap: CAPS.atkSpeed, parts: { gear: n0(gear.atkSpeed), set: n0(P.atkSpeed), buff: n0(temp.atkSpeed), points: n0(X.atkSpeed) } },
    { k: 'move', unit: 'pct', total: n0(st.speed), cap: CAPS.move, parts: { gear: n0(gear.speed), buff: n0(temp.speed), points: n0(X.speed) } },
    { k: 'block', unit: 'pct', total: n0(st.block), parts: { gear: n0(gear.block), buff: n0(temp.block) } },
    { k: 'lifesteal', unit: 'pct', total: n0(st.lifesteal), parts: { gear: n0(gear.lifesteal), buff: n0(temp.lifesteal) } },
    { k: 'hpRegen', unit: 'rate', total: n0(st.hpRegen), parts: { gear: n0(gear.hpRegen), buff: n0(temp.hpRegen) } },
    { k: 'mpRegen', unit: 'rate', total: n0(st.mpRegen), parts: { gear: n0(gear.mpRegen), buff: n0(temp.mpRegen) } },
    { k: 'exp', unit: 'pct', total: n0(st.exp), parts: { gear: n0(gear.exp), buff: n0(temp.exp) } },
  ];
  if (evade != null) rows.push({ k: 'evade', unit: 'pct', total: evade, parts: {} });
  return {
    level: H.level, cp: Math.max(1, Math.round(Math.max(dpsBlow, dpsSkill))), dps: dpsBlow,
    blowMin: Math.max(1, Math.round(blow * .92)), blowMax: Math.max(1, Math.round(blow * 1.08)),
    skillMin: Math.max(1, Math.round(skill * .92)), skillMax: Math.max(1, Math.round(skill * 1.08)),
    hits, critCh, critX, guard: st.guard, maxHp: st.maxHp, maxMp: st.maxMp, power: st.power, atkSpeed: n0(st.atkSpeed),
    moveMul: 1 + n0(st.speed), moveMs, evade, weapon: W.name || null, rows,
  };
}
