// BETA ONLINE JOBS, phase 7: the warrior's balance simulator for tiers 2-5 (Roy's jobs spec 13.1-13.4; the coordinator's brief:
// "a balance pass per tier with the simulator: single target within +-5% of the target in 13.1"). Reads the same data the game
// plays (js/online/jobt1data.js for the first tier, js/online/jobs/warrior_data.js for 2-5) and prints, by level:
//   spec   13.3's own rules: the whole tier and those before it, every damage skill holds her .75 s, at most once a cooldown, the most BEU a cast first, the rest
//          basic blows (1.0 BEU a second), DEX crit (75% of the points in STR, 20% in DEX), no mana, no masteries, the
//          tables' BEU as written (WAR[id].spec). It should land on 13.3's targets (2.78 / 3.63 / 4.59 / 5.52).
//   game   what jobt1.js + jobs/warrior.js play: each skill's own cast time, the mana (pool, regen, +2 a blow that lands, the
//          costs of 7.2 by level, the ultimates a flat 250), skills x tierK(level) x JOB_MUL (a basic blow x 1), the beu after
//          TIER_K[her tier], the masteries of 8 (cooldowns, Shield Bash's 15% sunder, +6% against a sundered foe, tiers 1-2 +15%),
//          War Cry's +25% on herself, the 12.4 cap. Its target: 13.3's x the first tier's own game/spec ratio (balance-t1.md:
//          the four jobs' game single target at 39 came to 1.585 against the spec's 1.89 = .839, the mana's cost), so a tier
//          is "even" when it stands to its 13.3 target as the first tier stood to its own.
//   warrior = the mean of 4 builds (13.3): two-handed spear, two-handed blade, sword + shield, spear + shield. The counters
//   (Moonlit Reversal, Fated Reprisal, Riposte) are counted as landing (13.3 does too: the dummy is a stand-in for a fight).
// Usage: node tools/jobsim_war.mjs [--md <file>] [--tune]   --tune prints the TIER_K (13.4 knob 1 by her tier: every warrior skill
// x TIER_K[her tier]) that brings each tier's single target under 13.3's rules (the whole tier) to its target at the representative
// level (the convention the four jobs' agents agreed on 28.10), and what the game would need under today's mana and under a cap
import { writeFileSync } from 'node:fs';
import { T1, JOB_MUL, STATUS, tierK, manaFor, SHAPE_REACH, MULTI } from '../js/online/jobt1data.js';
import { WAR, TIER_K, MASTERY, ULT_MANA } from '../js/online/jobs/warrior_data.js';

const TARGET = { 1: 1.89, 2: 2.78, 3: 3.63, 4: 4.59, 5: 5.52 }; // 13.3, single target, BEU a second
const GAME_R = 1; // (balance-all.md 28.10: one convention for the four jobs, the game mode on 13.3's own target; was 1.585 / 1.89)
const REP = { 2: 60, 3: 115, 4: 175, 5: 250 }; // 13.3's representative levels
const LEVELS = [40, 60, 80, 115, 150, 175, 200, 250, 300]; // 13.1's checks (40 80 150 200 250 300) and 13.3's
const tierAt = (L) => (L >= 200 ? 5 : L >= 150 ? 4 : L >= 80 ? 3 : L >= 40 ? 2 : 1);
const CRIT_BASE = .1, CRIT_MULT = 1.75, DEX_PER = .0001;
const BUILDS = [
  { id: 'spear2', has: ['reach', 'twohand', 'blade2'] }, { id: 'blade2', has: ['twohand', 'blade2'] },
  { id: 'sword+shield', has: ['shield', 'sword', 'blade2'] }, { id: 'spear+shield', has: ['reach', 'shield'] },
];
const crit = (L) => 1 + (CRIT_MULT - 1) * Math.min(.85, CRIT_BASE + .2 * 8 * (L - 1) * DEX_PER);

