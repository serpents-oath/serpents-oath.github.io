// BETA ONLINE JOBS, phase 7: the rogue's balance simulator for tiers 2-5 (Roy's jobs spec 13.1-13.4; the brief 28.10: "a balance
// pass per tier with the simulator: single target within +-5% of the target in 13.1"). Reads js/online/jobt1data.js (tier 1) and
// js/online/jobs/rogue_data.js (tiers 2-5) as they are: the numbers the game plays. Modelled on tools/jobsim_t1.mjs.
//   spec   13.3's own rules: every damage skill holds her .75 s, at most once a cooldown, the most BEU a cast first, the rest basic
//          blows (rogue 1.05 BEU a second), DEX crit (75% of the points in LUK, 20% in DEX), no mana, no masteries. The tables'
//          K is already in the BEU: at 13.3's representative levels (60 / 115 / 175 / 250) this should land on 2.78 / 3.63 /
//          4.59 / 5.52.
//   game   what js/online/jobs/rogue.js plays: each skill's own cast time, the mana (pool 50 + 8(L-1), regen .5(1.1 + .05L) a
//          second, +2 a blow that lands, 7.2's costs, an ultimate a flat 250), the tier factor (skills x tierK(L) x the tier's
//          ROG_MUL; tier 1 x JOB_MUL.rogue), the masteries (Viper's Bite -1 s; ambush +80% and poisons to 3; poisons +10% and
//          Triple Shadowstep -2 s; tiers 1-2 +15% and Hermes' Stride's 2 charges) and the rogue's own: stealth and the ambush
//          (Hades' Veil, Night Cloak, Smoke Screen and Hermes' Heist give the next blow +50% / +80% and a sure critical; inside
//          Night of Nyx every blow is one), Shadows of Hermes (the next 5 skills echo twice at 30%), Coup de Grace (+20% for
//          each of her poisons on the foe), Erebus Strike (+150% under 30% health: the dummy's last 30% of the fight).
//   The game-mode target of a tier is 13.3's target x r, where r is what the game makes of tier 1 against 13.3 (the rogue at
//   39, game / spec: the mana and the casts the spec's table does not count, 13.3 "what the simulator does not count"), so a
//   tier keeps the same distance from its table that tier 1 has (balance-t1.md). Builds: daggers (+ a charm) and a pair (13.3
//   "rogue: pair and dagger"); the job's number is their mean.
// Usage: node tools/jobsim_rogue.mjs [--md <file>] [--tune]
import { writeFileSync } from 'node:fs';
import { T1, JOB_MUL, BASIC_BEU, tierK, manaFor } from '../js/online/jobt1data.js';
import { R, ROG_MUL, MASTERY, STEALTH, SHAPE_REACH, TIER_TARGET, REP_LEVEL, ULT_MANA } from '../js/online/jobs/rogue_data.js';

const CRIT_BASE = .1, CRIT_MULT = 1.75, DEX_PER = .0001;
const BUILDS = [{ id: 'daggers', has: ['short'], blows: 2 }, { id: 'pair', has: ['short', 'pair'], blows: 2.2 }]; // blows: her basic blows a second (catalog.js tempo: a dagger 1.5, a pair 1.7 swings to a sword's 1; each landed blow +2 mana)
const TIERS = { 2: [40, 60, 79], 3: [80, 115, 149], 4: [150, 175, 199], 5: [200, 250, 300] };
const SPEC_LEVELS = [10, 40, 80, 150, 200, 250, 300]; // 13.1: "check at levels 10, 40, 80, 150, 200, 250, 300"
const tierAt = (L) => (L >= 200 ? 5 : L >= 150 ? 4 : L >= 80 ? 3 : L >= 40 ? 2 : 1);
const pts = (L) => 8 * (L - 1);
const critOf = (L) => Math.min(.85, CRIT_BASE + .2 * pts(L) * DEX_PER);
const critF = (c) => 1 + (CRIT_MULT - 1) * c;
// T1 numbers for the rogue: the shapes and cast times of jobt1data.js, the blows on one foe and the poison's share (jobt1data OLD_HITS)
const T1X = { fangs: { blows: 2, dot: .25 }, dash: { blows: 1 }, rog_backstab: { blows: 1 }, skill_005: { blows: 2 }, flurry: { blows: 6 }, venom: { blows: 1, dot: .5 }, fog: {}, rog_cutpurse: { blows: 1 } };
const STEALTHERS = { veil: 1, rog_night_cloak: 1, rog_smoke_screen: 1 }; // (a buff that readies an ambush)

