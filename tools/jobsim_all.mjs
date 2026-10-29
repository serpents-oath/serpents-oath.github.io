// BETA ONLINE JOBS, the unified balance pass of the four jobs (Roy's jobs spec 7.1, 7.2, 13.1-13.4; the coordinator 28.10: "one
// convention for all: single target within +-5% of the 13.1 target at the test levels of every tier, as the game actually plays,
// the mage's Asclepius path at 55-65%; check burst and crowd against 13.1"). It plays the jobs' own simulators in game mode (each
// skill's cast time, the mana of 7.2 and the damage of 7.1 by the skill's tier window (jobt1data.js), cooldowns, masteries, statuses: tools/jobsim_t1 / _war / _arc / _rogue /
// _mage.mjs, which read the same data the game plays) and weighs them against one target:
//   single   a 120 s dummy; the target of a level is 13.3's number for its tier (1.89 / 2.78 / 3.63 / 4.59 / 5.52; Asclepius her
//            own column, 1.81 / 2.00 / 2.52 / 3.02, 55-65% of Hecate's) at every test level of the tier: 13.1's checks (10, 40, 80,
//            150, 200, 250, 300) and 13.3's representative levels (25, 60, 115, 175, 250); the tier's last level is shown too
//   burst    the first 10 s from a full pool; 13.1: the jobs within +-15% of their mean (the rogue may be higher)
//   crowd    8 foes for 60 s (the simulators' SHAPE_REACH); 13.1: the jobs within +-7% of their mean
// The warrior is the mean of her 4 builds, the rogue of daggers and a pair; tier 1 (10-39) is tools/jobsim_t1.mjs for all four.
// The knobs (13.4 knob 1): jobt1data.js JOB_MUL (tier 1; the warrior's, archer's and mage's later tiers ride on it too), warrior_data
// TIER_K, archer_data TIER_MUL, rogue_data ROG_MUL (by the skill's own tier), magedata TIER_MUL[path].
// Usage: node tools/jobsim_all.mjs [--root DIR] [--tune] [--json] [--md file]
//   --root   read the data and simulators from another checkout (the "before" column of balance-all.md)
//   --tune   print the knobs that put each job's single target on 13.3's target at the tier's representative level (the shipped
//            convention); AT=test: the least worst miss over 13.1's checks and the representative level; AT=tier: over the whole tier
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const ROOT = path.resolve(opt('--root') || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const [D1, DW, DA, DR, DM, S1, SW, SA, SR, SM] = await Promise.all(['js/online/jobt1data.js', 'js/online/jobs/warrior_data.js', 'js/online/jobs/archer_data.js', 'js/online/jobs/rogue_data.js', 'js/online/jobs/magedata.js',
  'tools/jobsim_t1.mjs', 'tools/jobsim_war.mjs', 'tools/jobsim_arc.mjs', 'tools/jobsim_rogue.mjs', 'tools/jobsim_mage.mjs'].map(imp));

export const TARGET = { 1: 1.89, 2: 2.78, 3: 3.63, 4: 4.59, 5: 5.52 };
export const TARGET_ASC = { 1: 1.89, 2: 1.81, 3: 2.00, 4: 2.52, 5: 3.02 };
export const TIER_LV = { 1: [10, 25, 39], 2: [40, 60, 79], 3: [80, 115, 149], 4: [150, 175, 199], 5: [200, 250, 300] };
export const TEST_LV = { 1: [10, 25], 2: [40, 60], 3: [80, 115], 4: [150, 175], 5: [200, 250, 300] }; // 13.1's checks + 13.3's representative levels
export const REP = { 1: [25], 2: [60], 3: [115], 4: [175], 5: [250] }; // 13.3's representative level: where its table's number stands
export const ROWS = ['warrior', 'archer', 'rogue', 'hecate', 'asclepius']; // (the mage by path)
const tierAt = (L) => (L >= 200 ? 5 : L >= 150 ? 4 : L >= 80 ? 3 : L >= 40 ? 2 : 1);
const targetOf = (row, L) => (row === 'asclepius' ? TARGET_ASC : TARGET)[tierAt(L)];

// one fight in game mode: { secs, foes } -> BEU a second (every foe summed)
export function play(row, L, { secs = 120, foes = 1 } = {}) {
  const o = { mode: 'game', secs, foes };
  if (L < 40) return S1.jobDps(row === 'hecate' || row === 'asclepius' ? 'mage' : row, L, { ...o, mul: D1.JOB_MUL, aoe: D1.AOE_MUL });
  if (row === 'warrior') return SW.mean(L, o);
  if (row === 'archer') return SA.fight(L, o);
  if (row === 'rogue') return SR.dps(L, o);
  return SM.fight(row, L, o);
}

// the knob of a row's tier, as an object and a key (mutated in place: the simulators read these objects at every call)
const knob = (row, tier) => tier === 1 ? [D1.JOB_MUL, row === 'hecate' || row === 'asclepius' ? 'mage' : row]
  : row === 'warrior' ? [DW.TIER_K, tier] : row === 'archer' ? [DA.TIER_MUL, tier] : row === 'rogue' ? [DR.ROG_MUL, tier] : [DM.TIER_MUL[row], tier];
export const knobs = () => ({ GROWTH: { TIER_START: D1.TIER_START ? [...D1.TIER_START] : null, MANA_GROW_LVLS: D1.MANA_GROW_LVLS ?? null, DMG_RATE: D1.DMG_RATE ?? null, MANA_RATE: D1.MANA_RATE ?? null }, JOB_MUL: { ...D1.JOB_MUL }, AOE_MUL: { ...D1.AOE_MUL }, TIER_K: { ...DW.TIER_K }, TIER_MUL_archer: { ...DA.TIER_MUL }, ROG_MUL: { ...DR.ROG_MUL }, TIER_MUL_mage: JSON.parse(JSON.stringify(DM.TIER_MUL)) });

// --tune: tier by tier (1 first: the later tiers ride on it), the knob that makes the worst miss over the tier's test levels least
export function tune({ rows = ROWS, tiers = [1, 2, 3, 4, 5], at = REP } = {}) {
  for (const tier of tiers) for (const row of rows) {
    if (tier === 1 && row === 'asclepius') continue; // (tier 1 has no path: Hecate's tunes the mage)
    const [obj, k] = knob(row, tier);
    for (let it = 0; it < 24; it++) {
      const r = at[tier].map((L) => play(row, L) / targetOf(row, L));
      obj[k] *= Math.pow(1 / Math.sqrt(Math.max(...r) * Math.min(...r)), .9);
    }
    obj[k] = Math.round(obj[k] * 100) / 100;
  }
  return knobs();
}

// every row at every level: single, burst, crowd; and the spreads of 13.1 between the jobs (Hecate stands for the mage)
export function report() {
  const levels = [...new Set(Object.values(TIER_LV).flat())].sort((a, b) => a - b), out = [];
  for (const L of levels) {
    const r = { L, tier: tierAt(L), test: TEST_LV[tierAt(L)].includes(L) };
    for (const row of ROWS) r[row] = { one: play(row, L), burst: play(row, L, { secs: 10 }), crowd: play(row, L, { secs: 60, foes: 8 }), target: targetOf(row, L) };
    for (const k of ['burst', 'crowd']) { const v = ['warrior', 'archer', 'rogue', 'hecate'].map((j) => r[j][k]), m = v.reduce((a, x) => a + x, 0) / v.length; r[k + 'Mean'] = m; }
    out.push(r);
  }
  return out;
}

if (process.argv[1]?.endsWith('jobsim_all.mjs')) {
  const lines = [], say = (s = '') => { lines.push(s); if (!args.includes('--json')) console.log(s); };
  const f2 = (x) => x.toFixed(2), pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;
  if (args.includes('--tune')) { const k = tune({ at: process.env.AT === 'test' ? TEST_LV : process.env.AT === 'tier' ? TIER_LV : REP }); say('tuned: ' + JSON.stringify(k)); say(); }
  const rep = report();
  if (args.includes('--json')) console.log(JSON.stringify({ knobs: knobs(), rows: rep }));
  say('knobs: ' + JSON.stringify(knobs())); say();
  for (const row of ROWS) {
    say(`#### ${row}`); say(); say('| tier | level | single | target | off | burst 10 s | vs mean | crowd of 8 | vs mean |'); say('|---|---|---|---|---|---|---|---|---|');
    for (const r of rep) { const x = r[row], off = x.one / x.target - 1; say(`| ${r.tier} | ${r.L}${r.test ? '' : ' (last)'} | ${f2(x.one)} | ${f2(x.target)} | ${pct(off)}${r.test && Math.abs(off) > .05 ? ' !' : ''} | ${f2(x.burst)} | ${pct(x.burst / r.burstMean - 1)} | ${f2(x.crowd)} | ${pct(x.crowd / r.crowdMean - 1)} |`); }
    say();
  }
  say('Asclepius / Hecate: ' + rep.filter((r) => r.L >= 40).map((r) => `${r.L} ${(r.asclepius.one / r.hecate.one * 100).toFixed(0)}%`).join(', '));
  if (opt('--md')) writeFileSync(opt('--md'), lines.join('\n') + '\n');
}
