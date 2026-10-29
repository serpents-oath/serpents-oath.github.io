// BETA ONLINE JOBS, phase 6: the balance simulator of the first tier (Roy's jobs spec 13.1-13.4; the coordinator 28.10: "single
// target and AoE per job vs 13.1, +-5% including DEX crit; tune with the 13.4 knobs"). Reads js/online/jobt1data.js as it is
// (the same numbers the game plays) and prints, per job and level (10, 25, 39):
//   spec   13.3's own rules: every damage skill holds her .75 s, at most once a cooldown, the most BEU a cast first, the rest
//          basic blows (1.0 BEU a second; rogue 1.05; the mage her basic spell, Hecate's Spark .8 a .75 s), DEX crit (75% of
//          the points in the primary, 20% in the secondary), no mana. The tables' K is already in the BEU: this should land
//          on 13.3's 1.89 for every job.
//   game   what jobt1.js plays: each skill's own cast time (T1.cast), the mana (pool, regen, +2 a blow that lands, the costs
//          of 7.2), the tier factor of 7.1 (skills x tierK(level) x JOB_MUL; a blow and the spark x 1), and the statuses of
//          12.1 that a solo rotation makes (Shield Bash's sunder, Hunter's Mark, Ember Arrows' burn), capped at 12.4's 30%.
//   three fights: single (a 120 s dummy), burst (its first 10 s) and crowd (8 foes, each skill reaching SHAPE_REACH of
//   them, 60 s); warrior = the mean of 4 builds (two-handed spear, two-handed blade, sword + shield, spear + shield).
// Usage: node tools/jobsim_t1.mjs [--md <file>] [--tune]   --tune prints the JOB_MUL that would bring the jobs together
import { writeFileSync } from 'node:fs';
import { T1, JOBS, JOB_MUL, AOE_MUL, MULTI, BASIC_BEU, tierK, manaFor, SHAPE_REACH, STATUS } from '../js/online/jobt1data.js';

const LEVELS = [10, 25, 39];
const CRIT_BASE = .1, CRIT_MULT = 1.75, DEX_PER = .0001; // weapons.js CRIT_BASE, rpg.js CRIT_FROM, balance.js STATS.dex
const PRIMARY = { warrior: 'str', archer: 'dex', rogue: 'luk', mage: 'int' }, SECONDARY = { warrior: 'dex', archer: 'str', rogue: 'dex', mage: 'luk' };
const BUILDS = {
  warrior: [{ id: 'spear2', has: ['reach', 'twohand'] }, { id: 'blade2', has: ['twohand'] }, { id: 'sword+shield', has: ['shield'] }, { id: 'spear+shield', has: ['reach', 'shield'] }],
  archer: [{ id: 'bow', has: ['bow'] }], rogue: [{ id: 'daggers', has: ['short'] }], mage: [{ id: 'staff', has: ['magic'] }],
};
const pts = (L) => 8 * (L - 1);
const dexOf = (job, L) => (PRIMARY[job] === 'dex' ? .75 : SECONDARY[job] === 'dex' ? .2 : 0) * pts(L);
const intOf = (job, L) => (PRIMARY[job] === 'int' ? .75 : 0) * pts(L);
const critOf = (job, L, add = 0) => Math.min(.85, CRIT_BASE + dexOf(job, L) * DEX_PER + add);
const critF = (c) => 1 + (CRIT_MULT - 1) * c;

