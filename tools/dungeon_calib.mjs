// BETA ONLINE: PARTY DUNGEONS, the boss HP calibration (Roy 05.11, party-dungeons-brief.md 7: "Boss HP = 4 x Reference Sustained
// DPS x 420 s; measure the effective DPS of a character with typical gear at the top of the range, with movement, dodging and
// mechanic downtime, not dummy DPS"). Re-runnable: run it again after any skill or gear change (skills-v2 is being rebuilt on
// another branch) and paste the new hp into js/online/dungeons/data.js and the SQL's dungeon_config (one number each).
//   1. single-target BEU a second per job at level L, as the game plays it, from the jobs' own simulators (tools/jobsim_all.mjs
//      play(): every job's real skill data, mana, masteries, statuses), written for the OLD rules (cooldowns everywhere)
//   2. x the 05.11 skill rules (js/skillrules.js: non-ultimate attack skills have NO cooldown and deal x0.8, a cast gate of one
//      basic blow of the weapon in hand, only basic blows give mana): a rotation engine below plays each job's kit both ways and
//      the ratio new / old is applied to (1). The engine's old-rules number is printed beside jobsim_all's as a self-check.
//   3. BEU -> hit points: one BEU is one blow of a level-L weapon in hand (rpg.js skillBase; progress.js weaponDmgRef(L)) x her
//      StatPower at the recommended split (balance.js: 75% primary, 17% secondary = levelPower(L)) x GEAR (on-level set
//      pieces' power, default 1: the measured in-game blow is checked in tests/dungeons_flow.mjs)
//   4. x the boss's own uptime: its fight script (data.js BOSSES) played over 420 s: telegraphs that make a melee / ranged
//      player move (each part's wind, and the share of players it reaches), the burrow (untargetable), phase transitions, the
//      charge's travel and its stuck window (x exposedMul), plus the dungeon's flat reposition share (data.js calib)
//   Reference DPS = the mean of warrior, archer, rogue and mage (Hecate) at the top of the range. HP = 4 x ref x 420.
// Usage: node tools/dungeon_calib.mjs [--dungeon rootbound] [--json] [--md FILE] [--gear 1.0] [--seed 7]
import { writeFileSync } from 'node:fs';
import { T1, JOB_MUL, BASIC_BEU, tierK, manaFor } from '../js/online/jobt1data.js';
import { WAR, TIER_K } from '../js/online/jobs/warrior_data.js';
import { ARC, TIER_MUL as ARC_MUL } from '../js/online/jobs/archer_data.js';
import { R as ROG, ROG_MUL } from '../js/online/jobs/rogue_data.js';
import { MT, TIER_MUL as MAGE_MUL } from '../js/online/jobs/magedata.js';
import { ATTACK_DMG_MUL } from '../js/skillrules.js';
import { weaponDmgRef } from '../js/progress.js';
import { levelPower } from '../js/online/balance.js';
import { play as jobsimPlay } from './jobsim_all.mjs';
import { DUNGEONS, BOSSES, TARGET_S, REF_PARTY } from '../js/online/dungeons/data.js';

const args = process.argv.slice(2), opt = (k, d = null) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const GEAR = +opt('--gear', 1);
export const JOBS = ['warrior', 'archer', 'rogue', 'hecate'];
const MELEE = { warrior: true, rogue: true, archer: false, hecate: false };
const HAS = { warrior: ['reach', 'twohand'], archer: ['bow'], rogue: ['short'], hecate: ['magic'] };
const BLOWS = { warrior: 1, archer: 1, rogue: 2, hecate: 0 };      // basic blows a second that land (each +2 mana; the mage's spell gives none)
const GATE = { warrior: 1.0, archer: 1.0, rogue: .5, hecate: .75 }; // s: one basic blow of the weapon in hand (skillrules.js attackInterval)
const tierAt = (L) => (L >= 200 ? 5 : L >= 150 ? 4 : L >= 80 ? 3 : L >= 40 ? 2 : 1);

