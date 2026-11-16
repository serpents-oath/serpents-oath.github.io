// wsys item 1 on a plain local Postgres (tests/sql/pg.mjs: every migration, 20261220100000_weapons200_replace.sql among them): the
// server's copy of the replacement of what a player owns (Roy 16.11: "replace all the weapons except the 3 of the start").
//   * the mapping of one id agrees with the game's (js/weapons200/sources.js swapOf: the vectors written by tools/weapons200_replace.mjs
//     from an online dev start with the switch on): every replaced base at its window's ends, every grade, forged ids, and the ids
//     that stay (the three starting weapons, a 200 item, armour)
//   * a whole hero: every old id in every place she keeps one, copies kept (n old -> n new; a pair -> 2n), the kept ones untouched,
//     a hero with nothing old left byte for byte; a 200 sword in the off hand at 70 stays (c93's rule knows the 200 now)
//   * the admin's one call: worlds, the bank (the count x n), an open trade offering an old weapon cancelled, a finished one not;
//     a second call changes nothing; a player cannot call it; the file runs twice; setup.sql carries it
//   PG_USER=pgw200 PG_PORT=9871 node tests/wsys_replace_sql.mjs [vectors.json]
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync, existsSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 600) : ''}`); return !!cond; };
const end = () => { console.log(`WSYS REPLACE SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }
const VF = process.argv[2] || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/wsys/w200_replace.json';
const V = existsSync(VF) ? JSON.parse(readFileSync(VF, 'utf8')) : null;

const pg = await startPg({ db: 'wsys_replace' });
const MIGF = '20261220100000_weapons200_replace.sql';
ok('every migration applies, the replacement among them (before the arrows\' shop)', pg.files.includes(MIGF) && pg.files.indexOf(MIGF) < pg.files.indexOf('20261221100000_weapons200_arrows_shop.sql'), pg.files.slice(-2));
const mig = readFileSync(new URL('../server/supabase/migrations/' + MIGF, import.meta.url), 'utf8').trim();
ok('setup.sql carries it (make-setup)', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(mig.split('\n').slice(-6).join('\n')));
const lit = (o) => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;
const J = (sql) => JSON.parse(pg.one(sql));
const map = (id) => { const r = pg.one(`select coalesce(id, '') || '|' || coalesce(n, 0) from private.w200_map_id('${id.replace(/'/g, "''")}')`); const [a, n] = r.split('|'); return [a || null, +n]; };
ok('the tables are filled: the 200, and today\'s replaced bases', +pg.one('select count(*) from private.w200_items') === 200 && +pg.one('select count(*) from private.w200_old') > 200);
ok('the server knows the 200\'s levels (item_base_level) and their weapon kinds (c93_bases, never a pair\'s half)', +pg.one(`select count(*) from private.item_base_level where id like 'sa_wpn_%'`) === 200
  && +pg.one(`select count(*) from private.c93_bases where base like 'sa_wpn_%' and sig`) > 100 && pg.one(`select private.item_level_any('sa_wpn_0050')`) === pg.one(`select lvl::text from private.w200_items where base = 'sa_wpn_0050'`));

// ------------------------------------------------------------------------------------------------ the game's own vectors
if (V) {
  // (one query for all of them: a psql call each would take minutes)
  const q = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
  const bad = pg.q(`select v.id || ' -> ' || coalesce(m.id, 'null') || ' x' || coalesce(m.n, 0) || ' (game ' || coalesce(v.want, 'null') || ' x' || v.n || ')'
    from (values ${V.vec.map(([id, w, n]) => `(${q(id)}, ${q(w)}, ${n | 0})`).join(', ')}) v(id, want, n), lateral private.w200_map_id(v.id) m
   where m.id is distinct from v.want or (v.want is not null and m.n <> v.n)`);
  ok(`one id: SQL = the game for all ${V.vec.length} vectors (every replaced base at its window's ends x 3 grades, forged, kept)`, !bad.length, bad.slice(0, 5));
} else ok(`(no vectors file ${VF}: run tools/weapons200_replace.mjs first)`, false);
ok('stays: the three starting weapons, a 200 item, armour, arrows', ['village_blade', 'village_spear^e', 'village_axe', 'sa_wpn_0001', 'set_argive_body', 'sa_arc_bronze_arrows'].every((id) => map(id)[0] === null));