// one fight: { secs, foes } -> damage per second (BEU a second, every foe summed)
function fight(job, build, L, { mode = 'game', secs = 120, foes = 1, mul = JOB_MUL, aoe = AOE_MUL } = {}) {
  const game = mode === 'game', K = game ? tierK(L, 1) * (mul[job] || 1) : 1; // (tier 1: its window 10-40, jobt1data.js)
  const skills = Object.entries(T1).filter(([, s]) => s.job === job && s.lvl <= L && !s.basic && s.beu > 0)
    .map(([id, s]) => ({ id, ...s })).filter((s) => !s.needs || build.has.includes(s.needs) || s.id === 'war_shield_bash'); // (Shield Bash: 85% without one)
  // (the two buffs a solo archer keeps up, in game mode)
  if (game && job === 'archer') for (const id of ['arc_hunters_mark', 'arc_ember_arrows']) if (T1[id].lvl <= L) skills.push({ id, ...T1[id] });
  const beuOf = (s) => s.beu * (s.id === 'war_shield_bash' && !build.has.includes('shield') ? .85 : 1) * (game && MULTI.has(s.shape) ? aoe[job] || 1 : 1);
  const reach = (s) => (foes > 1 ? SHAPE_REACH[s.shape || 'single'](foes) : 1);
  const maxMp = (50 + 8 * (L - 1)) * (1 + .0006 * intOf(job, L)), regen = .5 * (1.1 + .05 * L);
  let t = 0, mp = maxMp, dmg = 0; const ready = {}, until = { mark: -1, ember: -1, sunder: -1 };
  const taken = () => (game ? 1 + Math.min(STATUS.cap, (t < until.sunder ? STATUS.sunder.add : 0) + (t < until.mark ? STATUS.mark.add : 0)) : 1);
  const crit = () => critF(critOf(job, L, game && t < until.mark ? STATUS.mark.crit : 0));
  const basicSpark = job === 'mage', spark = T1.mag_hecate_spark;
  const step = (dt, hits = 0) => { t += dt; if (game) mp = Math.min(maxMp, mp + dt * regen + 2 * hits); };
  while (t < secs) {
    // the skill with the most BEU a cast (x the foes it reaches) that is ready and paid for; the buffs first when down
    let pick = null, best = -1;
    for (const s of skills) {
      if ((ready[s.id] || 0) > t + 1e-9) continue;
      const cost = game ? manaFor(s.cost, L, 1) : 0; if (cost > mp) continue;
      const v = s.beu > 0 ? beuOf(s) * reach(s) : 99; // (a buff that is ready goes up first)
      if (v > best) { best = v; pick = s; }
    }
    if (pick) {
      const cast = game ? Math.max(.3, pick.cast || .75) : .75, cost = game ? manaFor(pick.cost, L, 1) : 0;
      mp -= cost; ready[pick.id] = t + pick.cd;
      if (pick.id === 'arc_hunters_mark') { until.mark = t + cast + STATUS.mark.dur; step(cast); continue; }
      if (pick.id === 'arc_ember_arrows') { until.ember = t + 8; step(Math.max(.3, cast)); continue; }
      const n = reach(pick), d = beuOf(pick) * K * n * crit() * taken();
      if (game && pick.id === 'war_shield_bash') until.sunder = t + cast + STATUS.sunder.dur;
      dmg += d; step(cast, Math.ceil(n));
      continue;
    }
    // a basic blow until the next skill is ready (in steps of a quarter second)
    const dt = .25;
    if (basicSpark && (!game || mp >= manaFor(spark.cost, L, 1))) {
      if (game) mp -= manaFor(spark.cost, L, 1) * dt / .75;
      dmg += spark.beu / .75 * dt * (game ? mul.mage || 1 : 1) * crit() * taken(); step(dt, dt / .75);
    } else {
      const b = basicSpark ? 1 : BASIC_BEU[job]; // (a mage out of mana: her staff's blow, the level's power)
      dmg += b * dt * crit() * taken() + (game && t < until.ember ? .05 * K * dt : 0); step(dt, dt);
    }
  }
  return dmg / secs;
}
const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const jobDps = (job, L, o) => avg(BUILDS[job].map((b) => fight(job, b, L, o)));
const builds = (job, L, o) => BUILDS[job].map((b) => [b.id, fight(job, b, L, o)]);

function table(mode, mul = JOB_MUL, aoe = AOE_MUL) {
  const rows = [];
  for (const L of LEVELS) {
    const one = Object.fromEntries(JOBS.map((j) => [j, jobDps(j, L, { mode, mul, aoe })]));
    const burst = Object.fromEntries(JOBS.map((j) => [j, jobDps(j, L, { mode, mul, aoe, secs: 10 })]));
    const crowd = Object.fromEntries(JOBS.map((j) => [j, jobDps(j, L, { mode, mul, aoe, secs: 60, foes: 8 })]));
    rows.push({ L, one, burst, crowd });
  }
  return rows;
}
const spread = (o) => { const v = Object.values(o), m = avg(v); return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, x / m - 1])); };
const pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;
const f2 = (x) => x.toFixed(2);

