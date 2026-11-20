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
//   SOURCES (Roy 20.11, 20261229100000_fateforge_sources.sql): the config is the game's (SOURCES, ENDGAME_LV, CATALYSTS, the boss
//   caves' levels and respawn, the dungeons' tops); ff_src_roll = rollSource draw for draw on 100,000 low-discrepancy draws, and
//   100,000 server-random rolls per class land on the spec's rates (category pools not x4; types a quarter each); ff_src_cats =
//   rollCatalysts draw for draw, its server rolls on CATALYSTS' chances (Roy 20.11: chance drops, no longer sure); ff_kills pays
//   a kill name once (any character), refuses an invented / old / one-page name, grey and far-over monsters, the starting
//   island gives Frayed only, the rate buckets; ff_boss_claim (one per keeper's life, the cave's respawn as cooldown, the level,
//   the catalysts at an endgame cave), ff_dungeon_claim (only with her dungeon reward row; Starfall endgame), Tartarus off;
//   pending / ack (the anticheat's grants once); ff_craft 01-05 (same type, catalysts, idempotent per craft id); the catalysts
//   on ac_items; anon cannot call any of it; a re-run writes the file's rates and catalysts again and keeps the on/off switches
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
ok('anon cannot call ff_attempt / ff_craft; a signed-in player can', JSON.stringify([...new Set(g)]) === '["ff_attempt:false:true","ff_craft:false:true"]', g); // (ff_craft: the 4- and the 5-argument one, 20261229100000)
const pv = pg.q(`select p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'private' and p.proname like 'ff\\_%' and has_function_privilege('authenticated', p.oid, 'execute')`);
ok('no private ff_ function is callable by a player', pv.length === 0, pv);

