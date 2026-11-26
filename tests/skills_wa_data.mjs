// WARRIOR & ARCHER REWORK (Roy 25.11): the two central tables, node only (no browser, no server).
//   counts 8 / 8 / 8 / 6 / 2 a path, 64 in all; every unlock level as Roy's document names it; passives; guaranteed criticals;
//   tick and target counts; durations and cooldowns; the icon manifest (64 rows, a cell each); ids kept / new / retired.
//   node tests/skills_wa_data.mjs
import { REWORK, RW, ID_OF, KEPT, BUDGET, validateRework, ICON_CELL, CD_FIXED, CRIT } from '../js/skillsv4/rework.js';
import { SKILLS_V4, RETIRED_V4, BY_ID, validateV4 } from '../js/skillsv4/index.js';
import { ICONS } from '../js/skillsv4/wa/icons_data.js';
import { tickCapOf } from '../js/skillsv4/ticks.js';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const S = (spec) => RW.get(ID_OF[spec]);
ok(validateRework().length === 0, 'validateRework: ' + validateRework().join('; '));
ok(validateV4().length === 0, 'validateV4: ' + validateV4().slice(0, 4).join('; '));
ok(REWORK.length === 64, '64 skills');
for (const job of ['warrior', 'archer']) for (let t = 1; t <= 5; t++) ok(SKILLS_V4.filter((r) => r.job === job && r.tier === t).length === BUDGET[t], `${job} job ${t}: ${BUDGET[t]} live records`);
// Roy's unlock levels, in his order
const LV = { WAR: [[10, 10, 13, 17, 23, 27, 33, 38], [40, 46, 50, 50, 55, 60, 70, 79], [80, 85, 90, 90, 100, 120, 140, 148], [150, 155, 165, 175, 185, 190], [200, 250]],
  ARC: [[10, 10, 13, 17, 23, 27, 33, 38], [40, 46, 50, 50, 55, 60, 70, 79], [80, 85, 90, 90, 100, 120, 140, 148], [150, 155, 165, 175, 185, 190], [200, 250]] };
for (const k of ['WAR', 'ARC']) LV[k].forEach((row, t) => row.forEach((lvl, i) => { const r = S(`${k}-0${t + 1}-0${i + 1}`); ok(r && r.lvl === lvl && BY_ID.get(r.id)?.lvl === lvl, `${k}-0${t + 1}-0${i + 1}: level ${lvl} (has ${r?.lvl})`); }));
// passives: five, never castable entries
const PASSIVE = ['WAR-01-03', 'WAR-01-05', 'WAR-02-06', 'ARC-01-05', 'ARC-01-08'];
ok(REWORK.filter((r) => r.passive).map((r) => r.spec).join() === PASSIVE.join(), 'the five passives');
// guaranteed criticals: every blow of these, and no blow of any other
const CRITS = { 'WAR-01-02': 1, 'WAR-02-02': 2, 'WAR-04-02': 6, 'ARC-01-01': 1, 'ARC-03-02': 10, 'ARC-04-02': 12 };
for (const r of REWORK) { const n = (r.e.hits || []).reduce((a, h) => a + (h.crit ? Math.max(1, h.n | 0) : 0), 0), all = (r.e.hits || []).reduce((a, h) => a + Math.max(1, h.n | 0), 0);
  ok(n === (CRITS[r.spec] || 0) && (!CRITS[r.spec] || n === all), `${r.spec}: ${CRITS[r.spec] || 0} guaranteed criticals (has ${n} of ${all})`); }
