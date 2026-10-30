// BETA ONLINE JOBS, the skill economy phase 1 (Roy 30.10): the server's table of where each job skill comes from and what it
// costs (private.job_skill_source, first filled by server/supabase/migrations/20261108130000_skill_economy.sql), printed as SQL from
// js/online/skillecon.js SOURCE (pure: node reads it as it is). Between the job_skill_source:begin / :end lines of the LATEST
// migration that has them: a change to the table (a later phase's lessons built) is a new migration that refills it (as
// 20261109140000_lessons_rm.sql), never an edit of one already run on the live database.
//   node tools/skill_sources.mjs           print the rows
//   node tools/skill_sources.mjs --write   write them into the migration (then: node server/supabase/make-setup.mjs)
//   node tools/skill_sources.mjs --check   exit 1 when the migration's rows are not these (tests/skill_economy.mjs runs it)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCE } from '../js/online/skillecon.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BEGIN = '  -- job_skill_source:begin\n', END = '  -- job_skill_source:end\n';
const DIR = path.join(HERE, '../server/supabase/migrations');
export const MIGRATION = path.join(DIR, readdirSync(DIR).filter((f) => f.endsWith('.sql') && readFileSync(path.join(DIR, f), 'utf8').includes(BEGIN)).sort().at(-1));
const q = (x) => (x == null ? 'null' : `'${String(x).replace(/'/g, "''")}'`);
export const sourceRows = () => Object.values(SOURCE).sort((a, b) => (a.id < b.id ? -1 : 1));
export const sourceSql = (rows = sourceRows()) => rows.map((s) => `  (${q(s.id)}, ${q(s.job)}, ${q(s.path)}, ${s.tier}, ${s.lvl}, ${q(s.src)}, ${q(s.quest)}, ${s.price}, ${q(s.city)}, ${s.sold}, ${s.open})`).join(',\n');
export function withRows(sql, rows = sourceRows()) {
  const a = sql.indexOf(BEGIN), b = sql.indexOf(END); if (a < 0 || b < a) throw new Error('markers not found');
  return sql.slice(0, a + BEGIN.length) + sourceSql(rows) + '\n' + sql.slice(b);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const sql = readFileSync(MIGRATION, 'utf8'), want = withRows(sql);
  if (process.argv.includes('--check')) { const ok = sql === want; console.log(ok ? 'job_skill_source is up to date' : 'job_skill_source is OUT OF DATE: run node tools/skill_sources.mjs --write'); process.exit(ok ? 0 : 1); }
  else if (process.argv.includes('--write')) { writeFileSync(MIGRATION, want); console.log('wrote ' + MIGRATION); }
  else console.log(sourceSql());
}
