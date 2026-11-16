// SKILLS V4: the role rule (Roy 16.11 18:27: "the archer and the rogue must be the strongest against bosses, but less good at
// AOE ... the attacks that are specifically good against bosses are SINGLE TARGET attacks"; js/skillsv4/curve.js ROLE). Node
// only, a few seconds: the rotation sim of tools/skillsv4_roles.mjs over the authored kits with each class's weapon factor
// (tools/weapons200_sim.mjs tableB 'after').
//   boss    at every level 10 ... 300: the archer and the rogue within 5% of each other and on top; the damage wizard <= .90 of
//           the top, the warrior <= .80; from 40 (the callings) the support wizard <= ROLE.boss.support and under the damage wizard
//   clear   ROLE.foes foes, at every level 20 ... 300: the archer's and the rogue's <= .75 of the lower of the wizard's and the warrior's
//   knobs   one a level; AOE_K (a cast's damage on every foe after the first) <= 1 for the archer and the rogue, >= 1 for the
//           wizard and the warrior; weapons200/rules.js ARCHER_BOSS 1 at every level (the archer's boss strength is the curve's alone)
//   node tests/skillsv4_roles.mjs
import { boss, aoe, hasTier, tierAt, REP, table, print } from '../tools/skillsv4_roles.mjs';
import { KNOT, ROLE, AOE_K, V4_K, CALLING_K } from '../js/skillsv4/curve.js';
import { archerBossK } from '../js/weapons200/rules.js';

let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  ' + JSON.stringify(info)}`); };
const TOL = .01, r2 = (x) => +x.toFixed(3);

const bossBad = [], clearBad = [], sup = [];
for (let L = 10; L <= 300; L++) {
  const T = tierAt(L), have = ['warrior', 'archer', 'rogue', 'mage'].filter((j) => hasTier(j, T)), b = {};
  for (const j of have) b[j] = boss(j, L);
  const top = Math.max(b.archer, b.rogue), rel = (j) => b[j] / top;
  if (!(Math.abs(b.archer / b.rogue - 1) <= .05 && rel('mage') <= ROLE.boss.mage + TOL && rel('warrior') <= ROLE.boss.warrior + TOL)) bossBad.push({ L, archer: r2(rel('archer')), rogue: r2(rel('rogue')), mage: r2(rel('mage')), warrior: r2(rel('warrior')) });
  if (L >= 40) { const s = boss('mage', L, true); if (!(s / top <= ROLE.boss.support + TOL && s < b.mage)) sup.push({ L, support: r2(s / top), damage: r2(rel('mage')) }); }
  if (L >= 20) { const a = {}; for (const j of have) a[j] = aoe(j, L); const ref = Math.min(a.mage, a.warrior);
    if (!(a.archer <= ref * (ROLE.aoe.archer + TOL) && a.rogue <= ref * (ROLE.aoe.rogue + TOL))) clearBad.push({ L, archer: r2(a.archer / ref), rogue: r2(a.rogue / ref) }); }
}
ok('boss: at every level 10-300, archer = rogue (5%) on top, the damage wizard <= .90, the warrior <= .80', !bossBad.length, bossBad.slice(0, 12));
ok('boss: at every level 40-300, the support wizard <= .75 of the top and under the damage wizard', !sup.length, sup.slice(0, 12));
ok(`clear ${ROLE.foes}: at every level 20-300, the archer and the rogue <= .75 of the lower of the wizard and the warrior`, !clearBad.length, clearBad.slice(0, 12));
ok('knobs: one a level (10-300); AOE_K <= 1 for the archer and the rogue, >= 1 for the wizard and the warrior',
  KNOT.length === 291 && KNOT[0] === 10 && Object.values(V4_K).every((v) => v.length === 291) && CALLING_K.length === 291
  && ['archer', 'rogue'].every((j) => AOE_K[j].length === 291 && AOE_K[j].every((v) => v > 0 && v <= 1))
  && ['mage', 'warrior'].every((j) => AOE_K[j].length === 291 && AOE_K[j].every((v) => v >= 1)), { knots: KNOT.length });
ok('one owner: weapons200 ARCHER_BOSS is 1 at every level', [1, 10, 40, 110, 200, 280, 300].every((L) => archerBossK(L) === 1));

print(table());
console.log(`\nSKILLS V4 ROLES: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
