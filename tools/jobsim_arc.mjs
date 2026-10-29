// BETA ONLINE JOBS, phase 7: the archer's balance simulator for tiers 2-5 (Roy's jobs spec 13.1-13.4; the coordinator 28.10:
// "a balance pass per tier with the simulator: single target within +-5% of the target in 13.1"). It reads the same numbers
// the game plays (js/online/jobt1data.js for tier 1, js/online/jobs/archer_data.js for tiers 2-5) and prints, per level
// (40, 60, 80, 115, 150, 175, 200, 250, 300):
//   spec   13.3's own rules: every damage skill of every tier she holds (1-5) holds her .75 s, at most once a cooldown, the
//          most BEU a cast first, the rest basic blows (1.0 BEU a second), DEX crit (75% of the points in DEX), no mana, no
//          masteries. The tables' K is already in the BEU: this should land on 13.3's 2.78 / 3.63 / 4.59 / 5.52.
//   game   what jobt1.js and jobs/archer.js play: each skill's own cast time, the mana (pool, regen, +2 a blow that lands, 7.2's
//          costs; an ultimate 250), the tier factor (skills x tierK x JOB_MUL x TIER_MUL[her tier]; a blow x 1), the masteries
//          (Double Shot 3 arrows, Snare -3 s, +6% arrows on the marked, Power Shot .6 s, tiers 1-2 +15%), and the statuses a
//          solo archer keeps up: Hunter's Mark (+8%, +10% crit) or Marked by the Stars (+12%), Steady Aim (+12%), Laurel
//          Wreath (+10% crit), Ember Arrows, the expose of the Hound and Sirius (+25% crit damage), capped at 12.4's 30%.
//   free   game mode with the mana never short (what the rotation does when she has the mana: gear's mana regen, draughts)
//   cap30  game mode with 7.2's cost growth stopped at level 30 (manaFor(cost, min(L, 30))): the question for Roy
//   three fights: single (a 120 s dummy), burst (its first 10 s) and crowd (8 foes, each skill reaching SHAPE_REACH, 60 s).
// The 13.1 target of a level is its tier's 13.3 number; 13.3 weighs each tier at a representative level (60 / 115 / 175 / 250).
// TIER_MUL (13.4 knob 1 by tier) multiplies every skill's BEU while she holds the tier, in every mode.
// Usage: node tools/jobsim_arc.mjs [--md <file>] [--tune]   --tune prints the TIER_MUL that brings the spec-mode single target
// of each tier's representative level onto its 13.3 target
import { writeFileSync } from 'node:fs';
import { T1, JOB_MUL, BASIC_BEU, tierK, manaFor, SHAPE_REACH, STATUS } from '../js/online/jobt1data.js';
import { ARC, TIER_MUL, MASTERY, ARC_STATUS } from '../js/online/jobs/archer_data.js';

export const LEVELS = [40, 60, 80, 115, 150, 175, 200, 250, 300];
export const REP = { 2: 60, 3: 115, 4: 175, 5: 250 };
export const TARGET = { 1: 1.89, 2: 2.78, 3: 3.63, 4: 4.59, 5: 5.52 };
export const tierAt = (L) => (L >= 200 ? 5 : L >= 150 ? 4 : L >= 80 ? 3 : L >= 40 ? 2 : 1);
const CRIT_BASE = .1, CRIT_MULT = 1.75, DEX_PER = .0001;
const pts = (L) => 8 * (L - 1), dexOf = (L) => .75 * pts(L);
const critOf = (L, add = 0) => Math.min(.85, CRIT_BASE + dexOf(L) * DEX_PER + add);
const MULTI = new Set(['line', 'cone', 'aoe', 'splash', 'multi']);

// every archer skill of tiers 1-5 as one list (tier 1 from jobt1data.js)
const ALL = [
  ...Object.entries(T1).filter(([, s]) => s.job === 'archer').map(([id, s]) => ({ id, tier: 1, ...s })),
  ...Object.entries(ARC).map(([id, s]) => ({ id, ...s })),
];