// her kit at L: [{id, beu, cost, cast, cd, tier, ult}] (damage skills only; buffs and heals cost her no damage time in a solo rotation)
export function kit(row, L) {
  const job = row === 'hecate' ? 'mage' : row, out = [];
  const knob = (t) => (t === 1 ? JOB_MUL[job] : job === 'warrior' ? TIER_K[t] * JOB_MUL.warrior : job === 'archer' ? ARC_MUL[t] * JOB_MUL.archer : job === 'rogue' ? ROG_MUL[t] : MAGE_MUL.hecate[t] * JOB_MUL.mage);
  const add = (id, s, t) => {
    if (!(s.beu > 0) || s.basic || s.lvl > L || (s.needs && !HAS[row].includes(s.needs)) || (s.path && s.path !== 'hecate')) return;
    out.push({ id, beu: s.beu * tierK(L, t) * knob(t), cost: s.ult ? 250 : manaFor(s.cost, L, t), cast: Math.max(.3, s.cast || .75), cd: s.cd || 0, tier: t, ult: !!s.ult });
  };
  for (const [id, s] of Object.entries(T1)) if (s.job === job) add(id, s, 1);
  const T = { warrior: WAR, archer: ARC, rogue: ROG, mage: MT }[job];
  for (const [id, s] of Object.entries(T)) add(id, s, s.tier || tierAt(s.lvl));
  return out;
}
// one fight of `secs` against one target: BEU a second. rules 'old' (cooldowns as written) | 'new' (Roy 05.11)
export function rotation(row, L, rules = 'new', secs = 300) {
  const K = kit(row, L), nu = rules === 'new', job = row === 'hecate' ? 'mage' : row;
  const pool = (50 + 8 * (L - 1)) * (job === 'mage' ? 1 + .0006 * .75 * 8 * (L - 1) : 1), regen = .5 * (1.1 + .05 * L);
  const basicBeu = BASIC_BEU[job], basicCost = job === 'mage' ? 3 / .75 : 0; // (the mage's spell: 3 mana a .75 s cast)
  let t = 0, mp = pool, dmg = 0; const ready = {};
  const basic = (dt) => { dmg += basicBeu * dt; mp = Math.min(pool, mp + dt * (regen + 2 * BLOWS[row] - basicCost)); t += dt; };
  while (t < secs) {
    let pick = null, best = 0;
    for (const s of K) {
      if ((ready[s.id] || 0) > t + 1e-9 || s.cost > mp) continue;
      const v = s.beu * (nu && !s.ult ? ATTACK_DMG_MUL : 1) / Math.max(s.cast, nu ? GATE[row] : 0);
      if (v > best && v > basicBeu) { best = v; pick = s; }
    }
    if (!pick) { basic(.25); continue; }
    mp -= pick.cost;
    const cd = nu && !pick.ult ? 0 : pick.cd;
    ready[pick.id] = t + cd;
    dmg += pick.beu * (nu && !pick.ult ? ATTACK_DMG_MUL : 1);
    t += pick.cast; mp = Math.min(pool, mp + pick.cast * regen);
    if (nu && GATE[row] > pick.cast) basic(GATE[row] - pick.cast); // (the gate's rest: basic blows, they give mana)
  }
  return dmg / t;
}
// one BEU in hit points at level L
export const beuHp = (L, gear = GEAR) => weaponDmgRef(L) * levelPower(L) * gear;

