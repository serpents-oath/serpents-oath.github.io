// combat93 on a plain local Postgres (tests/sql/pg.mjs: every migration, 20261203120000_combat93_grips.sql the last): the server's copy
// of the level-70 grips and the pair retirement (Roy's combat spec 9, 11.1, 23).
//   * the pair -> half mapping and the whole-hero split agree with js/catalog.js halfOf / splitPairsSave (the vectors written by
//     tests/combat93_bases.mjs from the game itself, the same run that wrote the migration's VALUES)
//   * no item deleted, none duplicated: n pair copies become exactly 2n halves; a hero without a pair is left byte for byte
//   * a save: a warrior at 69 cannot keep a second sword in the off hand, at 70 she can; a rogue cannot hold a sword there, a warrior
//     cannot hold a dagger; the same id in both hands needs two copies; a shield / charm in the off hand is not this rule's business
//   * a save that still carries a pair (an old client) is split on the way in; the level / job going down takes the off weapon out
//   * the bank's pair rows become the half with twice the count; an open trade offering a pair is cancelled, a done one untouched
//   * the migration runs again and changes nothing (worlds, bank, trades)
//   PG_USER=pgc93 PG_PORT=9811 node tests/combat93_sql.mjs [vectors.json]     (vectors: PORT=9803 node tests/combat93_bases.mjs FILE)
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync, existsSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 600) : ''}`); return !!cond; };
const end = () => { console.log(`COMBAT93 SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }
const VF = process.argv[2] || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/c93_bases.json';
const V = existsSync(VF) ? JSON.parse(readFileSync(VF, 'utf8')) : null;

const pg = await startPg({ db: 'combat93' });
const MIGF = '20261203120000_combat93_grips.sql';
ok('every migration applies, the combat93 grips the last', pg.files[pg.files.length - 1] === MIGF, pg.files.slice(-2));
ok('setup.sql carries it (node server/supabase/make-setup.mjs)', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(readFileSync(new URL('../server/supabase/migrations/' + MIGF, import.meta.url), 'utf8').trim().split('\n').slice(-3).join('\n')));
const lit = (o) => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;
const J = (sql) => JSON.parse(pg.one(sql));
const B = pg.q(`select base || '|' || cat || '|' || lvl || '|' || mx || '|' || kind || '|' || coalesce(set_id, '') || '|' || retired from private.c93_bases order by ord`).map((l) => { const [base, cat, lvl, mx, kind, set, retired] = l.split('|'); return { base, cat, lvl: +lvl, mx: +mx, kind, set, retired: retired === 'true' || retired === 't' }; });
ok('the bases table is filled (sword1, axe1, dagger, the three pair kinds)', ['sword1', 'axe1', 'dagger', 'dualSword', 'dualAxe', 'rogPair'].every((c) => B.some((b) => b.cat === c)), B.length);
ok('every pair base is retired, no other is', B.every((b) => b.retired === ['dualSword', 'dualAxe', 'rogPair'].includes(b.cat)));

// ------------------------------------------------------------------------------------------------ the game's own vectors
if (V) {
  const bad = V.vectors.half.filter(([id, h]) => pg.one(`select coalesce(private.c93_half('${id}'), '')`) !== (h || ''));
  ok(`halfOf: SQL = catalog.js for all ${V.vectors.half.length} pair ids (every pair base, its window's ends, every grade)`, !bad.length, bad.slice(0, 5));
  const srt = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).sort()) : o);
  const norm = (h) => ({ ...h, newWeapons: [...(h.newWeapons || [])].sort(), spare: srt(h.spare || {}), gear: srt(h.gear) });
  V.vectors.hero.forEach(([h, want], i) => {
    const got = J(`select private.c93_split_hero(${lit(h)})::text`);
    const g2 = norm({ weapon: got.weapon, weapons: got.weapons, spare: got.spare, gear: got.gear, newWeapons: got.newWeapons });
    ok(`splitPairsSave hero ${i + 1}: SQL = catalog.js`, JSON.stringify(g2) === JSON.stringify(norm(want)), { sql: g2, js: norm(want) });
  });
} else ok(`(no vectors file ${VF}: run tests/combat93_bases.mjs first; the JS = SQL checks were skipped)`, false);

