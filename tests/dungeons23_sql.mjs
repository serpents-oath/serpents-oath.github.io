// PARTY DUNGEONS 2 and 3, the cap of 6 and the loot: the server half (server/supabase/migrations/20261126120000_dungeons_kabeiroi_anemoi.sql)
// on a plain local Postgres (tests/sql/pg.mjs: every migration in order). What it checks:
//   * the config row after it: cap 6, ref_party 6, dungeons 1-3 built with data.js's HP, stages, reward and loot (one table,
//     two places); 4-5 still sealed
//   * the Furnace and the Vault open in their level ranges (MEMBER_LOW / MEMBER_HIGH outside them)
//   * the cap: a party of 7 PARTY_TOO_BIG, of 6 in
//   * a run to the kill (the allowance follows the HP: hp / (6 x 420) x cap_mul), then dungeon_claim: the loot rolled from the
//     table once each (at least one item, each item and quantity of the table, gear none or in its levels, its rarity),
//     the same roll on every call; dungeon_ack: a roll with gear checks its level and grants it, a roll without gear takes
//     'none' (a made-up gear refused) and grants only the items and the drachmas; once
//   * the loot roller alone over many rolls (private.dg_roll_loot): never empty, the gear chance near the table's
//   * the migration runs twice; it re-applies over 20261124's config; setup.sql carries it; the grants
//   PG_USER=pgdg PG_PORT=9798 node tests/dungeons23_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';
import { DUNGEONS, byId } from '../js/online/dungeons/data.js';
import { DG, refDpsOf, lootOdds, bossHpFor } from '../js/online/dungeons/rules.js';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const end = () => { console.log(`DUNGEONS 2-3 SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

const FILE = '20261126120000_dungeons_kabeiroi_anemoi.sql', BASE = '20261124120000_party_dungeons.sql';
const pg = await startPg({ db: 'dungeons23' });
ok('every migration applies, this one among them', pg.files.includes(FILE), pg.files.slice(-4));
pg.migrate(FILE);
ok('it runs a second time (it can be pasted again)', true);
const MIG = readFileSync(new URL('../server/supabase/migrations/' + FILE, import.meta.url), 'utf8');
ok('setup.sql carries it (node server/supabase/make-setup.mjs)', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(MIG.trim().split('\n').slice(-6).join('\n')));

const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((y) => [y, x[y]])) : x));
const cfgNow = () => JSON.parse(pg.one(`select value from private.online_config where key = 'dungeons'`));
const same = (cfg) => DUNGEONS.filter((d) => d.built).every((d) => { const S = cfg.list[d.id], R = d.reward; return S && S.built === true && S.hp === d.hp && S.stages === d.route.length && S.lv_min === d.lv.min && S.lv_max === d.lv.max
  && S.reward.exp === R.exp && S.reward.drachma === R.drachma && S.reward.potion === R.potion && S.reward.gear_lv === R.gearLv && canon(S.loot) === canon(d.loot); });
let cfg = cfgNow();
ok('the config: cap 6 (= rules.js DG.cap), ref_party 6 (= data.js REF_PARTY), target 420', cfg.cap === 6 && cfg.cap === DG.cap && cfg.ref_party === 6 && cfg.target_s === 420, { cap: cfg.cap, ref: cfg.ref_party });
ok('dungeons 1-3: built, with data.js\'s HP, stages, levels, reward and loot', same(cfg), Object.fromEntries(['rootbound', 'kabeiroi', 'anemoi'].map((k) => [k, cfg.list[k]?.hp])));
ok('dungeons 4-5: still sealed', DUNGEONS.filter((d) => !d.built).every((d) => cfg.list[d.id] && !cfg.list[d.id].built));
// 20261124 pasted again (it overwrites the row), then this one: the same answer (in setup.sql order)
pg.migrate(BASE); pg.migrate(FILE); for (const f of pg.files.filter((f) => f > FILE && /dungeon/.test(f))) pg.migrate(f); // (and the later dungeons' rows after it)
cfg = cfgNow();
ok('20261124 pasted again, then this one: the same config', cfg.cap === 6 && cfg.ref_party === 6 && same(cfg));

// ------------------------------------------------------------------ people
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const online = (id) => pg.q(`insert into public.social_presence (character_id, seen_at) values ('${id}', now()) on conflict (character_id) do update set seen_at = now()`);
const mkC = (u, n, level) => { const id = pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u); pg.q(`update public.characters set level = ${level} where id = '${id}'`); online(id); return id; };
const party = (lead, members) => { const pid = pg.one(`insert into public.parties (leader_id) values ('${lead}') returning id`); for (const m of [lead, ...members]) pg.q(`insert into public.party_members (party_id, character_id) values ('${pid}', '${m}')`); return pid; };
const J = (s) => JSON.parse(s);
const arr = (ids) => (ids ? `array[${ids.map((i) => `'${i}'`).join(',')}]::uuid[]` : 'null');
const open = (c, u, near, dg) => J(pg.one(`select public.dungeon_open('${c}', '${dg}', ${arr(near)})`, u));
const call = (fn, c, u, inst, ...more) => J(pg.one(`select public.${fn}('${c}', '${inst}'${more.map((m) => ', ' + m).join('')})`, u));
const err = (fn, c, u, inst, ...more) => pg.err(`select public.${fn}('${c}', '${inst}'${more.map((m) => ', ' + m).join('')})`, u);
const age = (id, s) => pg.q(`update private.dungeon_instances set created_at = created_at - interval '${s} seconds', started_at = started_at - interval '${s} seconds',
    boss_at = boss_at - interval '${s} seconds', touched_at = touched_at - interval '${s} seconds' where id = '${id}';
  update private.dungeon_members set credit_at = credit_at - interval '${s} seconds', last_beat = last_beat - interval '${s} seconds',
    joined_at = joined_at - interval '${s} seconds' where instance_id = '${id}'`);

// ------------------------------------------------------------------ the level ranges
for (const d of [byId('kabeiroi'), byId('anemoi')]) {
  const u1 = mkU('dg23_lo_' + d.id), lo = mkC(u1, 'Lo' + d.n, d.lv.min - 1), u2 = mkU('dg23_hi_' + d.id), hi = mkC(u2, 'Hi' + d.n, d.lv.max + 1), u3 = mkU('dg23_in_' + d.id), mid = mkC(u3, 'Mid' + d.n, d.lv.min + 5);
  ok(`${d.id}: under its range MEMBER_LOW, over it MEMBER_HIGH`, open(lo, u1, null, d.id).code === 'MEMBER_LOW' && open(hi, u2, null, d.id).code === 'MEMBER_HIGH');
  const o = open(mid, u3, null, d.id);
  ok(`${d.id}: solo in range opens it, the boss at its solo HP (hp x hpSolo)`, o.ok && o.hp_left === bossHpFor(d, 1) && o.boss_hp === Math.round(d.hp * d.hpSolo), o);
  call('dungeon_leave', mid, u3, o.instance);
}

// ------------------------------------------------------------------ the cap of 6, a party run, the loot
const d = byId('kabeiroi'), us = [], cs = [];
for (let i = 0; i < 7; i++) { us.push(mkU('dg23_p' + i)); cs.push(mkC(us[i], 'Argonaut' + i, 50 + i)); }
party(cs[0], cs.slice(1));
const big = open(cs[0], us[0], cs.slice(1), d.id);
ok('a party of 7 (the social party allows 8): PARTY_TOO_BIG at the dungeon', !big.ok && big.code === 'PARTY_TOO_BIG' && big.n === 7, big);
pg.q(`update public.party_members set left_at = now(), left_how = 'left' where character_id = '${cs[6]}'`);
const six = cs.slice(0, 6), su = us.slice(0, 6);
const o = open(cs[0], us[0], six.slice(1), d.id), I = o.instance;
ok('a party of 6: in, the boss at its FULL hp (factor 1 for a full party)', o.ok && o.members.length === 6 && o.boss_hp === d.hp && o.boss_hp === bossHpFor(d, 6), o.code);
six.forEach((c, i) => call('dungeon_enter', c, su[i], I));
for (let st = 1; st <= 5; st++) call('dungeon_beat', cs[0], us[0], I, st, 'null');
call('dungeon_boss', cs[0], us[0], I, `'start'`);
// the allowance follows the HP: rate = hp / (6 x 420) x cap_mul
const rate = refDpsOf(d) * DG.capMul;
age(I, 10);
const h = call('dungeon_hit', cs[0], us[0], I, 1e8);
ok('the allowance follows the HP and ref_party 6 (a forged report cut to ~10 s worth)', h.took > 0 && Math.abs(h.took - rate * 10) <= rate * 2, { took: h.took, want: Math.round(rate * 10) });
ok('a report over hitMax: HIT_INVALID', err('dungeon_hit', cs[0], us[0], I, DG.hitMax + 1) === 'HIT_INVALID');
let last = null;
for (let k = 0; k < 400; k++) { age(I, DG.burstS); for (let i = 0; i < 6; i++) { last = call('dungeon_hit', six[i], su[i], I, Math.ceil(rate * DG.burstS) + 10); if (last.state === 'done') break; } if (last.state === 'done') break; }
ok('the kill: done', last?.state === 'done', last?.state);
const rows = [...d.loot.etc, ...d.loot.potions];
const rolls = six.map((c, i) => call('dungeon_claim', c, su[i], I));
const fits = (r) => r.items.length >= 1 && r.items.every(([id, n]) => rows.some((x) => x[0] === id && n >= x[2] && n <= x[3])) && (r.gear === null || (r.gear.lv >= d.loot.gear.lvl[0] && r.gear.lv <= d.loot.gear.lvl[1] && [0, 1, 2].includes(r.gear.grade) && ['common', 'rare', 'epic', 'legendary'].includes(r.gear.rarity)));
ok('everyone who cleared: loot of their own from the table (at least one item, quantities in range, gear none or in its levels)', rolls.every((r) => r.fresh && fits(r.reward) && r.reward.exp === d.reward.exp), rolls.map((r) => r.reward));
ok('claim again: the same roll, not fresh', rolls.every((r, i) => { const x = call('dungeon_claim', six[i], su[i], I); return !x.fresh && canon(x.reward) === canon(r.reward); }));
ok('one reward row each', +pg.one(`select count(*) from private.dungeon_rewards where instance_id = '${I}'`) === 6);
// force one roll with gear and one without, so both acks are tested whatever the dice said
pg.q(`update private.dungeon_rewards set reward = jsonb_set(reward, '{gear}', '{"grade":0,"rarity":"common","lv":55,"seed":7}') where instance_id = '${I}' and character_id = '${six[0]}'`);
pg.q(`update private.dungeon_rewards set reward = jsonb_set(reward, '{gear}', 'null') where instance_id = '${I}' and character_id = '${six[1]}'`);
const G = (c) => +pg.one(`select count(*) from private.admin_grants where character_id = '${c}'`);
const r0 = call('dungeon_claim', six[0], su[0], I).reward, r1 = call('dungeon_claim', six[1], su[1], I).reward;
ok('with gear: a piece far off its level is refused', err('dungeon_ack', six[0], su[0], I, `'sword@90'`) === 'GEAR_INVALID');
const g0 = G(six[0]); const k0 = call('dungeon_ack', six[0], su[0], I, `'sword@55'`);
ok('with gear: ack grants each item, the gear and the drachmas', k0.again === false && G(six[0]) - g0 === r0.items.length + 2 && pg.one(`select gear_id from private.dungeon_rewards where instance_id = '${I}' and character_id = '${six[0]}'`) === 'sword@55', { got: G(six[0]) - g0, items: r0.items.length });
ok('without gear: a made-up gear id is refused', err('dungeon_ack', six[1], su[1], I, `'sword@55'`) === 'GEAR_INVALID');
const g1 = G(six[1]); const k1 = call('dungeon_ack', six[1], su[1], I, `'none'`);
ok('without gear: ack with none grants the items and the drachmas only', k1.again === false && G(six[1]) - g1 === r1.items.length + 1 && pg.one(`select coalesce(gear_id, 'NULL') from private.dungeon_rewards where instance_id = '${I}' and character_id = '${six[1]}'`) === 'NULL', { got: G(six[1]) - g1, items: r1.items.length });
ok('ack again: nothing more', call('dungeon_ack', six[1], su[1], I, 'null').again === true && G(six[1]) - g1 === r1.items.length + 1);
ok('the ack logs the gear (or none)', +pg.one(`select count(*) from private.dungeon_log where instance_id = '${I}' and event = 'ack'`) === 2);

// ------------------------------------------------------------------ the roller alone
for (const dd of DUNGEONS.filter((x) => x.loot)) {
  const N = 1500, out = J(pg.one(`select jsonb_agg(private.dg_roll_loot(value #> '{list,${dd.id},loot}')) from private.online_config, generate_series(1, ${N}) where key = 'dungeons'`));
  const gear = out.filter((r) => r.gear).length / N, O = lootOdds(dd.loot);
  ok(`${dd.id}: ${N} server rolls: never empty, every roll in the table, the gear chance near ${O.gear} (+-5%)`, out.every((r) => r.items.length >= 1 && r.items.every(([id, n]) => [...dd.loot.etc, ...dd.loot.potions].some((x) => x[0] === id && n >= x[2] && n <= x[3]))) && Math.abs(gear - O.gear) < .05 && (dd.loot.gear.rarity.legendary > 0 || !out.some((r) => r.gear?.grade === 2)), { gear });
}

// ------------------------------------------------------------------ grants
ok('the loot roller is hidden from the client roles; claim / ack still callable', pg.one(`select has_function_privilege('authenticated', 'private.dg_roll_loot(jsonb)', 'execute')`) === 'f'
  && pg.one(`select has_function_privilege('authenticated', 'public.dungeon_ack(uuid, uuid, text)', 'execute')`) === 't' && pg.one(`select has_function_privilege('anon', 'public.dungeon_claim(uuid, uuid)', 'execute')`) === 'f');
ok('its functions are security definer', +pg.one(`select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','private') and p.proname in ('dg_roll_loot','dungeon_claim','dungeon_ack') and not p.prosecdef`) === 0);
end();