function skillsAt(L, build, whole = false) { // (whole: every skill of her tier, as 13.3's table counts them)
  const T = tierAt(L), out = [];
  for (const [id, s] of Object.entries(T1)) if (s.job === 'rogue' && (s.lvl <= L || whole)) out.push({ id, tier: 1, ...s, ...T1X[id] });
  for (const [id, s] of Object.entries(R)) if ((s.lvl <= L || whole) && s.tier <= T) out.push({ id, ...s });
  return out.filter((s) => !s.needs || build.has.includes(s.needs));
}

// one fight -> BEU a second (every foe summed); o.use counts the casts of each skill
function fight(build, L, { mode = 'game', secs = 120, foes = 1, mul = ROG_MUL, use = null, whole = false, manaCap = 0 } = {}) {
  const game = mode === 'game', T = tierAt(L), M = (k) => game && T >= k;
  const all = skillsAt(L, build, whole);
  const dmgSkills = all.filter((s) => s.beu > 0), buffs = game ? all.filter((s) => STEALTHERS[s.id] || s.id === 'rog_shadows_of_hermes') : [];
  const Kof = (s) => (game ? tierK(L) * (s.tier === 1 ? JOB_MUL.rogue : 1) * (T > 1 ? mul[T] || 1 : 1) * (M(5) && s.tier <= 2 ? 1 + MASTERY[5].lowTier : 1) : 1); // (game: ROG_MUL by the tier she holds, on every skill, as rogue.js; spec: the tables as written)
  const cdOf = (s) => s.cd - (M(2) && s.id === 'fangs' ? MASTERY[2].fangsCd : 0) - (M(4) && s.id === 'skill_057' ? MASTERY[4].stepCd : 0);
  const costOf = (s) => (game ? (s.ult ? ULT_MANA : manaFor(s.cost, manaCap ? Math.min(L, manaCap) : L)) : 0); // (manaCap: what-if the 7.2 level multiplier stopped at manaCap, like tierK at 30)
  const reach = (s) => (foes > 1 ? SHAPE_REACH[s.shape || 'single'](foes) : 1);
  const amb = STEALTH.ambush + (M(3) ? MASTERY[3].ambush - STEALTH.ambush : 0); // +50%, +80% with the Daughter of Night
  const maxMp = 50 + 8 * (L - 1), regen = .5 * (1.1 + .05 * L), cAvg = critF(critOf(L)), cAmb = (1 + amb) * CRIT_MULT;
  let t = 0, mp = maxMp, dmg = 0, ambush = false, nyxUntil = -1, echoes = 0;
  const ready = {}, poisonUntil = {}, charges = {};
  const step = (dt, hits = 0) => { t += dt; if (game) mp = Math.min(maxMp, mp + dt * regen + 2 * hits); };
  const pick = (list, val) => { let best = null, bv = -1; for (const s of list) { if ((ready[s.id] || 0) > t + 1e-9) continue; if (costOf(s) > mp) continue; const v = val(s); if (v > bv) { bv = v; best = s; } } return best; };
  while (t < secs) {
    // a buff first, when it is ready and paid for (game: a stealth that readies the ambush, Shadows of Hermes)
    const b = !ambush && t >= nyxUntil ? pick(buffs.filter((s) => STEALTHERS[s.id]), () => 1) : null;
    const sh = !echoes ? pick(buffs.filter((s) => s.id === 'rog_shadows_of_hermes'), () => 1) : null;
    const bb = sh || b;
    if (bb) { mp -= costOf(bb); ready[bb.id] = t + cdOf(bb); if (bb.id === 'rog_shadows_of_hermes') echoes = 5; else ambush = true; if (use) use[bb.id] = (use[bb.id] || 0) + 1; step(game ? Math.max(.3, bb.cast || .5) : .75); continue; }
    // (13.3: the most BEU a cast first; in the game, once the pool is under 60%, the most damage a mana: what a player short of mana does)
    const s = pick(dmgSkills, (x) => x.beu * reach(x) * (game ? Kof(x) / (mp < maxMp * .6 ? Math.max(1, costOf(x)) : 1) : 1));
    if (s) {
      const cast = game ? Math.max(.3, s.cast || .75) : .75, n = reach(s), K = Kof(s);
      mp -= costOf(s);
      if (s.charges && game) { charges[s.id] = (charges[s.id] ?? s.charges) - 1; ready[s.id] = charges[s.id] > 0 ? t + .3 : t + cdOf(s); if (charges[s.id] <= 0) charges[s.id] = s.charges; } else ready[s.id] = t + cdOf(s);
      const dotShare = game ? s.dot || 0 : 0, direct = 1 - dotShare;
      let mulX = 1;
      if (game && s.id === 'rog_coup_de_grace') mulX *= 1 + .2 * Object.values(poisonUntil).filter((u) => u > t).length;
      if (game && s.id === 'rog_erebus_strike' && t > secs * .7) mulX *= 2.5;
      if (game && echoes > 0) { mulX *= 1.6; echoes--; }
      // the blows: an ambush on the first (a sure crit, +50/80%), every blow inside Night of Nyx; the rest her average crit
      const first = 1 / Math.max(1, s.blows || 1), inNyx = game && t < nyxUntil;
      const critPart = inNyx ? cAmb : game && ambush ? first * cAmb + (1 - first) * cAvg : cAvg;
      const poison = game && dotShare ? dotShare * (M(4) ? 1 + MASTERY[4].poison : 1) : 0;
      const d = s.beu * K * n * mulX * (direct * critPart + poison);
      if (game && ambush) ambush = false;
      if (game && dotShare) poisonUntil[s.id] = t + cast + 5;
      if (game && s.id === 'rog_coup_de_grace') for (const k of Object.keys(poisonUntil)) poisonUntil[k] = 0;
      if (game && s.id === 'rog_night_of_nyx') nyxUntil = t + cast + STEALTH.nyxDur;
      if (game && s.id === 'rog_hermes_heist') ambush = true; // (it ends in 2 s of stealth)
      dmg += d; if (use) use[s.id] = (use[s.id] || 0) + 1;
      step(cast, Math.ceil(n * (s.blows || 1)));
      continue;
    }
    // a basic blow until the next skill is ready (in steps of a quarter second)
    const dt = .25, cB = game && (ambush || t < nyxUntil) ? cAmb : cAvg;
    dmg += BASIC_BEU.rogue * dt * cB; if (ambush) ambush = false; step(dt, dt * (build.blows || 1));
  }
  return dmg / secs;
}
const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const dps = (L, o) => avg(BUILDS.map((b) => fight(b, L, o)));
// r: what the game makes of tier 1 (39, the last level of tier 1) against 13.3
const R1 = 1; // (balance-all.md 28.10: one convention for the four jobs, the game mode on 13.3's own target; was game / spec at 39)
const targetOf = (L) => TIER_TARGET[tierAt(L)] * R1;

