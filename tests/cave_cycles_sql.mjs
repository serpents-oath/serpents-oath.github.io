// BETA ONLINE: the caves' cycle on the server (server/supabase/migrations/20261102120000_cave_cycles.sql, Roy 28.10: "kills
// are shared and stay dead for the rest of the cycle even for someone entering later"): every migration on a plain local
// Postgres (tests/sql/pg.mjs; skipped when there is none), then cave_kills / cave_kills_add: signed in only, the running cycle
// (and the one either side) only, at most 64 places of 0..399, duplicates counted once, old cycles cleared; and the page's
// stand-in (js/online/cavecycle.js devCaveServer) answering the same sequence the same way.
//   node tests/cave_cycles_sql.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startPg, pgAvailable } from './sql/pg.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const { devCaveServer } = await import(path.join(ROOT, 'js/online/cavecycle.js'));

if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
else {
  const pg = await startPg({ db: 'cave_cycles' });
  const uid = pg.one(`insert into auth.users (email, raw_user_meta_data) values ('cavecycles@x.invalid', '{"username":"cavecycles"}') returning id`);
  const C = +pg.one('select private.cave_cycle_now()'), now = Date.now() / 1000;
  ok('the cycle is the server clock in 900 s windows (the browser\'s caveEpoch)', Math.abs(C - Math.floor(now / 900)) <= 1, { C, js: Math.floor(now / 900) });
  const dev = devCaveServer({ now: () => C * 900 + 450 });
  const arr = (sql) => { const r = pg.one(sql, uid); return r ? r.replace(/[{}]/g, '').split(',').filter(Boolean).map(Number) : []; };
  // the same sequence on both
  const seq = [
    ['add', 'cave3', C, [4, 1, 4, 9], 'ok'], ['get', 'cave3', C], ['add', 'cave3', C, [1, 2], 'ok'], ['get', 'cave3', C],
    ['add', 'boss_kithairon', C + 1, [0], 'ok'], ['add', 'cave3', C - 1, [7], 'ok'], ['get', 'cave3', C - 1],
    ['add', 'cave3', C + 2, [1], 'CYCLE_INVALID'], ['add', 'cave3', C - 2, [1], 'CYCLE_INVALID'],
    ['add', 'cave3', C, [], 'KILLS_INVALID'], ['add', 'cave3', C, [400], 'KILLS_INVALID'], ['add', 'cave3', C, [-1], 'KILLS_INVALID'], ['add', 'cave3', C, Array.from({ length: 65 }, (_, i) => i), 'KILLS_INVALID'],
    ['add', "cave'; drop", C, [1], 'CAVE_INVALID'], ['get', 'x'.repeat(65), C, null, 'CAVE_INVALID'], ['get', 'cave9', C],
  ];
  const sqlOut = [], devOut = [];
  for (const [op, cave, cy, list] of seq) {
    const lit = (v) => `'${String(v).replace(/'/g, "''")}'`;
    if (op === 'add') {
      const q = `select public.cave_kills_add(${lit(cave)}, ${cy}, array[${list.join(',')}]::integer[])`;
      const e = pg.err(q, uid); sqlOut.push(e === 'NO_ERROR' ? 'ok' : e); // (err runs it)
    } else {
      const q = `select public.cave_kills(${lit(cave)}, ${cy})`, e = pg.err(q, uid); sqlOut.push(e === 'NO_ERROR' ? arr(q).join(',') : e);
    }
    try { const r = await dev.rpc(op === 'add' ? 'cave_kills_add' : 'cave_kills', { p_cave: cave, p_cycle: cy, p_idx: list }); devOut.push(op === 'add' ? 'ok' : r.join(',')); } catch (e) { devOut.push(e.code); }
  }
  ok('sql: the kills come back sorted, each once; a refusal for every bad call', sqlOut[1] === '1,4,9' && sqlOut[3] === '1,2,4,9' && sqlOut[6] === '7' && sqlOut[7] === 'CYCLE_INVALID' && sqlOut[8] === 'CYCLE_INVALID' && sqlOut.slice(9, 13).every((x) => x === 'KILLS_INVALID') && sqlOut[13] === 'CAVE_INVALID' && sqlOut[14] === 'CAVE_INVALID' && sqlOut[15] === '', sqlOut);
  ok('the page\'s stand-in answers the same sequence the same way', JSON.stringify(sqlOut) === JSON.stringify(devOut), { sql: sqlOut, dev: devOut });
  const n = pg.one(`select public.cave_kills_add('cave5', ${C}, array[3,3,5]::integer[])`, uid);
  ok('sql: returns how many were new (a duplicate counted once)', +n === 2, n);
  ok('sql: signed out: refused', pg.err(`select public.cave_kills('cave3', ${C})`, null) === 'SIGNED_OUT' && pg.err(`select public.cave_kills_add('cave3', ${C}, array[1])`, null) === 'SIGNED_OUT');
  pg.q(`insert into public.cave_cycle_kills (cave_id, cycle, idx) values ('old', ${C - 5}, 1)`);
  pg.one(`select public.cave_kills_add('cave5', ${C}, array[8]::integer[])`, uid);
  ok('sql: the cycles that are over are cleared as new kills come in', +pg.one(`select count(*) from public.cave_cycle_kills where cycle < ${C - 2}`) === 0);
  ok('sql: the table is not open to the players directly (functions only)', pg.err('set role authenticated; select * from public.cave_cycle_kills', uid) !== 'NO_ERROR');
  ok('sql: the migration runs again cleanly', (() => { try { pg.migrate('20261102120000_cave_cycles.sql'); return true; } catch (e) { return String(e.stderr || e).slice(0, 200); } })());
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
