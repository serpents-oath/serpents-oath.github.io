// BETA ONLINE, PARTY DUNGEONS 4 and 5: their server rows (server/supabase/migrations/20261127120000_dungeons_helike_starfall.sql)
// on a plain local Postgres (tests/sql/pg.mjs: every migration in order). What it checks:
//   * the config rows of helike and starfall are data.js's (built, levels, boss HP, stages, the reward table, the loot table);
//     dungeon 1's row is untouched
//   * the migration runs again (after the dungeons' own migration is pasted again too: setup.sql's order) and setup.sql carries it
//   * dungeon_open with each one's levels (a level-150 character: in for both; 119 low for helike; 201 high for starfall), a
//     solo kill paced by the allowance, the claim rolled from its own loot table (private.dg_roll_loot), once
//   PG_USER=pgdg PG_PORT=9797 node tests/dungeons_deep_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';
import { DUNGEONS, byId } from '../js/online/dungeons/data.js';
import { bossHpFor } from '../js/online/dungeons/rules.js';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const end = () => { console.log(`DUNGEONS 4-5 SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

const FILE = '20261127120000_dungeons_helike_starfall.sql', BASE = '20261124120000_party_dungeons.sql';
const pg = await startPg({ db: 'dungeons45' });
ok('every migration applies, this one among them', pg.files.includes(FILE), pg.files.slice(-3));
const cfgOf = () => JSON.parse(pg.one(`select value from private.online_config where key = 'dungeons'`));
const want = (d) => ({ n: d.n, lv_min: d.lv.min, lv_max: d.lv.max, built: true, hp: d.hp, hp_solo: d.hpSolo, stages: d.route.length,
  reward: { exp: d.reward.exp, drachma: d.reward.drachma, potion: d.reward.potion, potions: d.reward.potions, relics: d.reward.relics, gear_lv: d.reward.gearLv, epic: d.reward.epic, legendary: d.reward.legendary },
  loot: d.loot });
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v); // (jsonb keeps its keys sorted)
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const check = (when) => {
  const C = cfgOf();
  for (const id of ['helike', 'starfall']) ok(`${when}: ${id}'s row is data.js's (built, levels, HP, stages, reward, loot)`, same(C.list[id], want(byId(id))), { got: C.list[id], want: want(byId(id)) });
  const d1 = DUNGEONS[0];
  ok(`${when}: dungeon 1's row untouched`, C.list[d1.id].hp === d1.hp && C.list[d1.id].built === true && C.list[d1.id].reward.potion === 'potion_hp3');
  return C;
};
check('after setup');
// pasted again in setup.sql's order: the dungeons' own migration (it rewrites the whole config), then this one
pg.migrate(BASE); for (const f of pg.files.filter((f) => f > BASE)) pg.migrate(f);
check('pasted again');
const MIG = readFileSync(new URL('../server/supabase/migrations/' + FILE, import.meta.url), 'utf8');
ok('setup.sql carries it (node server/supabase/make-setup.mjs)', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(MIG.trim().split('\n').slice(-4).join('\n')));
ok('no secrets, no grants, no functions: only the config rows', !/grant |create (or replace )?function|service_role|password/i.test(MIG.replace(/^--.*$/gm, '')));

// ------------------------------------------------------------------ people
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const online = (id) => pg.q(`insert into public.social_presence (character_id, seen_at) values ('${id}', now()) on conflict (character_id) do update set seen_at = now()`);
const mkC = (u, n, level) => { const id = pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u); pg.q(`update public.characters set level = ${level} where id = '${id}'`); online(id); return id; };
const J = (s) => JSON.parse(s);
const open = (c, u, dg) => J(pg.one(`select public.dungeon_open('${c}', '${dg}', null)`, u));
const call = (fn, c, u, inst, ...more) => J(pg.one(`select public.${fn}('${c}', '${inst}'${more.map((m) => ', ' + m).join('')})`, u));
const age = (id, s) => pg.q(`update private.dungeon_instances set created_at = created_at - interval '${s} seconds', started_at = started_at - interval '${s} seconds',
    boss_at = boss_at - interval '${s} seconds', touched_at = touched_at - interval '${s} seconds' where id = '${id}';
  update private.dungeon_members set credit_at = credit_at - interval '${s} seconds', last_beat = last_beat - interval '${s} seconds',
    joined_at = joined_at - interval '${s} seconds' where instance_id = '${id}'`);

