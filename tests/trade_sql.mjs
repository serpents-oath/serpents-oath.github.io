// BETA ONLINE trade: the server functions (server/supabase/migrations/20261105120000_trade.sql) on a plain local Postgres
// (tests/sql/pg.mjs: every migration in order), and the same calls on the browser tests' stand-in (js/online/tradedev.js):
// each step's answer and both characters' rows (world.hero, drachma, rev) must be the same on the two.
//   the rules: an offer's shape (no drachma / Water of Lethe as items, at most 12 entries; quest items, keys and the creation
//   outfits: TRADE_UNTRADEABLE, 20261106120000_server_checks.sql; the treasure map and drachmas only still trade), my own character
//   only, not with myself, the rev of my last save; a trade commits only on the second confirm with the same two offers;
//   worn pieces stay; spares go first; a piece I give the last copy of leaves my lists; a new piece is marked new; asking
//   again after it is done moves nothing twice; a save between the two confirms calls it off (STALE); a short purse or a
//   missing item calls it off and moves nothing; withdraw and cancel; a third character cannot use the trade's id.
//   PG_USER=pgtrade PG_PORT=9791 node tests/trade_sql.mjs
// Prints one line per check and "TRADE SQL: n passed, m failed"; exits 1 on any failure.
import { startPg, pgAvailable } from './sql/pg.mjs';
import { tradeServer } from '../js/online/tradedev.js';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
const eq = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));

if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); console.log(`TRADE SQL: ${pass} passed, ${fail} failed`); process.exit(0); }
const pg = await startPg({ db: 'trade_test' });
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const ua = user('tradea'), ub = user('tradeb'), uc = user('tradec');
const A = pg.one(`select (public.create_character('Alkmene', '${LOOK}'::jsonb)).id`, ua);
const B = pg.one(`select (public.create_character('Bias', '${LOOK.replace('"f"', '"m"').replace('f_braids', 'm_crop').replace('f_white_dress', 'm_dark_chiton')}'::jsonb)).id`, ub);
const C = pg.one(`select (public.create_character('Kleon', '${LOOK}'::jsonb)).id`, uc);
const WA = { hero: { weapon: 'village_blade', weapons: ['village_blade', 'set_hoplite_sword@40'], items: { potion_hp: 5, wolf_pelt: 3, treasure_map: 1, moly_herb: 1, bronze_key: 1 }, gear: { body: 'val_dress', head: 'set_hoplite_helm@40', feet: null, back: null, shield: null }, gearOwned: ['val_dress', 'set_hoplite_helm@40', 'set_hoplite_boots@40'], spare: { 'set_hoplite_sword@40': 1, 'set_hoplite_helm@40': 1 }, newWeapons: [], newGear: ['set_hoplite_boots@40'] }, pos: [1, 2] };
const WB = { hero: { weapon: 'village_spear', weapons: ['village_spear'], items: { potion_mp: 1 }, gear: { body: 'battle_dress' }, gearOwned: ['battle_dress'], spare: {} } };
const seed = (id, w, d) => pg.q(`update public.characters set world = '${JSON.stringify(w)}'::jsonb, drachma = ${d}, rev = 3 where id = '${id}'`);
seed(A, WA, 1000); seed(B, WB, 50); seed(C, {}, 10);
const S = tradeServer();
S.addCharacter(A, { account: ua, rev: 3, drachma: 1000, world: WA }); S.addCharacter(B, { account: ub, rev: 3, drachma: 50, world: WB }); S.addCharacter(C, { account: uc, rev: 3, drachma: 10, world: {} });
const ACC = { [A]: ua, [B]: ub, [C]: uc };

