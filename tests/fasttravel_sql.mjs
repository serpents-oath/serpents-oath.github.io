// Fast travel's fee (Roy 19.11: "make teleporting to a city cost 700 money") on a plain local Postgres (tests/sql/pg.mjs:
// every migration, 20261225100000_fast_travel_fee.sql among them): public.fast_travel_pay(p_char)
//   * the fee is 700, the game's own number (js/main.js FAST_TRAVEL_FEE)
//   * paying takes exactly 700 from the character's purse and answers { cost, drachma }; the world and the rev stay
//   * NOT_ENOUGH_DRACHMA with 699 (nothing changes), paid with exactly 700; another account's character (NOT_FOUND), signed out
//     (NOT_SIGNED_IN)
//   * anon cannot call it; the file runs twice; setup.sql carries it
//   PG_USER=pgft PG_PORT=9873 node tests/fasttravel_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 600) : ''}`); return !!cond; };
const end = () => { console.log(`FAST TRAVEL SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

const pg = await startPg({ db: 'fasttravel' });
const MIGF = '20261225100000_fast_travel_fee.sql';
ok('every migration applies, the fast travel fee among them', pg.files.includes(MIGF), pg.files.slice(-2));
const mig = readFileSync(new URL('../server/supabase/migrations/' + MIGF, import.meta.url), 'utf8').trim();
ok('setup.sql carries it (make-setup)', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(mig.split('\n').slice(-12).join('\n')));
const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8'), FEE = +(/const FAST_TRAVEL_FEE = (\d+);/.exec(main)?.[1] ?? -1);
ok(`the fee: SQL = the game's FAST_TRAVEL_FEE = 700`, FEE === 700 && +pg.one('select private.fast_travel_fee()') === FEE, FEE);

const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u);
const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select rev, drachma, world from public.characters where id = '${id}') x`));
const pay = (uid, id) => pg.err(`select public.fast_travel_pay('${id}')`, uid);
const payV = (uid, id) => JSON.parse(pg.one(`select public.fast_travel_pay('${id}')::text`, uid));
const setDr = (id, d) => pg.q(`update public.characters set drachma = ${d} where id = '${id}'`);

const u1 = mkU('ft_a'), c1 = mkC(u1, 'Atalanta'), u2 = mkU('ft_b'); mkC(u2, 'Meleager');
setDr(c1, 1000);
const r0 = row(c1), v1 = payV(u1, c1), r1 = row(c1);
ok('paying: 1000 -> 300, the answer { cost 700, drachma 300 }, the rev and the world as they were', +v1.cost === 700 && +v1.drachma === 300 && +r1.drachma === 300 && r1.rev === r0.rev && JSON.stringify(r1.world) === JSON.stringify(r0.world), { v1, d: r1.drachma });
const s = JSON.stringify(row(c1));
ok('NOT_ENOUGH_DRACHMA with 300, nothing changes', pay(u1, c1) === 'NOT_ENOUGH_DRACHMA' && JSON.stringify(row(c1)) === s);
setDr(c1, 699);
ok('NOT_ENOUGH_DRACHMA with 699', pay(u1, c1) === 'NOT_ENOUGH_DRACHMA' && +row(c1).drachma === 699);
setDr(c1, 700);
ok('exactly 700: paid, the purse 0', +payV(u1, c1).drachma === 0 && +row(c1).drachma === 0);
setDr(c1, 5000);
ok('another account\'s character: NOT_FOUND (and hers untouched)', pay(u2, c1) === 'NOT_FOUND' && +row(c1).drachma === 5000);
ok('signed out: NOT_SIGNED_IN', pay(null, c1) === 'NOT_SIGNED_IN' && +row(c1).drachma === 5000);
const priv = pg.q(`select has_function_privilege('anon', 'public.fast_travel_pay(uuid)', 'execute')::text || has_function_privilege('authenticated', 'public.fast_travel_pay(uuid)', 'execute')::text || has_function_privilege('authenticated', 'private.fast_travel_fee()', 'execute')::text`);
ok('anon cannot call it; authenticated can; the private fee is not callable', priv[0] === 'falsetruefalse', priv);
ok('the file runs again safely', (() => { pg.migrate(MIGF); return +payV(u1, c1).drachma === 4300; })());
await pg.stop?.();
end();
