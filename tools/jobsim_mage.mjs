// BETA ONLINE JOBS, phase 7: the balance simulator of the mage's tiers 2-5, both paths (Roy's jobs spec 13.1-13.4; the brief
// 28.10: "single target within +-5% of the target in 13.1, the mage Asclepius path at 55-65%"). Reads js/online/jobt1data.js
// and js/online/jobs/magedata.js as they are (the numbers the game plays) and prints, per tier and path, at the tier's
// representative level (13.3: 60 / 115 / 175 / 250) and at its first and last levels:
//   spec   13.3's own rules: every damage skill holds her .75 s, at most once a cooldown, the most BEU a cast first, the rest
//          the best basic spell she has (.75 s a cast), no mana, no crit (the mage has none from DEX), K already in the BEU.
//          This should land on 13.3's table (2.78 / 3.63 / 4.59 / 5.52; Asclepius 1.81 / 2.00 / 2.52 / 3.02).
//   game   what js/online/jobs/mage.js plays: each skill's own cast time, the mana of 7.2 (pool, regen, +2 a blow that lands,
//          the costs by level; an ultimate 250), the tier factor of 7.1 (skills x tierK(level) x JOB_MUL.mage x TIER_MUL[path]
//          [tier]; the basic spell x JOB_MUL.mage x TIER_MUL, no tierK), the masteries (11), Elemental Overload, the Theurgy's
//          +6% (a Hecate rotation keeps two elements on its foe), and the basic spell she plays: her path's newest one (an
//          Asclepius mage heals with hers). Out of mana: her staff's blow, 1.0 BEU a second.
//   three fights: single (a 120 s dummy), burst (its first 10 s), crowd (8 foes, each skill reaching SHAPE_REACH of them, 60 s).
// Usage: node tools/jobsim_mage.mjs [--md <file>] [--tune]   --tune prints the TIER_MUL that puts the game mode on the targets
import { writeFileSync } from 'node:fs';
import { T1, JOB_MUL, tierK, manaFor, SHAPE_REACH } from '../js/online/jobt1data.js';
import { MT, TIER_MUL, TARGET, REP_LEVEL, PATHS, ULT_MANA, masteryOf, OVERLOAD, basicMana } from '../js/online/jobs/magedata.js';

const TIER_LV = { 2: [40, 60, 79], 3: [80, 115, 149], 4: [150, 175, 199], 5: [200, 250, 300] };
const pts = (L) => 8 * (L - 1), intOf = (L) => .75 * pts(L);
const ELEMENTAL = new Set(['skill_002', 'fireball', 'skill_008', 'mag_static_bolt', 'skill_073', 'blizzard', 'meteor', 'thunder', 'iceprison', 'chimaera', 'skill_031', 'skill_029', 'skill_019', 'skill_041', 'skill_040', 'skill_052', 'mag_hecate_torches', 'mag_primordial_flame', 'mag_absolute_zero', 'mag_zeus_judgment', 'mag_three_faces', 'skill_086', 'skill_087', 'skill_093', 'mag_elemental_convergence']);

// every mage skill she has at level L on this path: { id, beu, cd, cost, cast, shape, basic, ult, tier }
function kit(path, L) {
  const out = [];
  for (const [id, s] of Object.entries(T1)) if (s.job === 'mage' && s.lvl <= L) out.push({ id, ...s, tier: 1 });
  for (const [id, s] of Object.entries(MT)) if (s.lvl <= L && (!s.path || s.path === path)) out.push({ id, ...s });
  return out;
}
const tierAt = (L) => (L >= 200 ? 5 : L >= 150 ? 4 : L >= 80 ? 3 : L >= 40 ? 2 : 1);