// ------------------------------------------------------------------------------------------------ a whole hero
const OLD = V ? V.old : [];
const pick = (cat) => OLD.find((o) => o.cat === cat && /^(set|sa)_/.test(o.base));
const SW = pick('sword1').base, AX = pick('axe1').base, SH = pick('shield').base, BW = pick('bow').base, FC = pick('focus').base, DS = pick('dualSword').base;
const kit = (h) => { const n = {}; for (const w of [...(h.weapons || []), ...(h.gearOwned || [])]) n[w] = (n[w] || 0) + 1; for (const [k, v] of Object.entries(h.spare || {})) n[k] = (n[k] || 0) + v; return n; };
const total = (h) => Object.values(kit(h)).reduce((a, b) => a + b, 0);
const H0 = { weapon: SW, weapons: [SW, AX, 'village_blade', BW, DS], spare: { [SW]: 2, [DS]: 1 }, gearOwned: [SH, 'set_argive_body', FC], gear: { shield: SH, body: 'set_argive_body', head: null },
  newWeapons: [AX, SW], newGear: [SH], stowedShield: null, loadouts: [{ weapon: AX, gear: { shield: SH, body: 'set_argive_body' } }, { weapon: 'village_blade', gear: {} }], items: { potion_hp: 3 }, w200arrows: {} };
const H1 = J(`select private.w200_map_hero(${lit(H0)})::text`);
const m = (id) => map(id)[0];
ok('in hand, in the off hand, a put-away list, the "new" marks, Switch Main\'s gear sets: every old id -> its counterpart', H1.weapon === m(SW) && H1.gear.shield === m(SH) && H1.newWeapons.includes(m(AX)) && H1.newGear.includes(m(SH)) && H1.loadouts[0].weapon === m(AX) && H1.loadouts[0].gear.shield === m(SH), H1);
ok('kept as they are: the starting weapon, armour, the items, the second set', H1.weapons.includes('village_blade') && H1.gear.body === 'set_argive_body' && H1.gearOwned.includes('set_argive_body') && H1.items.potion_hp === 3 && H1.loadouts[1].weapon === 'village_blade');
const k0 = kit(H0), k1 = kit(H1);
ok(`copies: ${SW} x3 -> ${m(SW)} x3, the pair ${DS} x2 -> ${m(DS)} x4 (added to what that id already counts), nothing else`, total(H1) === total(H0) + 2 && Object.keys(k1).every((id) => !map(id)[0]), { k0, k1 });
ok('no old weapon left anywhere in the hero', !JSON.stringify(H1).match(new RegExp(`"(${[SW, AX, SH, BW, FC, DS].join('|')})"`)));
const Hn = { weapon: 'village_blade', weapons: ['village_blade', 'sa_wpn_0001'], gear: { shield: 'sa_wpn_0065' }, other: [1, { a: 2 }] };
ok('a hero with nothing old: byte for byte', pg.one(`select (private.w200_map_hero(${lit(Hn)}) = ${lit(Hn)})::text`) === 'true');
ok('the mapping of a mapped hero changes nothing (idempotent)', pg.one(`select (private.w200_map_hero(${lit(H1)}) = ${lit(H1)})::text`) === 'true');

