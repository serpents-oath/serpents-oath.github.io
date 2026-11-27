// WIZARD REWORK (Roy 27.11): the wizard's central table, node only (no browser, no server).
//   counts: 8 shared in job 1, then 8 / 8 / 6 / 2 a calling, 56 in all, in the spec's order; every unlock level and name as Roy's
//   document (skills-spec/Wizard_Skills.json, copied below so the test needs no outside file) names them; passives; ultimates;
//   the normal attack's chain (x.replaces); tick and target counts; durations and cooldowns; the icon manifest (56 rows, a cell
//   each); ids kept / new / retired; the warrior's, the archer's and the rogue's tables untouched.
//   node tests/skills_wiz_data.mjs
import { WIZARD, WRW, WIZ_ID_OF, WIZ_KEPT, WIZ_CD_FIXED, WIZ_ICON_CELL, WIZ_BASIC, validateWiz, CRIT } from '../js/skillsv4/rework_wiz.js';
import { REWORK } from '../js/skillsv4/rework.js';
import { ROGUE } from '../js/skillsv4/rework_rog.js';
import { SKILLS_V4, RETIRED_V4, RETIRED_ROG, RETIRED_WIZ, BY_ID, validateV4, tierSkills } from '../js/skillsv4/index.js';
import { ICONS } from '../js/skillsv4/wiz/icons_data.js';
import { WIZ_SFX } from '../js/skillsv4/wiz/sfx.js';
import { tickCapOf } from '../js/skillsv4/ticks.js';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const S = (spec) => WRW.get(WIZ_ID_OF[spec]);
const eq = (a, b, m) => ok(a === b, `${m}: ${a} (wants ${b})`);
ok(validateWiz().length === 0, 'validateWiz: ' + validateWiz().join('; '));
ok(validateV4().length === 0, 'validateV4: ' + validateV4().slice(0, 4).join('; '));
eq(WIZARD.length, 56, 'skills');
const BUDGET = { 1: 8, 2: 8, 3: 8, 4: 6, 5: 2 };
eq(SKILLS_V4.filter((r) => r.job === 'mage' && r.tier === 1 && r.path === null).length, 8, 'wizard job 1 (shared) live records');
for (let t = 2; t <= 5; t++) for (const p of ['damage', 'support']) eq(SKILLS_V4.filter((r) => r.job === 'mage' && r.tier === t && r.path === p).length, BUDGET[t], `wizard ${p} job ${t} live records`);
for (const p of ['damage', 'support']) eq(tierSkills('mage', 2, p).length, 8, `tierSkills('mage', 2, '${p}'): her calling's 8`);
const SPEC = [['WIZ-S-01-01', 10, "Emberbolt"], ['WIZ-S-01-02', 10, "Triad of Light"], ['WIZ-S-01-03', 13, "Well of Aether"], ['WIZ-S-01-04', 17, "Owl of Delphi"], ['WIZ-S-01-05', 23, "Arc Ripple"],
  ['WIZ-S-01-06', 27, "Hourglass of Stillness"], ['WIZ-S-01-07', 33, "Aether Shield"], ['WIZ-S-01-08', 38, "Spell Ascendant"], ['WIZ-D-02-01', 40, "Solar Lance"], ['WIZ-D-02-02', 46, "Forked Thunder"],
  ['WIZ-D-02-03', 50, "Conclave Ascendant"], ['WIZ-D-02-04', 50, "Arcane Transit"], ['WIZ-D-02-05', 55, "Astral Shower"], ['WIZ-D-02-06', 60, "Beyond the Elements"], ['WIZ-D-02-07', 70, "Critical Reprise"],
  ['WIZ-D-02-08', 79, "Rain of Helios"], ['WIZ-D-03-01', 80, "Astral Precision"], ['WIZ-D-03-02', 85, "Chains of Tartarus"], ['WIZ-D-03-03', 90, "Oceanic Ring"], ['WIZ-D-03-04', 90, "Line of Exile"],
  ['WIZ-D-03-05', 100, "Phoenix of the Sun"], ['WIZ-D-03-06', 120, "Triple Sunfire"], ['WIZ-D-03-07', 140, "Living Embers"], ['WIZ-D-03-08', 148, "Phoenix Apotheosis"], ['WIZ-D-04-01', 150, "Twin Prey"],
  ['WIZ-D-04-02', 155, "Stone Sanctuary"], ['WIZ-D-04-03', 165, "Calligraphy of Ruin"], ['WIZ-D-04-04', 175, "Brushstroke Barrage"], ['WIZ-D-04-05', 185, "Gorgon's Verdict"], ['WIZ-D-04-06', 190, "Canvas of Oblivion"],
  ['WIZ-D-05-01', 200, "Drakon of the Four"], ['WIZ-D-05-02', 250, "Eclipse Drakon"], ['WIZ-H-02-01', 40, "Mercy of Hestia"], ['WIZ-H-02-02', 46, "Pilgrim's Ray"], ['WIZ-H-02-03', 50, "Lucent Bolt"],
  ['WIZ-H-02-04', 50, "Luminous Transit"], ['WIZ-H-02-05', 55, "Roots of Gaia"], ['WIZ-H-02-06', 60, "Aegis of the Fellowship"], ['WIZ-H-02-07', 70, "Aether Economy"], ['WIZ-H-02-08', 79, "Circle of Mercy"],
  ['WIZ-H-03-01', 80, "Apollo's Lightbow"], ['WIZ-H-03-02', 85, "Tree of Renewal"], ['WIZ-H-03-03', 90, "Waygate of Hermes"], ['WIZ-H-03-04', 90, "Aether Transposition"], ['WIZ-H-03-05', 100, "Burden of Atlas"],
  ['WIZ-H-03-06', 120, "Guardian of the Grove"], ['WIZ-H-03-07', 140, "Verdant Swiftness"], ['WIZ-H-03-08', 148, "Worldtree of Mercy"], ['WIZ-H-04-01', 150, "Breath of Aeolus"], ['WIZ-H-04-02', 155, "Blessing of the Muses"],
  ['WIZ-H-04-03', 165, "Celestial Descent"], ['WIZ-H-04-04', 175, "Endless Aether"], ['WIZ-H-04-05', 185, "Absolution"], ['WIZ-H-04-06', 190, "Wings of Salvation"], ['WIZ-H-05-01', 200, "Twins of the Eclipse"],
  ['WIZ-H-05-02', 250, "Eclipse Incarnate"]];