function fight(path, L, { mode = 'game', secs = 120, foes = 1, mul = TIER_MUL } = {}) {
  const game = mode === 'game', tier = tierAt(L), M = masteryOf(path, tier), TM = (mul[path] || {})[tier] || 1;
  const Kof = (s) => (game ? tierK(L, s.tier || 1) * JOB_MUL.mage * TM : 1), KB = game ? JOB_MUL.mage * TM : 1;
  const all = kit(path, L), skills = all.filter((s) => !s.basic && s.beu > 0);
  const basics = all.filter((s) => s.basic);
  // the basic spell: 13.3 "the best she has" (spec); the game plays her path's newest (an Asclepius mage heals with hers)
  const basic = game ? basics.sort((a, b) => b.tier - a.tier || b.beu - a.beu)[0] : basics.sort((a, b) => b.beu - a.beu)[0];
  const over = game && path === 'hecate' && all.some((s) => s.id === 'mag_elemental_overload');
  const reach = (s) => (foes > 1 ? SHAPE_REACH[s.shape || 'single'](foes) : 1);
  const beuOf = (s) => s.beu * (game ? (M.beu[s.id] || 1) * (M.twoEl && ELEMENTAL.has(s.id) ? 1 + M.twoEl : 1) : 1);
  const maxMp = (50 + 8 * (L - 1)) * (1 + .0006 * intOf(L)), regen = .5 * (1.1 + .05 * L);
  const costOf = (s) => (s.ult ? ULT_MANA : manaFor(s.cost, L, s.tier || 1));
  let t = 0, mp = maxMp, dmg = 0, overUntil = -1; const ready = {};
  const step = (dt, hits = 0) => { t += dt; if (game) mp = Math.min(maxMp, mp + dt * regen + 2 * hits); };
  const ov = () => (t < overUntil ? 1 + OVERLOAD.per * OVERLOAD.max : 1);
  while (t < secs) {
    if (over && (ready.ovl || 0) <= t && mp >= manaFor(52, L, 3)) { mp -= manaFor(52, L, 3); ready.ovl = t + 30; overUntil = t + .4 + OVERLOAD.time; step(.4); continue; }
    let pick = null, best = -1;
    for (const s of skills) {
      if ((ready[s.id] || 0) > t + 1e-9) continue;
      if (game && costOf(s) > mp) continue;
      const v = beuOf(s) * Kof(s) * reach(s); if (v > best) { best = v; pick = s; }
    }
    if (pick) {
      const cast = game ? Math.max(.3, pick.cast || .75) : .75;
      if (game) mp -= costOf(pick); ready[pick.id] = t + pick.cd;
      const n = reach(pick); dmg += beuOf(pick) * Kof(pick) * n * ov(); step(cast, Math.ceil(n));
      continue;
    }
    const dt = .25;
    const bm = basic && (basic.tier > 1 ? basicMana(basic.cost) : manaFor(basic.cost, L, 1));
    if (basic && (!game || mp >= bm)) {
      if (game) mp -= bm * dt / .75;
      dmg += basic.beu * (game ? M.beu[basic.id] || 1 : 1) / .75 * dt * KB * ov(); step(dt, dt / .75); // (a twin / triple bolt splits its budget over the foes it reaches: the same in all)
    } else { dmg += 1 * dt; step(dt, dt); }
  }
  return dmg / secs;
}

const f2 = (x) => x.toFixed(2), pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;
function tune() {
  const mul = JSON.parse(JSON.stringify(TIER_MUL));
  for (const path of PATHS) for (let tier = 2; tier <= 5; tier++) {
    for (let it = 0; it < 40; it++) { const v = fight(path, REP_LEVEL[tier], { mul }); mul[path][tier] *= Math.pow(TARGET[path][tier] / v, .7); }
    mul[path][tier] = Math.round(mul[path][tier] * 100) / 100;
  }
  return mul;
}

export { fight, kit, tierAt };
// (the report below runs only from the command line: tools/jobsim_all.mjs imports the fights above)
if (process.argv[1]?.endsWith('jobsim_mage.mjs')) {
const args = process.argv.slice(2), mdAt = args.indexOf('--md'), out = [];
const say = (s = '') => { out.push(s); console.log(s); };
say(`JOB_MUL.mage = ${JOB_MUL.mage}, TIER_MUL = ${JSON.stringify(TIER_MUL)}`); say();
for (const mode of ['spec', 'game']) {
  say(`### ${mode === 'spec' ? '13.3 rules (cast .75, no mana, the best basic spell, K in the BEU)' : 'as the game plays it (casts, mana, tier factor, masteries)'}`); say();
  say('| tier | level | path | single 120 s | target | vs target | burst 10 s | crowd of 8 | Asclepius / Hecate |'); say('|---|---|---|---|---|---|---|---|---|');
  for (let tier = 2; tier <= 5; tier++) for (const L of TIER_LV[tier]) {
    const h = fight('hecate', L, { mode }), a = fight('asclepius', L, { mode });
    for (const [path, v] of [['hecate', h], ['asclepius', a]]) {
      const tg = TARGET[path][tier], rep = L === REP_LEVEL[tier];
      say(`| ${tier} | ${L}${rep ? ' (rep.)' : ''} | ${path} | ${f2(v)} | ${rep ? f2(tg) : ''} | ${rep ? pct(v / tg - 1) : ''} | ${f2(fight(path, L, { mode, secs: 10 }))} | ${f2(fight(path, L, { mode, secs: 60, foes: 8 }))} | ${path === 'asclepius' ? (a / h * 100).toFixed(0) + '%' : ''} |`);
    }
  }
  say();
}
if (args.includes('--tune')) { say('(the shipped knobs: tools/jobsim_all.mjs --tune, as the game plays it, balance-all.md)'); const m = tune(); say(`tuned TIER_MUL (game single target on 13.3's target at the representative level): ${JSON.stringify(m)}`); }
if (mdAt >= 0) writeFileSync(args[mdAt + 1], out.join('\n') + '\n');
}
