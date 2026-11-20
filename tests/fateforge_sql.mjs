// THE FATEFORGE on a plain local Postgres (tests/sql/pg.mjs: every migration, 20261228100000_fateforge.sql among them):
// public.ff_attempt / public.ff_craft, the world guard, the anticheat's lists (Roy 19.11; spec refs/fateforge_v3).
//   * the rules: chances, fees and the thread of every target and type are js/fateforge_rules.js's (FF_CHANCE, FEE, threadFor)
//   * OFF by default (FF_DISABLED); on: an attempt takes one thread, the fee, one slot, rev +1, and turns ONE copy of the piece
//     into a signed id (the worn one stays worn); a failure keeps every success; the same attempt id again pays nothing and
//     answers the same (repeat), with another payload FF_ATTEMPT_MISMATCH
//   * every refusal takes nothing (purse, satchel, world, rev the same): STALE_REV, FF_NOT_OWNED, FF_NOT_UPGRADABLE (arrows,
//     unknown, a forged upgrade), FF_TYPE_NOT_ALLOWED (DEF on a sword, SPEED on a helmet), FF_BAD_TYPE, FF_NO_DEF, FF_NO_STAT,
//     FF_NO_THREAD, FF_NO_FEE, FF_MAX_LEVEL, FF_NO_SLOTS, FF_BUSY (more than 3 at once), NOT_FOUND (another's), NOT_SIGNED_IN
//   * STATS: a job piece gets its job's letter; +12 and 13 slots end it
//   * ff_craft: 5 Frayed -> 1 Unspun, 4 Unspun -> a typed Woven; refusals take nothing
//   * the guard: a saved unsigned upgrade becomes its plain id and is flagged ff_forged; a signed one passes a save
//   * ac_items lists the 18 threads; ac_item_level and the dual-wield rule read an upgraded id as its plain one
//   * the file runs twice; setup.sql carries it; anon cannot call the functions
//   PG_USER=pgff PG_PORT=9873 node tests/fateforge_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';
import * as R from '../js/fateforge_rules.js';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 300) : ''}`); };
const end = () => { console.log(`FATEFORGE SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

const pg = await startPg({ db: 'fateforge' });
const MIGF = '20261228100000_fateforge.sql';
const MIGP = new URL('../server/supabase/migrations/' + MIGF, import.meta.url);
ok('every migration applies, the Fateforge\'s among them', pg.files.includes(MIGF));
const mig = readFileSync(MIGP, 'utf8').trim();
ok('setup.sql carries it (make-setup)', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(mig.split('\n').slice(-12).join('\n')));
const lit = (o) => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;

// the rules agree with the game's
const ch = pg.q('select t || \':\' || private.ff_chance(t) || \':\' || private.ff_fee(t) from generate_series(1, 12) t').map((s) => s.split(':'));
ok('chances and fees: SQL = js/fateforge_rules.js at every target 1-12', ch.length === 12 && ch.every(([t, c, f]) => +c === R.FF_CHANCE[+t] && +f === R.feeAt(+t)), ch);
const thr = [];
for (let t = 1; t <= 12; t++) for (const ty of R.FF_TYPES) thr.push([t, ty, R.threadFor(t, ty)]);
const sqlThr = pg.q(`select t || ':' || ty || ':' || private.ff_thread(t, ty) from generate_series(1, 12) t, unnest(array['power','def','stats','speed']) ty`).map((s) => s.split(':'));
ok('the thread of every target and type: SQL = threadFor', thr.every(([t, ty, id]) => sqlThr.some(([a, b, c]) => +a === t && b === ty && c === id)) && sqlThr.length === 48);

