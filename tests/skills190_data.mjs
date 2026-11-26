// skills190 (Roy 15.11, skill + icon master v4): the data foundation, node only (a second, no browser, no server).
//   node tests/skills190_data.mjs
// Checks: data.js = Roy's manifest (when the manifest is reachable); the manifest's shape (index.js validateV4: 193 skills, SKL/ICO ids in
// sequence, icon file names, the 9 categories, BUFF badge = BUFF, names he/en/es, every job tier 8 skills in slots 1-8 with rising
// levels inside the tier's window, one ultimate a tier from job 2, the wizard's job 1 shared and its paths from job 2); the old-skill map
// (every old id real, used once, same job and tier, a mage path that fits); the icon sheet's meta (one cell each, the sheet's size,
// the "+" lists only where they belong).
import '../tools/skillsv4_pre_wa.mjs'; // (Roy 25.11: the 193 as they were; the warrior's and the archer's 64 of today are tests/skills_wa_data.mjs)
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { SKILLS_V4, BY_ID, validateV4, tierSkills, learnableV4, fromOld, NOT_A_SLOT, OLD_PATH } from '../js/skillsv4/index.js';
import { SHEET, FROM_BOARD, PLUS_ADDED, PLUS_WRONG, BAD_SIZE } from '../js/skillsv4/atlasmeta.js';
import { SHEET_URL } from '../js/skillsv4/sheet.js';
import { JOB_SKILLS } from '../js/online/jobskills.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c, info = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };

const MAN = '/mnt/project-files/serpents-oath/specs/skills-v4/SerpentsOath_Skill_Icon_Manifest_v4.json';
if (existsSync(MAN)) {
  let fresh = true; try { execFileSync('node', [join(ROOT, 'tools/skillsv4_gen.mjs'), MAN, '--check'], { stdio: 'pipe' }); } catch { fresh = false; }
  ok('data.js is exactly what the manifest gives', fresh);
} else console.log('SKIP  manifest not reachable here: data.js not compared');

const bad = validateV4();
ok('the manifest shape holds (validateV4)', bad.length === 0, bad.slice(0, 8));
{ // the switch (Roy 16.11: shipped): on by default online, ?skillsv4=0 off for that page only, a remembered choice of an older build dropped
  const F = await import('../js/skillsv4/flags.js'), m = new Map(), st = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  st.setItem(F.KEY, '0');
  ok('the switch: on by default, ?skillsv4=0 off for that page only, a remembered choice dropped', F.skillsV4On({ search: '' }, st) && st.getItem(F.KEY) === null
    && !F.skillsV4On({ search: '?skillsv4=0' }, st) && F.skillsV4On({ search: '' }, st) && F.skillsV4On({ search: '?skillsv4=1' }, st) && st.getItem(F.KEY) === null);
}
ok('193 skills, SKL-000..SKL-192', SKILLS_V4.length === 193 && SKILLS_V4[0].id === 'SKL-000' && SKILLS_V4[192].id === 'SKL-192');
ok('Hebrew names are Hebrew, Spanish names differ from nothing', SKILLS_V4.every((r) => /[֐-׿]/.test(r.name.he) && r.name.es.length > 1));
const count = (f) => SKILLS_V4.filter(f).length;
ok('40 a job for warrior / archer / rogue', ['warrior', 'archer', 'rogue'].every((j) => count((r) => r.job === j) === 40));
ok('wizard: 8 shared (job 1) + 32 damage + 32 support', count((r) => r.job === 'mage' && r.path === null) === 8 && count((r) => r.path === 'damage') === 32 && count((r) => r.path === 'support') === 32);
ok('a support wizard and a damage wizard see the same job 1', tierSkills('mage', 1, 'support').map((r) => r.id).join() === tierSkills('mage', 1, 'damage').map((r) => r.id).join() && tierSkills('mage', 1, 'damage').length === 8);
ok('from job 2 each calling sees only its own', tierSkills('mage', 2, 'damage').every((r) => r.path === 'damage') && tierSkills('mage', 2, 'support').every((r) => r.path === 'support'));
ok('the tutorial skill is everyone\'s at level 1', ['warrior', 'archer', 'rogue', 'mage'].every((j) => learnableV4(j, 1).map((r) => r.id).join() === 'SKL-000'));
ok('Shadow Haste keeps the manifest override (+20% speed, no dash, no teleport)', BY_ID.get('SKL-083').over?.movement_speed_multiplier === 1.2 && BY_ID.get('SKL-083').over.no_dash === true);
ok('Chthonic Crocodile: warrior job 4, AOE', BY_ID.get('SKL-192').job === 'warrior' && BY_ID.get('SKL-192').tier === 4 && BY_ID.get('SKL-192').cat === 'AOE');

