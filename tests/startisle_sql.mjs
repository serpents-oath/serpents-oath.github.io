// BETA ONLINE, the starting island's server half (server/supabase/migrations/20261123120000_starting_island.sql) on a plain
// local Postgres (tests/sql/pg.mjs: every migration in order, this one the last):
//   * the 'start_isle' config is there; the 'start' row is unchanged (an existing character's world is not touched)
//   * start_isle_depart: refused off the island (ISLE_NOT_HERE), before the boat step (ISLE_NOT_READY), under the level
//     (ISLE_LEVEL_LOW), with an old rev (STALE_REV), for someone else's character (NOT_FOUND); at the boat step it saves her on
//     Elaia's quay with flags.si.left and moves the rev on once; a second call changes nothing (no double crossing)
//   * the migration runs twice (it can be pasted again), and setup.sql carries it
//   PG_USER=pgisle PG_PORT=9795 node tests/startisle_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const end = () => { console.log(`STARTING ISLAND SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

const FILE = '20261123120000_starting_island.sql';
const pg = await startPg({ db: 'start_isle' });
ok('every migration applies, the starting island the last', pg.files[pg.files.length - 1] === FILE, pg.files.slice(-2));
pg.migrate(FILE);
ok('the migration runs a second time (it can be pasted again)', true);
const MIG = readFileSync(new URL('../server/supabase/migrations/' + FILE, import.meta.url), 'utf8');
ok('setup.sql carries it (node server/supabase/make-setup.mjs)', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(MIG.trim().split('\n').slice(-6).join('\n')));

const cfg = JSON.parse(pg.one(`select value from private.online_config where key = 'start_isle'`));
ok('the island config: centre, reach, the quay, level 8, q_si_letter step 2', cfg.r === 800 && cfg.arrive.length === 2 && cfg.min_level === 8 && cfg.quest === 'q_si_letter' && cfg.step === 2, cfg);
const start = JSON.parse(pg.one(`select value from private.online_config where key = 'start'`));
ok("the 'start' row is as it was (hamlet near Elaia: the page resolves it to the island's village)", start.at === 'hamlet' && start.near === 'elaia', start);

const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u);
const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select rev, world, level from public.characters where id = '${id}') x`));
const save = (id, uid, w) => pg.one(`select public.save_character_world('${id}', '${JSON.stringify(w).replace(/'/g, "''")}'::jsonb, ${row(id).rev})`, uid);
const depart = (id, uid, rev = row(id).rev) => pg.err(`select public.start_isle_depart('${id}', ${rev})`, uid);

const u = mkU('isle_a'), c = mkC(u, 'Nausikaa');
ok('a new character is made with no place (the page puts her on the island)', row(c).world == null || row(c).world.pos == null, row(c).world);
// on the mainland: refused
save(c, u, { v: 2, pos: [1200, -200], flags: {} });
ok('off the island: ISLE_NOT_HERE', depart(c, u) === 'ISLE_NOT_HERE');
// on the island, the quest not at its boat step
const isle = [cfg.centre[0] - 160, cfg.centre[1] - 30];
save(c, u, { v: 2, pos: isle, flags: { si: { start: 1 } }, quests: { act: { q_si_letter: { s: 1, n: 0 } }, done: [] } });
ok('before the boat step: ISLE_NOT_READY', depart(c, u) === 'ISLE_NOT_READY');
// at the boat step, level 1
save(c, u, { v: 2, pos: isle, flags: { si: { start: 1 } }, quests: { act: { q_si_letter: { s: 2, n: 0 } }, done: ['q_si_tusk'] } });
ok('under level 8: ISLE_LEVEL_LOW', depart(c, u) === 'ISLE_LEVEL_LOW');
pg.q(`update public.characters set level = 9 where id = '${c}'`);
ok('an old rev: STALE_REV', depart(c, u, row(c).rev - 1) === 'STALE_REV');
const v = mkU('isle_b');
ok("someone else's character: NOT_FOUND", depart(c, v) === 'NOT_FOUND');
const r0 = row(c).rev;
const got = pg.one(`select public.start_isle_depart('${c}', ${r0})`, u);
const after = row(c);
ok('at the boat step: across, the rev moved on by one', +got === r0 + 1 && after.rev === r0 + 1, { got, rev: after.rev });
ok('her place is the quay, the checkpoint too, flags.si.left set (her other flags kept)', after.world.pos[0] === cfg.arrive[0] && after.world.pos[1] === cfg.arrive[1] && after.world.checkpoint[0] === cfg.arrive[0] && after.world.flags.si.left === 1 && after.world.flags.si.start === 1 && after.world.quests.act.q_si_letter.s === 2, after.world);
// again: nothing changes (a second click, a second window)
const got2 = pg.one(`select public.start_isle_depart('${c}', ${r0})`, u), again = row(c);
ok('a second call: no second crossing (the rev and world unchanged)', +got2 === after.rev && again.rev === after.rev && JSON.stringify(again.world) === JSON.stringify(after.world), { got2 });
// the page's save after the crossing goes through with the rev the function gave
save(c, u, { ...after.world, quests: { act: { q_si_letter: { s: 3, n: 0 } }, done: ['q_si_tusk'] } });
ok("the page's next save is accepted (the rev it got back)", row(c).rev === after.rev + 1 && row(c).world.quests.act.q_si_letter.s === 3);
// an older character (a place on the mainland, no island flags) is untouched by all this
const w = mkU('isle_old'), o = mkC(w, 'Arete');
save(o, w, { v: 2, pos: [1300, -260], hero: { level: 14 }, quests: { act: { q_boars: { s: 1, n: 2 } }, done: ['q_a'] }, flags: { tutDone: 1 } });
const before = row(o);
ok('an older character: refused (not on the island) and her world unchanged', depart(o, w) === 'ISLE_NOT_HERE' && JSON.stringify(row(o).world) === JSON.stringify(before.world) && row(o).rev === before.rev);
end();