// --tune: knob 1 by tier, so the game's single target at the tier's representative level (13.3: 60 / 115 / 175 / 250) comes to its target
// the shipped convention (the coordinator's agents, 28.10: the archer and the rogue alike): each tier's knob evens 13.3's own rules
// at the representative level with the whole tier (the table's number), relative to tier 1's knob; mana is Roy's question
function tuneSpec() {
  const mul = { ...ROG_MUL };
  for (const tr of [2, 3, 4, 5]) for (let it = 0; it < 30; it++) { const L = REP_LEVEL[tr], m = dps(L, { mode: 'spec', mul, whole: true }) / TIER_TARGET[tr]; mul[tr] *= 1 / m; }
  return Object.fromEntries(Object.entries(mul).map(([k, v]) => [k, Math.round(v * 100) / 100]));
}
function tune(manaCap = 0) {
  const mul = { ...ROG_MUL };
  for (const tr of [2, 3, 4, 5]) for (let it = 0; it < 40; it++) {
    const L = REP_LEVEL[tr], m = dps(L, { mode: 'game', mul, manaCap }) / targetOf(L); // (13.3's representative level of the tier: its table's number is that level's)
    mul[tr] *= Math.pow(1 / m, .8);
  }
  return Object.fromEntries(Object.entries(mul).map(([k, v]) => [k, Math.round(v * 100) / 100]));
}