// players
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u);
const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select rev, drachma, world from public.characters where id = '${id}') x`));
const hero = (id) => row(id).world.hero;
const save = (id, uid, w) => pg.err(`select public.save_character_world('${id}', ${lit(w)}, ${row(id).rev})`, uid);
const setHero = (id, h) => pg.q(`update public.characters set world = jsonb_set(coalesce(world, '{}'::jsonb), '{hero}', ${lit(h)}) where id = '${id}'`);
const setDr = (id, d) => pg.q(`update public.characters set drachma = ${d} where id = '${id}'`);
const unbusy = () => pg.q('delete from private.rate_buckets where key like \'ff%\'');
let n = 0; const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const att = (uid, c, item, type, a = uuid(), rev = row(c).rev) => pg.err(`select public.ff_attempt('${c}', '${item}', '${type}', '${a}', ${rev})`, uid);
const attV = (uid, c, item, type, a = uuid(), rev = row(c).rev) => { unbusy(); return JSON.parse(pg.one(`select public.ff_attempt('${c}', '${item}', '${type}', '${a}', ${rev})::text`, uid)); };
const craft = (uid, c, rec, type, rev = row(c).rev) => pg.err(`select public.ff_craft('${c}', '${rec}', ${type ? `'${type}'` : 'null'}, ${rev})`, uid);
const craftV = (uid, c, rec, type, rev = row(c).rev) => { unbusy(); return JSON.parse(pg.one(`select public.ff_craft('${c}', '${rec}', ${type ? `'${type}'` : 'null'}, ${rev})::text`, uid)); };
const flags = (c, kind) => pg.q(`select detail::text from private.anticheat_flags where character_id = '${c}' and kind = '${kind}'`);
const snap = (c) => JSON.stringify(row(c));
const sigOk = (id) => pg.one(`select private.ff_sig_ok('${id}')`) === 't';

const SW = 'set_argive_sword1@37', BT = 'set_argive_boots@37', HM = 'set_hunt_helmet';
const job = pg.q(`select base from private.ff_bases where job = 'rogue' and family = 'other' order by base limit 1`)[0];
const ARR = pg.q(`select base from private.w200_items where cat = 'arrows' limit 1`)[0];
const u1 = mkU('ff_a'), c1 = mkC(u1, 'Daedalus'), u2 = mkU('ff_b'), c2 = mkC(u2, 'Icarus');
const H0 = { weapon: SW, weapons: [SW], spare: { [SW]: 2 }, gearOwned: [BT, HM, job, ARR], gear: { feet: BT, head: HM }, items: { ff_thr_001: 3, ff_thr_002: 1, ff_thr_004: 1 } };
save(c1, u1, { hero: H0 }); setDr(c1, 100000);

// on by default (Roy 20.11); switched off it refuses and takes nothing
ok('ON by default', pg.one(`select private.ff_on()::text`) === 'true');
pg.q(`update private.online_config set value = jsonb_set(value, '{enabled}', 'false') where key = 'fateforge'`);
ok('switched OFF: FF_DISABLED, nothing taken', att(u1, c1, SW, 'power') === 'FF_DISABLED' && hero(c1).items.ff_thr_001 === 3);
pg.q(`update private.online_config set value = jsonb_set(value, '{enabled}', 'true') where key = 'fateforge'`);

// refusals: nothing changes
const s0 = snap(c1);
const refuse = [
  ['signed out', att(null, c1, SW, 'power'), 'NOT_SIGNED_IN'],
  ['another account\'s character', att(u2, c1, SW, 'power'), 'NOT_FOUND'],
  ['a stale rev', att(u1, c1, SW, 'power', uuid(), row(c1).rev - 1), 'STALE_REV'],
  ['a piece she does not have', att(u1, c1, 'set_argive_axe1@37', 'power'), 'FF_NOT_OWNED'],
  ['arrows', att(u1, c1, ARR, 'power'), 'FF_NOT_UPGRADABLE'],
  ['a type that is no type', att(u1, c1, SW, 'luck'), 'FF_BAD_TYPE'],
  ['DEF on a sword', att(u1, c1, SW, 'def'), 'FF_TYPE_NOT_ALLOWED'],
  ['SPEED on a helmet', att(u1, c1, HM, 'speed'), 'FF_TYPE_NOT_ALLOWED'],
  ['POWER on boots', att(u1, c1, BT, 'power'), 'FF_TYPE_NOT_ALLOWED'],
  ['STATS on a job-less helmet', att(u1, c1, HM, 'stats'), 'FF_NO_STAT'],
];
for (const [what, got, want] of refuse) ok(`refused, nothing taken: ${what} -> ${want}`, got === want, got);
ok('the refusals left purse, satchel, world and rev as they were', snap(c1) === s0);
setHero(c1, { ...H0, items: {} });
ok('no thread: FF_NO_THREAD, nothing taken', att(u1, c1, SW, 'power') === 'FF_NO_THREAD' && +row(c1).drachma === 100000);
setHero(c1, H0); setDr(c1, 10);
ok('no fee: FF_NO_FEE, the thread kept', att(u1, c1, SW, 'power') === 'FF_NO_FEE' && hero(c1).items.ff_thr_001 === 3);
setDr(c1, 100000);

// a success (+1 is 100%): one copy of three becomes the signed +1, held in her hand
unbusy();
const a1 = uuid(), r0 = row(c1), v1 = attV(u1, c1, SW, 'power', a1), r1 = row(c1);
ok('+1 POWER: success, thread -1, fee off, rev +1', v1.success === true && v1.target === 1 && v1.need === 'ff_thr_001' && r1.world.hero.items.ff_thr_001 === 2
  && +r1.drachma === 100000 - R.feeAt(1) && r1.rev === r0.rev + 1 && v1.rev === r1.rev, v1);
ok('the new id: the plain id + :ff0P + this server\'s signature', new RegExp(`^${SW.replace(/[.^$@]/g, '\\$&')}:ff0P\\.[0-9a-f]{8}$`).test(v1.to) && sigOk(v1.to), v1.to);
ok('one copy of three changed: two plain left, the upgraded one in her hand', r1.world.hero.weapons.includes(SW) && r1.world.hero.spare[SW] === 1 && r1.world.hero.weapons.includes(v1.to) && r1.world.hero.weapon === v1.to && v1.slot === 'weapon', r1.world.hero);
const again = attV(u1, c1, SW, 'power', a1, r0.rev);
ok('the same attempt again (a lost answer): the first answer, nothing paid twice', again.repeat === true && again.to === v1.to && row(c1).rev === r1.rev && hero(c1).items.ff_thr_001 === 2);
ok('the same attempt id with another payload: FF_ATTEMPT_MISMATCH', att(u1, c1, SW, 'def', a1) === 'FF_ATTEMPT_MISMATCH');
// a forged upgrade (no signature, or a wrong one) is no piece to work on
const forged = `${SW}:ff0PPPP`;
setHero(c1, { ...hero(c1), weapons: [...hero(c1).weapons] }); // (as is)
ok('a wrong signature: FF_NOT_OWNED (she has no such piece) or FF_NOT_UPGRADABLE', ['FF_NOT_OWNED', 'FF_NOT_UPGRADABLE'].includes(att(u1, c1, v1.to.slice(0, -1) + (v1.to.endsWith('0') ? '1' : '0'), 'power')));

// the boots worn: DEF stays worn; the thread of +2 is Frayed, +3 Unspun
unbusy();
const vb = attV(u1, c1, BT, 'def');
ok('boots +1 DEF: worn as before, signed', vb.success && hero(c1).gear.feet === vb.to && hero(c1).gearOwned.includes(vb.to) && !hero(c1).gearOwned.includes(BT) && vb.slot === 'feet');
const vb2 = attV(u1, c1, vb.to, 'speed'), vb3 = attV(u1, c1, vb2.to, 'speed');
ok('+2 SPEED takes Frayed, +3 SPEED takes Unspun (neutral: the type chosen here)', vb2.need === 'ff_thr_001' && vb3.need === 'ff_thr_002' && /:ff0DVV\./.test(vb3.to), [vb2.need, vb3.need, vb3.to]);

// STATS on a rogue's piece: LUK's letter
setHero(c1, { ...hero(c1), items: { ...hero(c1).items, ff_thr_001: 5 } });
const vj = attV(u1, c1, job, 'stats');
ok(`STATS on a rogue piece (${job}) writes LUK's letter L`, vj.success && /:ff0L\./.test(vj.to), vj.to);