// one call on both; returns [sql answer or error code, stand-in answer or error code]
const lit = (v) => (v == null ? 'null' : typeof v === 'number' ? String(v) : `'${String(typeof v === 'object' ? JSON.stringify(v) : v).replace(/'/g, "''")}'`);
const SIG = { trade_confirm: [['p_char', 'uuid'], ['p_trade', 'uuid'], ['p_with', 'uuid'], ['p_mine', 'jsonb'], ['p_theirs', 'jsonb'], ['p_rev', 'int']], trade_withdraw: [['p_char', 'uuid'], ['p_trade', 'uuid']], trade_cancel: [['p_char', 'uuid'], ['p_trade', 'uuid']], trade_state: [['p_char', 'uuid'], ['p_trade', 'uuid']], save_character_world: [['p_id', 'uuid'], ['p_world', 'jsonb'], ['p_rev', 'int']] };
function both(acc, fn, args) {
  const sql = `select public.${fn}(${SIG[fn].map(([k, ty]) => `${lit(args[k])}::${ty}`).join(', ')})::text`;
  let a; try { const r = pg.one(sql, acc); a = r == null ? null : JSON.parse(r); } catch (e) { const m = String(e.stderr || e.message).match(/ERROR:\s+([A-Z_]+)/); a = { error: m ? m[1] : String(e.stderr || e.message).slice(0, 160) }; }
  let b; try { b = S.rpc(acc, fn, args); } catch (e) { b = { error: e.code || e.message }; }
  return [a, b];
}
// (a world save on the server, save_character_world's private.job_kit_clean, writes an empty hero.jobKit {} where the save had
// none; the stand-in leaves it out. Not a trade difference: an empty jobKit is read as no jobKit, so it is left out here)
const rowOf = (id) => { const r = JSON.parse(pg.one(`select json_build_object('hero', world -> 'hero', 'drachma', drachma, 'rev', rev)::text from public.characters where id = '${id}'`)); const k = r.hero?.jobKit; if (k && typeof k === 'object' && !Object.keys(k).length) delete r.hero.jobKit; return r; };
const devRow = (id) => { const c = S.chars.get(id); return { hero: c.world?.hero ?? null, drachma: c.drachma, rev: c.rev }; };
function step(name, acc, fn, args, want) {
  const [a, b] = both(acc, fn, args);
  ok(`${name}: the SQL and the stand-in agree`, eq(a, b), eq(a, b) ? '' : { sql: a, dev: b });
  if (want) ok(`${name}: ${typeof want === 'string' ? want : 'as expected'}`, typeof want === 'string' ? (a.error || a.state) === want : want(a), a);
  return a;
}
const rows = (name) => { for (const id of [A, B]) ok(`${name}: ${id === A ? 'A' : 'B'}'s row the same on both`, eq(rowOf(id), devRow(id)), eq(rowOf(id), devRow(id)) ? '' : { sql: rowOf(id), dev: devRow(id) }); };
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const conf = (me, id, w, mine, theirs, rev) => ({ p_char: me, p_trade: id, p_with: w, p_mine: mine, p_theirs: theirs, p_rev: rev });

// ---- refusals
step('an item that is never traded (drachma)', ua, 'trade_confirm', conf(A, uuid(1), B, { d: 0, i: [['i', 'drachma', 5]] }, {}, 3), 'TRADE_INVALID');
step('the Water of Lethe', ua, 'trade_confirm', conf(A, uuid(1), B, { i: [['i', 'lethe_water', 1]] }, {}, 3), 'TRADE_INVALID');
step('the old battle dress (20261106120000_server_checks.sql: TRADE_UNTRADEABLE; dress181: the creation outfits trade)', ua, 'trade_confirm', conf(A, uuid(1), B, { i: [['g', 'battle_dress', 1]] }, {}, 3), 'TRADE_UNTRADEABLE');
// Roy 29.10: quest items and keys refused by the SERVER too (she holds them in her saved world: the rule refuses, not a lack)
step('a quest item she holds', ua, 'trade_confirm', conf(A, uuid(1), B, { i: [['i', 'moly_herb', 1]] }, {}, 3), 'TRADE_UNTRADEABLE');
step('a key she holds', ua, 'trade_confirm', conf(A, uuid(1), B, { i: [['i', 'bronze_key', 1]] }, {}, 3), 'TRADE_UNTRADEABLE');
step('a key named as a weapon', ua, 'trade_confirm', conf(A, uuid(1), B, { i: [['w', 'key_wind', 1]] }, {}, 3), 'TRADE_UNTRADEABLE');
step('the other creation outfit, in the offer I am to get', ua, 'trade_confirm', conf(A, uuid(1), B, { d: 5 }, { i: [['g', 'battle_dress', 1]] }, 3), 'TRADE_UNTRADEABLE');
step('a quest item among good things', ua, 'trade_confirm', conf(A, uuid(1), B, { d: 5, i: [['i', 'potion_hp', 1], ['i', 'gorgon_blood', 1]] }, {}, 3), 'TRADE_UNTRADEABLE');
ok('the starter weapons and the treasure map pass the offer check', ['village_blade', 'village_spear', 'arc_shepherd_bow', 'rog_harbor_shiv', 'mag_olive_wand'].every((w) => pg.err(`select private.trade_norm('{"i":[["w","${w}",1],["i","treasure_map",1]]}'::jsonb)`) === 'NO_ERROR'));
step('a negative purse', ua, 'trade_confirm', conf(A, uuid(1), B, { d: -5 }, {}, 3), 'TRADE_INVALID');
step('13 entries', ua, 'trade_confirm', conf(A, uuid(1), B, { i: Array.from({ length: 13 }, (_, k) => ['i', 'x' + k, 1]) }, {}, 3), 'TRADE_TOO_MANY');
step('with myself', ua, 'trade_confirm', conf(A, uuid(1), A, {}, {}, 3), 'TRADE_SELF');
step('another account\'s character', ub, 'trade_confirm', conf(A, uuid(1), B, {}, {}, 3), 'NOT_FOUND');
step('signed out', null, 'trade_confirm', conf(A, uuid(1), B, {}, {}, 3), 'NOT_SIGNED_IN');
step('an old rev', ua, 'trade_confirm', conf(A, uuid(1), B, {}, {}, 2), 'STALE_REV');
step('(the refused calls left no trade behind)', ua, 'trade_state', { p_char: A, p_trade: uuid(1) }, 'none');