// ---- the old-skill map (legacy.js)
const olds = SKILLS_V4.flatMap((r) => r.replaces.map((o) => [o, r]));
const real = olds.filter(([o]) => o === 'charge' || JOB_SKILLS[o]);
ok('every replaced id is a real skill of today', real.length === olds.length, olds.filter(([o]) => o !== 'charge' && !JOB_SKILLS[o]).map(([o]) => o));
const wrong = olds.filter(([o, r]) => o !== 'charge' && (JOB_SKILLS[o].job !== r.job || JOB_SKILLS[o].tier !== r.tier || (r.path && JOB_SKILLS[o].path && OLD_PATH[r.path] !== JOB_SKILLS[o].path) || (!r.path && JOB_SKILLS[o].path)));
ok('each replaces a skill of its own job, tier and mage path', wrong.length === 0, wrong.map(([o, r]) => `${r.id}<-${o}`));
ok('fromOld finds the successor', fromOld('dash')?.id === 'SKL-083' && fromOld('charge')?.id === 'SKL-000' && fromOld('hera')?.id === 'SKL-167');
const orphans = Object.keys(JOB_SKILLS).filter((o) => !fromOld(o) && !NOT_A_SLOT.includes(o));
const replacedN = olds.length - 1;
ok('old table = replaced + orphans + not-a-slot', replacedN + orphans.length + NOT_A_SLOT.length === Object.keys(JOB_SKILLS).length, { replaced: replacedN, orphans: orphans.length, total: Object.keys(JOB_SKILLS).length });
console.log(`INFO  new (no predecessor): ${count((r) => !r.replaces.length)} | today's skills with no place in the manifest: ${orphans.length}`);

// ---- the icon sheet
ok('the sheet: one cell for each skill', SHEET.cols * SHEET.cols >= 193 && SHEET.w === SHEET.cols * SHEET.cell && SHEET.h === Math.ceil(193 / SHEET.cols) * SHEET.cell);
ok('the sheet is one WebP data URL (no loose file to ship)', /^data:image\/webp;base64,/.test(SHEET_URL), Math.round(SHEET_URL.length / 1024) + ' KB');
ok('PLUS_ADDED only on BUFF icons', PLUS_ADDED.every((id) => BY_ID.get(id).buff));
ok('PLUS_WRONG only on non-BUFF icons', PLUS_WRONG.every((id) => !BY_ID.get(id).buff));
ok('every icon file is 128x128', BAD_SIZE.length === 0, BAD_SIZE);
console.log(`INFO  icons from Roy's files: ${193 - FROM_BOARD.length}, placeholders from atlas.png: ${FROM_BOARD.length}; "+" drawn by rule: ${PLUS_ADDED.length}; "+" on non-BUFF art: ${PLUS_WRONG.join(' ')}`);