const hitsOf = (spec) => (S(spec).e.hits || []).reduce((a, h) => a + Math.max(1, h.n | 0), 0);
// counts Roy names
const eq = (a, b, m) => ok(a === b, `${m}: ${a} (wants ${b})`);
eq(S('WAR-01-01').e.cap, 3, 'Bronze Thrust targets'); eq(S('WAR-01-04').e.cap, 4, 'Crescent Slash targets'); eq(S('WAR-02-01').e.cap, 6, 'Phalanx Pierce targets');
eq(S('WAR-02-05').x.perFoe, 4, 'Cyclone hits a monster'); eq(S('WAR-02-07').x.chance, .5, "Fortune's Pull chance"); eq(S('WAR-02-07').x.min + '-' + S('WAR-02-07').x.max, '2-6', "Fortune's Pull count");
eq(S('WAR-02-06').x.bossBlock, .3, "Titan's Guard"); eq(S('WAR-01-03').x.hpPerLevel, 100, "Titan's Vitality"); eq(S('WAR-01-05').x.regenMul, 3, 'Enduring Blood');
eq(S('WAR-01-06').e.buff.dur, 30, 'Bronze Aegis s'); eq(S('WAR-02-03').e.buff.dur, 60, 'Battle Fervor s'); eq(hitsOf('WAR-03-01'), 4, 'Fourfold hits');
eq(S('WAR-03-04').e.cap, 6, 'Colossus targets'); eq(S('WAR-03-05').x.dur, 5, 'Sanctuary s'); eq(S('WAR-03-06').x.shields + '/' + S('WAR-03-06').x.dur, '6/60', 'Sixfold Aegis');
eq(S('WAR-03-07').x.execute, .05, 'Black Rift execute'); eq(S('WAR-03-08').x.n + '/' + S('WAR-03-08').x.dur + '/' + S('WAR-03-08').x.share + '/' + CD_FIXED[S('WAR-03-08').id], '2/180/0.7/300', 'Brothers');
eq(S('WAR-04-01').x.block, .2, 'Bastion block'); eq(hitsOf('WAR-04-02'), 6, 'Hexblade hits'); eq(S('WAR-04-06').e.radius, 10, 'Flying Blades radius'); eq(S('WAR-04-06').pct, .5, 'Flying Blades share');
for (const s of ['WAR-05-01', 'WAR-05-02']) eq(S(s).x.dur + '/' + CD_FIXED[S(s).id], '120/600', s);
eq(S('WAR-05-01').x.colors.join(), 'green,red,blue,yellow,purple', 'dragon colours'); eq(S('WAR-05-02').x.colors.join(), 'black,white', 'eclipse colours');
for (const k of ['speed', 'power', 'atkSpeed', 'guard', 'hp', 'cdr']) ok(S('WAR-05-02').x[k] > S('WAR-05-01').x[k], `Eclipse Dragon: stronger ${k}`);
eq(S('ARC-01-02').e.cap, 3, 'Linebreaker targets'); eq(S('ARC-01-04').x.total, 4, 'Ricochet total'); eq(S('ARC-02-02').x.total, 6, 'Sixfold Ricochet total');
eq(S('ARC-01-05').x.perLevel + '/' + S('ARC-01-05').x.cap, '0.05/1', 'Farshot'); eq(hitsOf('ARC-01-07'), 3, 'Triple Draw'); eq(S('ARC-01-08').x.coins, .1, 'Golden Quarry');
eq(S('ARC-02-01').x.fan, Math.PI / 4, 'Trident fan'); eq(S('ARC-02-06').x.arrows, 8, "Hunter's Rain arrows"); eq(S('ARC-02-07').x.ticks + '/' + S('ARC-02-07').x.max, '4/5', 'Ember Quiver');
eq(S('ARC-02-08').e.cap + '/' + hitsOf('ARC-02-08'), '10/6', 'Eagle of the Tempest'); eq(S('ARC-03-01').x.n, 2, 'Gatherers'); eq(hitsOf('ARC-03-02'), 10, 'Deca Volley');
eq(S('ARC-03-03').x.exp + '/' + S('ARC-03-03').x.dur + '/' + CD_FIXED[S('ARC-03-03').id], '0.05/300/1800', "Trailblazer's Boon"); eq(S('ARC-03-04').x.dur + '/' + CD_FIXED[S('ARC-03-04').id], '5/60', 'Veil');
eq(S('ARC-03-05').x.dur + '/' + CD_FIXED[S('ARC-03-05').id], '120/300', 'Aetos'); eq(S('ARC-03-07').x.arrows + '/' + S('ARC-03-07').x.per, '20/3', 'Twenty Winds');
eq(S('ARC-03-08').x.zones.length + '/' + S('ARC-03-08').x.ticks, '3/8', 'Triad'); eq(S('ARC-04-01').x.dur + '/' + S('ARC-04-01').x.cd, '20/20', 'Grove'); eq(hitsOf('ARC-04-02'), 12, 'Twelvefold');
eq(S('ARC-04-03').x.exp + '/' + S('ARC-04-03').x.dur + '/' + CD_FIXED[S('ARC-04-03').id], '0.1/300/2400', 'Golden Hunt'); eq(S('ARC-04-04').x.n, 3, 'Three Tempests');
eq(S('ARC-04-05').x.vuln + '/' + S('ARC-04-05').x.dur + '/' + CD_FIXED[S('ARC-04-05').id], '0.1/10/30', 'Threads'); eq(hitsOf('ARC-04-06') + '/' + CD_FIXED[S('ARC-04-06').id], '16/60', "Artemis' Wrath");
eq(hitsOf('ARC-05-01') + '/' + CD_FIXED[S('ARC-05-01').id], '10/30', 'Voidstring'); eq(S('ARC-05-02').x.ground, 4, 'Thunderfall ground ticks'); ok(CD_FIXED[S('ARC-05-02').id] > 0, 'Thunderfall cooldown');
ok(CRIT === 1.75, 'the critical weight');
// ids: 15 kept, 49 new from SKL-193, 65 retired, none reused
eq(KEPT.length, 15, 'kept ids'); eq(RETIRED_V4.length, 65, 'retired ids'); ok(RETIRED_V4.every((r) => !BY_ID.has(r.id)), 'a retired id is not live');
ok(REWORK.filter((r) => !KEPT.includes(r.id)).every((r) => +r.id.slice(4) >= 193), 'new ids from SKL-193');
ok(REWORK.every((r) => tickCapOf(r.id, r.tier) == null), 'the tier tick caps do not bind the reworked skills (their counts are Roy\'s own)');
// icons: a manifest row and a cell for every one
ok(REWORK.every((r) => ICONS[r.spec] && ['reuse', 'adapt', 'new'].includes(ICONS[r.spec].action) && ICON_CELL[r.id] >= 0 && ICON_CELL[r.id] < 64), 'icon manifest: 64 rows');
eq(new Set(Object.values(ICON_CELL)).size, 64, 'icon cells');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
