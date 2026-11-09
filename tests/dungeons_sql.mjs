// BETA ONLINE, PARTY DUNGEONS: the server half (server/supabase/migrations/20261124120000_party_dungeons.sql) on a plain local
// Postgres (tests/sql/pg.mjs: every migration in order, this one the last). What it checks:
//   * the config row, and that its numbers are data.js's / rules.js's (one rule set, two places)
//   * dungeon_open: solo ok; a party: only the leader opens, every member's level in range (MEMBER_LOW / MEMBER_HIGH with the
//     name), online, at the gathering place (MEMBER_AWAY), the cap (PARTY_TOO_BIG), not in another live instance
//     (MEMBER_BUSY); a second open answers the same instance (no second instance for one party)
//   * enter / beat (the route only forward, one room at a time) / boss start / wipe (the boss's damage back to 0)
//   * dungeon_hit: each report capped by the allowance (the bucket), a forged report flagged; a kill faster than min_kill_s
//     held at hp - 1; the kill: done, the eligible written (present, or dropped within the grace; dead or alive), the late
//     joiner who left long ago is not
//   * dungeon_claim: the same reward on every call (double complete, a second window, a reconnect), NOT_ELIGIBLE for the
//     ineligible; dungeon_ack once (its grants written once), dungeon_pending lists the claimed but unacknowledged
//   * leave: the last one out closes it; the sweep closes idle ones; repeated runs leave nothing live (cleanup)
//   * the realtime channel of an instance is for its roster only; the grants (anon may not call)
//   * the migration runs twice, and setup.sql carries it
//   PG_USER=pgdg PG_PORT=9797 node tests/dungeons_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';
import { DUNGEONS } from '../js/online/dungeons/data.js';
import { DG, refDpsOf, minKillS, bossHpFor, hpFactor } from '../js/online/dungeons/rules.js';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const end = () => { console.log(`DUNGEONS SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

const FILE = '20261124120000_party_dungeons.sql';
const pg = await startPg({ db: 'dungeons' });
ok('every migration applies, the dungeons among them', pg.files.includes(FILE), pg.files.slice(-3));
pg.migrate(FILE);
// (the later dungeon migrations update the same config row: run them again after it, in order, as setup.sql does)
for (const f of pg.files.filter((f) => f > FILE && /dungeon/.test(f))) pg.migrate(f);
ok('the migration runs a second time (it can be pasted again)', true);
const MIG = readFileSync(new URL('../server/supabase/migrations/' + FILE, import.meta.url), 'utf8');
ok('setup.sql carries it (node server/supabase/make-setup.mjs)', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(MIG.trim().split('\n').slice(-6).join('\n')));

// ------------------------------------------------------------------ the config = data.js / rules.js
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((y) => [y, x[y]])) : x));
const cfg = JSON.parse(pg.one(`select value from private.online_config where key = 'dungeons'`));
const D1 = DUNGEONS[0], S1 = cfg.list[D1.id];
ok('the rules numbers are rules.js DG (cap, grace, idle, life, cap_mul, burst)', cfg.cap === DG.cap && cfg.grace_s === DG.graceS && cfg.idle_fail_s === DG.idleFailS && cfg.max_life_s === DG.maxLifeS && cfg.cap_mul === DG.capMul && cfg.burst_s === DG.burstS, cfg);
ok('every dungeon of data.js is there with its levels; only the built ones open', DUNGEONS.every((d) => cfg.list[d.id] && cfg.list[d.id].lv_min === d.lv.min && cfg.list[d.id].lv_max === d.lv.max && !!cfg.list[d.id].built === !!d.built));
ok('dungeon 1: the boss HP, the stages (the route) and the reward are data.js\'s', S1.hp === D1.hp && S1.stages === D1.route.length && S1.reward.exp === D1.reward.exp && S1.reward.drachma === D1.reward.drachma && S1.reward.gear_lv === D1.reward.gearLv && S1.reward.epic === D1.reward.epic && S1.reward.legendary === D1.reward.legendary && S1.reward.potions === D1.reward.potions && S1.reward.relics === D1.reward.relics, { S1 });
ok('dungeon 1: the loot table is data.js\'s', canon(S1.loot) === canon(D1.loot), { sql: S1.loot, js: D1.loot });

// ------------------------------------------------------------------ people
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n, level = 24) => { const id = pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u); pg.q(`update public.characters set level = ${level} where id = '${id}'`); online(id); return id; };
const online = (id) => pg.q(`insert into public.social_presence (character_id, seen_at) values ('${id}', now()) on conflict (character_id) do update set seen_at = now()`);
const offline = (id) => pg.q(`update public.social_presence set seen_at = now() - interval '1 hour' where character_id = '${id}'`);
const party = (lead, members) => {
  const pid = pg.one(`insert into public.parties (leader_id) values ('${lead}') returning id`);
  for (const m of [lead, ...members]) pg.q(`insert into public.party_members (party_id, character_id) values ('${pid}', '${m}')`);
  return pid;
};
const unparty = (pid) => pg.q(`update public.party_members set left_at = now(), left_how = 'disbanded' where party_id = '${pid}' and left_at is null; update public.parties set disbanded_at = now() where id = '${pid}'`);
const J = (s) => JSON.parse(s);
const arr = (ids) => (ids ? `array[${ids.map((i) => `'${i}'`).join(',')}]::uuid[]` : 'null');
const open = (c, u, near = null, dg = D1.id) => J(pg.one(`select public.dungeon_open('${c}', '${dg}', ${arr(near)})`, u));
const call = (fn, c, u, inst, ...more) => J(pg.one(`select public.${fn}('${c}', '${inst}'${more.map((m) => ', ' + m).join('')})`, u));
const err = (fn, c, u, inst, ...more) => pg.err(`select public.${fn}('${c}', '${inst}'${more.map((m) => ', ' + m).join('')})`, u);
const inst = (id) => J(pg.one(`select row_to_json(i) from private.dungeon_instances i where id = '${id}'`));
const mem = (id, c) => J(pg.one(`select row_to_json(m) from private.dungeon_members m where instance_id = '${id}' and character_id = '${c}'`));
// the clock: move an instance's (and its members') times back by s seconds, as if s seconds had passed
const age = (id, s) => pg.q(`update private.dungeon_instances set created_at = created_at - interval '${s} seconds', started_at = started_at - interval '${s} seconds',
    boss_at = boss_at - interval '${s} seconds', touched_at = touched_at - interval '${s} seconds' where id = '${id}';
  update private.dungeon_members set credit_at = credit_at - interval '${s} seconds', last_beat = last_beat - interval '${s} seconds',
    joined_at = joined_at - interval '${s} seconds', left_at = left_at - interval '${s} seconds' where instance_id = '${id}'`);

// ------------------------------------------------------------------ solo
const ua = mkU('dg_a'), a = mkC(ua, 'Atalanta', 24);
ok('an unknown dungeon: DUNGEON_UNKNOWN', pg.err(`select public.dungeon_open('${a}', 'nowhere', null)`, ua) === 'DUNGEON_UNKNOWN');
{ // (every dungeon of data.js is built now: a sealed row of the test's own, then taken away)
  const sealed = DUNGEONS.find((d) => !d.built)?.id || 'zz_sealed', own = sealed === 'zz_sealed';
  if (own) pg.q(`update private.online_config set value = jsonb_set(value, '{list,zz_sealed}', '{"n":9,"lv_min":1,"lv_max":300,"built":false}'::jsonb) where key = 'dungeons'`);
  ok('a dungeon not built yet: {ok:false, DUNGEON_CLOSED}', open(a, ua, null, sealed).code === 'DUNGEON_CLOSED');
  if (own) pg.q(`update private.online_config set value = value #- '{list,zz_sealed}' where key = 'dungeons'`);
}
ok("someone else's character: NOT_FOUND", pg.err(`select public.dungeon_open('${a}', '${D1.id}', null)`, mkU('dg_x')) === 'NOT_FOUND');
const lowU = mkU('dg_low'), low = mkC(lowU, 'Ikaros', 12);
const rl = open(low, lowU);
ok('solo under the range: MEMBER_LOW with her name and level', !rl.ok && rl.code === 'MEMBER_LOW' && rl.who === 'Ikaros' && rl.level === 12, rl);
const hiU = mkU('dg_hi'), hi = mkC(hiU, 'Herakles', 31);
ok('solo over the range: MEMBER_HIGH', open(hi, hiU).code === 'MEMBER_HIGH');
const s1 = open(a, ua);
ok('solo in range: an instance (open, her alone on the roster, the boss at full HP)', s1.ok && s1.state === 'open' && s1.members.length === 1 && s1.members[0].name === 'Atalanta' && s1.boss_hp === bossHpFor(D1, 1) && s1.hp_left === bossHpFor(D1, 1) && s1.existing === false, s1);
const s1b = open(a, ua);
ok('a second open (two clicks, two windows): the same instance', s1b.instance === s1.instance && s1b.existing === true);
ok('before entering: a beat is NOT_MEMBER (not in yet)', err('dungeon_beat', a, ua, s1.instance, 1, 'null') === 'NOT_MEMBER');
const e1 = call('dungeon_enter', a, ua, s1.instance);
ok('enter: open -> run, she is in', e1.state === 'run' && e1.members[0].in === true && inst(s1.instance).started_at);
ok('the route forward one room at a time (stage 1 ok, 3 from 1 refused, back to 0 changes nothing)', call('dungeon_beat', a, ua, s1.instance, 1, 'null').stage === 1
  && err('dungeon_beat', a, ua, s1.instance, 3, 'null') === 'STAGE_INVALID' && call('dungeon_beat', a, ua, s1.instance, 0, 'null').stage === 1);
ok('past the last room: STAGE_INVALID', err('dungeon_beat', a, ua, s1.instance, D1.route.length, 'null') === 'STAGE_INVALID');
for (let st = 2; st <= 5; st++) call('dungeon_beat', a, ua, s1.instance, st, `'{"e":"room","room":${st}}'::jsonb`);
ok('the beat logs a telemetry event (room) and an oversized one is dropped', +pg.one(`select count(*) from private.dungeon_log where instance_id = '${s1.instance}' and event = 'room'`) === 4
  && (call('dungeon_beat', a, ua, s1.instance, 5, `'${JSON.stringify({ e: 'big', pad: 'x'.repeat(3000) })}'::jsonb`), +pg.one(`select count(*) from private.dungeon_log where instance_id = '${s1.instance}' and event = 'big'`) === 0));
ok('a hit before the fight takes nothing', call('dungeon_hit', a, ua, s1.instance, 5000).took === 0 && inst(s1.instance).dmg === 0);
ok('boss start: run -> boss', call('dungeon_boss', a, ua, s1.instance, `'start'`).state === 'boss');
ok('an odd boss word: STAGE_INVALID', err('dungeon_boss', a, ua, s1.instance, `'win'`) === 'STAGE_INVALID');
ok('a negative report: HIT_INVALID', err('dungeon_hit', a, ua, s1.instance, -5) === 'HIT_INVALID');
// the allowance: rate = capMul x refDps a second, burstS deep
const rate = refDpsOf(D1) * DG.capMul, burst = rate * DG.burstS;
age(s1.instance, 10);
const h1 = call('dungeon_hit', a, ua, s1.instance, 1000);
ok('an honest report (1000 after 10 s) is taken whole', h1.took === 1000, h1.took);
age(s1.instance, 5);
const h2 = call('dungeon_hit', a, ua, s1.instance, 10000000);
ok('a forged report (10M) is cut to the allowance (5 s worth plus what was left of the first 10 s)', h2.took > 0 && Math.abs(h2.took - Math.floor(rate * 15 - 1000)) <= rate * 2, { took: h2.took, want: Math.floor(rate * 15 - 1000) });
ok('...and flagged for the anticheat (dungeon_dps)', +pg.one(`select count(*) from private.anticheat_flags where character_id = '${a}' and kind = 'dungeon_dps'`) === 1);
ok('...and its refused part kept on her row (telemetry)', mem(s1.instance, a).refused === 10000000 - h2.took);
// a wipe: the boss's damage back to 0, a new attempt
const w = call('dungeon_boss', a, ua, s1.instance, `'wipe'`);
ok('wipe: boss -> run, the boss whole again, attempt 2, wipes 1', w.state === 'run' && w.hp_left === bossHpFor(D1, 1) && w.attempt === 2 && w.wipes === 1, w);
call('dungeon_boss', a, ua, s1.instance, `'start'`);
// solo kill, honestly paced: the bucket fills at most to burst, so report it in chunks with the clock moved on each time
let guard = 0, last;
const minS = minKillS(D1, 1);
while (guard++ < 400) {
  age(s1.instance, DG.burstS);
  last = call('dungeon_hit', a, ua, s1.instance, Math.ceil(burst) + 10);
  if (last.state === 'done') break;
}
ok(`solo: the boss falls after enough honest time (>= min_kill_s ${Math.round(minS)} s), state done`, last.state === 'done' && last.hp_left === 0 && last.boss_s >= minS - 1, { boss_s: last.boss_s, minS, guard });
ok('solo: she is eligible', mem(s1.instance, a).eligible === true);
ok('a hit after the kill takes nothing', call('dungeon_hit', a, ua, s1.instance, 100).took === 0);
// (the test makes the gear roll certain for dungeon 1, so the gear checks below always have a piece, for the rest of this test)
pg.q(`update private.online_config set value = jsonb_set(value, '{list,${D1.id},loot,gear,chance}', '1') where key = 'dungeons'`);
const c1 = call('dungeon_claim', a, ua, s1.instance);
const lootIds = new Set([...D1.loot.etc, ...D1.loot.potions].map((r) => r[0]));
ok('claim: the reward rolled from the loot table (exp, drachma within 10%, at least one item, each of the table within its qty, gear in its levels)', c1.fresh === true && c1.reward.exp === D1.reward.exp && Math.abs(c1.reward.drachma - D1.reward.drachma) <= D1.reward.drachma * .1 + 1
  && c1.reward.items.length >= 1 && c1.reward.items.every(([id, n]) => { const r = [...D1.loot.etc, ...D1.loot.potions].find((x) => x[0] === id); return lootIds.has(id) && n >= r[2] && n <= r[3]; })
  && c1.reward.gear.lv >= D1.loot.gear.lvl[0] && c1.reward.gear.lv <= D1.loot.gear.lvl[1] && [0, 1, 2].includes(c1.reward.gear.grade) && !!c1.reward.gear.rarity, c1.reward);
const c2 = call('dungeon_claim', a, ua, s1.instance);
ok('claim again (double complete / second window): the SAME reward, not fresh', c2.fresh === false && JSON.stringify(c2.reward) === JSON.stringify(c1.reward));
ok('one reward row only', +pg.one(`select count(*) from private.dungeon_rewards where instance_id = '${s1.instance}'`) === 1);
const pend = J(pg.one(`select public.dungeon_pending('${a}')`, ua));
ok('pending (a page that crashed before applying it): listed', pend.length === 1 && pend[0].instance === s1.instance);
ok('ack with a gear far off the level: GEAR_INVALID', err('dungeon_ack', a, ua, s1.instance, `'sword@80'`) === 'GEAR_INVALID');
const g0 = +pg.one(`select count(*) from private.admin_grants where character_id = '${a}'`);
const gw = `'sword@${c1.reward.gear.lv}'`;
const k1 = call('dungeon_ack', a, ua, s1.instance, gw);
const g1 = +pg.one(`select count(*) from private.admin_grants where character_id = '${a}'`);
ok('ack: written as grants (each loot item, the gear, the drachmas) so the save check explains them', k1.again === false && g1 - g0 === c1.reward.items.length + 2, { g0, g1 });
const k2 = call('dungeon_ack', a, ua, s1.instance, gw);
ok('ack again: nothing more (no second set of grants)', k2.again === true && +pg.one(`select count(*) from private.admin_grants where character_id = '${a}'`) === g1);
ok('pending: empty after the ack', J(pg.one(`select public.dungeon_pending('${a}')`, ua)).length === 0);
const lv = call('dungeon_leave', a, ua, s1.instance);
ok('leave: the last one out closes it (done)', lv.state === 'closed' && inst(s1.instance).end_reason === 'done');
ok('claim after it closed (a reconnect): the same reward still', JSON.stringify(call('dungeon_claim', a, ua, s1.instance).reward) === JSON.stringify(c1.reward));
ok('enter a closed instance: INSTANCE_OVER', err('dungeon_enter', a, ua, s1.instance) === 'INSTANCE_OVER');

// ------------------------------------------------------------------ a party
const ub = mkU('dg_b'), b = mkC(ub, 'Kastor', 21), uc = mkU('dg_c'), c = mkC(uc, 'Polydeukes', 29), ud = mkU('dg_d'), dd = mkC(ud, 'Medeia', 30);
let P = party(b, [c, dd]);
ok('a member opens it: NOT_LEADER', open(c, uc, [b, dd]).code === 'NOT_LEADER');
offline(dd);
const ro = open(b, ub, [c, dd]);
ok('a member offline: MEMBER_OFFLINE with the name', ro.code === 'MEMBER_OFFLINE' && ro.who === 'Medeia', ro);
online(dd);
const ra = open(b, ub, [c]);
ok('a member not at the gathering place: MEMBER_AWAY with the name', ra.code === 'MEMBER_AWAY' && ra.who === 'Medeia', ra);
pg.q(`update public.characters set level = 19 where id = '${dd}'`);
const rlo = open(b, ub, [c, dd]);
ok('a member under the range: MEMBER_LOW, her name (the party is refused, nobody goes in)', rlo.code === 'MEMBER_LOW' && rlo.who === 'Medeia' && +pg.one(`select count(*) from private.dungeon_instances where party_id = '${P}'`) === 0, rlo);
pg.q(`update public.characters set level = 30 where id = '${dd}'`);
const p1 = open(b, ub, [c, dd]);
ok('the party in range, all near: one instance, three on the roster', p1.ok && p1.members.length === 3 && p1.party === P, p1);
ok('a member asks to open it too: the same instance (no second one)', open(c, uc, [b, dd]).instance === p1.instance);
// a solo instance for a member of a live one is refused
unparty(P);
const busy = open(c, uc);
ok('after leaving the party, a member still on a live roster opening alone: MEMBER_BUSY', busy.code === 'MEMBER_BUSY' && busy.who === 'Polydeukes', busy);
pg.q(`update public.party_members set left_at = null, left_how = null where party_id = '${P}'; update public.parties set disbanded_at = null where id = '${P}'`);
for (const [ch, us] of [[b, ub], [c, uc], [dd, ud]]) call('dungeon_enter', ch, us, p1.instance);
const stranger = mkU('dg_s'), sc = mkC(stranger, 'Thersites', 25);
ok('a stranger (not on the roster): NOT_MEMBER', err('dungeon_beat', sc, stranger, p1.instance, 1, 'null') === 'NOT_MEMBER' && err('dungeon_hit', sc, stranger, p1.instance, 10) === 'NOT_MEMBER');
for (let st = 1; st <= 5; st++) call('dungeon_beat', b, ub, p1.instance, st, 'null');
call('dungeon_boss', b, ub, p1.instance, `'start'`);
// Medeia's connection drops (no beats for a while); Kastor dies (keeps beating: dead still counts)
const minP = minKillS(D1, 3);
// right at the start the bucket is empty: a report takes only what the seconds since the start allow
const early = call('dungeon_hit', b, ub, p1.instance, Math.floor(burst));
ok('right at the fight\'s start: a full burst is not allowed (the bucket fills from the start)', early.took < rate * 3, { took: early.took });
pg.q(`update private.dungeon_instances set dmg = 0 where id = '${p1.instance}'`);
age(p1.instance, DG.burstS + 5); // (the bucket full for all three)
const fast = call('dungeon_hit', b, ub, p1.instance, Math.floor(burst));
call('dungeon_hit', c, uc, p1.instance, Math.floor(burst)); call('dungeon_hit', dd, ud, p1.instance, Math.floor(burst));
ok('three full bursts at once: taken (the burst), the boss not dead yet', fast.state === 'boss' && Math.abs(inst(p1.instance).dmg - 3 * Math.floor(burst)) <= rate * 3, inst(p1.instance).dmg);
// force the tally to near death and try to finish before min_kill_s: held at hp - 1
pg.q(`update private.dungeon_instances set dmg = boss_hp - 100 where id = '${p1.instance}'`);
age(p1.instance, 2);
const tf = call('dungeon_hit', c, uc, p1.instance, 500);
ok(`a kill faster than min_kill_s (${Math.round(minP)} s for 3): held at 1 HP, logged too_fast`, tf.state === 'boss' && tf.hp_left === 1 && +pg.one(`select count(*) from private.dungeon_log where instance_id = '${p1.instance}' and event = 'too_fast'`) === 1, tf);
// time passes (the fight's real length); Medeia dropped DG.graceS + 30 s before the kill, Kastor 60 s before (within grace)
age(p1.instance, Math.ceil(minP) + 5);
pg.q(`update private.dungeon_members set last_beat = now() - interval '${DG.graceS + 30} seconds' where instance_id = '${p1.instance}' and character_id = '${dd}'`);
pg.q(`update private.dungeon_members set last_beat = now() - interval '60 seconds' where instance_id = '${p1.instance}' and character_id = '${b}'`);
const kill = call('dungeon_hit', c, uc, p1.instance, 500);
ok('the kill after enough time: done', kill.state === 'done' && kill.hp_left === 0, kill);
ok('eligible: the killer, and the one dropped 60 s ago (within the grace); not the one gone past the grace', mem(p1.instance, c).eligible && mem(p1.instance, b).eligible && !mem(p1.instance, dd).eligible);
ok('the done event logs every member\'s damage (telemetry)', !!J(pg.one(`select detail::text from private.dungeon_log where instance_id = '${p1.instance}' and event = 'done'`)).dmg);
ok('the one past the grace: NOT_ELIGIBLE on claim', err('dungeon_claim', dd, ud, p1.instance) === 'NOT_ELIGIBLE');
const pb = call('dungeon_claim', b, ub, p1.instance), pc = call('dungeon_claim', c, uc, p1.instance);
ok('personal loot: each eligible member her own roll', pb.fresh && pc.fresh && pb.reward.gear.seed !== pc.reward.gear.seed);
ok('...Kastor reconnects and claims again: the same one', JSON.stringify(call('dungeon_claim', b, ub, p1.instance).reward) === JSON.stringify(pb.reward));
ok("claiming for someone else's character: NOT_FOUND", err('dungeon_claim', b, uc, p1.instance) === 'NOT_FOUND');
// two leave, the third stays: still alive; the third leaves: closed
call('dungeon_leave', b, ub, p1.instance); call('dungeon_leave', dd, ud, p1.instance);
ok('two of three leave: not closed', inst(p1.instance).state === 'done');
call('dungeon_leave', c, uc, p1.instance);
ok('the last leaves: closed', inst(p1.instance).state === 'closed');

// ------------------------------------------------------------------ the cap
{
  const us = [], cs = [];
  for (let i = 0; i <= DG.cap; i++) { us.push(mkU('dg_cap' + i)); cs.push(mkC(us[i], 'Argo' + i, 25)); }
  // a party of cap + 1 (the party table allows it here: the test writes it directly)
  party(cs[0], cs.slice(1));
  const big = open(cs[0], us[0], cs.slice(1));
  ok(`a party over the cap (${DG.cap + 1}): PARTY_TOO_BIG`, big.code === 'PARTY_TOO_BIG' && big.n === DG.cap + 1, big);
  pg.q(`update public.party_members set left_at = now(), left_how = 'left' where character_id = '${cs[DG.cap]}'`);
  const full = open(cs[0], us[0], cs.slice(1, DG.cap));
  ok(`a full party (${DG.cap}): in`, full.ok && full.members.length === DG.cap);
}

// ------------------------------------------------------------------ the sweep and repeated runs (cleanup)
{
  const ue = mkU('dg_e'), e = mkC(ue, 'Orpheus', 26);
  const x = open(e, ue); call('dungeon_enter', e, ue, x.instance);
  age(x.instance, DG.idleFailS + 5);
  open(a, ua); // any call sweeps
  ok('idle past idle_fail_s: swept (closed, reason idle, her row out)', inst(x.instance).state === 'closed' && inst(x.instance).end_reason === 'idle' && mem(x.instance, e).left_at);
  ok('...her next call on it: INSTANCE_OVER (the page goes back outside)', err('dungeon_enter', e, ue, x.instance) === 'INSTANCE_OVER');
  // 20 runs of open -> enter -> leave: nothing stays live
  for (let i = 0; i < 20; i++) { const r = open(e, ue); call('dungeon_enter', e, ue, r.instance); call('dungeon_leave', e, ue, r.instance); }
  ok('20 runs: nothing of hers left live', +pg.one(`select count(*) from private.dungeon_instances i join private.dungeon_members m on m.instance_id = i.id where m.character_id = '${e}' and i.state in ('open','run','boss','done','failed')`) === 0);
  ok('...each closed as abandoned', +pg.one(`select count(*) from private.dungeon_instances where leader_id = '${e}' and end_reason = 'abandoned'`) === 20);
  // the open instance of Atalanta from the sweep call above is still open (alive): max life closes it
  const ax = open(a, ua);
  age(ax.instance, DG.maxLifeS + 5); pg.q(`update private.dungeon_instances set touched_at = now() where id = '${ax.instance}'`);
  open(e, ue);
  ok('alive past max_life_s (even if touched): closed', inst(ax.instance).state === 'closed');
}

// ------------------------------------------------------------------ the realtime channel and the grants
{
  const roster = pg.one(`select instance_id from private.dungeon_members where character_id = '${b}' limit 1`);
  const inCh = (uid, topic) => pg.one(`select public.rt_in_dungeon('${topic}')`, uid) === 't';
  ok("the instance's channel: its member yes, a stranger no", inCh(ub, 'zone:r.dg-' + roster) && !inCh(stranger, 'zone:r.dg-' + roster));
  ok('every other channel: untouched by this policy', inCh(stranger, 'zone:r.stymphalos') && inCh(stranger, 'party:abc'));
  ok('the restrictive policies are on realtime.messages', +pg.one(`select count(*) from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname like 'so_rt_dungeon_%' and permissive = 'RESTRICTIVE'`) === 2);
  const anonCan = pg.one(`select has_function_privilege('anon', 'public.dungeon_open(uuid, text, uuid[])', 'execute')`);
  const authCan = pg.one(`select has_function_privilege('authenticated', 'public.dungeon_claim(uuid, uuid)', 'execute')`);
  const privHidden = pg.one(`select has_function_privilege('authenticated', 'private.dg_sweep()', 'execute')`);
  ok('grants: anon may not, authenticated may; the private helpers hidden', anonCan === 'f' && authCan === 't' && privHidden === 'f', { anonCan, authCan, privHidden });
  ok('the tables are closed to the client roles', pg.one(`select has_table_privilege('authenticated', 'private.dungeon_rewards', 'select')`) === 'f');
  const sd = +pg.one(`select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','private') and (p.proname like 'dungeon_%' or p.proname like 'dg_%' or p.proname = 'rt_in_dungeon') and not p.prosecdef`);
  ok('every function security definer', sd === 0, sd);
}
// ------------------------------------------------------------------ the boss's HP by the party's size (20261201120000_dungeon_party_hp.sql)
{
  const MIGHP = '20261201120000_dungeon_party_hp.sql';
  ok('the HP migration is in the list and runs a second time', pg.files.includes(MIGHP) && (pg.migrate(MIGHP), true));
  const cfg2 = JSON.parse(pg.one(`select value from private.online_config where key = 'dungeons'`));
  ok('every dungeon\'s hp_solo is data.js\'s (and the rest of its row is untouched)', DUNGEONS.every((d) => cfg2.list[d.id].hp_solo === d.hpSolo) && cfg2.list[D1.id].hp === D1.hp && cfg2.list[D1.id].reward.exp === D1.reward.exp && cfg2.cap === DG.cap);
  const mism = [];
  for (const d of DUNGEONS) for (let n = 0; n <= 8; n++) { const f = +pg.one(`select private.dg_hp_factor('${d.id}', ${n})`); if (Math.abs(f - hpFactor(d, n)) > 1e-12) mism.push([d.id, n, f, hpFactor(d, n)]); }
  ok('private.dg_hp_factor = rules.js hpFactor for every dungeon and n (0..8 clamped to 1..cap)', mism.length === 0, mism.slice(0, 3));
  ok('factor: solo = hp_solo, a full party = 1, rising by size', DUNGEONS.every((d) => { const f = [1, 2, 3, 4, 5, 6].map((n) => hpFactor(d, n)); return Math.abs(f[0] - d.hpSolo) < 1e-12 && f[5] === 1 && f.every((x, i) => i === 0 || x > f[i - 1]); }));
  ok('an unknown dungeon / one without hp_solo: the full boss (factor 1)', +pg.one(`select private.dg_hp_factor('nope', 1)`) === 1);
  // the instances opened above: boss_hp = hp x factor(roster size at open)
  const rows = pg.q(`select i.boss_hp, (select count(*) from private.dungeon_members m where m.instance_id = i.id) from private.dungeon_instances i where i.dungeon = '${D1.id}'`).map((r) => r.split('|').map(Number));
  ok('every Rootbound instance opened in this run has boss_hp = round(hp x factor(its roster))', rows.length > 3 && rows.every(([hp, n]) => Math.abs(hp - bossHpFor(D1, n)) <= 1), rows);
  ok('the roster sizes seen include 1 and 3', rows.some(([, n]) => n === 1) && rows.some(([, n]) => n === 3));
  const log = pg.q(`select detail from private.dungeon_log where event = 'open' and detail ->> 'dungeon' = '${D1.id}' and (detail ->> 'n')::int = 3 limit 1`)[0];
  ok('the open log keeps hp and hp_full', log && JSON.parse(log).hp_full === D1.hp && Math.abs(JSON.parse(log).hp - bossHpFor(D1, 3)) <= 1, log);
  // the honest floor of a solo kill stays sane for every dungeon (min_s = hp x factor / (1 x full-boss rate x cap_mul)), far inside the 2 h life
  const soloMin = DUNGEONS.filter((d) => d.built).map((d) => [d.id, Math.round(minKillS(d, 1))]);
  ok('the solo min_s of every dungeon is under 10 minutes (the instance lives 2 h)', soloMin.every(([, s]) => s > 10 && s < 600 && s < DG.maxLifeS / 12), soloMin);
  // an instance opened BEFORE the migration (boss_hp = the full hp): the plausibility rate is the same full-boss one (nothing changed for it)
  const uo = mkU('dg_old'), co = mkC(uo, 'Oldwin', 24), io = open(co, uo).instance;
  call('dungeon_enter', co, uo, io);
  pg.q(`update private.dungeon_instances set boss_hp = ${D1.hp} where id = '${io}'`);
  const rateFull = refDpsOf(D1) * DG.capMul;
  call('dungeon_boss', co, uo, io, `'start'`);
  age(io, DG.burstS + 5);
  const old = call('dungeon_hit', co, uo, io, Math.floor(rateFull * DG.burstS * 2));
  ok('an old full-HP instance: the report is cut to the same burst (the rate is the dungeon\'s, not the row\'s)', old.took > rateFull * DG.burstS * .9 && old.took <= rateFull * DG.burstS * 1.1 + rateFull, { took: old.took, burst: rateFull * DG.burstS });
  ok('and its HP stays the full one (nothing rescaled)', old.boss_hp === D1.hp);
}
end();