// ------------------------------------------------------------------------------------------------ the admin's call
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u);
const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select world, level, active_job from public.characters where id = '${id}') x`));
const u1 = mkU('w200_a'), c1 = mkC(u1, 'Atalanta'), u2 = mkU('w200_b'), c2 = mkC(u2, 'Meleager'), ua = mkU('w200_admin'), ca = mkC(ua, 'Nestor');
pg.q(`update public.characters set level = 75, active_job = 'warrior', world = jsonb_build_object('hero', ${lit(H0)}) where id = '${c1}'`);
const plain = row(c2).world;
pg.q(`insert into private.account_bank (account_id, slot, kind, item_id, n) values ('${u1}', 0, 'w', '${DS}', 3), ('${u1}', 1, 'w', 'village_axe', 1), ('${u1}', 2, 'g', '${SH}', 2) on conflict do nothing`);
const tA = '00000000-0000-0000-0000-0000000020a1', tB = '00000000-0000-0000-0000-0000000020b2', offer = (id) => ({ mine: { d: 0, i: [['w', id, 1]] }, theirs: { d: 0, i: [] }, rev: 1 });
pg.q(`insert into private.trades (id, a, b, a_conf, state) values ('${tA}', '${c1}', '${c2}', ${lit(offer(SW))}, 'open'), ('${tB}', '${c1}', '${c2}', ${lit(offer(SW))}, 'done') on conflict do nothing`);
ok('a player cannot call it', pg.err('select public.w200_replace_owned()', u1) !== 'NO_ERROR');
ok('the file only adds: no world holds a 200 item until the call (combat93\'s own trigger still splits the old pair)', !JSON.stringify(row(c1).world).includes('sa_wpn_'), row(c1).world.hero.weapons);
pg.makeAdmin(ua, ca);
const callAs = (uid) => JSON.parse(pg.one('select public.w200_replace_owned()::text', uid));
const res = callAs(ua);
const w1 = row(c1).world.hero;
ok(`the call: ${JSON.stringify(res)}; her world mapped (the trigger's off-hand rule keeps the 200 shield)`, res.worlds >= 1 && w1.weapon === m(SW) && w1.gear.shield === m(SH) && total(w1) === total(H0) + 2, w1);
ok('a character with nothing old is untouched', JSON.stringify(row(c2).world) === JSON.stringify(plain));
const bank = pg.q(`select item_id || ':' || n from private.account_bank where account_id = '${u1}' order by slot`);
ok(`the bank: the pair x3 -> ${m(DS)} x6, the starting axe kept, the shield x2 -> ${m(SH)} x2`, JSON.stringify(bank) === JSON.stringify([`${m(DS)}:6`, 'village_axe:1', `${m(SH)}:2`]), bank);
const tr = pg.q(`select id || ':' || state || ':' || coalesce(reason, '') from private.trades where id in ('${tA}', '${tB}') order by id`);
ok('the open trade offering an old weapon is cancelled, the finished one is untouched', tr[0].endsWith(':cancelled:weapons200') && tr[1].endsWith(':done:'), tr);
const snap = () => JSON.stringify([row(c1).world, pg.q(`select item_id || ':' || n from private.account_bank order by account_id, slot`), pg.q('select id || state from private.trades order by id')]);
const s1 = snap(), res2 = callAs(ua);
ok(`a second call changes nothing (${JSON.stringify(res2)})`, snap() === s1 && res2.worlds === 0 && res2.bank_rows === 0 && res2.trades === 0);
pg.migrate(MIGF);
ok('the file runs a second time and changes nothing', snap() === s1);
// the off-hand rule with the 200: a warrior at 75 with two 200 one-handers keeps the second in the off hand
const S1 = 'sa_wpn_0010', S2 = 'sa_wpn_0011';
pg.q(`update public.characters set world = jsonb_build_object('hero', ${lit({ weapon: S1, weapons: [S1, S2], spare: {}, gear: { shield: S2 } })}) where id = '${c1}'`);
ok('a 200 sword in the off hand of a level-75 warrior stays (c93_fit_off knows the 200)', row(c1).world.hero.gear.shield === S2, row(c1).world.hero);
end();
