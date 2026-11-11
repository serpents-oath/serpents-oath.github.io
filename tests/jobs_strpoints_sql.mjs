// Roy 11.11 (branch jobs84): no stat requirement for a job advance; a jobless character's points of levels 2-10 go into STR by
// themselves; taking a job resets the page (server/supabase/migrations/20261202184000_jobs_no_stat_req.sql, its browser twin
// js/online/balance.js joblessStrAdd and the dev stand-in js/online/jobsdev.js):
//   * the one-time pass on existing characters: jobless <= 10 -> STR only (same number of points), jobless > 10 -> unspent
//     points up to 72 into STR (spent kept), a character with a job untouched; a second run changes nothing
//   * the trigger: a jobless character's level-up puts the new points (up to level 10) into STR; past 10 nothing is added;
//     a character with a job is never touched; a Water of Lethe's reset is left alone
//   * the first job resets the page (empty); tier 2 needs no primary stat (only the level and the quest)
//   * private.jobless_str gives what balance.js joblessStrAdd gives
//   PG_PORT=9771 node tests/jobs_strpoints_sql.mjs        (local Postgres: tests/sql/pg.mjs)
import { ok, tally, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';
import path from 'node:path';

const B = await import(path.join(ROOT, 'js/online/balance.js'));
if (!pgAvailable()) { console.log('JOBS STR POINTS: skipped (no local Postgres server binaries or not root)'); process.exit(0); }
const MIG = '20261202184000_jobs_no_stat_req.sql';
const pg = await startPg({ db: 'jobs_strpoints', upTo: '20261201120000' });
const user = (u) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${u}@x.invalid', '{"username":"${u}"}') returning id`);
const mk = (uid, name) => pg.one(`select (public.create_character('${name}', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, uid);
const row = (id) => JSON.parse(pg.one(`select row_to_json(c) from (select level, alloc, rev, lethe, jobs, active_job from public.characters where id = '${id}') c`));
const set = (id, sql) => pg.q(`update public.characters set ${sql} where id = '${id}'`);
const al = (o) => JSON.stringify({ str: 0, dex: 0, int: 0, luk: 0, vit: 0, hp: 0, mp: 0, spd: 0, ...o });
const same = (a, o) => B.STAT_KEYS.every((k) => (a[k] | 0) === (o[k] | 0));

// characters as they stand before the migration
const u = user('str_one');
const c8 = mk(u, 'Low'), c30 = mk(u, 'Mid'), c30b = mk(u, 'Spent'), cJob = mk(u, 'Jobbed');
set(c8, `level = 8, alloc = '${al({ dex: 40, vit: 16 })}'`);
set(c30, `level = 30, alloc = '${al({ vit: 10 })}'`);
set(c30b, `level = 30, alloc = '${al({ dex: 100 })}'`);
set(cJob, `level = 40, active_job = 'archer', jobs = '{"archer":{"level":40,"exp":0,"tier":1,"path":null,"alloc":{},"frac":0}}', alloc = '${al({ dex: 50 })}'`);
pg.migrate(MIG);
let r8 = row(c8), r30 = row(c30), r30b = row(c30b), rJ = row(cJob);
ok('migration: jobless level 8 -> STR only, all 56 points', same(r8.alloc, { str: 56 }), r8.alloc);
ok('migration: jobless level 30 with VIT 10 -> 62 unspent points of levels 2-10 into STR (VIT kept)', same(r30.alloc, { str: 62, vit: 10 }), r30.alloc);
ok('migration: jobless level 30 that spent 100 already -> unchanged', same(r30b.alloc, { dex: 100 }), r30b.alloc);
ok('migration: a character with a job -> unchanged', same(rJ.alloc, { dex: 50 }), rJ.alloc);
pg.migrate(MIG);
ok('migration: a second run changes nothing', same(row(c8).alloc, r8.alloc) && same(row(c30).alloc, r30.alloc) && same(row(c30b).alloc, r30b.alloc) && same(row(cJob).alloc, rJ.alloc));

// the trigger
const u2 = user('str_two'); const n = mk(u2, 'Fresh');
ok('new character: level 1, nothing to place', same(row(n).alloc, {}), row(n).alloc);
set(n, 'level = 2'); ok('level 2 -> STR 8', same(row(n).alloc, { str: 8 }), row(n).alloc);
set(n, 'level = 7'); ok('level 7 -> STR 48', same(row(n).alloc, { str: 48 }), row(n).alloc);
set(n, 'level = 12'); ok('level 12 (still jobless) -> STR 72; the points of 11-12 are hers to spend', same(row(n).alloc, { str: 72 }) && B.pointsTotal(12) - 72 === 16, row(n).alloc);
set(cJob, 'level = 41'); ok('a character with a job levelling -> untouched', same(row(cJob).alloc, { dex: 50 }), row(cJob).alloc);
// a Water of Lethe on a jobless one (no level change): the points come back unspent
const lw = mk(u2, 'Lethe'); set(lw, 'level = 6, lethe = 1');
pg.q(`select public.reset_stats('${lw}', ${row(lw).rev})`, u2);
ok('a Water of Lethe on a jobless character: every point back, the trigger leaves it', same(row(lw).alloc, {}) && row(lw).lethe === 0, row(lw));

// the first job resets; tier 2 needs no primary stat
const u3 = user('str_three'); const j = mk(u3, 'Hero'); pg.jobQuestsDone(j);
set(j, 'level = 40');
ok('jobless 40: STR 72 placed', same(row(j).alloc, { str: 72 }), row(j).alloc);
ok('the first job (warrior)', pg.err(`select public.job_advance('${j}', 'warrior', ${row(j).rev})`, u3) === 'NO_ERROR');
ok('taking the job resets every stat (an empty page)', row(j).active_job === 'warrior' && same(row(j).alloc, {}), row(j).alloc);
ok('tier 2 at level 40 with STR 0: no STAT_LOW (Roy 11.11)', pg.err(`select public.job_advance('${j}', 'warrior', ${row(j).rev})`, u3) === 'NO_ERROR' && row(j).jobs.warrior.tier === 2, row(j).jobs);
ok('private.tier_primary is 0 for every tier', [1, 2, 3, 4, 5].every((t) => pg.one(`select private.tier_primary(${t})`) === '0'));

// the browser's twin
const cases = [[1, {}], [2, {}], [5, { dex: 8 }], [10, {}], [10, { str: 72 }], [11, { vit: 5 }], [30, { dex: 100 }], [300, {}]];
const diff = cases.filter(([L, a]) => { const sq = JSON.parse(pg.one(`select private.jobless_str(${L}, '${JSON.stringify(a)}'::jsonb)`)); const add = B.joblessStrAdd(L, a); const js = { ...a, str: (a.str | 0) + (add?.str || 0) }; return !same(sq, js); });
ok('private.jobless_str gives what balance.js joblessStrAdd gives (8 cases)', !diff.length, diff);
ok('balance.js: ADVANCE_PRIMARY all 0', B.ADVANCE_PRIMARY.every((x) => x === 0));
const { pass, fail } = tally(); console.log(`JOBS STR POINTS: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