// a failure (forced: the chance read as 0 for this call) keeps every success and burns a slot
setHero(c1, { ...hero(c1), items: { ...hero(c1).items, ff_thr_004: 3, ff_thr_002: 2 } });
const at3 = vb3.to;
pg.q(`create or replace function private.ff_chance(p_t int) returns numeric language sql immutable set search_path = '' as $$ select 0::numeric $$`);
const r3 = row(c1), vf = attV(u1, c1, at3, 'def');
ok('a failure: thread, fee and a slot gone; level and bonuses kept; still worn', vf.success === false && /:ff1DVV\./.test(vf.to) && hero(c1).gear.feet === vf.to
  && hero(c1).items.ff_thr_002 === r3.world.hero.items.ff_thr_002 - 1 && +row(c1).drachma === +r3.drachma - R.feeAt(4), vf);
pg.migrate(MIGF); // (puts the chances back; and the file runs twice)
ok('the migration runs a second time; the chances are the spec\'s again', pg.one('select private.ff_chance(4)') === '0.95');

// +12 and the slots: an item at +12 (made by the server's own signer) and one with 13 used
const p12 = pg.one(`select private.ff_signed('${SW}', 1, 'PPPPPPPPPPPP')`), s13 = pg.one(`select private.ff_signed('${SW}', 9, 'PPPP')`);
setHero(c1, { ...hero(c1), weapons: [...hero(c1).weapons, p12, s13], items: { ...hero(c1).items, ff_thr_018: 50, ff_thr_011: 50 } });
unbusy();
ok('+12: FF_MAX_LEVEL even with 50 Divine threads', att(u1, c1, p12, 'power') === 'FF_MAX_LEVEL');
ok('13 slots used at +4: FF_NO_SLOTS', att(u1, c1, s13, 'power') === 'FF_NO_SLOTS');
// the wrong thread for a typed tier: at +5 POWER needs the Woven POWER thread (ff_thr_003); she has DEF's only
const p4 = pg.one(`select private.ff_signed('${SW}', 0, 'PPPP')`);
setHero(c1, { ...hero(c1), weapons: [...hero(c1).weapons, p4], items: { ff_thr_004: 9 } });
ok('+5 POWER with only Woven DEF threads: FF_NO_THREAD', att(u1, c1, p4, 'power') === 'FF_NO_THREAD');