export function fight(L, { mode = 'game', secs = 120, foes = 1, mul = TIER_MUL } = {}) {
  const free = mode === 'free', cap = mode === 'cap30', game = mode === 'game' || free || cap, ML = cap ? Math.min(30, L) : L, tier = tierAt(L), knob = tier > 1 ? mul[tier] || 1 : 1, K = (game ? tierK(L) * JOB_MUL.archer : 1) * knob;
  const has = (m) => game && tier >= MASTERY[m].tier;
  const skills = ALL.filter((s) => s.lvl <= L && s.tier <= tier && (s.beu > 0 || (game && BUFFS.has(s.id))));
  const cdOf = (s) => (s.id === 'arc_snare_arrow' && has('snareCd') ? s.cd - MASTERY.snareCd.less : s.cd);
  const castOf = (s) => (!game ? .75 : s.id === 'arc_power_shot' && has('powerCharge') ? s.cast - (1 - MASTERY.powerCharge.secs) : Math.max(.3, s.cast || .75));
  const beuOf = (s) => {
    let b = s.beu;
    if (!game) return b;
    if (s.id === 'arc_double_shot' && has('doubleShotArrows')) b *= MASTERY.doubleShotArrows.n / 2;
    if (has('oldSkills') && MASTERY.oldSkills.tiers.includes(s.tier)) b *= MASTERY.oldSkills.mul;
    return b;
  };
  const reach = (s) => (foes > 1 ? SHAPE_REACH[s.shape || 'single'](foes) : 1);
  const maxMp = 50 + 8 * (L - 1), regen = .5 * (1.1 + .05 * L);
  let t = 0, mp = maxMp, dmg = 0; const ready = {}, until = { mark: -1, star: -1, aim: -1, laurel: -1, ember: -1, expose: -1 };
  const marked = () => t < until.mark || t < until.star;
  const taken = () => (game ? 1 + Math.min(STATUS.cap, Math.max(t < until.mark ? STATUS.mark.add : 0, t < until.star ? ARC_STATUS.star.add : 0)) : 1);
  const power = () => (game && t < until.aim ? 1.12 : 1);
  const crit = () => { const c = critOf(L, game ? (marked() ? STATUS.mark.crit : 0) + (t < until.laurel ? .10 : 0) : 0); return 1 + (CRIT_MULT * (game && t < until.expose ? 1 + STATUS.expose.critDmg : 1) - 1) * c; };
  const vs = (arrow) => (game && arrow && has('vsMarked') && marked() ? 1 + MASTERY.vsMarked.add : 1);
  const step = (dt, hits = 0) => { t += dt; if (game) mp = Math.min(maxMp, mp + dt * regen + 2 * hits); };
  while (t < secs) {
    let pick = null, best = -1;
    for (const s of skills) {
      if ((ready[s.id] || 0) > t + 1e-9) continue;
      const cost = game && !free ? (s.ult ? 250 : manaFor(s.cost, ML)) : 0; if (cost > mp) continue;
      if (BUFFS.has(s.id) && !BUFFS.get(s.id).want(until, t, L)) continue;
      const v = s.beu > 0 ? beuOf(s) * reach(s) : 99; // (a buff that is ready and wanted goes up first)
      if (v > best) { best = v; pick = s; }
    }
    if (pick) {
      const cast = castOf(pick), cost = game && !free ? (pick.ult ? 250 : manaFor(pick.cost, ML)) : 0;
      mp -= cost; ready[pick.id] = t + cdOf(pick);
      if (BUFFS.has(pick.id)) { BUFFS.get(pick.id).put(until, t + cast); step(cast); continue; }
      const n = reach(pick), arrow = pick.needs === 'bow' || /^arc_/.test(pick.id);
      dmg += beuOf(pick) * K * n * crit() * taken() * power() * vs(arrow);
      if (game && (pick.id === 'arc_artemis_hound' || pick.id === 'arc_sirius_strike')) until.expose = t + cast + (pick.id === 'arc_artemis_hound' ? 15 : STATUS.expose.dur);
      if (game && pick.ult) until.mark = Math.max(until.mark, t + cast + 8); // (the ultimates mark all they strike)
      step(cast, Math.ceil(n));
      continue;
    }
    const dt = .25;
    dmg += BASIC_BEU.archer * dt * crit() * taken() * power() * vs(true) + (game && t < until.ember ? .05 * K * dt : 0); step(dt, dt);
  }
  return dmg / secs;
}
// the buffs a solo archer keeps up (game mode): when she wants one, and what it sets
const BUFFS = new Map([
  ['arc_hunters_mark', { want: (u, t, L) => !(L >= ARC.arc_star_mark.lvl && t < u.star) && t >= u.mark - 1, put: (u, t) => { u.mark = t + STATUS.mark.dur; } }],
  ['arc_star_mark', { want: (u, t) => t >= u.star - 1, put: (u, t) => { u.star = t + ARC_STATUS.star.dur; } }],
  ['arc_ember_arrows', { want: () => true, put: (u, t) => { u.ember = t + 8; } }],
  ['skill_006', { want: () => true, put: (u, t) => { u.aim = t + 8; } }],
  ['arc_laurel_wreath', { want: () => true, put: (u, t) => { u.laurel = t + 10; } }],
]);

