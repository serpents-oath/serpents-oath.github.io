// dress181 (Roy 15.11: "a black dress in my INVENTORY that I can do nothing with except wear it"):
// 20261217100000_dress181_outfits.sql on a plain local Postgres (tests/sql/pg.mjs): the three creation outfits pass the trade's
// offer check and go in and out of the bank; quest items and the old battle dress are still refused.   node tests/dress181_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' && !cond ? '  ' + JSON.stringify(info) : ''}`); };
const lit = (v) => `'${String(v).replace(/'/g, "''")}'`;
if (!pgAvailable()) ok('sql: (skipped: no local Postgres)', true);
else {
  const pg = await startPg({ db: 'dress181_test' });
  const api = (uid, sql) => `set request.jwt.claims = '${JSON.stringify({ role: 'authenticated', sub: uid })}'; set role authenticated; ${sql}`;
  const J = (uid, sql) => JSON.parse(pg.q(api(uid, sql), uid).filter((l) => l.startsWith('{'))[0]), err = (uid, sql) => pg.err(api(uid, sql), uid);
  const OUT = ['val_dress', 'leather_chiton', 'dark_chiton'];
  ok('trade: the three creation outfits pass the offer check', OUT.every((id) => pg.err(`select private.trade_norm('{"i":[["g","${id}",1]]}'::jsonb)`) === 'NO_ERROR'));
  ok('trade: the old battle dress and a quest item are still untradeable', ['battle_dress', 'honey_jar'].every((id) => pg.err(`select private.trade_norm('{"i":[["g","${id}",1]]}'::jsonb)`) === 'TRADE_UNTRADEABLE'));
  pg.q(`insert into auth.users (email, raw_user_meta_data) values ('dora@x.com', '{"username":"dora"}')`);
  const A = pg.one(`select id from auth.users where email = 'dora@x.com'`);
  const hero = { items: { honey_jar: 1 }, weapons: ['sword'], weapon: 'sword', gearOwned: ['dark_chiton', 'leather_chiton', 'battle_dress'], gear: { body: 'dark_chiton' } };
  const c = pg.one(`insert into public.characters (account_id, slot, name, name_norm, hp, mp, appearance, world) values ('${A}', 0, 'Dora', 'dora', 100, 50, '{}', ${lit(JSON.stringify({ hero }))}) returning id`);
  const rev = () => +pg.one(`select rev from public.characters where id = '${c}'`);
  const owned = () => JSON.parse(pg.one(`select world -> 'hero' -> 'gearOwned' from public.characters where id = '${c}'`));
  const r = J(A, `select public.bank_deposit('${c}', 'g', 'leather_chiton', 1, ${rev()})`);
  ok('bank: a spare creation outfit goes in', r.bank.items.some((i) => i.kind === 'g' && i.id === 'leather_chiton') && !owned().includes('leather_chiton'), r);
  J(A, `select public.bank_withdraw('${c}', 'g', 'leather_chiton', 1, ${rev()})`);
  ok('bank: ... and comes out again', owned().includes('leather_chiton'));
  ok('bank: the worn one is not taken (the last copy stays)', err(A, `select public.bank_deposit('${c}', 'g', 'dark_chiton', 1, ${rev()})`) === 'NOT_ENOUGH');
  ok('bank: the old battle dress, a quest item and drachmas stay bound', ['battle_dress', 'honey_jar', 'drachma'].every((id) => err(A, `select public.bank_deposit('${c}', '${id === 'battle_dress' ? 'g' : 'i'}', '${id}', 1, ${rev()})`) === 'ITEM_BOUND'));
}
console.log(`DRESS181 SQL: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