// every warrior skill she has at L (tier 1 from T1, 2-5 from WAR, beu after `mul`), as the build can use them
function kit(build, L, { mode, mul }) {
  const game = mode !== 'spec', tier = tierAt(L), out = [];
  const has = (s, t) => (game ? s.lvl <= L : t <= tier); // (13.3: the whole tier at its representative level; the game: by level)
  for (const [id, s] of Object.entries(T1)) if (s.job === 'warrior' && has(s, 1)) out.push({ id, ...s, tier: 1 });
  for (const [id, s] of Object.entries(WAR)) if (has(s, s.tier)) out.push({ id, ...s, beu: s.spec });
  return out.filter((s) => !s.needs || build.has.includes(s.needs) || s.id === 'war_shield_bash').map((s) => {
    let beu = s.beu * (s.id === 'war_shield_bash' && !build.has.includes('shield') ? .85 : 1) * (mul[tier] ?? 1), cd = s.cd;
    if (game) for (let t = 2; t <= tier; t++) { const M = MASTERY[t]; if (M.cd?.[s.id]) cd += M.cd[s.id]; if (M.beuTiers?.includes(s.tier || 1)) beu *= 1 + M.beu; }
    return { ...s, beu, cd };
  });
}
function fight(build, L, { mode = 'game', secs = 120, foes = 1, mul = TIER_K } = {}) {
  const game = mode !== 'spec', tier = tierAt(L), K = game ? tierK(L) * JOB_MUL.warrior : 1, cr = crit(L), ML = mode === 'cap30' ? Math.min(L, 30) : L;
  const skills = kit(build, L, { mode, mul }).filter((s) => s.beu > 0 || (game && s.buff));
  const sunderAdd = game && tier >= 2 ? MASTERY[2].sunder : STATUS.sunder.add, vs = game && tier >= 4 ? 1 + MASTERY[4].vsSunder : 1;
  const reach = (s) => (foes > 1 ? SHAPE_REACH[s.shape || 'single'](foes) : 1);
  const maxMp = 50 + 8 * (L - 1), regen = .5 * (1.1 + .05 * L);
  let t = 0, mp = maxMp, dmg = 0; const ready = {}, until = { sunder: -1, cry: -1 };
  const taken = () => (game && t < until.sunder ? 1 + Math.min(STATUS.cap, sunderAdd) : 1);
  const self = () => (game && t < until.cry ? 1.25 : 1);
  const costOf = (s) => (!game ? 0 : s.ult ? ULT_MANA : manaFor(s.cost, ML));
  const step = (dt, hits = 0) => { t += dt; if (game) mp = Math.min(maxMp, mp + dt * regen + 2 * hits); };
  while (t < secs) {
    let pick = null, best = -1;
    for (const s of skills) {
      if ((ready[s.id] || 0) > t + 1e-9 || costOf(s) > mp) continue;
      const v = s.beu > 0 ? s.beu * reach(s) : 99; // (a buff that is ready goes up first)
      if (v > best) { best = v; pick = s; }
    }
    if (pick) {
      const cast = game ? Math.max(.3, pick.cast ?? .75) : .75; mp -= costOf(pick); ready[pick.id] = t + pick.cd;
      if (pick.buff) { until.cry = t + (pick.buff.dur || 10); step(Math.max(.3, cast)); continue; }
      const n = reach(pick), d = pick.beu * K * n * cr * taken() * self() * (t < until.sunder ? vs : 1);
      if (game && pick.id === 'war_shield_bash') until.sunder = t + cast + STATUS.sunder.dur;
      dmg += d; step(cast, Math.ceil(n));
      continue;
    }
    const dt = .25; dmg += dt * cr * taken() * self(); step(dt, dt);
  }
  return dmg / secs;
}
const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const mean = (L, o) => avg(BUILDS.map((b) => fight(b, L, o)));
const targetOf = (L, mode) => TARGET[tierAt(L)] * (mode !== 'spec' ? GAME_R : 1);
// --tune: TIER_K tier by tier at the representative level (13.4 knob 1 by her tier); mode cap30: what the proposal would need
function tune(mode = 'spec') {
  const mul = { ...TIER_K };
  for (const tier of [2, 3, 4, 5]) {
    const L = REP[tier]; let lo = .3, hi = 30;
    for (let it = 0; it < 50; it++) { mul[tier] = (lo + hi) / 2; if (mean(L, { mode, mul }) > targetOf(L, mode)) hi = mul[tier]; else lo = mul[tier]; }
    mul[tier] = Math.round(mul[tier] * 100) / 100;
  }
  return mul;
}

export { fight, mean, BUILDS, tierAt, TARGET, REP, LEVELS };
// (the report below runs only from the command line: tools/jobsim_all.mjs imports the fights above)
if (process.argv[1]?.endsWith('jobsim_war.mjs')) {
const args = process.argv.slice(2), mdAt = args.indexOf('--md'), out = [], say = (s = '') => { out.push(s); console.log(s); };
const f2 = (x) => x.toFixed(2), pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;
say(`TIER_K = ${JSON.stringify(TIER_K)}, JOB_MUL.warrior = ${JOB_MUL.warrior}`); say();
for (const mode of ['spec', 'game']) { // (cap30 is the game now: jobt1data.js MANA_CAP_LVL)
  say(`### ${{ spec: '13.3 rules (cast .75, no mana, no masteries, the tables\' BEU x TIER_K)', game: 'as the game plays it (casts, mana, tierK x JOB_MUL, TIER_K, masteries, War Cry, sunder)', cap30: 'a proposal: the game, with the 7.2 mana multiplier capped at level 30 like the tier factor (7.1)' }[mode]}`); say();
  say('Single target, 120 s (BEU a second); target = 13.3' + (mode !== 'spec' ? ` x ${GAME_R.toFixed(3)}` : '')); say();
  say(`| level | tier | ${BUILDS.map((b) => b.id).join(' | ')} | mean | target | off | within 5% |`); say(`|---|---|${BUILDS.map(() => '---').join('|')}|---|---|---|---|`);
  for (const L of LEVELS) {
    const v = BUILDS.map((b) => fight(b, L, { mode })), m = avg(v), T = targetOf(L, mode), off = m / T - 1;
    say(`| ${L}${Object.values(REP).includes(L) ? ' (rep.)' : ''} | ${tierAt(L)} | ${v.map(f2).join(' | ')} | ${f2(m)} | ${f2(T)} | ${pct(off)} | ${Math.abs(off) <= .05 ? 'yes' : 'NO'} |`);
  }
  say();
  say('Burst (first 10 s) and crowd of 8 (60 s), the 4-build mean'); say();
  say('| level | burst | crowd of 8 |'); say('|---|---|---|');
  for (const L of LEVELS) say(`| ${L} | ${f2(mean(L, { mode, secs: 10 }))} | ${f2(mean(L, { mode, secs: 60, foes: 8 }))} |`);
  say();
}
if (args.includes('--tune')) { say(`tuned TIER_K (13.3 rules, the whole tier, single target at ${Object.values(REP).join('/')}): ${JSON.stringify(tune())}`); say(`TIER_K the game mode needs: ${JSON.stringify(tune('game'))} (the shipped knobs: tools/jobsim_all.mjs --tune, as the game plays it, balance-all.md)`); }
if (mdAt >= 0) writeFileSync(args[mdAt + 1], out.join('\n') + '\n');
void MULTI;
}
