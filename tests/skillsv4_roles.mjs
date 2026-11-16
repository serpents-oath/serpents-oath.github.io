// SKILLS V4: the role rule (Roy 16.11 18:27: "the archer and the rogue must be the strongest against bosses, but less good at
// AOE ... the attacks that are specifically good against bosses are SINGLE TARGET attacks"; js/skillsv4/curve.js ROLE). Node
// only, a few seconds: the rotation sim of tools/skillsv4_roles.mjs over the authored kits with each class's weapon factor
// (tools/weapons200_sim.mjs tableB 'after').
//   boss    at every knot from 20 (her level): the archer and the rogue within 5% of each other and on top; the damage wizard
//           <= .90 of the top, the warrior <= .80; at each tier's level from tier 2 the support wizard <= ROLE.boss.support and
//           under the damage wizard
//   clear   ROLE.foes foes, at every knot from 20: the archer's and the rogue's <= .75 of the lower of the wizard's and the warrior's
//   knobs   AOE_K (a cast's damage on every foe after the first): <= 1 for the archer and the rogue, >= 1 for the wizard and the warrior
//   node tests/skillsv4_roles.mjs
import { boss, aoe, hasTier, tierAt, REP, table, print } from '../tools/skillsv4_roles.mjs';
import { KNOT, ROLE, AOE_K } from '../js/skillsv4/curve.js';

let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  ' + JSON.stringify(info)}`); };
const TOL = .01, r2 = (x) => +x.toFixed(3);

const bossBad = [], clearBad = [];
for (const L of KNOT.filter((l) => l >= 20)) {
  const T = tierAt(L), have = ['warrior', 'archer', 'rogue', 'mage'].filter((j) => hasTier(j, T)), b = {}, a = {};
  for (const j of have) { b[j] = boss(j, L); a[j] = aoe(j, L); }
  const top = Math.max(b.archer, b.rogue), rel = (j) => b[j] / top;
  if (!(Math.abs(b.archer / b.rogue - 1) <= .05 && rel('mage') <= ROLE.boss.mage + TOL && rel('warrior') <= ROLE.boss.warrior + TOL)) bossBad.push({ L, archer: r2(rel('archer')), rogue: r2(rel('rogue')), mage: r2(rel('mage')), warrior: r2(rel('warrior')) });
  const ref = Math.min(a.mage, a.warrior);
  if (!(a.archer <= ref * (ROLE.aoe.archer + TOL) && a.rogue <= ref * (ROLE.aoe.rogue + TOL))) clearBad.push({ L, archer: r2(a.archer / ref), rogue: r2(a.rogue / ref) });
}
ok('boss: at every knot from 20, archer = rogue (5%) on top, the damage wizard <= .90, the warrior <= .80', !bossBad.length, bossBad);
ok(`clear ${ROLE.foes}: at every knot from 20, the archer and the rogue <= .75 of the lower of the wizard and the warrior`, !clearBad.length, clearBad);

const sup = [];
for (const T of [2, 3, 4, 5]) { const L = REP[T], top = Math.max(boss('archer', L), boss('rogue', L)), s = boss('mage', L, true), d = boss('mage', L);
  if (!(s / top <= ROLE.boss.support + TOL && s < d)) sup.push({ L, support: r2(s / top), damage: r2(d / top) }); }
ok('boss: the support wizard <= .75 of the top and under the damage wizard (tiers 2-5)', !sup.length, sup);

ok('knobs: AOE_K <= 1 for the archer and the rogue, >= 1 for the wizard and the warrior, one per knot',
  ['archer', 'rogue'].every((j) => AOE_K[j].length === KNOT.length && AOE_K[j].every((v) => v > 0 && v <= 1))
  && ['mage', 'warrior'].every((j) => AOE_K[j].length === KNOT.length && AOE_K[j].every((v) => v >= 1)), AOE_K);

print(table());
console.log(`\nSKILLS V4 ROLES: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