// =====================================================================================================================
// SOURCES (Roy 20.11): 20261229100000_fateforge_sources.sql
// =====================================================================================================================
{
  const MIGS = '20261229100000_fateforge_sources.sql';
  ok('the sources migration applies (after the Fateforge\'s)', pg.files.includes(MIGS) && pg.files.indexOf(MIGS) > pg.files.indexOf(MIGF));
  const cfg = JSON.parse(pg.one(`select value::text from private.online_config where key = 'ff_sources'`));
  const sortKeys = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.keys(o).sort().map((x) => [x, sortKeys(o[x])])) : o);
  ok('config: the rates are js/fateforge_rules.js SOURCES', JSON.stringify(sortKeys(cfg.rates)) === JSON.stringify(sortKeys(R.SOURCES)), cfg.rates);
  ok('config: Tartarus\'s extra Divine and the Golden Goose are DISABLED; the Goose has no Divine', cfg.tartarus.enabled === false && cfg.goose.enabled === false && cfg.goose.divine === 0 && R.SOURCES_OFF.includes('tartarus'));
  ok('config: endgame level and catalysts = ENDGAME_LV, CATALYSTS', cfg.endgame_level === R.ENDGAME_LV && JSON.stringify(cfg.catalysts) === JSON.stringify(R.CATALYSTS));
  const bsrc = readFileSync(new URL('../js/online/bosscaves.js', import.meta.url), 'utf8');
  const kOf = (lv) => Math.max(0, Math.min(1, (lv - 30) / 270)), resp = (lv) => Math.round(15 + 45 * kOf(lv)); // (bosscaves.js kOf / respawnMin)
  const caves = [...bsrc.matchAll(/\{ id: '([a-z]+)',(?: f: true,)? lv: (\d+),/g)].map((m) => [m[1], +m[2]]);
  ok('config: every boss cave of bosscaves.js with its level and respawn minutes', caves.length === 16 && caves.every(([id, lv]) => JSON.stringify(cfg.bosscaves[id]) === JSON.stringify([lv, resp(lv)])) && Object.keys(cfg.bosscaves).length === 16, caves.length);
  ok('bosscaves.js still has the respawn rule the config copies', /respawnMin = \(lv\) => Math\.round\(15 \+ 45 \* kOf\(lv\)\)/.test(bsrc) && /kOf = \(lv\) => clamp\(\(lv - 30\) \/ 270, 0, 1\)/.test(bsrc));
  const { DUNGEONS } = await import('../js/online/dungeons/data.js');
  ok('config: every dungeon with the top of its range (Starfall reaches endgame, the other four mid-tier)', DUNGEONS.every((d) => cfg.dungeons[d.id] === d.lv.max) && Object.keys(cfg.dungeons).length === DUNGEONS.length
    && DUNGEONS.filter((d) => d.lv.max >= R.ENDGAME_LV).map((d) => d.id).join() === 'starfall');
  ok('endgame boss caves: Hydra, Bronze Bull, Enceladus, Medusa, Typhon, Ladon', caves.filter(([, lv]) => lv >= R.ENDGAME_LV).map(([id]) => id).join() === 'hydra,khalkotauros,enceladus,medusa,typhon,ladon');

  // the roll, draw for draw: 100,000 Weyl draws (the same doubles in JS and in SQL)
  const N = 100000, A = 0.6180339887498949, B2 = 0.41421356237309515, CL = ['kill', 'elite', 'mid', 'endgame', 'tartarus'];
  const fr = (x) => x - Math.floor(x);
  for (const cls of CL) for (const isle of cls === 'kill' || cls === 'elite' ? [false, true] : [false]) {
    const js = {}; for (let i = 1; i <= N; i++) { const it = R.rollSource(cls, fr(i * A), fr(i * B2), { isle }); if (it) js[it] = (js[it] || 0) + 1; }
    const sq = Object.fromEntries(pg.q(`select it || ':' || count(*) from (select private.ff_src_roll('${cls}', (i * ${A}::float8) - floor(i * ${A}::float8), (i * ${B2}::float8) - floor(i * ${B2}::float8), ${isle}) it from generate_series(1, ${N}) i) x where it is not null group by it`).map((r) => r.split(':')).map(([a, b]) => [a, +b]));
    ok(`roll ${cls}${isle ? ' (island)' : ''}: SQL = rollSource on ${N} draws`, JSON.stringify(Object.entries(js).sort()) === JSON.stringify(Object.entries(sq).sort()), [js, sq]);
  }
  // the rates: 100,000 server rolls (random()) per class, each tier within 5 sigma of the spec; typed tiers a quarter per type
  const tierOf = (id) => R.THREAD_BY[id]?.tier;
  for (const cls of CL) {
    const rows = pg.q(`select it || ':' || count(*) from (select private.ff_src_roll('${cls}', random(), random(), false) it from generate_series(1, ${N})) x where it is not null group by it`).map((r) => r.split(':'));
    const byTier = {}, byType = {}; for (const [it, n] of rows) { byTier[tierOf(it)] = (byTier[tierOf(it)] || 0) + +n; const ty = R.THREAD_BY[it].type; if (ty) (byType[tierOf(it)] ||= {})[ty] = +n; }
    const fine = Object.entries(R.SOURCES[cls]).every(([tier, p]) => Math.abs((byTier[tier] || 0) - N * p) <= 5 * Math.sqrt(N * p * (1 - p)) + 1) && Object.keys(byTier).every((t) => R.SOURCES[cls][t]);
    const quarter = Object.entries(byType).every(([tier, o]) => { const tot = Object.values(o).reduce((a, b) => a + b, 0); return tot < 100 || Object.keys(o).length === 4 && Object.values(o).every((n) => Math.abs(n - tot / 4) <= 5 * Math.sqrt(tot * .1875) + 2); });
    ok(`rates ${cls}: ${N} server rolls land on ${JSON.stringify(R.SOURCES[cls])} (a pool, not x4), types a quarter each`, fine && quarter, { byTier, byType });
  }

  // the catalysts (Roy 20.11: a chance each per endgame claim, no longer guaranteed): draw for draw, then the server's own rolls
  const jsc = {}; for (let i = 1; i <= N; i++) for (const [id] of R.rollCatalysts([fr(i * A), fr(i * B2)])) jsc[id] = (jsc[id] || 0) + 1;
  const sqc = Object.fromEntries(pg.q(`select (e ->> 0) || ':' || count(*) from generate_series(1, ${N}) i, jsonb_array_elements(private.ff_src_cats(array[(i * ${A}::float8) - floor(i * ${A}::float8), (i * ${B2}::float8) - floor(i * ${B2}::float8)])) e group by e ->> 0`).map((r) => r.split(':')).map(([a, b]) => [a, +b]));
  ok(`catalysts: SQL ff_src_cats = rollCatalysts on ${N} draws`, JSON.stringify(Object.entries(jsc).sort()) === JSON.stringify(Object.entries(sqc).sort()) && Object.keys(jsc).length === 2, [jsc, sqc]);
  const src = Object.fromEntries(pg.q(`select (e ->> 0) || ':' || count(*) || ':' || sum((e ->> 1)::int) from generate_series(1, ${N}) i, jsonb_array_elements(private.ff_src_cats(array[random() + 0 * i, random() + 0 * i])) e group by e ->> 0`).map((r) => r.split(':')).map(([a, b, c]) => [a, [+b, +c]]));
  ok(`catalysts: ${N} server rolls land on ${JSON.stringify(R.CATALYSTS)} (one each when it drops)`, R.CATALYSTS.every(([id, n, p]) => src[id] && src[id][1] === src[id][0] * n && Math.abs(src[id][0] - N * p) <= 5 * Math.sqrt(N * p * (1 - p)) + 1), src);

  // the kills
  const u3 = mkU('ff_c'), c3 = mkC(u3, 'Atalanta'), u4 = mkU('ff_d'), c4 = mkC(u4, 'Meleager');
  const lvl = (c, l) => pg.q(`update public.characters set level = ${l} where id = '${c}'`);
  const pos = (c, x, z) => pg.q(`update public.characters set world = jsonb_set(coalesce(world, '{}'::jsonb), '{pos}', '[${x}, ${z}]') where id = '${c}'`);
  const rates = (cls, o) => pg.q(`update private.online_config set value = jsonb_set(value, '{rates,${cls}}', ${lit(o)}) where key = 'ff_sources'`);
  const kcfg = (o) => pg.q(`update private.online_config set value = jsonb_set(value, '{kill}', (value -> 'kill') || ${lit(o)}) where key = 'ff_sources'`);
  const unrl = () => pg.q(`delete from private.rate_buckets where key like 'ff%'`);
  const gen = () => +pg.one('select floor(extract(epoch from now()) / 90)::bigint'), ep = () => +pg.one('select floor(extract(epoch from now()) / 900)::bigint');
  const kills = (uid, c, list) => { unrl(); return JSON.parse(pg.one(`select public.ff_kills('${c}', ${lit(list)})::text`, uid)); };
  const killsE = (uid, c, list) => pg.err(`select public.ff_kills('${c}', ${lit(list)})`, uid);
  lvl(c3, 50); lvl(c4, 50); pos(c3, 0, 0); pos(c4, 0, 0);
  rates('kill', { frayed: 1 }); rates('elite', { woven: 1 });
  let k = 0; const nm = () => `12:-7:${gen()}:${++k}`;
  const a1 = nm(), r1 = kills(u3, c3, [[a1, 50, 0]]);
  ok('a kill (a sure Frayed for the test): one drop row, Frayed', r1.drops.length === 1 && r1.drops[0].source === 'kill' && JSON.stringify(r1.drops[0].items) === '[["ff_thr_001",1]]' && r1.n.rolled === 1, r1);
  const r1b = kills(u3, c3, [[a1, 50, 0]]), r1c = kills(u4, c4, [[a1, 50, 0]]);
  ok('the same kill name again (her, or another character): paid once, never twice', r1b.drops.length === 0 && r1b.n.dup === 1 && r1c.drops.length === 0 && r1c.n.dup === 1, [r1b.n, r1c.n]);
  const r2 = kills(u3, c3, [[`n:abc1:5`, 50, 0], [`12:-7:${gen() - 10}:1`, 50, 0], ['kn:3', 50, 0], [`cv:cave_7:${ep()}:2`, 50, 0], [`wl:w3_4:${gen()}:0`, 50, 0], ['m5:6:x:1', 50, 0], [`12:-7:${gen()}:99`, 20, 0], [`12:-7:${gen()}:98`, 95, 0]]);
  ok('names: a one-page monster (n:), an old window and a malformed one are refused; a knight, a cave and a world scene pay; grey (30 under) and far-over (45 over) give nothing', r2.n.refused === 3 && r2.n.rolled === 3 && r2.n.grey === 2 && r2.drops.length === 3, r2.n);
  ok('a knight\'s name pays once per 10 minutes', kills(u3, c3, [['kn:3', 50, 0]]).n.dup === 1);
  const r3 = kills(u3, c3, [[nm(), 50, 1], [nm(), 50, 2]]);
  ok('an elite and a leader roll as elites (Woven, a typed thread)', r3.drops.length === 2 && r3.drops.every((d) => d.source === 'elite' && R.THREAD_BY[d.items[0][0]]?.tier === 'woven'), r3.drops);
  // the starting island: Frayed only
  const isle = JSON.parse(pg.one(`select value::text from private.online_config where key = 'start_isle'`));
  pos(c3, isle.centre[0] + 10, isle.centre[1]); lvl(c3, 5);
  rates('kill', { unspun: 1 });
  const ri = kills(u3, c3, [[nm(), 5, 0]]);
  rates('kill', { frayed: 1 }); const rf = kills(u3, c3, [[nm(), 5, 0]]);
  rates('elite', { unspun: 0.5, frayed: 0.5 }); const re = kills(u3, c3, Array.from({ length: 6 }, () => [nm(), 6, 1]));
  ok('the starting island: a sure Unspun gives nothing, Frayed still drops, an elite there gives Frayed only', ri.isle && ri.drops.length === 0 && ri.n.rolled === 1 && rf.drops.length === 1 && rf.drops[0].items[0][0] === 'ff_thr_001'
    && re.drops.every((d) => d.items[0][0] === 'ff_thr_001'), [ri, re.drops.length]);
  pos(c3, 0, 0); lvl(c3, 50);
  // the buckets: past the kill bucket nothing rolls; past the elite bucket an elite rolls as an ordinary kill
  kcfg({ burst: 3, per_s: 0.0001, elite_burst: 1, elite_per_s: 0.0001 }); rates('kill', { frayed: 1 }); rates('elite', { woven: 1 });
  const rb = kills(u3, c3, [[nm(), 50, 1], [nm(), 50, 1], [nm(), 50, 0], [nm(), 50, 0], [nm(), 50, 0]]);
  ok('rate: 3 kills in the bucket roll, 2 more do not; the second elite rolls as a kill', rb.n.rolled === 3 && rb.n.rate === 2 && rb.drops.filter((d) => d.source === 'elite').length === 1 && rb.drops.filter((d) => d.source === 'kill').length === 2, rb.n);
  kcfg({ burst: 120, per_s: 1, elite_burst: 6, elite_per_s: 0.008333 });
  ok('kills: refusals (signed out, another\'s character, 41 at once, not an array)', killsE(null, c3, []) === 'NOT_SIGNED_IN' && killsE(u4, c3, []) === 'NOT_FOUND'
    && killsE(u3, c3, Array.from({ length: 41 }, () => ['x', 1, 0])) === 'BAD_ARGS' && pg.err(`select public.ff_kills('${c3}', '{}'::jsonb)`, u3) === 'BAD_ARGS');
  pg.q(`update private.online_config set value = jsonb_set(value, '{enabled}', 'false') where key = 'ff_sources'`);
  ok('sources switched off: FF_DISABLED', killsE(u3, c3, [[nm(), 50, 0]]) === 'FF_DISABLED');
  pg.q(`update private.online_config set value = jsonb_set(value, '{enabled}', 'true') where key = 'ff_sources'`);

  // the boss caves
  const boss = (uid, c, cave, ref) => JSON.parse(pg.one(`select public.ff_boss_claim('${c}', '${cave}', '${ref}')::text`, uid));
  const bossE = (uid, c, cave, ref) => pg.err(`select public.ff_boss_claim('${c}', '${cave}', '${ref}')`, uid);
  const cats = (pe, ps) => pg.q(`update private.online_config set value = jsonb_set(value, '{catalysts}', ${lit([['ff_mat_emb', 1, pe], ['ff_mat_mor', 1, ps]])}) where key = 'ff_sources'`);
  rates('endgame', { divine: 1 }); rates('mid', { woven: 1 }); lvl(c3, 300); lvl(c4, 290); cats(1, 1);
  const L1 = `cv:boss_ladon:${ep()}:0`, b1 = boss(u3, c3, 'ladon', L1);
  ok('Ladon (endgame): a Divine + 1 Forge Ember + 1 Moirai Splinter (all sure for the test)', b1.source === 'bosscave' && b1.items.length === 3 && R.THREAD_BY[b1.items[0][0]]?.tier === 'divine'
    && JSON.stringify(b1.items.slice(1)) === '[["ff_mat_emb",1],["ff_mat_mor",1]]', b1);
  const b1r = boss(u3, c3, 'ladon', L1);
  ok('the same claim again: the same row (repeat), nothing new', b1r.repeat === true && b1r.id === b1.id && +pg.one(`select count(*) from private.ff_drops where character_id = '${c3}' and source = 'bosscave'`) === 1);
  ok('the next Ladon within its 60-minute respawn: FF_COOLDOWN', bossE(u3, c3, 'ladon', `cv:boss_ladon:${ep()}:1`) === 'FF_COOLDOWN');
  const b2 = boss(u4, c4, 'ladon', L1);
  ok('a party member (another character) claims the same keeper once too', b2.id !== b1.id && b2.items.length === 3);
  ok('the keeper\'s name is no ordinary kill afterwards', kills(u3, c3, [[L1, 300, 3]]).n.dup === 1);
  ok('refused: an unknown cave, a name of another cave, an old cycle, too low a level (Typhon 275 at level 254: more than 20 under)', bossE(u3, c3, 'nemo', `cv:boss_nemo:${ep()}:0`) === 'FF_BAD_SOURCE'
    && bossE(u3, c3, 'typhon', `cv:boss_ladon:${ep()}:0`) === 'FF_BAD_SOURCE' && bossE(u3, c3, 'typhon', `cv:boss_typhon:${ep() - 9}:0`) === 'FF_BAD_SOURCE'
    && (lvl(c4, 254), bossE(u4, c4, 'typhon', `cv:boss_typhon:${ep()}:0`) === 'FF_LEVEL'));
  const b3 = boss(u3, c3, 'kithairon', `cv:boss_kithairon:${ep()}:0`);
  ok('Kithairon (mid-tier): a Woven (sure for the test), no catalysts', b3.items.length === 1 && R.THREAD_BY[b3.items[0][0]]?.tier === 'woven', b3);
  pg.q(`update private.ff_drops set at = at - interval '16 minutes' where character_id = '${c3}' and site = 'kithairon'`);
  ok('after the cave\'s respawn (15 minutes at level 30) the next keeper claims again', boss(u3, c3, 'kithairon', `cv:boss_kithairon:${ep()}:1`).items.length === 1);

  // the dungeons
  const inst = (dg) => pg.one(`insert into private.dungeon_instances (dungeon, leader_id, state, boss_hp, done_at) values ('${dg}', '${c3}', 'done', 1, now()) returning id`);
  const rew = (i, c) => pg.q(`insert into private.dungeon_rewards (instance_id, character_id, reward) values ('${i}', '${c}', '{}')`);
  const dgc = (uid, c, i) => JSON.parse(pg.one(`select public.ff_dungeon_claim('${c}', '${i}')::text`, uid));
  const i1 = inst('starfall'), i2 = inst('helike');
  ok('a dungeon claim without her dungeon reward row: NOT_ELIGIBLE', pg.err(`select public.ff_dungeon_claim('${c3}', '${i1}')`, u3) === 'NOT_ELIGIBLE');
  rew(i1, c3); rew(i2, c3);
  const d1 = dgc(u3, c3, i1), d1r = dgc(u3, c3, i1), d2 = dgc(u3, c3, i2);
  ok('Starfall (endgame): thread + both catalysts; once per run (repeat); Helike (mid): a Woven, no catalysts', d1.items.length === 3 && d1.items[1][0] === 'ff_mat_emb' && d1r.repeat && d1r.id === d1.id
    && d2.items.length === 1 && R.THREAD_BY[d2.items[0][0]]?.tier === 'woven', [d1, d2]);
  // Tartarus: off
  const tt = JSON.parse(pg.one(`select public.ff_tartarus_claim('${c3}', '${uuid()}')::text`, u3));
  ok('Tartarus\'s extra Divine is disabled: nothing rolled, no row', tt.disabled === true && tt.items.length === 0 && +pg.one(`select count(*) from private.ff_drops where source = 'tartarus'`) === 0);
  pg.q(`update private.online_config set value = jsonb_set(value, '{tartarus,enabled}', 'true') where key = 'ff_sources'`);
  ok('...switched on, it still needs her Tartarus reward row (NOT_ELIGIBLE)', pg.err(`select public.ff_tartarus_claim('${c3}', '${uuid()}')`, u3) === 'NOT_ELIGIBLE');
  pg.q(`update private.online_config set value = jsonb_set(value, '{tartarus,enabled}', 'false') where key = 'ff_sources'`);

  // pending and ack: into the satchel once, the anticheat's grants once
  const pend = JSON.parse(pg.one(`select public.ff_drops_pending('${c4}')::text`, u4));
  ok('pending: her unacked drops (the Ladon claim)', pend.length === 1 && pend[0].id === b2.id);
  const grants = () => pg.q(`select item || ':' || count from private.admin_grants where character_id = '${c4}' order by item`);
  const ack1 = JSON.parse(pg.one(`select public.ff_drops_ack('${c4}', array[${b2.id}]::bigint[])::text`, u4)), g1 = grants();
  const ack2 = JSON.parse(pg.one(`select public.ff_drops_ack('${c4}', array[${b2.id}]::bigint[])::text`, u4));
  ok('ack: the items become her satchel grants (once; a second ack grants nothing); nothing pending after', ack1.acked[0] === b2.id && g1.length === 3 && g1.includes('ff_mat_emb:1') && ack2.acked.length === 0 && grants().length === 3
    && JSON.parse(pg.one(`select public.ff_drops_pending('${c4}')::text`, u4)).length === 0, g1);
  ok('another account cannot read or ack her drops', pg.err(`select public.ff_drops_pending('${c4}')`, u3) === 'NOT_FOUND' && pg.err(`select public.ff_drops_ack('${c4}', array[1]::bigint[])`, u3) === 'NOT_FOUND');
  const hb = { weapon: SW, weapons: [SW], items: { ff_thr_001: 1 } }; save(c4, u4, { hero: hb }); const before4 = flags(c4, 'item_unknown').length;
  save(c4, u4, { hero: { ...hb, items: { ...hb.items, [b2.items[0][0]]: 1, ff_mat_emb: 1, ff_mat_mor: 1 } } });
  ok('her next save with the drop in it: kept, no item_unknown flag (the catalysts are on the list)', hero(c4).items.ff_mat_mor === 1 && flags(c4, 'item_unknown').length === before4);

  // the recipes 01-05 (the 5-argument ff_craft)
  const cr = (uid, c, rec, type, id = uuid(), rev = row(c).rev) => { unbusy(); return JSON.parse(pg.one(`select public.ff_craft('${c}', '${rec}', ${type ? `'${type}'` : 'null'}, '${id}', ${rev})::text`, uid)); };
  const crE = (uid, c, rec, type, id = uuid(), rev = row(c).rev) => { unbusy(); return pg.err(`select public.ff_craft('${c}', '${rec}', ${type ? `'${type}'` : 'null'}, '${id}', ${rev})`, uid); };
  const sqlRec = (rec, ty) => pg.one(`select coalesce((select ins::text || '>' || outid || '>' || fee from private.ff_recipe('${rec}', ${ty ? `'${ty}'` : 'null'})), 'null')`);
  ok('every recipe and type: SQL inputs, result and fee = recipeIns / recipeOut / fee', R.RECIPES.every((rec) => (rec.typed ? R.FF_TYPES : [null]).every((ty) => {
    const s2 = sqlRec(rec.id, ty), want = `${JSON.stringify(R.recipeIns(rec, ty)).replace(/,/g, ', ')}>${R.recipeOut(rec, ty)}>${rec.fee}`; return s2 === want; })), sqlRec('FF-CRAFT-05', 'stats'));
  setHero(c3, { weapon: SW, weapons: [SW], items: { ff_thr_003: 3, ff_thr_004: 3, ff_mat_emb: 22, ff_mat_mor: 30, ff_thr_011: 2 } }); setDr(c3, 20000);
  const k0 = snap(c3);
  ok('03 with the other type\'s Woven only: FF_NO_THREAD (no category swap), nothing taken', crE(u3, c3, 'FF-CRAFT-03', 'speed') === 'FF_NO_THREAD' && snap(c3) === k0);
  const cid1 = uuid(), x3 = cr(u3, c3, 'FF-CRAFT-03', 'power', cid1);
  ok('FF-CRAFT-03: 3 Woven POWER + 2 Embers + 1200 -> 1 Tempered POWER (100%)', x3.out === 'ff_thr_007' && hero(c3).items.ff_thr_003 === undefined && hero(c3).items.ff_mat_emb === 20 && hero(c3).items.ff_thr_007 === 1 && +row(c3).drachma === 18800, x3);
  const rv = row(c3).rev, x3r = cr(u3, c3, 'FF-CRAFT-03', 'power', cid1, rv - 1);
  ok('the same craft id again (a lost answer): the first answer, nothing twice', x3r.repeat === true && x3r.out === 'ff_thr_007' && row(c3).rev === rv && hero(c3).items.ff_thr_007 === 1);
  ok('the same craft id with another payload: FF_CRAFT_MISMATCH', crE(u3, c3, 'FF-CRAFT-03', 'def', cid1) === 'FF_CRAFT_MISMATCH');
  setHero(c3, { ...hero(c3), items: { ...hero(c3).items, ff_thr_008: 3, ff_mat_emb: 3 } });
  const k1 = snap(c3);
  ok('04 with 3 Embers of 4: FF_NO_MAT, nothing taken', crE(u3, c3, 'FF-CRAFT-04', 'def') === 'FF_NO_MAT' && snap(c3) === k1);
  setHero(c3, { ...hero(c3), items: { ...hero(c3).items, ff_mat_emb: 20 } });
  const x4 = cr(u3, c3, 'FF-CRAFT-04', 'def');
  ok('FF-CRAFT-04: 3 Tempered DEF + 4 Embers + 3000 -> 1 Mythic DEF', x4.out === 'ff_thr_012' && hero(c3).items.ff_thr_008 === undefined && hero(c3).items.ff_mat_emb === 16 && +row(c3).drachma === 15800);
  const k2 = snap(c3);
  ok('05 Divine DEF with 1 Mythic DEF (and 2 Mythic POWER): FF_NO_THREAD, nothing taken', crE(u3, c3, 'FF-CRAFT-05', 'def') === 'FF_NO_THREAD' && snap(c3) === k2);
  const x5 = cr(u3, c3, 'FF-CRAFT-05', 'power');
  ok('FF-CRAFT-05: 2 Mythic POWER + 30 Splinters + 16 Embers + 8000 -> 1 Divine POWER', x5.out === 'ff_thr_015' && hero(c3).items.ff_thr_011 === undefined && hero(c3).items.ff_mat_mor === undefined
    && hero(c3).items.ff_mat_emb === undefined && hero(c3).items.ff_thr_015 === 1 && hero(c3).items.ff_thr_012 === 1 && +row(c3).drachma === 7800, hero(c3).items);
  setHero(c3, { ...hero(c3), items: { ff_thr_001: 5 } });
  ok('01 / 02 through the 5-argument call too; refusals (no fee, bad type, bad recipe, stale rev)', cr(u3, c3, 'FF-CRAFT-01', null).out === 'ff_thr_002' && crE(u3, c3, 'FF-CRAFT-02', 'luck') === 'FF_BAD_TYPE'
    && crE(u3, c3, 'FF-CRAFT-06', null) === 'FF_BAD_RECIPE' && crE(u3, c3, 'FF-CRAFT-01', null, uuid(), row(c3).rev - 1) === 'STALE_REV' && (setDr(c3, 10), setHero(c3, { ...hero(c3), items: { ff_thr_001: 5 } }), crE(u3, c3, 'FF-CRAFT-01', null) === 'FF_NO_FEE'));

  ok('ac_items lists the two catalysts (kind fate)', pg.q(`select id from private.ac_items where kind = 'fate' and id like 'ff_mat_%' order by id`).join() === 'ff_mat_emb,ff_mat_mor');
  const fns = ['ff_kills', 'ff_boss_claim', 'ff_dungeon_claim', 'ff_tartarus_claim', 'ff_drops_pending', 'ff_drops_ack', 'ff_craft'];
  const gr2 = pg.q(`select p.proname || ':' || has_function_privilege('anon', p.oid, 'execute') || ':' || has_function_privilege('authenticated', p.oid, 'execute')
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname in (${fns.map((f) => `'${f}'`).join()}) order by 1`);
  ok('anon cannot call the sources\' functions (nor either ff_craft); a signed-in player can', gr2.length === 8 && gr2.every((x) => x.endsWith(':false:true')), gr2);
  const pv2 = pg.q(`select p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'private' and p.proname like 'ff\\_%' and has_function_privilege('authenticated', p.oid, 'execute')`);
  ok('still no private ff_ function is callable by a player', pv2.length === 0, pv2);
  // (the rates and catalysts are tuned above; switch the sources off and Tartarus on, then run the file again)
  cats(0.5, 0.5); kcfg({ burst: 3 }); pg.q(`update private.online_config set value = jsonb_set(jsonb_set(value, '{enabled}', 'false'), '{tartarus,enabled}', 'true') where key = 'ff_sources'`);
  pg.migrate(MIGS);
  const cfg2 = JSON.parse(pg.one(`select value::text from private.online_config where key = 'ff_sources'`));
  ok('the sources migration runs a second time; the re-run writes the file\'s rates and catalysts again, the switches stay', JSON.stringify(sortKeys(cfg2.rates)) === JSON.stringify(sortKeys(R.SOURCES))
    && JSON.stringify(cfg2.catalysts) === JSON.stringify(R.CATALYSTS) && cfg2.enabled === false && cfg2.tartarus.enabled === true && cfg2.goose.enabled === false && cfg2.kill.burst === 120, cfg2);
}
end();
