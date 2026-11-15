// skills190 (Roy 15.11, skill + icon master v4): the data foundation, node only (a second, no browser, no server).
//   node tests/skills190_data.mjs
// Checks: data.js = Roy's manifest (when the manifest is reachable); the manifest's shape (index.js validateV4: 193 skills, SKL/ICO ids in
// sequence, icon file names, the 9 categories, BUFF badge = BUFF, names he/en/es, every job tier 8 skills in slots 1-8 with rising
// levels inside the tier's window, one ultimate a tier from job 2, the wizard's job 1 shared and its paths from job 2); the old-skill map
// (every old id real, used once, same job and tier, a mage path that fits); the icon sheet's meta (one cell each, the sheet's size,
// the "+" lists only where they belong).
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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