// ---- a full trade: A gives 200 drachmas, both spare copies' worth of the sword (spare first, then the first copy: 2 of 2) and 2
// potions; B gives its one Nectar. Offers sent unsorted and split: the server sorts and sums them
const T1 = uuid(11);
const mineA = { d: 200, i: [['i', 'potion_hp', 1], ['w', 'set_hoplite_sword@40', 2], ['i', 'potion_hp', 1]] }, mineB = { d: 0, i: [['i', 'potion_mp', 1]] };
step('T1: A confirms first', ua, 'trade_confirm', conf(A, T1, B, mineA, mineB, 3), (v) => v.state === 'open' && v.waiting === true);
step('T1: B confirms other offers (A\'s seen as 1 potion): no commit', ub, 'trade_confirm', conf(B, T1, A, mineB, { d: 200, i: [['i', 'potion_hp', 1], ['w', 'set_hoplite_sword@40', 2]] }, 3), (v) => v.state === 'open');
rows('T1 before');
step('T1: B confirms the same two offers: done', ub, 'trade_confirm', conf(B, T1, A, mineB, mineA, 3), (v) => v.state === 'done' && v.rev === 4 && v.drachma === 250);
rows('T1 after');
{ const a = rowOf(A), b = rowOf(B);
  ok('T1: A gave the sword (both copies: it left her list), 2 potions and 200 drachmas', !a.hero.weapons.includes('set_hoplite_sword@40') && !('set_hoplite_sword@40' in a.hero.spare) && a.hero.items.potion_hp === 3 && a.drachma === 800 && a.hero.items.potion_mp === 1, a);
  ok('T1: B got the sword (new, 2 copies: one + one spare), 2 potions, 200 drachmas', b.hero.weapons.includes('set_hoplite_sword@40') && b.hero.spare['set_hoplite_sword@40'] === 1 && b.hero.newWeapons.includes('set_hoplite_sword@40') && b.hero.items.potion_hp === 2 && !('potion_mp' in b.hero.items) && b.drachma === 250, b);
  ok('T1: the rest of A\'s world untouched (pos)', JSON.stringify(JSON.parse(pg.one(`select (world -> 'pos')::text from public.characters where id = '${A}'`))) === '[1,2]'); }
step('T1: A confirms again (a lost answer): the same, nothing moves twice', ua, 'trade_confirm', conf(A, T1, B, mineA, mineB, 3), (v) => v.state === 'done' && v.drachma === 800 && v.rev === 4);
step('T1: B asks the state', ub, 'trade_state', { p_char: B, p_trade: T1 }, (v) => v.state === 'done' && eq(v.got, { d: 200, i: [['i', 'potion_hp', 2], ['w', 'set_hoplite_sword@40', 2]] }));
rows('T1 asked again');
step('T1: a third character cannot use its id', uc, 'trade_confirm', conf(C, T1, A, {}, {}, 3), 'TRADE_MISMATCH');