// ------------------------------------------------------------------------------------------------ copies: nothing lost, nothing made
const setBase = (cat) => B.find((b) => b.cat === cat && b.kind === 'set' && b.set && !b.retired && B.some((p) => p.retired && p.set === b.set));
const pairOf = (cat, set) => B.find((b) => b.cat === cat && b.set === set);
const SW = setBase('sword1'), DS = pairOf('dualSword', SW.set), DG = B.find((b) => b.cat === 'dagger' && !b.retired), RP = B.find((b) => b.cat === 'rogPair');
const kit = (h) => { const n = {}; for (const w of h.weapons || []) n[w] = (n[w] || 0) + 1; for (const [k, v] of Object.entries(h.spare || {})) n[k] = (n[k] || 0) + v; return n; };
{
  const h = { weapon: DS.base, weapons: [DS.base, SW.base], spare: { [DS.base]: 2, [SW.base]: 1 }, gear: { shield: null } };
  const r = J(`select private.c93_split_hero(${lit(h)})::text`), k = kit(r), half = pg.one(`select private.c93_half('${DS.base}')`);
  ok(`3 copies of ${DS.base} -> 6 of ${half} (its own set's sword), the sword she had kept: 2 + 6 = 8`, half === SW.base && k[SW.base] === 8 && !k[DS.base], k);
  ok('the pair in hand -> the half in hand and the other half in the off hand', r.weapon === SW.base && r.gear.shield === SW.base, r);
  const h0 = { weapon: SW.base, weapons: [SW.base], spare: {}, gear: { shield: 'x' }, other: [1, { a: 2 }] };
  ok('a hero with no pair is left exactly as it was', pg.one(`select (private.c93_split_hero(${lit(h0)}) = ${lit(h0)})::text`) === 'true');
}

