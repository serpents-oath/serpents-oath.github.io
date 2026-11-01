// 20261117120000_who_jobs.sql: rt_who also gives the second job and its level (the server's, from characters.jobs).
// On a plain local Postgres (tests/sql/pg.mjs).   node tests/who_jobs_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' && !cond ? '  ' + JSON.stringify(info) : ''}`); };
if (!pgAvailable()) ok('sql: (skipped: no local Postgres)', true);
else {
  const pg = await startPg({ db: 'who_jobs_test' });
  const U = [0, 1, 2, 3].map((i) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('wj${i}@x.invalid', '{"username":"wj${i}"}') returning id`));
  const mk = (i, name, level, active, jobs) => {
    pg.q(`insert into public.characters (account_id, slot, name, name_norm, hp, mp, level, appearance, active_job, jobs) values ('${U[i]}', 0, '${name}', lower('${name}'), 100, 50, ${level}, '{"v":1,"body":"f"}', ${active ? `'${active}'` : 'null'}, '${JSON.stringify(jobs)}'::jsonb)`);
    return pg.one(`select id from public.characters where name = '${name}'`);
  };
  const A = mk(0, 'Twojobs', 60, 'archer', { archer: { level: 60, tier: 3 }, mage: { level: 52, tier: 2 } });
  const B = mk(1, 'Onejob', 30, 'warrior', { warrior: { level: 30 } });
  const C = mk(2, 'Archived', 40, 'rogue', { rogue: { level: 40 }, mage: { level: 70, archived: true } });
  const D = mk(3, 'Nojob', 5, null, {});
  const KEY = 'A'.repeat(87);
  for (const [i, c] of [A, B, C, D].entries()) pg.q(`insert into private.rt_keys (character_id, account_id, pubkey, at) values ('${c}', '${U[i]}', '${KEY}', now())`);
  const ids = `array['${A}','${B}','${C}','${D}']::uuid[]`;
  const rows = Object.fromEntries(pg.q(`select character_id, name, level, pubkey, coalesce(job2, ''), coalesce(job2_level::text, '') from public.rt_who(${ids})`, U[1]).map((l) => { const f = l.split('|'); return [f[1], f]; }));
  ok('rt_who: still name, level and key', rows.Twojobs?.[2] === '60' && rows.Twojobs[3] === KEY && Object.keys(rows).length === 4, rows);
  ok('rt_who: the second job and its level from the server (archer main, mage 52)', rows.Twojobs[4] === 'mage' && rows.Twojobs[5] === '52', rows.Twojobs);
  ok('rt_who: one job -> no second job', rows.Onejob[4] === '' && rows.Onejob[5] === '', rows.Onejob);
  ok('rt_who: an archived job is not shown', rows.Archived[4] === '' && rows.Archived[5] === '', rows.Archived);
  ok('rt_who: no job at all -> nothing', rows.Nojob[4] === '' && rows.Nojob[5] === '', rows.Nojob);
  ok('rt_who: signed-out refused', pg.err(`select * from public.rt_who(${ids})`, null) !== 'NO_ERROR');
  ok('rt_who: anon role has no execute, authenticated has', pg.one(`select has_function_privilege('anon', 'public.rt_who(uuid[])', 'execute')`) === 'f' && pg.one(`select has_function_privilege('authenticated', 'public.rt_who(uuid[])', 'execute')`) === 't');
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
