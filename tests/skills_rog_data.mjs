// ROGUE REWORK (Roy 26.11): the rogue's central table, node only (no browser, no server).
//   counts 8 / 8 / 8 / 6 / 2, 32 in all, in the spec's order; every unlock level and name as Roy's document
//   (skills-spec/Rogue_Skills.json, copied below so the test needs no outside file) names them; passives; guaranteed
//   criticals; tick and target counts; durations and cooldowns; the icon manifest (32 rows, a cell each); ids kept / new / retired;
//   the warrior's and the archer's tables untouched.
//   node tests/skills_rog_data.mjs
import { ROGUE, RRW, ROG_ID_OF, ROG_KEPT, ROG_CD_FIXED, ROG_ICON_CELL, validateRog, CRIT, BASE_RANGE } from '../js/skillsv4/rework_rog.js';
import { REWORK } from '../js/skillsv4/rework.js';
import { SKILLS_V4, RETIRED_V4, RETIRED_ROG, BY_ID, validateV4 } from '../js/skillsv4/index.js';
import { ICONS } from '../js/skillsv4/rog/icons_data.js';
import { ROG_SFX } from '../js/skillsv4/rog/sfx.js';
import { tickCapOf } from '../js/skillsv4/ticks.js';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const S = (spec) => RRW.get(ROG_ID_OF[spec]);
const eq = (a, b, m) => ok(a === b, `${m}: ${a} (wants ${b})`);
ok(validateRog().length === 0, 'validateRog: ' + validateRog().join('; '));
ok(validateV4().length === 0, 'validateV4: ' + validateV4().slice(0, 4).join('; '));
eq(ROGUE.length, 32, 'skills');
const BUDGET = { 1: 8, 2: 8, 3: 8, 4: 6, 5: 2 };
for (let t = 1; t <= 5; t++) eq(SKILLS_V4.filter((r) => r.job === 'rogue' && r.tier === t).length, BUDGET[t], `rogue job ${t} live records`);
// Roy's document: spec id, unlock level, English name, in his order
const SPEC = [['ROG-01-01', 10, 'Twin Cut'], ['ROG-01-02', 10, 'Venom Flask'], ['ROG-01-03', 13, 'Blood Siphon'], ['ROG-01-04', 17, 'Haste'],
  ['ROG-01-05', 23, 'Feint of Nyx'], ['ROG-01-06', 27, 'Mark of the Quarry'], ['ROG-01-07', 33, 'Fleet Footed'], ['ROG-01-08', 38, 'Azure Breath'],
  ['ROG-02-01', 40, 'Veil of Smoke'], ['ROG-02-02', 46, 'Triple Sever'], ['ROG-02-03', 50, 'Viper Edge'], ['ROG-02-04', 50, 'Shadow Leap'],
  ['ROG-02-05', 55, 'Unseen Step'], ['ROG-02-06', 60, 'Fortune Thief'], ['ROG-02-07', 70, 'Returning Fang'], ['ROG-02-08', 79, 'Eightfold Phantom'],
  ['ROG-03-01', 80, 'Fivefold Rend'], ['ROG-03-02', 85, 'Haste of the Hunt'], ['ROG-03-03', 90, 'Grave Pilferer'], ['ROG-03-04', 90, 'Flank Sigil'],
  ['ROG-03-05', 100, 'Shadow Echo'], ['ROG-03-06', 120, 'Flash Sever'], ['ROG-03-07', 140, 'Amethyst Inferno'], ['ROG-03-08', 148, 'Seven Shades'],
  ['ROG-04-01', 150, 'Chronos Cut'], ['ROG-04-02', 155, 'Thread Seeker'], ['ROG-04-03', 165, 'Behind the Veil'], ['ROG-04-04', 175, 'Thirty Knives'],
  ['ROG-04-05', 185, 'Dagger Cyclone'], ['ROG-04-06', 190, 'Black Dome'], ['ROG-05-01', 200, 'Cheat Death'], ['ROG-05-02', 250, 'Inferno of the Void']];
ok(ROGUE.map((r) => r.spec).join() === SPEC.map((s) => s[0]).join(), 'the spec order');
for (const [spec, lvl, en] of SPEC) { const r = S(spec); ok(r && r.lvl === lvl && BY_ID.get(r.id)?.lvl === lvl && r.name.en === en && r.name.he && r.name.es, `${spec}: ${en} at level ${lvl} (has ${r?.name?.en} ${r?.lvl})`); }
ok(ROGUE.every((r) => r.passive || (r.e.desc?.he && r.e.desc?.en && r.e.desc?.es)), 'a Hebrew, English and Spanish tooltip for every castable skill');
ok(ROGUE.every((r) => !/[֐-׿]/.test(r.id + r.spec)), 'no Hebrew in ids');
// passives: five, never castable
const PASSIVE = ['ROG-01-07', 'ROG-02-06', 'ROG-03-03', 'ROG-04-02', 'ROG-05-01'];
eq(ROGUE.filter((r) => r.passive).map((r) => r.spec).join(), PASSIVE.join(), 'the five passives');
// guaranteed criticals: every blow of these, and no blow of any other
const CRITS = { 'ROG-02-02': 3, 'ROG-04-03': 1 };
for (const r of ROGUE) { const hs = r.e?.hits || [], n = hs.reduce((a, h) => a + (h.crit ? Math.max(1, h.n | 0) : 0), 0), all = hs.reduce((a, h) => a + Math.max(1, h.n | 0), 0);
  ok(n === (CRITS[r.spec] || 0) && (!CRITS[r.spec] || n === all), `${r.spec}: ${CRITS[r.spec] || 0} guaranteed criticals (has ${n} of ${all})`); }