// ---- worn: A's sword in hand cannot go; her helmet's spare can, the worn helmet itself not
const T2 = uuid(12);
step('T2: B confirms first (A gives the blade in her hand)', ub, 'trade_confirm', conf(B, T2, A, {}, { i: [['w', 'village_blade', 1]] }, 4), 'open');
step('T2: A confirms: called off, the blade is worn', ua, 'trade_confirm', conf(A, T2, B, { i: [['w', 'village_blade', 1]] }, {}, 4), (v) => v.state === 'cancelled' && v.reason === 'ITEMS_MISSING');
rows('T2');
const T3 = uuid(13);
step('T3: B confirms (A gives 2 helmets: only the spare is free)', ub, 'trade_confirm', conf(B, T3, A, {}, { i: [['g', 'set_hoplite_helm@40', 2]] }, 4), 'open');
step('T3: A confirms: called off', ua, 'trade_confirm', conf(A, T3, B, { i: [['g', 'set_hoplite_helm@40', 2]] }, {}, 4), (v) => v.state === 'cancelled' && v.reason === 'ITEMS_MISSING');
const T4 = uuid(14);
step('T4: B confirms (A gives the spare helmet and the boots, B 30 drachmas)', ub, 'trade_confirm', conf(B, T4, A, { d: 30 }, { i: [['g', 'set_hoplite_helm@40', 1], ['g', 'set_hoplite_boots@40', 1]] }, 4), 'open');
step('T4: A confirms: done', ua, 'trade_confirm', conf(A, T4, B, { i: [['g', 'set_hoplite_helm@40', 1], ['g', 'set_hoplite_boots@40', 1]] }, { d: 30 }, 4), 'done');
rows('T4');
{ const a = rowOf(A); ok('T4: A keeps the worn helmet (its spare went), the boots left her lists (and the new mark)', a.hero.gearOwned.includes('set_hoplite_helm@40') && !('set_hoplite_helm@40' in a.hero.spare) && !a.hero.gearOwned.includes('set_hoplite_boots@40') && !a.hero.newGear.includes('set_hoplite_boots@40') && a.drachma === 830, a); }

// ---- a save between the two confirms: called off, nothing moves
const T5 = uuid(15);
step('T5: A confirms', ua, 'trade_confirm', conf(A, T5, B, { i: [['i', 'wolf_pelt', 1]] }, {}, 5), 'open');
step('T5: A saves (her window closing)', ua, 'save_character_world', { p_id: A, p_world: { hero: { ...rowOf(A).hero }, pos: [1, 2] }, p_rev: 5 }, (v) => v === 6);
step('T5: B confirms: called off (STALE)', ub, 'trade_confirm', conf(B, T5, A, {}, { i: [['i', 'wolf_pelt', 1]] }, 5), (v) => v.state === 'cancelled' && v.reason === 'STALE');
rows('T5');
// ---- a short purse
const T6 = uuid(16);
step('T6: B confirms 9999 drachmas', ub, 'trade_confirm', conf(B, T6, A, { d: 9999 }, {}, 5), 'open');
step('T6: A confirms: called off (NO_DRACHMA)', ua, 'trade_confirm', conf(A, T6, B, {}, { d: 9999 }, 6), (v) => v.state === 'cancelled' && v.reason === 'NO_DRACHMA');
rows('T6');
// ---- withdraw, cancel
const T7 = uuid(17);
step('T7: A confirms', ua, 'trade_confirm', conf(A, T7, B, { i: [['i', 'wolf_pelt', 1]] }, {}, 6), 'open');
step('T7: A withdraws (an offer changed)', ua, 'trade_withdraw', { p_char: A, p_trade: T7 }, (v) => v.state === 'open' && v.waiting === false);
step('T7: B confirms: no commit (A\'s confirm is gone)', ub, 'trade_confirm', conf(B, T7, A, {}, { i: [['i', 'wolf_pelt', 1]] }, 5), (v) => v.state === 'open');
step('T7: A cancels', ua, 'trade_cancel', { p_char: A, p_trade: T7 }, 'cancelled');
step('T7: A confirms after the cancel: still called off', ua, 'trade_confirm', conf(A, T7, B, { i: [['i', 'wolf_pelt', 1]] }, {}, 6), 'cancelled');
step('T7: C cannot read it', uc, 'trade_state', { p_char: C, p_trade: T7 }, 'none');
rows('T7');

// ---- what stays tradeable (Roy 29.10): the treasure map; a trade of drachmas only
const T8 = uuid(18);
step('T8: B confirms (A gives the treasure map, B 10 drachmas)', ub, 'trade_confirm', conf(B, T8, A, { d: 10 }, { i: [['i', 'treasure_map', 1]] }, 5), 'open');
step('T8: A confirms: done', ua, 'trade_confirm', conf(A, T8, B, { i: [['i', 'treasure_map', 1]] }, { d: 10 }, 6), 'done');
rows('T8');
{ const a = rowOf(A), b = rowOf(B); ok('T8: the map went to B, the quest item and the key stayed with A', b.hero.items.treasure_map === 1 && !('treasure_map' in a.hero.items) && a.hero.items.moly_herb === 1 && a.hero.items.bronze_key === 1, { a: a.hero.items, b: b.hero.items }); }
const T9 = uuid(19);
step('T9: A confirms drachmas only (25 to B)', ua, 'trade_confirm', conf(A, T9, B, { d: 25 }, {}, 7), 'open');
step('T9: B confirms: done', ub, 'trade_confirm', conf(B, T9, A, {}, { d: 25 }, 6), (v) => v.state === 'done' && v.drachma === rowOf(B).drachma);
rows('T9');

console.log(`TRADE SQL: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