// ---- batch 0: the coordinator's decisions (decisions.js), the kit and the economy (kit.js), the batches (skills/b01-b10.js)
{
  const D = await import('../js/skillsv4/decisions.js'), K = await import('../js/skillsv4/kit.js'), { readFileSync, readdirSync } = await import('node:fs');
  ok('category fixes: the effective category, the manifest\'s kept', Object.entries(D.CATEGORY_FIX).every(([id, c]) => BY_ID.get(id).cat === c && BY_ID.get(id).category === c && BY_ID.get(id).categoryManifest !== c));
  ok('the BUFF "+" follows the effective category', SKILLS_V4.every((r) => r.buff === (r.cat === 'BUFF')));
  ok('Harmony Pulse 44 and Radiant Dart 65 (the swap), the manifest\'s levels kept', BY_ID.get('SKL-164').lvl === 44 && BY_ID.get('SKL-161').lvl === 65 && BY_ID.get('SKL-164').lvlManifest === 65 && BY_ID.get('SKL-161').lvlManifest === 44);
  ok('Mana Bloom\'s design: a heal over time on her party and mana (he/en/es)', !!BY_ID.get('SKL-126').design?.he && !!BY_ID.get('SKL-126').design?.es);
  ok('pure mobility: 5 skills, cd 4; Salmon Toss cd 4', D.PURE_MOBILITY.length === 5 && D.PURE_MOBILITY.every((id) => BY_ID.get(id).cat === 'MOBILITY') && D.MOBILITY_CD === 4 && D.FIXED_CD['SKL-000'] === 4);
  ok('nothing new past 250, no ultimate in job 1', SKILLS_V4.every((r) => r.lvl <= 250) && !SKILLS_V4.some((r) => r.cat === 'ULTIMATE' && r.tier === 1));
  // the kit (Roy 15.11)
  const k = K.convertKit({ skills: ['charge', 'pierce', 'cleave', 'skill_085', 'war_challenge', 'call_mount'], slots: ['pierce', 'war_challenge', 'cleave', 'skill_085', 'call_mount', null], ult: 'skill_085' }, (id) => id === 'call_mount');
  ok('convertKit: Charge -> Salmon Toss, each successor on her old slot, an orphan off the bar, a system skill kept, the ultimate in slot 4',
    k.skills[0] === 'SKL-000' && k.slots[0] === K.successor('pierce') && k.slots[1] === 'SKL-000' && k.slots[2] === K.successor('cleave') && k.slots[3] === K.successor('skill_085') && k.ult === K.successor('skill_085') && k.slots[4] === 'call_mount' && !k.skills.includes('war_challenge') && k.skills.includes('call_mount'), k);
  ok('convertKit of nothing: Salmon Toss alone, on the bar', JSON.stringify(K.convertKit({}).skills) === '["SKL-000"]' && K.convertKit({}).slots.includes('SKL-000'));
  const m = K.mergeKits({ skills: ['SKL-001'], slots: [null, 'SKL-001', null, null, null, null], ult: null }, { skills: ['SKL-000'], slots: ['SKL-000', null, null, null, null, null], ult: 'SKL-016' });
  ok('mergeKits: what either owns, her saved bar first', m.skills.length === 2 && m.slots[0] === null && m.slots[1] === 'SKL-001' && m.ult === null, m);
  ok('the orphans: today\'s job skills with no successor (96), none a system skill', K.ORPHANS.length === 96 && K.ORPHANS.every((o) => !fromOld(o) && !NOT_A_SLOT.includes(o)));
  ok('priceV4: Salmon free, job 1 the hall\'s price, job 2+ a lesson\'s, an ultimate x2', K.priceV4('SKL-000') === 0 && K.priceV4('SKL-001') === 1500 && K.priceV4('SKL-012') === 73000 && K.priceV4('SKL-016') === 106500);
  const P = (id, o) => K.learnProblemV4(id, { job: 'warrior', tier: 2, path: null, level: 80, known: false, drachma: 1e7, ...o });
  ok('learnProblemV4: the server\'s codes', P('SKL-000') === 'SKILL_NOT_SOLD' && P('SKL-001', { job: null }) === 'NO_JOB' && P('SKL-126') === null && P('SKL-126', { tier: 1, level: 20 }) === 'LEVEL_LOW' && P('SKL-192') === 'TIER_LOW' && P('SKL-016', { level: 50 }) === 'LEVEL_LOW' && P('SKL-001', { known: true }) === 'SKILL_KNOWN' && P('SKL-001', { drachma: 0 }) === 'NO_DRACHMA' && P('SKL-001') === null);
  const pth = SKILLS_V4.find((r) => r.path === 'damage');
  ok('standingV4: the active job\'s live tier, a second job\'s own, an archived one or none: job 1', K.standingV4('warrior', { active: 'warrior', activeTier: 3 }).tier === 3 && K.standingV4('mage', { jobs: { mage: { tier: 2, path: 'hecate' } }, active: 'warrior' }).path === 'hecate' && K.standingV4('mage', { jobs: { mage: { tier: 4, archived: true } } }).tier === 1 && K.standingV4('rogue', {}).tier === 1);
  ok('learnProblemV4: a calling\'s skill to the other calling: PATH_INVALID', K.learnProblemV4(pth.id, { job: 'mage', tier: 5, path: 'asclepius', level: 300, known: false, drachma: 1e9 }) === 'PATH_INVALID');
  const R = K.refundable([{ skill_id: K.ORPHANS[0], fee: 900, source: 'learn' }, { skill_id: 'pierce', fee: 1500, source: 'learn' }, { skill_id: K.ORPHANS[1], fee: 0, source: 'admin' }], []);
  ok('refundable: a paid orphan its fee; a converted skill and an admin\'s gift nothing', R.size === 1 && R.get(K.ORPHANS[0]) === 900, [...R]);
  // the batches: every skill but the references exactly once, in its batch's id range
  const SK = join(ROOT, 'js/skillsv4/skills'), text = (f) => readFileSync(join(SK, f), 'utf8');
  const keys = (f) => [...text(f).matchAll(/^ {2}'(SKL-\d{3})': \{/gm)].map((x) => x[1]);
  const files = readdirSync(SK).filter((f) => /^b\d\d\.js$/.test(f)).sort();
  const todo = Object.fromEntries(files.map((f) => [f, (/^\/\/ To author: (.*)$/m.exec(text(f))?.[1] || '').match(/SKL-\d{3}/g) || []]));
  const refs = keys('ref.js'), all = [...refs, ...Object.values(todo).flat()];
  ok('ten batch files b01-b10, each naming its skills ("To author:")', files.length === 10 && files.every((f) => todo[f].length >= 14), Object.fromEntries(files.map((f) => [f, todo[f].length])));
  ok('the 11 references and the ten batches cover every skill exactly once', refs.length === 11 && all.length === 193 && new Set(all).size === 193 && SKILLS_V4.every((r) => all.includes(r.id)), { refs: refs.length, all: all.length });
  ok('a batch file authors only its own skills', files.every((f) => keys(f).every((id) => todo[f].includes(id))));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