const hitsOf = (spec) => (S(spec).e.hits || []).reduce((a, h) => a + Math.max(1, h.n | 0), 0);
// the counts Roy names
eq(hitsOf('ROG-01-01'), 2, 'Twin Cut ticks'); eq(S('ROG-01-02').x.ticks, 4, 'Venom Flask ticks'); eq(hitsOf('ROG-01-03'), 1, 'Blood Siphon ticks');
eq(S('ROG-01-06').x.dur + '/' + S('ROG-01-06').x.mul, '10/1.3', 'Mark of the Quarry'); eq(S('ROG-01-07').x.perLevel, .001, 'Fleet Footed (+0.1 pp a level)');
eq(S('ROG-01-08').e.cap + '/' + hitsOf('ROG-01-08'), '3/3', 'Azure Breath targets/ticks'); eq(S('ROG-02-01').x.dur, 10, 'Veil of Smoke s');
eq(hitsOf('ROG-02-02'), 3, 'Triple Sever ticks'); eq(S('ROG-02-03').x.poison.n * S('ROG-02-03').x.poison.every, 5, 'Viper Edge poison s');
eq(S('ROG-02-04').id, 'SKL-088', 'Shadow Leap keeps its id'); eq(S('ROG-02-05').x.dur + '/' + S('ROG-02-05').x.own, '15/0.7', 'Unseen Step');
eq(S('ROG-02-06').x.coins, 1.3, 'Fortune Thief'); eq(S('ROG-02-07').e.range, BASE_RANGE, 'Returning Fang range = the archer\'s base arrow range');
eq(S('ROG-02-08').x.n, 8, 'Eightfold Phantom targets'); eq(hitsOf('ROG-03-01'), 5, 'Fivefold Rend ticks'); eq(S('ROG-03-03').x.chance, .01, 'Grave Pilferer');
eq(S('ROG-03-04').x.n + '/' + S('ROG-03-04').x.critTo, '6/1.25', 'Flank Sigil (PROPOSED x1.25 of the crit)');
eq(S('ROG-03-05').x.dur + '/' + S('ROG-03-05').x.share, '120/0.6', 'Shadow Echo'); eq(S('ROG-03-06').e.cap + '/' + hitsOf('ROG-03-06'), '6/1', 'Flash Sever');
eq(hitsOf('ROG-03-07'), 6, 'Amethyst Inferno ticks'); eq(S('ROG-03-08').x.n + '/' + S('ROG-03-08').x.dur, '7/30', 'Seven Shades');
eq(S('ROG-04-01').x.cdr, .5, 'Chronos Cut'); eq(S('ROG-04-02').x.k, 1.25, 'Thread Seeker (PROPOSED x1.25)'); eq(S('ROG-04-03').x.critTo, 2, 'Behind the Veil (PROPOSED x2)');
eq(S('ROG-04-04').x.ticks, 30, 'Thirty Knives ticks'); eq(hitsOf('ROG-04-05'), 6, 'Dagger Cyclone ticks');
eq(S('ROG-04-06').x.out + '/' + S('ROG-04-06').x.hit, '2.5/0.1', 'Black Dome (PROPOSED x2.5, 10% hit)');
eq(S('ROG-05-01').x.cd + '/' + S('ROG-05-01').x.dur + '/' + S('ROG-05-01').x.mul, '3600/15/2', 'Cheat Death');
const IV = S('ROG-05-02'); eq(IV.x.dur + '/' + ROG_CD_FIXED[IV.id] + '/' + IV.x.mul, '20/600/2', 'Inferno of the Void'); ok(IV.x.pulses >= 6 && IV.x.pulses <= 10, 'Inferno pulses 6..10');
ok(CRIT === 1.75, 'the critical weight');
// ids: 3 kept, 29 new from SKL-242, 37 retired, none reused; the warrior's and the archer's 64 untouched
eq(ROG_KEPT.join(), 'SKL-081,SKL-083,SKL-088', 'kept ids'); eq(RETIRED_ROG.length, 37, 'retired ids');
ok(RETIRED_ROG.every((r) => !BY_ID.has(r.id) && r.job === 'rogue'), 'a retired id is not live');
ok(ROGUE.filter((r) => !ROG_KEPT.includes(r.id)).every((r) => +r.id.slice(4) >= 242 && +r.id.slice(4) <= 270), 'new ids SKL-242..270');
ok(!ROGUE.some((r) => REWORK.some((w) => w.id === r.id)), 'no id shared with the warrior or the archer');
eq(RETIRED_V4.length, 65, 'the warrior/archer retired list unchanged'); eq(REWORK.length, 64, 'the warrior/archer table unchanged');
ok(SKILLS_V4.filter((r) => r.job === 'rogue').every((r) => RRW.has(r.id)), 'every live rogue skill is one of the 32');
ok(ROGUE.every((r) => tickCapOf(r.id, r.tier) == null), 'the tier tick caps do not bind the reworked skills');
// icons and sounds
ok(ROGUE.every((r) => ICONS[r.spec] && ['reuse', 'adapt', 'new'].includes(ICONS[r.spec].action) && ROG_ICON_CELL[r.id] >= 0 && ROG_ICON_CELL[r.id] < 32), 'icon manifest: 32 rows');
eq(new Set(Object.values(ROG_ICON_CELL)).size, 32, 'icon cells');
ok(Object.values(ROG_SFX).every((s) => typeof s.f === 'function'), 'the sounds are synthesised');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
