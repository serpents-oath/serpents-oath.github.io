// BETA ONLINE, leaving the starting island EARLY for 500 drachma (Roy 07.11), the server half
// (server/supabase/migrations/20261129130000_start_isle_depart_early.sql) on a plain local Postgres (tests/sql/pg.mjs):
//   * the 'start_isle' config carries early_cost 500, the rest of the row as before
//   * start_isle_depart_early(p_id, p_rev): refused off the island (ISLE_NOT_HERE), with an old rev (STALE_REV), for someone
//     else's character (NOT_FOUND), and with less than 500 in the purse (ISLE_NOT_ENOUGH: nothing changes); with 500 or more,
//     before any quest and at level 1, it takes exactly 500, saves her on Elaia's quay with flags.si.left / early / fare and
//     moves the rev on once; a second call (early or not) changes nothing and takes nothing more
//   * the free crossing (start_isle_depart, untouched) is as it was: ISLE_NOT_READY before the boat step, ISLE_LEVEL_LOW
//     under level 8, across at the boat step, and no drachma taken
//   * the migration runs twice (it can be pasted again), and setup.sql carries it
//   PG_USER=pgisle PG_PORT=9795 node tests/startisle_early_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const end = () => { console.log(`STARTING ISLAND EARLY DEPARTURE SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

const FILE = '20261129130000_start_isle_depart_early.sql';
const pg = await startPg({ db: 'start_isle_early' });
ok('every migration applies, the early departure among them', pg.files.includes(FILE), pg.files.slice(-2));
pg.migrate(FILE);
ok('the migration runs a second time (it can be pasted again)', true);
const MIG = readFileSync(new URL('../server/supabase/migrations/' + FILE, import.meta.url), 'utf8');
ok('setup.sql carries it (node server/supabase/make-setup.mjs)', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(MIG.trim().split('\n').slice(-6).join('\n')));
ok('start_isle_depart (free) and start_isle_depart_early (the fare) both there, one of each (no overload)', pg.one(`select count(*) from pg_proc where proname in ('start_isle_depart', 'start_isle_depart_early')`) === '2');

const cfg = JSON.parse(pg.one(`select value from private.online_config where key = 'start_isle'`));
ok('the config: early_cost 500, the rest as before', cfg.early_cost === 500 && cfg.r === 800 && cfg.min_level === 8 && cfg.quest === 'q_si_letter' && cfg.step === 2, cfg);

const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u);
const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select rev, world, level, drachma from public.characters where id = '${id}') x`));
const save = (id, uid, w) => pg.one(`select public.save_character_world('${id}', '${JSON.stringify(w).replace(/'/g, "''")}'::jsonb, ${row(id).rev})`, uid);
const early = (id, uid, rev = row(id).rev) => pg.err(`select public.start_isle_depart_early('${id}', ${rev})`, uid);
const free = (id, uid, rev = row(id).rev) => pg.err(`select public.start_isle_depart('${id}', ${rev})`, uid);
const isle = [cfg.centre[0] - 160, cfg.centre[1] - 30];