export { fight, dps, BUILDS, tierAt };
// (the report below runs only from the command line: tools/jobsim_all.mjs imports the fights above)
if (process.argv[1]?.endsWith('jobsim_rogue.mjs')) {
const args = process.argv.slice(2), mdAt = args.indexOf('--md');
const out = []; const say = (s = '') => { out.push(s); console.log(s); };
const pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`, f2 = (x) => x.toFixed(2);
say(`ROG_MUL = ${JSON.stringify(ROG_MUL)} (tier 1: JOB_MUL.rogue ${JOB_MUL.rogue}); r (tier 1, game / spec at 39) = ${R1.toFixed(3)}`); say();
say('### 13.3 rules (cast .75, no mana, no masteries; the tables\' K in the BEU)'); say();
say('| level | tier | daggers | pair | mean | 13.3 target | off | the whole tier (13.3\'s way) | off |'); say('|---|---|---|---|---|---|---|---|---|');
for (const L of [...new Set([...Object.values(REP_LEVEL), ...SPEC_LEVELS])].sort((a, b) => a - b)) {
  const v = BUILDS.map((b) => fight(b, L, { mode: 'spec' })), m = avg(v), tg = TIER_TARGET[tierAt(L)], w = dps(L, { mode: 'spec', whole: true });
  say(`| ${L} | ${tierAt(L)} | ${f2(v[0])} | ${f2(v[1])} | ${f2(m)} | ${tg} | ${pct(m / tg - 1)} | ${f2(w)} | ${pct(w / tg - 1)} |`);
}
say();
say(`### as the game plays it (casts, mana, tier factor, masteries, stealth and ambush); target = 13.3 x ${R1.toFixed(3)}`); say();
say('Single target, a 120 s dummy (13.1: +-5%)'); say();
say('| level | tier | daggers | pair | mean | target | off | within 5% |'); say('|---|---|---|---|---|---|---|---|');
const lv = [...new Set([39, ...Object.values(TIERS).flat(), ...SPEC_LEVELS.filter((L) => L >= 40), ...Object.values(REP_LEVEL).filter((L) => L >= 40)])].sort((a, b) => a - b);
for (const L of lv) { const v = BUILDS.map((b) => fight(b, L)), m = avg(v), tg = targetOf(L), off = m / tg - 1; say(`| ${L}${Object.values(REP_LEVEL).includes(L) ? ' (13.3)' : ''} | ${tierAt(L)} | ${f2(v[0])} | ${f2(v[1])} | ${f2(m)} | ${f2(tg)} | ${pct(off)} | ${Math.abs(off) <= .05 ? 'yes' : 'NO'} |`); }
say();
say('Burst, the first 10 s, and a crowd of 8 for 60 s (game)'); say();
say('| level | burst | burst / single | crowd of 8 | crowd / single |'); say('|---|---|---|---|---|');
for (const L of [60, 115, 175, 250]) { const one = dps(L), bu = dps(L, { secs: 10 }), cr = dps(L, { secs: 60, foes: 8 }); say(`| ${L} | ${f2(bu)} | ${f2(bu / one)} | ${f2(cr)} | ${f2(cr / one)} |`); }
say();
say('The rotation (casts in 120 s, daggers, game; 13.1: at least 2 skills of earlier tiers)'); say();
for (const L of [60, 115, 175, 250]) {
  const use = {}; fight(BUILDS[0], L, { use }); const T = tierAt(L);
  const tierOfId = (id) => (T1[id] ? 1 : R[id]?.tier);
  const older = Object.keys(use).filter((id) => tierOfId(id) < T && (T1[id]?.beu || R[id]?.beu));
  say(`- L${L} (tier ${T}): ${Object.entries(use).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${id} ${n}`).join(', ')}. Earlier tiers' damage skills used: ${older.length} (${older.join(', ')}).`);
}
say();
say('Crit chance used (10% + DEX x .01%; DEX 20% of the points): ' + [40, 80, 150, 200, 250, 300].map((L) => `L${L} ${(critOf(L) * 100).toFixed(1)}%`).join(', '));
if (args.includes('--whatif')) { say(); say('What if the 7.2 level multiplier of the costs stopped at 30 (as tierK does): game single target with ROG_MUL as is'); say(); for (const L of [39, 60, 115, 175, 250, 300]) say(`- L${L}: ${f2(dps(L, { manaCap: 30 }))} (target ${f2(targetOf(L))}, today ${f2(dps(L))})`); }
if (args.includes('--tune')) { say(); say(`for reference, ROG_MUL under 13.3's rules (spec mode, the whole tier, at 60 / 115 / 175 / 250): ${JSON.stringify(tuneSpec())}`); say(`what the game-mode target needs: ${JSON.stringify(tune())} (the shipped knobs: tools/jobsim_all.mjs --tune, as the game plays it, balance-all.md)`); }
if (mdAt >= 0) writeFileSync(args[mdAt + 1], out.join('\n') + '\n');
}