// --tune: 13.4 knob 1 (one multiplier a job) and knob 3 by shape (AOE_MUL: the skills that reach a crowd) together, so each
// job's game-mode single target and crowd of 8 (the mean of the three levels) come to the jobs' means
function tune(withAoe = true) {
  const mul = { ...JOB_MUL }, aoe = { ...AOE_MUL };
  const m3 = (j, o) => avg(LEVELS.map((L) => jobDps(j, L, { mode: 'game', mul, aoe, ...o })));
  for (let it = 0; it < 60; it++) {
    const one = Object.fromEntries(JOBS.map((j) => [j, m3(j, {})])), crowd = Object.fromEntries(JOBS.map((j) => [j, m3(j, { secs: 60, foes: 8 })]));
    const m1 = avg(Object.values(one)), m8 = avg(Object.values(crowd));
    for (const j of JOBS) { mul[j] *= Math.pow(m1 / one[j], .5); if (withAoe) aoe[j] = Math.min(2.5, Math.max(.4, aoe[j] * Math.pow((m8 / crowd[j]) / (m1 / one[j]), .4))); }
  }
  const r2 = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 100) / 100]));
  return { JOB_MUL: r2(mul), AOE_MUL: r2(aoe) };
}

export { fight, jobDps, BUILDS, LEVELS, critOf };
// (the report below runs only from the command line: tools/jobsim_all.mjs imports the fights above)
if (process.argv[1]?.endsWith('jobsim_t1.mjs')) {
const args = process.argv.slice(2), mdAt = args.indexOf('--md');
const out = [];
const say = (s = '') => { out.push(s); console.log(s); };
const show = (title, rows, key, lim) => {
  say(`| level | ${JOBS.join(' | ')} | worst spread | within ${lim} |`); say(`|---|${JOBS.map(() => '---').join('|')}|---|---|`);
  for (const r of rows) { const s = spread(r[key]), w = Math.max(...Object.values(s).map(Math.abs)); say(`| ${r.L} | ${JOBS.map((j) => `${f2(r[key][j])} (${pct(s[j])})`).join(' | ')} | ${pct(w)} | ${w <= parseFloat(lim) / 100 + 1e-9 ? 'yes' : 'NO'} |`); }
  say();
};
say(`JOB_MUL = ${JSON.stringify(JOB_MUL)}, AOE_MUL = ${JSON.stringify(AOE_MUL)}`); say();
for (const mode of ['spec', 'game']) {
  const rows = table(mode);
  say(`### ${mode === 'spec' ? '13.3 rules (cast .75, no mana, K in the BEU)' : 'as the game plays it (casts, mana, tier factor, statuses)'}`); say();
  say('Single target, 120 s (BEU a second; 13.1: +-5%)'); say(); show('single', rows, 'one', '5%');
  say('Burst, the first 10 s (13.1: +-15%, the rogue may be higher)'); say(); show('burst', rows, 'burst', '15%');
  say('Crowd of 8, 60 s (13.1: +-7%)'); say(); show('crowd', rows, 'crowd', '7%');
}
say('Warrior builds, single target (game mode)'); say();
say('| level | ' + BUILDS.warrior.map((b) => b.id).join(' | ') + ' |'); say('|---|' + BUILDS.warrior.map(() => '---').join('|') + '|');
for (const L of LEVELS) say(`| ${L} | ${builds('warrior', L, { mode: 'game' }).map(([, v]) => f2(v)).join(' | ')} |`);
say();
say('Crit chance used (base 10% + DEX x .01%; 75% primary, 20% secondary): ' + LEVELS.map((L) => `L${L} ${JOBS.map((j) => `${j} ${(critOf(j, L) * 100).toFixed(1)}%`).join(', ')}`).join('; '));
if (args.includes('--tune')) { say(); say('(the shipped knobs: tools/jobsim_all.mjs --tune, as the game plays it, balance-all.md)'); say(`tuned, knob 1 alone (game single target, the mean of levels ${LEVELS.join('/')}): ${JSON.stringify(tune(false).JOB_MUL)}`); say(`tuned, knobs 1 and 3 (single target and crowd; AOE_MUL held to .4-2.5): ${JSON.stringify(tune())}`); }
if (mdAt >= 0) writeFileSync(args[mdAt + 1], out.join('\n') + '\n');
}
