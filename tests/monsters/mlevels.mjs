// Round 33 (monster-ecology spec): node checks of the pure level rules (js/mlevels.js). Run: node tests/monsters/mlevels.mjs
import * as M from '../../js/mlevels.js';
let fail = 0; const ok = (c, msg) => { if (!c) { fail++; console.log('FAIL', msg); } };
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
// P vs M: mul = max(0, 1 + .05 (P - M)); P < M - 20 is a MISS
const rows = [];
for (const P of [80, 70, 61, 60, 59, 50, 45, 41, 40, 39, 30, 1]) { const r = M.playerVsMonster(P, 60); rows.push([P, r.miss ? 'MISS' : r.mul.toFixed(2)]); }
console.log('P vs M=60:', rows.map(([p, v]) => p + ':' + v).join('  '));
ok(near(M.playerVsMonster(60, 60).mul, 1), 'equal levels x1');
ok(near(M.playerVsMonster(70, 60).mul, 1.5), '+10 levels x1.5');
ok(near(M.playerVsMonster(50, 60).mul, .5), '-10 levels x0.5');
ok(!M.playerVsMonster(40, 60).miss && M.playerVsMonster(40, 60).mul === 0, 'exactly 20 under: no miss, x0');
ok(M.playerVsMonster(39, 60).miss, '21 under: MISS');
ok(M.levelDamageMultiplier(1, 100) === 0, 'never negative');
// weapon adequacy: never a boost, full within the grace, the target share at 20 / 50 levels
ok(M.weaponLevelAdequacyMultiplier(58, 60, 1) === 1, 'within grace');
ok(M.weaponLevelAdequacyMultiplier(70, 60, 1) === 1, 'above the monster');
ok(near(M.adequacyTarget(20), .62), 'target at 20 levels .62');
ok(near(M.adequacyTarget(50), .15, 1e-9), 'target at 50 levels .15');
for (const n of [.05, .2, .38, .6, 1]) for (const gap of [5, 20, 50]) { const m = M.weaponLevelAdequacyMultiplier(60 - gap, 60, n); ok(m <= 1 && m >= 0, 'bounded'); ok(n * m <= Math.max(n, M.adequacyTarget(gap)) + 1e-9, 'no double punishment'); }
// night
const T = { speed: 4, lunge: 8, windup: .5, recover: .9, armor: .7, evade: .5, aggro: 15 }, N = M.nightStats(T);
ok(near(N.speed, 5.2) && near(N.windup, .5 / 1.3) && N.armor === M.NIGHT_CAPS.armor && N.evade === M.NIGHT_CAPS.evade && near(N.aggro, 19.5), 'night x1.3 with caps');
ok(M.NIGHT_MUL === 1.3 && M.NIGHT_EXP === 1.3, 'night factors');
// leaders: 45% once per group, level 15+, two or more
let y = 0; for (let i = 0; i < 20000; i++) if (M.rollLeader('g' + i, 20, 3)) y++;
console.log('leader rate (base 20, n 3):', (y / 20000).toFixed(3));
ok(Math.abs(y / 20000 - .45) < .015, 'rate ~45%');
ok(!M.rollLeader('x', 14, 5) && !M.rollLeader('x', 30, 1) && !M.rollLeader('x', 30, 3, { story: true }), 'gates');
ok(M.rollLeader('same', 30, 3) === M.rollLeader('same', 30, 3), 'stable per group');
// dungeon bands: inside, mean at the recommended level
for (const base of [3, 12, 40, 150]) { const b = M.dungeonBand(base, 3), r = M.rng('d' + base); let s = 0; for (let i = 0; i < 4000; i++) { const l = M.dungeonLevel(b, r); ok(l >= b.min && l <= b.max, 'in band'); s += l; } ok(Math.abs(s / 4000 - b.rec) < .6, 'mean ~ rec ' + base); }
console.log(fail ? `FAILED ${fail}` : 'ALL OK');
process.exit(fail ? 1 : 0);