const lowU = mkU('dg45_low'), low = mkC(lowU, 'Glaukos', 119);
const rl = open(low, lowU, 'helike');
ok('helike: level 119 is under its range (MEMBER_LOW, by name)', !rl.ok && rl.code === 'MEMBER_LOW' && rl.who === 'Glaukos', rl);
const hiU = mkU('dg45_hi'), hi = mkC(hiU, 'Prometheus', 201);
ok('starfall: level 201 is over its range (MEMBER_HIGH)', open(hi, hiU, 'starfall').code === 'MEMBER_HIGH');

const C = cfgOf();
for (const id of ['helike', 'starfall']) {
  const d = byId(id), u = mkU('dg45_' + id), c = mkC(u, id === 'helike' ? 'Ariste' : 'Asteria', 150);
  const o = open(c, u, id);
  ok(`${id}: a level-150 character opens it alone; the boss at its solo HP (hp x hpSolo)`, o.ok && o.state === 'open' && o.hp_left === bossHpFor(d, 1) && o.boss_hp === Math.round(d.hp * d.hpSolo), o);
  call('dungeon_enter', c, u, o.instance);
  for (let st = 1; st <= 5; st++) call('dungeon_beat', c, u, o.instance, st, 'null');
  ok(`${id}: the fight starts`, call('dungeon_boss', c, u, o.instance, `'start'`).state === 'boss');
  // the allowance: cap_mul x (HP / (ref_party x target_s)) a second, burst_s deep; each report at most 1e8 (HIT_INVALID above)
  const rate = d.hp / (C.ref_party * C.target_s) * C.cap_mul, chunk = Math.min(1e8, Math.ceil(rate * C.burst_s));
  let last, guard = 0, step = Math.max(1, Math.ceil(chunk / rate));
  while (guard++ < 600) { age(o.instance, step); last = call('dungeon_hit', c, u, o.instance, chunk); if (last.state === 'done') break; }
  ok(`${id}: a solo kill paced by the allowance: done`, last.state === 'done' && last.hp_left === 0, { guard, boss_s: last.boss_s });
  const r1 = call('dungeon_claim', c, u, o.instance), r2 = call('dungeon_claim', c, u, o.instance), R = r1.reward, L = d.loot, rows = [...L.etc, ...L.potions];
  const fits = R.items.length >= 1 && R.items.every(([it, n]) => rows.some((x) => x[0] === it && n >= x[2] && n <= x[3]))
    && (R.gear === null || (R.gear.lv >= L.gear.lvl[0] && R.gear.lv <= L.gear.lvl[1] && ['common', 'rare', 'epic', 'legendary'].includes(R.gear.rarity)));
  ok(`${id}: the reward from its own loot table (its EXP, at least one item of the table in range, gear none or of levels ${L.gear.lvl.join('-')})`, r1.fresh && R.exp === d.reward.exp && fits, R);
  ok(`${id}: claimed again: the same reward, not fresh (once per player)`, r2.fresh === false && JSON.stringify(r2.reward) === JSON.stringify(R));
  const k = call('dungeon_ack', c, u, o.instance, R.gear ? `'sword@${R.gear.lv}'` : `'none'`);
  ok(`${id}: acknowledged (${R.gear ? 'with its gear' : 'no gear this time'}), once`, k.again === false && call('dungeon_ack', c, u, o.instance, R.gear ? `'sword@${R.gear.lv}'` : `'none'`).again === true);
  ok(`${id}: leave closes it (done)`, call('dungeon_leave', c, u, o.instance).state === 'closed');
}
await pg.stop?.();
end();
