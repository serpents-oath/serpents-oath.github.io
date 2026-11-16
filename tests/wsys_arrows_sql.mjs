// WEAPONS 200: the arrows' shop on a plain local Postgres (tests/sql/pg.mjs: every migration, 20261221100000_weapons200_arrows_shop.sql
// the last): public.w200_arrows_buy (the coordinator's decision 16.11: "sold for coins, server-checked, like potions ... in stacks
// up to the cap").
//   * the price agrees with the game's (js/weapons200/rules.js arrowPrice) at every level 1-300
//   * a buy raises the count, takes the drachmas, moves the rev, puts the arrow item in gearOwned once; cut at the stack (500);
//     FULL, NOT_ENOUGH_DRACHMA (nothing changes), STALE_REV, NOT_ARROWS (a 200 bow, junk), BAD_ARGS, another account's character
//     (NOT_FOUND), signed out (NOT_SIGNED_IN)
//   * after a buy a world save still cannot raise the count (the guard is back on), and lowers it as ever
//   * the file runs twice; setup.sql carries it; anon cannot call it
//   PG_USER=pgw200 PG_PORT=9871 node tests/wsys_arrows_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';
import { arrowPrice } from '../js/weapons200/rules.js';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 600) : ''}`); return !!cond; };
const end = () => { console.log(`WSYS ARROWS SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

const pg = await startPg({ db: 'wsys_arrows' });
const MIGF = '20261221100000_weapons200_arrows_shop.sql';
ok('every migration applies, the arrows\' shop the last', pg.files[pg.files.length - 1] === MIGF, pg.files.slice(-2));
const mig = readFileSync(new URL('../server/supabase/migrations/' + MIGF, import.meta.url), 'utf8').trim();
ok('setup.sql carries it (make-setup)', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(mig.split('\n').slice(-12).join('\n')));
const lit = (o) => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;

const sqlPrices = pg.q('select l || \':\' || private.w200_arrow_price(l) from generate_series(1, 300) l');
const badP = sqlPrices.filter((s) => { const [l, p] = s.split(':').map(Number); return arrowPrice(l) !== p; });
ok(`the price: SQL = the game at every level 1-300 (10: ${arrowPrice(10)}, 40: ${arrowPrice(40)}, 100: ${arrowPrice(100)}, 260: ${arrowPrice(260)})`, sqlPrices.length === 300 && !badP.length, badP.slice(0, 5));
const kinds = pg.q(`select base || ':' || lvl from private.w200_items where cat = 'arrows' order by lvl`);
ok('the 8 arrow kinds of the 200', kinds.length === 8, kinds);
const LVL = Object.fromEntries(kinds.map((s) => s.split(':')).map(([b, l]) => [b, +l]));

