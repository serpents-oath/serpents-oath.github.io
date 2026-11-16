// WEAPONS 200 phase 2 on a plain local Postgres (tests/sql/pg.mjs: every migration, 20261219100000_weapons200_arrows.sql the last):
// the server's check of the 200-item catalog's counted arrows (hero.w200arrows in the world save; js/weapons200/play.js).
//   * a save can only lower a count (never above the row's, a new key counts 0), each 0..500, only sa_wpn_NNNN keys, whole numbers
//   * a save without the field keeps the row's counts; the rest of the hero is written as ever
//   * public.w200_arrows_grant: admins only (NOT_ADMIN), BAD_ARGS, NOT_FOUND, clamps to 500, then a save lowers it; the migration
//     runs again and changes nothing
//   PG_USER=pgw200 PG_PORT=9812 node tests/weapons200_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 600) : ''}`); };
const end = () => { console.log(`WEAPONS200 SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

const pg = await startPg({ db: 'weapons200' });
const MIGF = '20261219100000_weapons200_arrows.sql';
ok('every migration applies, the arrows guard among them (wsys: the replacement and the arrows\' shop come after it)', pg.files.includes(MIGF) && pg.files.slice(pg.files.indexOf(MIGF) + 1).every((f) => /weapons200_(replace|arrows_shop)/.test(f)), pg.files.slice(-2));
ok('setup.sql carries it', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(readFileSync(new URL('../server/supabase/migrations/' + MIGF, import.meta.url), 'utf8')));
const lit = (o) => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u);
const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select rev, world from public.characters where id = '${id}') x`));
const save = (id, uid, w) => pg.err(`select public.save_character_world('${id}', ${lit(w)}, ${row(id).rev})`, uid);
const arrows = (id) => row(id).world?.hero?.w200arrows ?? null;
// (the test's own way past the guard, as the grant does: the bypass setting for this one transaction)
const setRaw = (id, a) => pg.q(`begin; select set_config('w200.grant', 'on', true); update public.characters set world = jsonb_set(world, '{hero}', coalesce(world -> 'hero', '{}'::jsonb) || jsonb_build_object('w200arrows', ${lit(a)})) where id = '${id}'; commit`);

const u1 = mkU('w200_arch'), c1 = mkC(u1, 'Atalanta');
const hero = (a, o = {}) => ({ hero: { weapon: 'sa_wpn_0083', weapons: ['sa_wpn_0083'], gear: { shield: 'sa_wpn_0116' }, ...(a === undefined ? {} : { w200arrows: a }), ...o } });
const r0 = save(c1, u1, hero({ sa_wpn_0116: 500 }));
ok('a first save cannot make arrows (no count on the row: 0)', r0 === 'NO_ERROR' && arrows(c1)?.sa_wpn_0116 === 0, { r0, a: arrows(c1) });
setRaw(c1, { sa_wpn_0116: 500, sa_wpn_0117: 40 });
save(c1, u1, hero({ sa_wpn_0116: 497, sa_wpn_0117: 40 }));
ok('shots: 500 -> 497 kept; an unchanged count kept', arrows(c1)?.sa_wpn_0116 === 497 && arrows(c1)?.sa_wpn_0117 === 40, arrows(c1));
save(c1, u1, hero({ sa_wpn_0116: 499, sa_wpn_0117: 41 }));
ok('a save cannot raise a count (499 > 497, 41 > 40: held at the row\'s)', arrows(c1)?.sa_wpn_0116 === 497 && arrows(c1)?.sa_wpn_0117 === 40, arrows(c1));
save(c1, u1, hero({ sa_wpn_0116: -5, sa_wpn_0117: 12.9, sa_wpn_0118: 300, junk: 5, 'sa_wpn_0116; drop': 1 }));
ok('negative -> 0, fractions floored, a new key 0, other keys dropped', JSON.stringify(arrows(c1)) === JSON.stringify({ sa_wpn_0116: 0, sa_wpn_0117: 12, sa_wpn_0118: 0 }), arrows(c1));
setRaw(c1, { sa_wpn_0116: 200 });
save(c1, u1, hero(undefined, { weapon: 'sa_wpn_0084' }));
ok('a save without the field (an old client, the switch off) keeps the row\'s counts; the rest of the save is written', arrows(c1)?.sa_wpn_0116 === 200 && row(c1).world.hero.weapon === 'sa_wpn_0084', row(c1).world.hero);
save(c1, u1, hero('nonsense'));
ok('a field that is not an object: no counts left', JSON.stringify(arrows(c1)) === '{}', arrows(c1));
setRaw(c1, { sa_wpn_0116: 9999 });
save(c1, u1, hero({ sa_wpn_0116: 9999 }));
ok('never above the stack (500), even when the row held more', arrows(c1)?.sa_wpn_0116 === 500, arrows(c1));
// the admin's grant
const ua = mkU('w200_gm');
ok('the grant: a player gets NOT_ADMIN', pg.err(`select public.w200_arrows_grant('${c1}', 'sa_wpn_0119', 50)`, u1) === 'NOT_ADMIN');
// (an admin as the game makes one, tests/roles_sql.mjs: the admin character, played, unlocked with the code)
const ca = mkC(ua, 'Hermes');
pg.q(`update public.characters set role = 'admin' where id = '${ca}'`); pg.q(`select public.admin_set_code('w200-code-1')`);
pg.err(`select public.rt_hello('${ca}', '${'k'.repeat(86)}')`, ua); pg.one(`select public.admin_unlock('w200-code-1')`, ua);
const g1 = pg.err(`select public.w200_arrows_grant('${c1}', 'sa_wpn_0119', 900)`, ua);
ok('the grant: an admin sets a count, clamped to 500', g1 === 'NO_ERROR' && arrows(c1)?.sa_wpn_0119 === 500, { g1, a: arrows(c1) });
ok('the grant: BAD_ARGS for another key, NOT_FOUND for no character', pg.err(`select public.w200_arrows_grant('${c1}', 'sa_x', 5)`, ua) === 'BAD_ARGS' && pg.err(`select public.w200_arrows_grant(gen_random_uuid(), 'sa_wpn_0119', 5)`, ua) === 'NOT_FOUND');
save(c1, u1, hero({ ...arrows(c1), sa_wpn_0119: 499 }));
ok('after the grant a save lowers it as ever', arrows(c1)?.sa_wpn_0119 === 499, arrows(c1));
const before = JSON.stringify(arrows(c1));
pg.migrate(MIGF);
ok('the migration runs again and changes nothing', JSON.stringify(arrows(c1)) === before);
end();
