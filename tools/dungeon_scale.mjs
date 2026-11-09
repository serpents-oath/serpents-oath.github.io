// BETA ONLINE: PARTY DUNGEONS, boss HP by party size (docs/dungeons/boss_hp_scaling.md). Re-runnable.
// For every dungeon: the sustained DPS of ONE player at the floor level of the range (mean of warrior, archer, rogue, mage, with the
// boss's own uptime for n = 1; tools/dungeon_calib.mjs engine) and the HP factor that makes a solo kill take ~SOLO_TARGET_S of fighting.
// Usage: node tools/dungeon_scale.mjs [--gear 1.0] [--md]
import { JOBS, rotation, beuHp, uptime } from './dungeon_calib.mjs';
import { play as jobsimPlay } from './jobsim_all.mjs';
import { DUNGEONS } from '../js/online/dungeons/data.js';
import { hpFactor, bossHpFor, minKillS } from '../js/online/dungeons/rules.js';
const args = process.argv.slice(2), GEAR = +(args[args.indexOf('--gear') + 1] || 1) || 1;
const MELEE = { warrior: true, rogue: true, archer: false, hecate: false };
export function soloDps(d, L, gear = GEAR, n = 1) {
  const U = uptime(d.bossDef, d, { n, seed: 7 });
  return JOBS.reduce((a, r) => a + (jobsimPlay(r, L) * rotation(r, L, 'new') / rotation(r, L, 'old')) * beuHp(L, gear) * (MELEE[r] ? U.melee : U.ranged) * (1 + U.exposedGain), 0) / JOBS.length;
}
const mm = (s) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
if (process.argv[1]?.endsWith('dungeon_scale.mjs')) {
  for (const d of DUNGEONS.filter((x) => x.bossDef && x.built)) {
    const lo = soloDps(d, d.lv.min), hi = soloDps(d, d.lv.max), need = lo * 900 / d.hp;
    console.log(d.id, 'hp', d.hp, 'solo dps @' + d.lv.min, lo.toFixed(1), '@' + d.lv.max, hi.toFixed(1), 'factor for 15 min:', need.toFixed(3),
      'times at', [1, 2, 3, 4, 5, 6].map((n) => mm(d.hp * hpFactor(d, n) / soloDps(d, d.lv.min, GEAR, n) / n)).join(' '),
      'solo@max', mm(d.hp * hpFactor(d, 1) / hi));
  }
}

// the document's tables (node tools/dungeon_scale.mjs --md)
if (process.argv[1]?.endsWith('dungeon_scale.mjs') && args.includes('--md')) {
  const L = [], B = DUNGEONS.filter((x) => x.bossDef && x.built), min = (s) => (s / 60).toFixed(1);
  L.push('| dungeon (levels) | full HP | solo dps @floor | hpSolo | factor 1 / 2 / 3 / 4 / 5 / 6 | boss HP solo / duo / trio / quad / 5 / full |', '|---|---|---|---|---|---|');
  for (const d of B) L.push(`| ${d.id} (${d.lv.min}-${d.lv.max}) | ${d.hp} | ${Math.round(soloDps(d, d.lv.min))} | ${d.hpSolo} | ${[1, 2, 3, 4, 5, 6].map((n) => hpFactor(d, n).toFixed(3)).join(' / ')} | ${[1, 2, 3, 4, 5, 6].map((n) => bossHpFor(d, n)).join(' / ')} |`);
  L.push('', '| dungeon | solo @floor (min) | solo @floor, gear x.8 | solo @top | duo @floor | trio @floor | 4 @floor | 6 @floor | 6 @top (reference) | solo min_s (s) | full min_s (s) |', '|---|---|---|---|---|---|---|---|---|---|---|');
  for (const d of B) {
    const t = (n, L0, g = GEAR) => min(bossHpFor(d, n) / (soloDps(d, L0, g, n) * n));
    L.push(`| ${d.id} | ${t(1, d.lv.min)} | ${t(1, d.lv.min, .8 * GEAR)} | ${t(1, d.lv.max)} | ${t(2, d.lv.min)} | ${t(3, d.lv.min)} | ${t(4, d.lv.min)} | ${t(6, d.lv.min)} | ${t(6, d.lv.max)} | ${Math.round(minKillS(d, 1))} | ${Math.round(minKillS(d, 6))} |`);
  }
  console.log(L.join('\n'));
}