// ---- the fare: a level-1 character with no quest done
const u = mkU('early_a'), c = mkC(u, 'Nausikaa');
save(c, u, { v: 2, pos: [1200, -200], flags: {} });
ok('early, off the island: ISLE_NOT_HERE', early(c, u) === 'ISLE_NOT_HERE');
save(c, u, { v: 2, pos: isle, flags: { si: { start: 1 } }, quests: { act: { q_si_masters: { s: 0, n: 0 } }, done: [] } });
pg.q(`update public.characters set drachma = 499 where id = '${c}'`);
const poor0 = row(c);
ok('early with 499 drachma: ISLE_NOT_ENOUGH, nothing changes', early(c, u) === 'ISLE_NOT_ENOUGH' && JSON.stringify(row(c)) === JSON.stringify(poor0), row(c).drachma);
pg.q(`update public.characters set drachma = 0 where id = '${c}'`);
ok('early with an empty purse: ISLE_NOT_ENOUGH', early(c, u) === 'ISLE_NOT_ENOUGH');
pg.q(`update public.characters set drachma = 620 where id = '${c}'`);
ok('early with an old rev: STALE_REV (the purse untouched)', early(c, u, row(c).rev - 1) === 'STALE_REV' && row(c).drachma === 620);
const v = mkU('early_b');
ok("early, someone else's character: NOT_FOUND", early(c, v) === 'NOT_FOUND' && row(c).drachma === 620);
const r0 = row(c).rev;
const got = pg.one(`select public.start_isle_depart_early('${c}', ${r0})`, u);
const after = row(c);
ok('early with 620 drachma at level 1, before the quests: across, the rev moved on by one', +got === r0 + 1 && after.rev === r0 + 1, { got, rev: after.rev });
ok('exactly 500 taken from the purse (120 left)', after.drachma === 120, after.drachma);
ok('her place is the quay, the checkpoint too; flags.si.left, early and fare set, her other flags and quests kept',
  after.world.pos[0] === cfg.arrive[0] && after.world.pos[1] === cfg.arrive[1] && after.world.checkpoint[0] === cfg.arrive[0]
  && after.world.flags.si.left === 1 && after.world.flags.si.early === 1 && after.world.flags.si.fare === 500 && after.world.flags.si.start === 1 && after.world.quests.act.q_si_masters.s === 0, after.world);
const got2 = pg.one(`select public.start_isle_depart_early('${c}', ${r0})`, u), again = row(c);
ok('a second early call: no second crossing, no second fare', +got2 === after.rev && again.drachma === 120 && JSON.stringify(again.world) === JSON.stringify(after.world), { got2, drachma: again.drachma });
const got3 = pg.one(`select public.start_isle_depart('${c}', ${r0})`, u);
ok('a free call after it: nothing changes either', +got3 === after.rev && row(c).drachma === 120 && row(c).rev === after.rev);
save(c, u, { ...after.world, quests: { act: { q_si_masters: { s: 1, n: 0 } }, done: [] } });
ok("the page's next save is accepted (the rev it got back)", row(c).rev === after.rev + 1);
// exactly the fare in the purse: allowed, the purse empties
const u2 = mkU('early_c'), c2 = mkC(u2, 'Arete');
save(c2, u2, { v: 2, pos: isle, flags: {} });
pg.q(`update public.characters set drachma = 500 where id = '${c2}'`);
const e2 = pg.one(`select public.start_isle_depart_early('${c2}', ${row(c2).rev})`, u2);
ok('exactly 500 in the purse: across, the purse at 0 (never below)', +e2 === row(c2).rev && row(c2).drachma === 0 && row(c2).world.flags.si.left === 1, row(c2).drachma);

// ---- the free crossing, exactly as before (tests/startisle_sql.mjs has the whole of it; the essentials again here)
const w = mkU('early_d'), o = mkC(w, 'Kalypso');
pg.q(`update public.characters set drachma = 900 where id = '${o}'`);
save(o, w, { v: 2, pos: isle, flags: { si: { start: 1 } }, quests: { act: { q_si_letter: { s: 1, n: 0 } }, done: [] } });
ok('free, before the boat step: ISLE_NOT_READY', free(o, w) === 'ISLE_NOT_READY');
save(o, w, { v: 2, pos: isle, flags: { si: { start: 1 } }, quests: { act: { q_si_letter: { s: 2, n: 0 } }, done: ['q_si_tusk'] } });
ok('free, under level 8: ISLE_LEVEL_LOW', free(o, w) === 'ISLE_LEVEL_LOW');
pg.q(`update public.characters set level = 9 where id = '${o}'`);
const f0 = row(o).rev, fgot = pg.one(`select public.start_isle_depart('${o}', ${f0})`, w), fa = row(o);
ok('free at the boat step: across, no drachma taken, no early flag', +fgot === f0 + 1 && fa.drachma === 900 && fa.world.flags.si.left === 1 && fa.world.flags.si.early == null && fa.world.flags.si.fare == null, { drachma: fa.drachma, si: fa.world.flags.si });
end();