// the rate: 3 at once, then one a second
setHero(c1, { ...hero(c1), spare: { ...hero(c1).spare, [HM]: 5 }, items: { ff_thr_001: 20 } }); unbusy(); // (spare helmets: each call aims at a plain one)
pg.q(`create or replace function public.__ff_burst(p_c uuid, p_item text, p_n int) returns text language plpgsql as $f$
declare out text[] := '{}'; r int; begin
  for i in 1 .. p_n loop
    select rev into r from public.characters where id = p_c;
    begin perform public.ff_attempt(p_c, p_item, 'def', gen_random_uuid(), r); out := out || 'NO_ERROR'::text; exception when others then out := out || sqlerrm; end;
  end loop; return array_to_string(out, ','); end $f$`); // (one transaction: now() stands still, so the bucket cannot refill between calls)
  const codes = pg.one(`select public.__ff_burst('${c1}', '${HM}', 5)`, u1).split(',');
ok('more than 3 attempts at once: FF_BUSY (and a busy one takes nothing)', codes.slice(0, 3).every((x) => x === 'NO_ERROR') && codes.slice(3).every((x) => x === 'FF_BUSY') && hero(c1).items.ff_thr_001 === 17, codes);

// a world save: a signed upgrade passes, an unsigned one turns back to its plain id and is flagged
const before = flags(c1, 'ff_forged').length, w = row(c1).world;
ok('a save with the server\'s own upgrades: kept, no flag', save(c1, u1, w) === 'NO_ERROR' && hero(c1).weapon === v1.to && flags(c1, 'ff_forged').length === before);
const w2 = JSON.parse(JSON.stringify(row(c1).world)); w2.hero.weapons.push(forged); w2.hero.gearOwned.push(`${HM}:ff0DDDDDDDDDDDD.deadbeef`);
save(c1, u1, w2); const h2 = hero(c1);
ok('a save with a forged upgrade: it becomes its plain id; flagged ff_forged (high)', !JSON.stringify(h2).includes(forged + '"') && !JSON.stringify(h2).includes('deadbeef') && h2.weapons.includes(SW)
  && flags(c1, 'ff_forged').length === before + 1 && pg.one(`select severity from private.anticheat_flags where character_id = '${c1}' and kind = 'ff_forged' order by id desc limit 1`) === 'high');