ok(WIZARD.map((r) => r.spec).join() === SPEC.map((s) => s[0]).join(), 'the spec order');
for (const [spec, lvl, en] of SPEC) { const r = S(spec); ok(r && r.lvl === lvl && BY_ID.get(r.id)?.lvl === lvl && r.name.en === en && r.name.he && r.name.es, `${spec}: ${en} at level ${lvl} (has ${r?.name?.en} ${r?.lvl})`); }
ok(WIZARD.every((r) => r.e.desc?.he && r.e.desc?.en && r.e.desc?.es), 'a Hebrew, English and Spanish tooltip for every skill');
ok(WIZARD.every((r) => !/[֐-׿]/.test(r.id + r.spec)), 'no Hebrew in ids');
ok(WIZARD.every((r) => BY_ID.get(r.id)?.path === r.path), 'each live record keeps its calling');
const PASSIVE = ['WIZ-S-01-03', 'WIZ-D-02-06', 'WIZ-D-02-07', 'WIZ-D-03-01', 'WIZ-D-03-07', 'WIZ-D-04-01', 'WIZ-H-04-04', 'WIZ-H-05-01'];
eq(WIZARD.filter((r) => r.passive).map((r) => r.spec).join(), PASSIVE.join(), 'the eight passives');
eq(WIZARD.filter((r) => r.cat === 'ULTIMATE').map((r) => r.spec).join(), 'WIZ-D-02-08,WIZ-D-03-08,WIZ-D-04-06,WIZ-H-02-08,WIZ-H-03-08,WIZ-H-04-06', 'one ultimate a calling in jobs 2-4');
// the normal attack's spell: Emberbolt, then Solar Lance / Lucent Bolt, then Brushstroke Barrage / Apollo's Lightbow
eq(WIZ_BASIC.map((id) => WRW.get(id).spec).join(), 'WIZ-S-01-01,WIZ-D-02-01,WIZ-D-04-04,WIZ-H-02-03,WIZ-H-03-01', 'the normal-attack spells');
eq(['WIZ-D-02-01', 'WIZ-D-04-04', 'WIZ-H-02-03', 'WIZ-H-03-01'].map((s) => S(s).x.replaces).join(), 'WIZ-S-01-01,WIZ-D-02-01,WIZ-S-01-01,WIZ-H-02-03', '... each replaces the one before it');
const hitsOf = (spec) => (S(spec).e.hits || []).reduce((a, h) => a + Math.max(1, h.n | 0), 0);
// the counts Roy names
eq(S('WIZ-S-01-02').e.cap + '/' + hitsOf('WIZ-S-01-02'), '3/3', 'Triad of Light: three orbs, a monster each'); eq(S('WIZ-S-01-03').x.mpPerLevel, 50, 'Well of Aether (+50 mana a level)');
eq(S('WIZ-S-01-04').x.dur, 60, 'Owl of Delphi s'); eq(S('WIZ-S-01-05').e.cap, 3, 'Arc Ripple monsters'); eq(S('WIZ-S-01-07').x.share + '/' + S('WIZ-S-01-07').x.dur, '0.6/60', 'Aether Shield');
eq(S('WIZ-S-01-08').x.mul, 2, 'Spell Ascendant x2'); eq(S('WIZ-D-02-02').e.cap + '/' + hitsOf('WIZ-D-02-02'), '4/2', 'Forked Thunder targets/ticks');
eq(S('WIZ-D-02-03').x.mul, 2, 'Conclave Ascendant x2'); eq(S('WIZ-D-02-05').e.cap + '/' + hitsOf('WIZ-D-02-05'), '4/3', 'Astral Shower targets/ticks');
eq(S('WIZ-D-02-06').x.perLevel, .01, 'Beyond the Elements (+1% a level)'); eq(S('WIZ-D-02-08').e.cap + '/' + hitsOf('WIZ-D-02-08'), '10/8', 'Rain of Helios targets/ticks');
eq(S('WIZ-D-03-01').x.perLevel, .001, 'Astral Precision (+0.1% a level)'); eq(S('WIZ-D-03-02').e.cap + '/' + S('WIZ-D-03-02').x.dur, '6/5', 'Chains of Tartarus');
eq(S('WIZ-D-03-03').e.cap + '/' + hitsOf('WIZ-D-03-03'), '8/3', 'Oceanic Ring targets/ticks'); eq(S('WIZ-D-03-05').x.dur, 180, 'Phoenix of the Sun s');
eq(S('WIZ-D-03-06').x.dur + '/' + S('WIZ-D-03-06').x.ticks, '30/3', 'Triple Sunfire'); eq(S('WIZ-D-04-01').x.n, 2, 'Twin Prey');
eq(S('WIZ-D-04-02').x.dur + '/' + S('WIZ-D-04-02').x.scale + '/' + S('WIZ-D-04-02').x.hp + '/' + S('WIZ-D-04-02').x.mp, '5/1.3/0.3/0.3', 'Stone Sanctuary');
eq(S('WIZ-D-04-03').e.cap + '/' + hitsOf('WIZ-D-04-03'), '8/6', 'Calligraphy of Ruin'); eq(S('WIZ-D-04-04').e.cap, 4, 'Brushstroke Barrage monsters');
eq(S('WIZ-D-04-05').x.dur, 5, 'Gorgon\'s Verdict s'); eq(S('WIZ-D-05-01').x.dur + '/' + S('WIZ-D-05-01').x.colors.length, '300/4', 'Drakon of the Four');
eq(S('WIZ-D-05-02').x.mul, 2.5, 'Eclipse Drakon x2.5'); eq(S('WIZ-H-02-01').x.pct, .05, 'Mercy of Hestia 5%'); eq(S('WIZ-H-02-02').e.cap, 4, 'Pilgrim\'s Ray monsters');
eq(hitsOf('WIZ-H-02-03'), 2, 'Lucent Bolt ticks'); eq(S('WIZ-H-02-05').e.cap + '/' + hitsOf('WIZ-H-02-05'), '5/3', 'Roots of Gaia');
eq(S('WIZ-H-02-06').x.guard + '/' + S('WIZ-H-02-06').x.dur, '0.2/30', 'Aegis of the Fellowship'); eq(S('WIZ-H-02-07').x.mana + '/' + S('WIZ-H-02-07').x.dur, '0.8/60', 'Aether Economy');
eq(S('WIZ-H-02-08').x.to, .9, 'Circle of Mercy (to 90%)'); eq(S('WIZ-H-03-01').e.cap, 3, 'Apollo\'s Lightbow pierces'); eq(S('WIZ-H-03-02').x.dur + '/' + S('WIZ-H-03-02').x.r, '300/6', 'Tree of Renewal');
eq(S('WIZ-H-03-04').x.share + '/' + S('WIZ-H-03-04').x.dur, '0.8/30', 'Aether Transposition'); eq(S('WIZ-H-03-05').x.party + '/' + S('WIZ-H-03-05').x.self, '0.9/1.2', 'Burden of Atlas');
eq(S('WIZ-H-03-06').x.dur + '/' + S('WIZ-H-03-06').x.scale, '90/3', 'Guardian of the Grove'); eq(S('WIZ-H-03-07').x.dur, 20, 'Verdant Swiftness s');
eq(S('WIZ-H-03-08').x.dur + '/' + S('WIZ-H-03-08').x.r, '12/9', 'Worldtree of Mercy'); eq(S('WIZ-H-04-01').x.pct + '/' + S('WIZ-H-04-01').x.dur, '0.3/6', 'Breath of Aeolus');
eq(S('WIZ-H-04-02').x.dur + '/' + WIZ_CD_FIXED[S('WIZ-H-04-02').id], '900/3600', 'Blessing of the Muses (15 min, once an hour)');
eq(S('WIZ-H-04-03').e.cap + '/' + hitsOf('WIZ-H-04-03'), '10/8', 'Celestial Descent'); eq(S('WIZ-H-04-04').x.k, 5, 'Endless Aether x5');
eq(S('WIZ-H-04-06').x.ticks, 8, 'Wings of Salvation ticks'); eq(S('WIZ-H-05-02').x.dur + '/' + WIZ_CD_FIXED[S('WIZ-H-05-02').id], '120/420', 'Eclipse Incarnate');
ok(CRIT === 1.75, 'the critical weight');
// ids: 3 kept, 53 new from SKL-271, 69 retired, none reused; the other professions' tables untouched
eq(WIZ_KEPT.join(), 'SKL-120,SKL-128,SKL-160', 'kept ids'); eq(RETIRED_WIZ.length, 69, 'retired ids');
ok(RETIRED_WIZ.every((r) => !BY_ID.has(r.id) && r.job === 'mage'), 'a retired id is not live');
ok(WIZARD.filter((r) => !WIZ_KEPT.includes(r.id)).every((r) => +r.id.slice(4) >= 271 && +r.id.slice(4) <= 323), 'new ids SKL-271..323');
ok(!WIZARD.some((r) => REWORK.some((w) => w.id === r.id) || ROGUE.some((w) => w.id === r.id)), 'no id shared with another profession');
ok(!WIZARD.some((r) => RETIRED_V4.some((w) => w.id === r.id) || RETIRED_ROG.some((w) => w.id === r.id)), 'no retired id reused');
eq(RETIRED_V4.length, 65, 'the warrior/archer retired list unchanged'); eq(REWORK.length, 64, 'the warrior/archer table unchanged');
eq(RETIRED_ROG.length, 37, 'the rogue retired list unchanged'); eq(ROGUE.length, 32, 'the rogue table unchanged');
ok(SKILLS_V4.filter((r) => r.job === 'mage').every((r) => WRW.has(r.id)), 'every live wizard skill is one of the 56');
ok(WIZARD.every((r) => tickCapOf(r.id, r.tier) == null), 'the tier tick caps do not bind the reworked skills');
// icons and sounds
ok(WIZARD.every((r) => ICONS[r.spec] && ['reuse', 'adapt', 'new'].includes(ICONS[r.spec].action) && WIZ_ICON_CELL[r.id] >= 0 && WIZ_ICON_CELL[r.id] < 56), 'icon manifest: 56 rows');
ok(WIZARD.every((r) => ICONS[r.spec].action !== 'reuse' || ICONS[r.spec].ops.length === 0), 'a reused icon is drawn as it is');
eq(new Set(Object.values(WIZ_ICON_CELL)).size, 56, 'icon cells');
ok(Object.values(WIZ_SFX).every((s) => typeof s.f === 'function'), 'the sounds are synthesised');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