const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u);
const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select rev, drachma, world from public.characters where id = '${id}') x`));
const save = (id, uid, w) => pg.err(`select public.save_character_world('${id}', ${lit(w)}, ${row(id).rev})`, uid);
const arrows = (id) => row(id).world?.hero?.w200arrows ?? {};
const buy = (uid, id, base, n, rev = row(id).rev) => pg.err(`select public.w200_arrows_buy('${id}', '${base}', ${n}, ${rev})`, uid);
const buyV = (uid, id, base, n, rev = row(id).rev) => JSON.parse(pg.one(`select public.w200_arrows_buy('${id}', '${base}', ${n}, ${rev})::text`, uid));
const setDr = (id, d) => pg.q(`update public.characters set drachma = ${d} where id = '${id}'`);

const u1 = mkU('arr_a'), c1 = mkC(u1, 'Atalanta'), u2 = mkU('arr_b'), c2 = mkC(u2, 'Meleager');
save(c1, u1, { hero: { weapon: 'sa_wpn_0083', weapons: ['sa_wpn_0083'], gearOwned: [], gear: {} } });
setDr(c1, 1000);
const A40 = 'sa_wpn_0116', A260 = 'sa_wpn_0121', A10 = 'sa_wpn_0114';
const p40 = arrowPrice(LVL[A40]);
const r0 = row(c1), v1 = buyV(u1, c1, A40, 100), r1 = row(c1);
ok(`a buy: 100 grade-${LVL[A40]} arrows for ${100 * p40} drachmas: count 0 -> 100, purse 1000 -> ${1000 - 100 * p40}, rev +1`,
  v1.n === 100 && v1.count === 100 && v1.cost === 100 * p40 && arrows(c1)[A40] === 100 && +r1.drachma === 1000 - 100 * p40 && r1.rev === r0.rev + 1 && v1.rev === r1.rev && +v1.drachma === +r1.drachma, { v1, r1: { rev: r1.rev, d: r1.drachma } });
ok('the arrow item goes into gearOwned, once', r1.world.hero.gearOwned.filter((x) => x === A40).length === 1, r1.world.hero.gearOwned);
buyV(u1, c1, A40, 10);
ok('a second buy of the same kind: no second item', row(c1).world.hero.gearOwned.filter((x) => x === A40).length === 1 && arrows(c1)[A40] === 110, row(c1).world.hero.gearOwned);
ok('the rest of the world untouched', row(c1).world.hero.weapon === 'sa_wpn_0083');
setDr(c1, 100000);
const v2 = buyV(u1, c1, A40, 1000);
ok(`cut at the stack: asked 1000, sold ${v2.n} (to 500), paid for those only`, v2.n === 390 && v2.count === 500 && v2.cost === 390 * p40 && arrows(c1)[A40] === 500, v2);
const s = JSON.stringify(row(c1));
ok('FULL at 500, nothing changes', buy(u1, c1, A40, 1) === 'FULL' && JSON.stringify(row(c1)) === s);
setDr(c1, 20);
const s2 = JSON.stringify(row(c1));
ok(`NOT_ENOUGH_DRACHMA: 2 grade-260 arrows (${arrowPrice(260)} each) with 20, nothing changes`, buy(u1, c1, A260, 2) === 'NOT_ENOUGH_DRACHMA' && JSON.stringify(row(c1)) === s2);
const v3 = buyV(u1, c1, A260, 1);
ok('one she can pay for: sold', v3.n === 1 && +row(c1).drachma === 20 - arrowPrice(260) && arrows(c1)[A260] === 1, v3);
setDr(c1, 1000);
ok('STALE_REV with an old rev', buy(u1, c1, A10, 5, row(c1).rev - 1) === 'STALE_REV' && !arrows(c1)[A10]);
ok('NOT_ARROWS for a 200 bow and an unknown kind', buy(u1, c1, 'sa_wpn_0083', 5) === 'NOT_ARROWS' && buy(u1, c1, 'sa_wpn_9999', 5) === 'NOT_ARROWS');
ok('BAD_ARGS for 0, a negative count, a key that is not a 200 id', buy(u1, c1, A10, 0) === 'BAD_ARGS' && buy(u1, c1, A10, -3) === 'BAD_ARGS' && buy(u1, c1, 'drachma', 5) === 'BAD_ARGS');
ok('another account\'s character: NOT_FOUND (and hers untouched)', buy(u2, c1, A10, 5) === 'NOT_FOUND' && !arrows(c1)[A10]);
ok('signed out: NOT_SIGNED_IN', buy(null, c1, A10, 5) === 'NOT_SIGNED_IN');
const anon = pg.q(`select has_function_privilege('anon', 'public.w200_arrows_buy(uuid, text, int, int)', 'execute')::text || has_function_privilege('authenticated', 'public.w200_arrows_buy(uuid, text, int, int)', 'execute')::text`);
ok('anon cannot call it; authenticated can', anon[0] === 'falsetrue', anon);
// after a buy the guard is on again: a save cannot raise, can lower
const h = row(c1).world.hero;
save(c1, u1, { ...row(c1).world, hero: { ...h, w200arrows: { ...h.w200arrows, [A40]: 500, [A260]: 400 } } });
ok('after a buy a world save cannot raise a count (the grant is off again)', arrows(c1)[A260] === 1, arrows(c1));
save(c1, u1, { ...row(c1).world, hero: { ...h, w200arrows: { ...h.w200arrows, [A40]: 480 } } });
ok('and lowers it as ever (shots)', arrows(c1)[A40] === 480, arrows(c1));
// a fresh character (create_character's world)
setDr(c2, 50);
const v4 = buyV(u2, c2, A10, 3);
ok('a fresh character: the field and the item made', v4.count === 3 && arrows(c2)[A10] === 3 && row(c2).world.hero.gearOwned.includes(A10), row(c2).world.hero);
const snap = () => JSON.stringify([row(c1), row(c2)]);
const s3 = snap();
pg.migrate(MIGF);
ok('the file runs a second time and changes nothing', snap() === s3 && buyV(u1, c1, A40, 1).count === 481);
end();