// ------------------------------------------------------------------------------------------------ saves: the level-70 grips
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u);
const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select rev, world, level, active_job from public.characters where id = '${id}') x`));
const save = (id, uid, w) => pg.err(`select public.save_character_world('${id}', ${lit(w)}, ${row(id).rev})`, uid);
const setLv = (id, lv, job) => pg.q(`update public.characters set level = ${lv}, active_job = ${job ? `'${job}'` : 'null'} where id = '${id}'`);
const off = (id) => row(id).world?.hero?.gear?.shield ?? null;
const SW2 = B.find((b) => b.cat === 'axe1' && !b.retired);
const u1 = mkU('c93_war'), c1 = mkC(u1, 'Hippolyta');
const warHero = (o = {}) => ({ hero: { weapon: SW.base, weapons: [SW.base, SW2.base], spare: {}, gear: { shield: SW2.base, head: null }, ...o } });
setLv(c1, 69, 'warrior'); save(c1, u1, warHero());
ok('a warrior at 69: the axe in her off hand goes back to the satchel (still owned)', off(c1) === null && row(c1).world.hero.weapons.includes(SW2.base), row(c1).world.hero);
setLv(c1, 70, 'warrior'); save(c1, u1, warHero());
ok('a warrior at 70: sword + axe, one in each hand, kept', off(c1) === SW2.base);
save(c1, u1, warHero({ gear: { shield: SW.base } }));
ok('the same sword in both hands with ONE copy: refused (off hand emptied)', off(c1) === null);
save(c1, u1, warHero({ gear: { shield: SW.base }, spare: { [SW.base]: 1 } }));
ok('... with two copies: kept', off(c1) === SW.base);
setLv(c1, 70, 'rogue');
ok('the job switched to rogue (the row written): her second sword leaves the off hand', off(c1) === null, row(c1).world.hero.gear);
setLv(c1, 70, 'warrior'); save(c1, u1, warHero({ weapon: SW.base, gear: { shield: DG.base }, weapons: [SW.base, DG.base] }));
ok('a dagger beside a sword: refused', off(c1) === null);
save(c1, u1, warHero({ gear: { shield: 'set_x_shield' } }));
ok('a shield in the off hand is not this rule\'s business (left as saved)', off(c1) === 'set_x_shield');
{ const r = save(c1, u1, warHero({ gear: { shield: 'sa_some_new_blade' }, weapons: [SW.base, 'sa_some_new_blade'] }));
  ok('a weapon of a kind the rule does not know (owned as a weapon) in the off hand: taken out', r === 'NO_ERROR' && off(c1) === null, { r, hero: row(c1).world.hero }); }
save(c1, u1, warHero({ weapon: DS.base, weapons: [DS.base], gear: { shield: null } }));
{ const h = row(c1).world.hero; ok('an old client saving a pair: split on the way in (2 swords, one in each hand at 70)', h.weapon === SW.base && h.gear.shield === SW.base && kit(h)[SW.base] === 2 && !kit(h)[DS.base], h); }
setLv(c1, 50, 'warrior');
ok('her level going down below 70 takes the second weapon out', off(c1) === null);

const u2 = mkU('c93_rog'), c2 = mkC(u2, 'Autolycus');
setLv(c2, 70, 'rogue'); save(c2, u2, { hero: { weapon: DG.base, weapons: [DG.base], spare: { [DG.base]: 1 }, gear: { shield: DG.base } } });
ok('a rogue at 70: two copies of a dagger, one in each hand', off(c2) === DG.base);
setLv(c2, 70, 'rogue'); save(c2, u2, { hero: { weapon: DG.base, weapons: [DG.base, SW.base], gear: { shield: SW.base } } });
ok('a rogue cannot hold a sword in the off hand', off(c2) === null);

// ------------------------------------------------------------------------------------------------ the stored data: bank, trades, again
const u3 = mkU('c93_old'), c3 = mkC(u3, 'Castor');
pg.q(`update public.characters set world = jsonb_build_object('hero', ${lit({ weapon: SW.base, weapons: [SW.base, RP.base], spare: { [RP.base]: 1 }, gear: {} })}) where id = '${c3}'`);
{ const h = row(c3).world.hero, hd = pg.one(`select private.c93_half('${RP.base}')`); ok(`a world written any way at all goes through the rule (2 copies of ${RP.base} -> 4 of ${hd})`, kit(h)[hd] === 4 && !kit(h)[RP.base], h); }
pg.q(`insert into private.account_bank (account_id, slot, kind, item_id, n) values ('${u3}', 0, 'w', '${DS.base}', 3), ('${u3}', 1, 'w', '${SW.base}', 1) on conflict do nothing`);
const tA = '00000000-0000-0000-0000-0000000000a1', tB = '00000000-0000-0000-0000-0000000000b2';
const offer = (id) => ({ mine: { d: 0, i: [['w', id, 1]] }, theirs: { d: 0, i: [] }, rev: 1 });
pg.q(`insert into private.trades (id, a, b, a_conf, state) values ('${tA}', '${c3}', '${c2}', ${lit(offer(DS.base))}, 'open'), ('${tB}', '${c3}', '${c2}', ${lit(offer(DS.base))}, 'done') on conflict do nothing`);
const before = () => JSON.stringify([pg.q(`select item_id || ':' || n from private.account_bank where account_id = '${u3}' order by slot`), pg.q(`select state || ':' || coalesce(reason, '') from private.trades where id in ('${tA}', '${tB}') order by id`), pg.q(`select world::text from public.characters order by id`)]);
pg.migrate(MIGF);
const bank = pg.q(`select item_id || ':' || n from private.account_bank where account_id = '${u3}' order by slot`);
ok(`the bank's pair row: ${DS.base} x3 -> ${SW.base} x6; the sword row untouched`, JSON.stringify(bank) === JSON.stringify([`${SW.base}:6`, `${SW.base}:1`]), bank);
const tr = pg.q(`select id || ':' || state || ':' || coalesce(reason, '') from private.trades where id in ('${tA}', '${tB}') order by id`);
ok('the open trade offering a pair is cancelled, the finished one is untouched', tr[0].endsWith(':cancelled:combat93_pairs') && tr[1].endsWith(':done:'), tr);
const b1 = before(); pg.migrate(MIGF);
ok('the migration runs a second time and changes nothing (bank, trades, every world)', before() === b1);
end();