// the thread recipes
setHero(c1, { ...hero(c1), items: { ff_thr_001: 6, ff_thr_002: 4 } }); setDr(c1, 1000);
const k1 = craftV(u1, c1, 'FF-CRAFT-01', null);
ok('FF-CRAFT-01: 5 Frayed + 100 -> 1 Unspun', k1.out === 'ff_thr_002' && hero(c1).items.ff_thr_001 === 1 && hero(c1).items.ff_thr_002 === 5 && +row(c1).drachma === 900);
const k2 = craftV(u1, c1, 'FF-CRAFT-02', 'speed');
ok('FF-CRAFT-02: 4 Unspun + 400 -> 1 Woven of the chosen type (SPEED: ff_thr_005)', k2.out === 'ff_thr_005' && hero(c1).items.ff_thr_002 === 1 && hero(c1).items.ff_thr_005 === 1 && +row(c1).drachma === 500);
const sk = snap(c1); unbusy();
ok('recipe refusals take nothing (no threads, no type, no recipe, stale rev)', craft(u1, c1, 'FF-CRAFT-01', null) === 'FF_NO_THREAD' && craft(u1, c1, 'FF-CRAFT-02', 'luck') === 'FF_BAD_TYPE'
  && craft(u1, c1, 'FF-CRAFT-09', null) === 'FF_BAD_RECIPE' && craft(u1, c1, 'FF-CRAFT-01', null, row(c1).rev - 1) === 'STALE_REV' && snap(c1) === sk);

// the anticheat's lists and readers
ok('ac_items lists the 18 threads (kind fate)', +pg.one(`select count(*) from private.ac_items where kind = 'fate' and id like 'ff_thr_%'`) === 18);
ok('ac_item_level reads an upgraded id as its plain one; plain ids as before', pg.one(`select private.ac_item_level('${v1.to}')`) === '37' && pg.one(`select private.ac_item_level('${SW}^e')`) === '37' && pg.one(`select private.ac_item_level('f~gladius~80~0~7')`) === '80');
const DG = pg.q(`select base from private.c93_bases where cat = 'dagger' and not retired order by lvl limit 1`)[0];
const DGu = pg.one(`select private.ff_signed('${DG}', 0, 'P')`);
ok('the dual-wield rule reads an upgraded dagger as a dagger', pg.one(`select (private.c93_parse('${DGu}')).cat`) === 'dagger' && pg.one(`select (private.c93_parse('${DG}')).cat`) === 'dagger', [DG, DGu]);

// grants
const g = pg.q(`select p.proname || ':' || has_function_privilege('anon', p.oid, 'execute') || ':' || has_function_privilege('authenticated', p.oid, 'execute')
  from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname in ('ff_attempt', 'ff_craft') order by 1`);
ok('anon cannot call ff_attempt / ff_craft; a signed-in player can', JSON.stringify(g) === '["ff_attempt:false:true","ff_craft:false:true"]', g);
const pv = pg.q(`select p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'private' and p.proname like 'ff\\_%' and has_function_privilege('authenticated', p.oid, 'execute')`);
ok('no private ff_ function is callable by a player', pv.length === 0, pv);
end();