// ---------------------------------------------------------------- the boss's own uptime
const rng = (seed) => { let s = seed >>> 0 || 7; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
// what the fight script costs a melee / ranged player over `secs`, with `n` players: {melee, ranged, exposedGain}
export function uptime(bossId, d, { n = 4, secs = TARGET_S, seed = 7 } = {}) {
  const B = BOSSES[bossId], C = d.calib || {}, rnd = rng(seed);
  let t = 0, lostM = 0, lostR = 0, exposed = 0, phase = 0; const next = {};
  const run = 6, close = 1.2; // m/s she runs at; s to close back in on a moved boss (melee)
  const P = B.phases, trans = P.slice(1).reduce((a, p) => a + (p.transition || 0), 0);
  lostM += trans; lostR += trans; // (the transitions: it cannot be hurt)
  while (t < secs) {
    phase = P.length - 1 - [...P].reverse().findIndex((p) => p.at >= 1 - t / secs); // (the phases by the fight's progress: HP falls ~ evenly with time)
    const ph = P[Math.max(0, Math.min(P.length - 1, phase))], gap = (B.gapS[0] + rnd() * (B.gapS[1] - B.gapS[0])) * ph.pace;
    const cand = ph.parts.filter((k) => (next[k] || 0) <= t && B.parts[k].w > 0 && (B.parts[k].when !== 'crowd' || n >= 3) && (B.parts[k].when !== 'behind' || n >= 2));
    if (!cand.length) { t += gap; continue; }
    let r = rnd() * cand.reduce((a, k) => a + B.parts[k].w, 0), k = cand[0];
    for (const c of cand) { r -= B.parts[c].w; if (r <= 0) { k = c; break; } }
    const A = B.parts[k]; next[k] = t + A.cd;
    const reach = (share) => Math.min(1, share); // the share of the party a telegraph lands under
    switch (A.kind) {
      case 'bite': lostM += A.wind * .5 * reach(1 / Math.max(1, n * .5)); break;                // the one it faces steps or blocks
      case 'ring': lostM += A.wind * .9; break;                                                    // every melee steps out
      case 'roots': { const s = reach((A.n[0] + A.n[1]) / 2 / n); lostM += 1.0 * s; lostR += 1.0 * s; break; }
      case 'burrow': lostM += A.wind + close; lostR += A.wind * .8; break;                          // underground: no one can hit it
      case 'charge': { lostM += A.wind * .5 + (10 / run); lostR += A.wind * .35; exposed += A.stuck || 0; break; }
      // dungeons 4 and 5 (deepboss.js): what each new telegraph makes the party do
      case 'thrust': lostM += A.wind * .5 * reach(1 / Math.max(1, n * .5)); lostR += A.wind * .15; break;      // out of its lane
      case 'sweep': lostM += A.wind * .75; lostR += A.wind * .25; break;                                       // a wide arc in front
      case 'quake': lostM += A.wind * .9 + (A.wind2 || .9) * .4; lostR += (A.wind2 || .9) * .6; break;           // out, then back in past the shockwave
      case 'gaze': lostM += Math.min(1, A.wind) * .8; lostR += Math.min(1, A.wind) * .8; break;                // turned away from it
      case 'flood': lostM += 1.5 + (A.dur || 10) * .2; lostR += 1.5; break;                                     // to the dry side; half the melee ring is water
      case 'wave': lostM += A.wind * .8 + close; lostR += A.wind * .8; break;                                   // everyone to the gap
      case 'pull': if (A.lost) { lostM += A.lost[0]; lostR += A.lost[1]; break; } lostM += (A.dur || 3) * .7; lostR += (A.dur || 3) * .3; break;                               // walking out against it
      case 'well': lostM += (A.dur || 4) * .35; lostR += (A.dur || 4) * .35; break;
      case 'hand': { const s = reach((A.both ? 2 : 1) / n); lostM += A.wind * .6 * s; lostR += A.wind * .6 * s; break; }
      case 'meteor': { const s = reach((A.n[0] + A.n[1]) / 2 / n); lostM += (A.waves || 1) * .9 * s; lostR += (A.waves || 1) * .9 * s; t += ((A.waves || 1) - 1) * (A.every || .7); break; }
      case 'beam': lostM += A.wind * .5 + (A.dur || 3) * .3; lostR += A.wind * .4 + (A.dur || 3) * .3; t += A.dur || 3; break;
      case 'shatter': lostM += A.wind * .3; lostR += A.wind * .6; break;                                        // off the cracking plates
      // the later dungeons' kinds (dungeon23: shockwave, pull, vent, pour, slag, dive, push, cyclone, spread, storm, ascend): each
      // part says what it costs a melee / a ranged player (lost: [s, s]) and how long it leaves its weak point bare (expose)
      default: if (A.lost) { lostM += A.lost[0]; lostR += A.lost[1]; } break;
    }
    if (A.expose && !A.stuck && phase >= (A.exposeFrom || 0)) exposed += A.expose;
    switch (A.kind) {
      default: break;
    }
    t += A.wind + .6 + gap;
  }
  // breakable weak points (deepboss.js): each break opens a window of extra damage (vuln s x mul) and some for good (armor)
  let weakGain = 0;
  for (const W of Object.values(B.weak || {})) {
    const left = (P[W.from || 0] || P[0]).at, span = left * secs, breaks = W.offS ? Math.max(1, Math.floor(span / (W.offS + 25))) : 1;
    weakGain += breaks * (W.vuln || 0) * ((W.mul || 1) - 1) / secs + (W.armor || 0) * left * .7;
  }
  const base = 1 - (C.reposition || 0);
  return { melee: Math.max(.3, base - lostM / secs), ranged: Math.max(.3, base - lostR / secs), exposedGain: exposed * ((C.exposedMul || 1) - 1) / secs + weakGain, trans };
}

// ---------------------------------------------------------------- the report
export function calibrate(d, { gear = GEAR, seed = 7 } = {}) {
  const top = d.lv.max, low = d.lv.min, U4 = uptime(d.bossDef, d, { n: 4, seed }), U6 = uptime(d.bossDef, d, { n: 6, seed }), U1 = uptime(d.bossDef, d, { n: 1, seed });
  const per = (L, U) => Object.fromEntries(JOBS.map((row) => {
    const oldE = rotation(row, L, 'old'), newE = rotation(row, L, 'new'), ratio = newE / oldE, sim = jobsimPlay(row, L), beu = sim * ratio;
    const up = (MELEE[row] ? U.melee : U.ranged) * (1 + U.exposedGain), dummy = beu * beuHp(L, gear);
    return [row, { simOld: sim, engOld: oldE, engNew: newE, ratio, beu, dummyDps: dummy, uptime: up, dps: dummy * up }];
  }));
  // Roy 05.11 (cap 6): the reference party is six at the top of the range (TARGET_S: a strong full party ~7 min); six at the
  // middle of the range is the "weak party" (~11-17 min); the floor of the range is past the target (documented, not tuned)
  const mid = Math.round((top + low) / 2), U = U6;
  const top6 = per(top, U6), top4 = per(top, U4), mid6 = per(mid, U6), low6 = per(low, U6), top1 = per(top, U1);
  const mean = (o) => JOBS.reduce((a, r) => a + o[r].dps, 0) / JOBS.length;
  const ref = mean(top6), hpTop = Math.round(REF_PARTY * ref * TARGET_S / 100) * 100;
  // (dungeons 4 and 5) data.js weakCapS: a ceiling for six at the floor of the range. A wide range (150-200) cannot give both
  // ~7 min at the top and a bearable fight at the floor, so the floor's ceiling wins and the top party is quicker than 7
  const hpWeak = d.weakCapS ? Math.round(6 * mean(low6) * d.weakCapS / 100) * 100 : Infinity, hp = Math.min(hpTop, hpWeak);
  return {
    id: d.id, lv: d.lv, mid, gear, beuHpTop: beuHp(top, gear), beuHpLow: beuHp(low, gear), uptime: { 4: U4, 6: U6, 1: U1 }, top6, top4, mid6, low6, top1, U,
    ref, hp, t6: hp / (6 * ref), t4: hp / (4 * mean(top4)), t6mid: hp / (6 * mean(mid6)), t6low: hp / (6 * mean(low6)), t1: hp / mean(top1), low6Ref: mean(low6),
    hp10: Math.round(6 * mean(low6) * 600 / 100) * 100, miniHp: Math.round(hp * (d.miniS || 45) / TARGET_S / 100) * 100, hpTop, weakCapS: d.weakCapS || null,
    selfCheck: Math.max(...JOBS.map((r) => Math.abs(top6[r].engOld / top6[r].simOld - 1))),
  };
}

if (process.argv[1]?.endsWith('dungeon_calib.mjs')) {
  const which = opt('--dungeon'), list = DUNGEONS.filter((d) => d.bossDef && (!which || d.id === which));
  const out = list.map((d) => calibrate(d, { seed: +opt('--seed', 7) }));
  if (args.includes('--json')) { console.log(JSON.stringify(out, null, 1)); process.exit(0); }
  const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2), pct = (x) => (x * 100).toFixed(0) + '%', mm = (s) => { const r = Math.round(s); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };
  const lines = [], d0 = (c) => DUNGEONS.find((x) => x.id === c.id);
  for (const c of out) {
    lines.push(`### ${c.id} (levels ${c.lv.min}-${c.lv.max})`, '');
    lines.push(`1 BEU at ${c.lv.max} = ${f1(c.beuHpTop)} HP, at ${c.lv.min} = ${f1(c.beuHpLow)} HP (gear x${c.gear}). Uptime (6 players): melee ${pct(c.uptime[6].melee)}, ranged ${pct(c.uptime[6].ranged)}, exposed +${pct(c.uptime[6].exposedGain)}; (4 players: melee ${pct(c.uptime[4].melee)}, ranged ${pct(c.uptime[4].ranged)}).`, '');
    lines.push('| job | jobsim BEU/s (old rules) | engine old | engine new | new/old | BEU/s now | dummy DPS | uptime | sustained DPS |', '|---|---|---|---|---|---|---|---|---|');
    for (const r of JOBS) { const x = c.top6[r]; lines.push(`| ${r} @${c.lv.max} | ${f2(x.simOld)} | ${f2(x.engOld)} | ${f2(x.engNew)} | ${f2(x.ratio)} | ${f2(x.beu)} | ${f1(x.dummyDps)} | ${pct(x.uptime)} | ${f1(x.dps)} |`); }
    lines.push('', `Reference sustained DPS (mean of the four jobs, level ${c.lv.max}, six in the arena): **${f1(c.ref)}**. Engine self-check (old rules vs jobsim): worst ${pct(c.selfCheck)} off.`);
    lines.push(c.hp < c.hpTop ? `${REF_PARTY} x ${f1(c.ref)} x ${TARGET_S} = ${c.hpTop}, over the floor's ceiling: **Boss HP = 6 x ${f1(c.low6Ref)} (6 at ${c.lv.min}) x ${c.weakCapS} = ${c.hp}** (rounded to 100).` : `**Boss HP = ${REF_PARTY} x ${f1(c.ref)} x ${TARGET_S} = ${c.hp}** (rounded to 100).`, '');
    lines.push('| scenario | expected kill time | spec target |', '|---|---|---|');
    lines.push(`| 6 players at ${c.lv.max} (strong full party) | ${mm(c.t6)} | ~7:00 |`, `| 6 players at ${c.mid} (weak full party) | ${mm(c.t6mid)} | ~12:00-15:00 |`, `| 4 players at ${c.lv.max} | ${mm(c.t4)} | - |`, `| 6 players at ${c.lv.min} (the floor) | ${mm(c.t6low)} | ${c.weakCapS ? `<= ${mm(c.weakCapS)} (data.js weakCapS)` : 'past the target (under-levelled)'} |`, `| 1 player at ${c.lv.max} | ${mm(c.t1)} | very hard (no auto-scaling) |`, '');
    lines.push(`Mini-boss HP (6 at ${c.lv.max} in ~${d0(c).miniS || 45} s): ${c.miniHp}.`, '');
  }
  const md = lines.join('\n'); console.log(md);
  if (opt('--md')) writeFileSync(opt('--md'), md + '\n');
}