const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
export function table(mode, mul = TIER_MUL) {
  return LEVELS.map((L) => ({ L, tier: tierAt(L), target: TARGET[tierAt(L)], one: fight(L, { mode, mul }), burst: fight(L, { mode, mul, secs: 10 }), crowd: fight(L, { mode, mul, secs: 60, foes: 8 }) }));
}
// --tune: TIER_MUL so the spec-mode single target at each tier's representative level is its 13.3 target
export function tune(mode = 'spec') {
  const mul = { ...TIER_MUL };
  for (let it = 0; it < 40; it++) for (const tr of [2, 3, 4, 5]) {
    const m = fight(REP[tr], { mode, mul });
    mul[tr] *= Math.pow(TARGET[tr] / m, .7);
  }
  return Object.fromEntries(Object.entries(mul).map(([k, v]) => [k, Math.round(v * 100) / 100]));
}

const pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`, f2 = (x) => x.toFixed(2);
if (process.argv[1] && process.argv[1].endsWith('jobsim_arc.mjs')) {
  const args = process.argv.slice(2), mdAt = args.indexOf('--md'), out = [];
  const say = (s = '') => { out.push(s); console.log(s); };
  say(`JOB_MUL.archer = ${JOB_MUL.archer}, TIER_MUL = ${JSON.stringify(TIER_MUL)}`); say();
  const TITLE = { spec: '13.3 rules (cast .75, no mana, no masteries, K in the BEU)', game: 'as the game plays it (casts, mana, tier factor, masteries, statuses)', free: 'as the game plays it, the mana never short', cap30: 'as the game plays it, 7.2\'s cost growth stopped at level 30 (the question for Roy)' };
  for (const mode of ['spec', 'game', 'free']) { // (cap30 is the game now: jobt1data.js MANA_CAP_LVL)
    const rows = table(mode);
    say(`### ${TITLE[mode]}`); say();
    say('| level | tier | target (13.3) | single, 120 s | vs target | within 5% | burst, 10 s | crowd of 8, 60 s |'); say('|---|---|---|---|---|---|---|---|');
    for (const r of rows) { const d = r.one / r.target - 1; say(`| ${r.L}${REP[r.tier] === r.L ? ' (13.3)' : ''} | ${r.tier} | ${f2(r.target)} | ${f2(r.one)} | ${pct(d)} | ${Math.abs(d) <= .05 + 1e-9 ? 'yes' : 'NO'} | ${f2(r.burst)} | ${f2(r.crowd)} |`); }
    say();
    const byTier = [2, 3, 4, 5].map((tr) => { const rs = rows.filter((r) => r.tier === tr), m = avg(rs.map((r) => r.one)); return `tier ${tr}: mean ${f2(m)} vs ${f2(TARGET[tr])} (${pct(m / TARGET[tr] - 1)})`; });
    say('Per tier (the mean of its levels): ' + byTier.join('; ')); say();
  }
  say('Crit chance used (base 10% + DEX x .01%, 75% of the points in DEX): ' + LEVELS.map((L) => `L${L} ${(critOf(L) * 100).toFixed(1)}%`).join(', '));
  if (args.includes('--tune')) { say(); say(`tuned TIER_MUL (spec single target at 60 / 115 / 175 / 250 onto 13.3): ${JSON.stringify(tune())}`); say(`for comparison, the TIER_MUL the game mode would need (same levels): with mana ${JSON.stringify(tune('game'))}; the mana never short ${JSON.stringify(tune('free'))} (the shipped knobs: tools/jobsim_all.mjs --tune, as the game plays it, balance-all.md)`); }
  if (mdAt >= 0) writeFileSync(args[mdAt + 1], out.join('\n') + '\n');
}
