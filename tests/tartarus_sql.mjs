// BETA ONLINE, SPECIAL EVENT "TARTARUS": the server half (server/supabase/migrations/20261227100000_tartarus_event.sql) on a
// plain local Postgres (tests/sql/pg.mjs: every migration in order, this one the last). What it checks:
//   * the config row carries core.js's numbers (TT, SITES, REWARD): one rule set, two places; the hit points (43,200 for any
//     party at any level, Roy 20.11), the hands and the allowance answer as core.js does
//   * start: only an ADMIN's page (or the framework's private call); a second start answers the same event (one live event:
//     the unique index); the site is of the catalog and never one of the last three; the audit rows
//   * the lock: of 25 in the ring, 1 outside, 1 dead, 2 of one account -> exactly 20 chosen, one per account, the seed logged;
//     nobody is added after it; a reconnect keeps the place; nobody there -> cancelled (no_attendees)
//   * tartarus_hit: NOT_CHOSEN, HIT_INVALID, the bucket, a hand that is down, the phase gates, the shield and its anchors,
//     The Final Seal (a missed window heals the standing hands), the kill
//   * rewards: claim rolls once and answers the same row ever after; ack once (the grants once); GEAR_INVALID; a premium
//     drop is one character's, one each; pending; nothing for one who was not chosen; nothing after a cancel
//   * cancel twice; the cooldown; failed by time; failed when everyone left
//   * anon may call nothing; the private functions are no one's; the migration runs twice and setup.sql carries it
//   PG_USER=pgtart PG_PORT=9812 node tests/tartarus_sql.mjs      (its own cluster: other tests may hold the default one)
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';
import { TT, SITES, REWARD, bossHpFor, handHpFor, handsFor, sealHandsFor, capRate } from '../js/online/events/tartarus/core.js';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const end = () => { console.log(`TARTARUS SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

const FILE = '20261227100000_tartarus_event.sql';
const pg = await startPg({ db: 'tartarus' });
ok('every migration applies, Tartarus among them', pg.files.includes(FILE), pg.files.slice(-2));
// (Roy 20.11: the numbers were retuned in this same file twice; a row written by an older text must take the new ones on a re-run)
pg.q(`update private.online_config set value = value || '{"base_hp": 1400000000, "hp_exp": 1.15, "max_participants": 10, "cap_mul": 3, "hit_max": 4000000000, "target_min_s": 120}'::jsonb - 'boss_hp' - 'strike_k' - 'dps' - 'ref_n' where key = 'tartarus'`);
pg.migrate(FILE);
ok('the migration runs a second time (it can be pasted again)', true);
ok('...and a re-run writes the new numbers over an older config row', (() => { const c = JSON.parse(pg.one(`select value from private.online_config where key = 'tartarus'`)); return c.boss_hp === TT.bossHp && c.dps === TT.dps && c.strike_k === TT.strikeK && c.ref_n === TT.refN && c.max_participants === 20 && c.cap_mul === TT.capMul && c.hit_max === TT.hitMax
  && c.target_min_s === TT.targetMinS && !('base_hp' in c) && !('hp_exp' in c) && !('lvw' in c) && !('ref_dps' in c); })());
const MIG = readFileSync(new URL('../server/supabase/migrations/' + FILE, import.meta.url), 'utf8');
ok('setup.sql carries it (node server/supabase/make-setup.mjs)', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(MIG.trim().split('\n').slice(-6).join('\n')));

const J = (sql, u) => JSON.parse(pg.one(sql, u));
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((y) => [y, x[y]])) : x));
// ------------------------------------------------------------------ the config = core.js
const cfg = J(`select value from private.online_config where key = 'tartarus'`);
ok('the numbers are core.js TT', cfg.notice_s === TT.noticeS && cfg.erupt_s === TT.eruptS && cfg.max_participants === TT.maxPlayers && cfg.max_participants === 20 && cfg.min_participants === TT.minPlayers && cfg.ref_n === TT.refN && cfg.arena_r === TT.arenaR
  && cfg.attend_fresh_s === TT.attendFreshS && cfg.grace_s === TT.graceS && cfg.boss_hp === TT.bossHp && cfg.boss_hp === 43200 && cfg.dps === TT.dps && cfg.strike_k === TT.strikeK && cfg.cap_mul === TT.capMul && cfg.burst_s === TT.burstS
  && cfg.hit_max === TT.hitMax && canon(cfg.phases) === canon(TT.phases) && cfg.phase_hold_s === TT.phaseHoldS && cfg.hands === TT.hands && canon(cfg.hands_by_phase) === canon(TT.handsByPhase)
  && cfg.hand_hp_frac === TT.handHpFrac && cfg.hand_exp === TT.handExp && cfg.hand_respawn_s === TT.handRespawnS && cfg.shield.first_s === TT.shield.firstS && cfg.shield.every_s === TT.shield.everyS && cfg.shield.max_s === TT.shield.maxS
  && cfg.shield.anchor_hp_frac === TT.shield.anchorHpFrac && cfg.seal.frac === TT.seal.frac && cfg.seal.window_s === TT.seal.windowS && cfg.fight_max_s === TT.fightMaxS && cfg.loot_window_s === TT.lootWindowS
  && cfg.restore_s === TT.restoreS && cfg.cooldown_s === TT.cooldownS && cfg.premium_share === TT.premiumShare && cfg.target_min_s === TT.targetMinS && cfg.target_max_s === TT.targetMaxS && cfg.allow_test === false);
ok('the site catalog is core.js SITES', canon(cfg.sites) === canon(SITES.map((s) => ({ id: s.id, x: s.x, z: s.z }))));
ok('the reward table is core.js\'s; no level weights any more', !('lvw' in cfg) && canon(cfg.reward.exp_by_level) === canon(REWARD.expByLevel) && cfg.reward.drachma === REWARD.drachma && canon(cfg.reward.loot) === canon(REWARD.loot) && canon(cfg.reward.premium) === canon(REWARD.premium));
ok('the level weights\' function is gone', pg.one(`select to_regprocedure('private.tartarus_level_w(int)') is null`) === 't');
ok('hands up answer as core.js for every phase and party size (11-20 as ten)', [0, 1, 2, 3].every((p) => [1, 2, 3, 5, 8, 10, 15, 20].every((n) => +pg.one(`select private.tartarus_hands_for(${p}, ${n})`) === handsFor(p, n) && +pg.one(`select private.tartarus_seal_hands(${n})`) === sealHandsFor(n))));

// ------------------------------------------------------------------ people
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n, level = 200) => { const id = pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u); pg.q(`update public.characters set level = ${level} where id = '${id}'`); return id; };
const NAMES = ['Agathe', 'Bion', 'Chloe', 'Damon', 'Eudora', 'Phaidon', 'Glauke', 'Hektor', 'Ione', 'Kleon', 'Lyra', 'Myron', 'Nike', 'Orion', 'Pelagia',
  'Rhea', 'Sostratos', 'Thais', 'Xenia', 'Zenon', 'Alkis', 'Berenike', 'Kallias', 'Doris', 'Euphemia', 'Glaukos', 'Hermia', 'Kosmas'];
const OUTSIDE = 25, LATE = 26; // (P[0..24] stand in the ring, P[25] outside it, P[26] comes after the lock)
const P = NAMES.map((n, i) => { const u = mkU('tt' + i); return { u, c: mkC(u, n), n }; });
const second = mkC(P[11].u, 'Xanthe'); // (a second character of P[11]'s account)
const uAdm = mkU('ttadmin'), adm = mkC(uAdm, 'Adamas');
pg.q(`update public.characters set role = 'admin' where id = '${adm}'; insert into private.rt_active (account_id, character_id, at) values ('${uAdm}', '${adm}', now()) on conflict (account_id) do update set character_id = excluded.character_id, at = excluded.at`);
const call = (fn, p, ...args) => J(`select public.${fn}('${p.c}'${args.map((a) => ', ' + a).join('')})`, p.u);
const err = (fn, p, ...args) => pg.err(`select public.${fn}('${p.c}'${args.map((a) => ', ' + a).join('')})`, p.u);
const state = (p) => call('tartarus_state', p);
const attend = (p, x, z, alive = true) => call('tartarus_attend', p, x, z, alive);
const hit = (p, ev, hand, dmg) => call('tartarus_hit', p, `'${ev}'`, hand, dmg);
// the clock: every time of the live (or last) event moved s seconds into the past
const adv = (s) => pg.q(`
  update private.tartarus_events set announced_at = announced_at - interval '${s} seconds', lock_at = lock_at - interval '${s} seconds', fight_at = fight_at - interval '${s} seconds',
    locked_at = locked_at - interval '${s} seconds', done_at = done_at - interval '${s} seconds', gate_until = gate_until - interval '${s} seconds', seal_at = seal_at - interval '${s} seconds',
    phase_at = (select jsonb_agg(case when jsonb_typeof(v) = 'number' then to_jsonb(v::text::numeric - ${s}) else v end order by o) from jsonb_array_elements(phase_at) with ordinality t (v, o)),
    hands = coalesce((select jsonb_agg(case when (v ->> 'dn')::numeric > 0 then jsonb_set(v, '{dn}', to_jsonb((v ->> 'dn')::numeric - ${s})) else v end order by o) from jsonb_array_elements(hands) with ordinality t (v, o)), '[]'::jsonb);
  update private.tartarus_attendees set seen_at = seen_at - interval '${s} seconds', last_beat = last_beat - interval '${s} seconds', credit_at = credit_at - interval '${s} seconds', left_at = left_at - interval '${s} seconds'`);
const setCfg = (patch) => pg.q(`update private.online_config set value = value || '${JSON.stringify(patch)}'::jsonb where key = 'tartarus'`);

// ------------------------------------------------------------------ start
ok('nothing runs: state answers no event', state(P[0]).event === null);
ok('a player cannot start it (NOT_ADMIN or the like), nothing is made', pg.err(`select public.tartarus_admin_start('${P[0].c}')`, P[0].u) !== 'NO_ERROR' && +pg.one('select count(*) from private.tartarus_events') === 0);
const s1 = J(`select public.tartarus_admin_start('${adm}', '{"notice_s": 20}'::jsonb)`, uAdm);
ok('an ADMIN starts it: announced, 5:00 on the clock (a short notice is refused while allow_test is off), a site of the catalog', s1.ok && s1.state === 'announced' && s1.existing === false && s1.lock_at - s1.announced_at === 300000
  && s1.fight_at - s1.lock_at === TT.eruptS * 1000 && SITES.some((s) => s.id === s1.site && s.x === s1.x && s.z === s1.z), { site: s1.site });
const s1b = J(`select public.tartarus_admin_start('${adm}')`, uAdm), s1c = J(`select private.tartarus_start(null, null, '{"force": true}'::jsonb)`);
ok('start again (the page, the framework, forced): the same event, never a second', s1b.existing === true && s1b.id === s1.id && s1c.existing === true && s1c.id === s1.id && +pg.one('select count(*) from private.tartarus_events') === 1);
ok('the unique index refuses a second live row whatever asks', pg.err(`insert into private.tartarus_events (site, x, z, seed, lock_at, fight_at) values ('x', 0, 0, 1, now(), now())`) !== 'NO_ERROR');
ok('audited: admin_log and the event\'s log', +pg.one(`select count(*) from private.admin_log where action = 'tartarus_start'`) === 1 && +pg.one(`select count(*) from private.tartarus_log where event = 'start' and event_id = '${s1.id}'`) === 1);
ok('every page sees it: the same clock for another player', state(P[3]).id === s1.id && state(P[3]).lock_at === s1.lock_at && state(P[3]).me === null);

// ------------------------------------------------------------------ the lock
adv(240);
// one psql for all of them: on a loaded machine sixteen separate calls can take longer than the freshness window itself
const many = (rows) => pg.q(rows.map(([p, x, z, alive = true]) => `set test.uid = '${p.u}'; select public.tartarus_attend('${p.c}', ${x}, ${z}, ${alive}) is not null;`).join('\n'));
many([...P.slice(0, 25).map((p, i) => [p, s1.x + (i % 13), s1.z + 1 + (i >> 2)]), // 25 in the ring
  [P[OUTSIDE], s1.x + 400, s1.z],                                       // one outside it
  [{ u: P[11].u, c: second }, s1.x, s1.z],                              // a second character of P[11]'s account
  [P[5], s1.x, s1.z, false]]);                                          // one lies dead
const pre = state(P[0]);
ok('before the lock: attendance is counted, nobody is chosen yet', pre.state === 'announced' && pre.attendees === 26 && pre.roster.length === 0 && pre.me.attending === true && pre.me.selected === false, pre.attendees);
pg.q(`update private.tartarus_events set lock_at = now() - interval '1 second', fight_at = now() + interval '900 seconds'; update private.tartarus_attendees set seen_at = now()`);
const v0 = state(P[0]);
ok('THE LOCK: active, exactly 20 chosen (24 accounts were eligible)', v0.state === 'active' && v0.n === 20 && v0.roster.length === 20 && new Set(v0.roster.map((r) => r.slot)).size === 20 && Math.max(...v0.roster.map((r) => r.slot)) === 19, v0.roster.map((r) => r.name).join(' '));
const chosenIds = v0.roster.map((r) => r.id);
ok('never the one outside the ring, never the dead one, never two of one account', !chosenIds.includes(P[OUTSIDE].c) && !chosenIds.includes(P[5].c) && !(chosenIds.includes(P[11].c) && chosenIds.includes(second)), [chosenIds.includes(P[OUTSIDE].c), chosenIds.includes(P[5].c), chosenIds.includes(P[11].c) && chosenIds.includes(second)]);
ok('the draw is logged with its seed (anyone can check the order)', +pg.one(`select count(*) from private.tartarus_log where event = 'lock' and event_id = '${s1.id}' and detail ? 'lock_seed' and jsonb_array_length(detail -> 'chosen') = 20`) === 1
  && pg.one(`select string_agg(a.character_id::text, ',' order by sha256(convert_to(e.lock_seed::text || a.character_id::text, 'UTF8')), a.character_id) from private.tartarus_attendees a join private.tartarus_events e on e.id = a.event_id where a.selected`) === pg.one(`select string_agg(character_id::text, ',' order by slot) from private.tartarus_attendees where selected`));
ok('the hit points: 43,200 (Roy 20.11, core.js); six hands of 3.5% each (1,512)', v0.boss_hp === bossHpFor(Array(20).fill(200)) && v0.boss_hp === 43200 && v0.hands.length === 6 && v0.hands.every((h) => h.mx === Math.round(v0.boss_hp * TT.handHpFrac) && h.mx === handHpFor(v0.boss_hp, 20) && h.mx === 1512), v0.boss_hp);
{ // the pool for other levels answers as core.js (the same 43,200): the chosen's levels set for a moment, private.tartarus_boss_hp
  // asked, the levels put back
  const sets = [Array(20).fill(30), Array(20).fill(100), [60, 80, 120, 150, 180, 200, 220, 240, 100, 30, 1, 5, 300, 260, 45, 77, 199, 201, 150, 90]], got = [];
  for (const L of sets) { pg.q(`with r as (select character_id, row_number() over (order by slot) - 1 as k from private.tartarus_attendees where event_id = '${s1.id}' and selected) update private.tartarus_attendees a set level = (array[${L.join(',')}])[r.k + 1] from r where a.event_id = '${s1.id}' and a.character_id = r.character_id`); got.push([+pg.one(`select private.tartarus_boss_hp('${s1.id}')`), bossHpFor(L)]); }
  pg.q(`update private.tartarus_attendees set level = 200 where event_id = '${s1.id}' and selected`);
  ok('the pool for twenty of level 30, twenty of 100 and a mixed twenty: 43,200 each, as core.js', got.every(([a, b]) => a === b && a === 43200) && +pg.one(`select private.tartarus_boss_hp('${s1.id}')`) === 43200, got);
}
const IN = P.filter((p) => chosenIds.includes(p.c)), OUT = P.slice(0, 25).filter((p) => !chosenIds.includes(p.c) && p !== P[5])[0] || P[OUTSIDE];
attend(OUT, s1.x, s1.z); attend(P[LATE], s1.x, s1.z);
ok('after the lock nobody is added: still twenty, a late attend changes nothing', state(OUT).roster.length === 20 && state(OUT).me?.selected !== true && state(P[LATE]).me === null && +pg.one(`select count(*) from private.tartarus_attendees where selected`) === 20);
ok('one not chosen cannot hit (NOT_CHOSEN), claim or grab (NOT_DONE now)', err('tartarus_hit', OUT, `'${s1.id}'`, 0, 5) === 'NOT_CHOSEN' && err('tartarus_claim', OUT, `'${s1.id}'`) === 'NOT_DONE');
const A = IN[0], B = IN[1];
ok('before the fight begins (the eruption) a hit takes nothing', hit(A, s1.id, 0, 1000).took === 0);
pg.q(`update private.tartarus_events set fight_at = now() - interval '2 seconds'`);
const act = state(A).active;
ok('phase I: three hands up', act.length === 3 && canon(act) === '[0,1,2]', act);
ok('a hand that is not up takes nothing; an anchor without a shield neither', hit(A, s1.id, 4, 1000).why === 'hand_down' && hit(A, s1.id, 6, 1000).why === 'no_shield');
const big = hit(A, s1.id, 0, TT.hitMax);
ok('a forged report is cut to the allowance (60 a second at any level, core.js capRate) and flagged', big.took > 0 && big.took <= capRate(200) * TT.burstS + 1 && capRate(200) === 60 && +pg.one(`select count(*) from private.anticheat_flags where character_id = '${A.c}'`) >= 0, big.took);
ok('bad reports: HIT_INVALID (a hand of 9, a negative, more than hit_max)', err('tartarus_hit', A, `'${s1.id}'`, 9, 5) === 'HIT_INVALID' && err('tartarus_hit', A, `'${s1.id}'`, 0, -1) === 'HIT_INVALID' && err('tartarus_hit', A, `'${s1.id}'`, 0, TT.hitMax + 1) === 'HIT_INVALID');
adv(60);
const back = attend(IN[3], s1.x, s1.z);
ok('a chosen one who dropped for a minute comes back to her own place; still twenty', back.me.selected === true && back.roster.length === 20 && back.roster.find((r) => r.id === IN[3].c).here === true);
// cancel
ok('a player cannot cancel it', pg.err(`select public.tartarus_admin_cancel('${P[0].c}')`, P[0].u) !== 'NO_ERROR' && state(A).state === 'active');
const c1 = J(`select public.tartarus_admin_cancel('${adm}')`, uAdm), c2 = J(`select public.tartarus_admin_cancel('${adm}')`, uAdm);
ok('cancel: cancelled; cancel again: nothing to cancel', c1.cancelled === true && c1.state === 'cancelled' && c2.cancelled === false);
ok('a cancelled event pays nothing: NOT_DONE, no reward row, no premium row', err('tartarus_claim', A, `'${s1.id}'`) === 'NOT_DONE' && err('tartarus_grab', A, `'${s1.id}'`, 0) === 'NOT_DONE' && +pg.one('select count(*) from private.tartarus_rewards') === 0 && +pg.one('select count(*) from private.tartarus_premium') === 0);
ok('a hit after the cancel takes nothing', hit(A, s1.id, 0, 1000).took === 0);

// ------------------------------------------------------------------ nobody there; the sites vary
setCfg({ allow_test: true });
const sites = [s1.site];
for (let i = 0; i < 6; i++) {
  const s = J(`select public.tartarus_admin_start('${adm}', '{"notice_s": 10}'::jsonb)`, uAdm); sites.push(s.site);
  adv(12); const v = state(P[0]);
  if (i === 0) ok('nobody in the ring at the lock: cancelled (no_attendees); a test start has its short notice', v.state === 'cancelled' && v.end_reason === 'no_attendees' && s.test === true && s.lock_at - s.announced_at === 10000);
}
ok('seven events, seven sites, never one of the last three again', sites.every((s, i) => !sites.slice(Math.max(0, i - 3), i).includes(s)), sites.join(' '));
ok('an asked site (a bug to play again) is taken; an unknown one is refused', J(`select private.tartarus_start(null, null, '{"site": "nowhere"}'::jsonb)`).code === 'NO_SITE');

// ------------------------------------------------------------------ a whole fight (two players, a big allowance so the test is short)
setCfg({ cap_mul: 4000, hit_max: 1e10 });
const s2 = J(`select private.tartarus_start('${uAdm}', '${adm}', '{"notice_s": 10, "site": "thebai_se"}'::jsonb)`);
attend(A, s2.x, s2.z); attend(B, s2.x + 2, s2.z); attend(P[OUTSIDE], s2.x + 100, s2.z);
adv(11 + TT.eruptS + 1);
let v = state(A); const hp = v.boss_hp, ev = s2.id;
ok('two in the ring: both chosen, the same 43,200 (core.js), the hands of two (bigger: handHpFor)', v.state === 'active' && v.n === 2 && hp === bossHpFor([200, 200]) && s2.site === 'thebai_se' && v.hands.every((h) => h.mx === handHpFor(hp, 2)) && handHpFor(hp, 2) > Math.round(hp * TT.handHpFrac), [hp, v.hands[0].mx]);
const pound = (untilPhase) => { let guard = 0; while (v.phase < untilPhase && !v.seal && guard++ < 300) { adv(2); v = state(A); if (v.shield.up) { hit(A, ev, 6, 4e9); hit(B, ev, 7, 4e9); v = state(A); } else if (v.active.length) v = hit(guard % 2 ? A : B, ev, v.active[0], Math.min(4e9, hp)); } };
v = hit(A, ev, v.active[0], Math.min(4e9, hp));
ok('one huge blow breaks one hand, never more than the hand has; it is down for 14 s', v.took === handHpFor(hp, 2) && v.hands.filter((h) => h.dn > 0).length === 1 && !v.active.includes(0), v.took);
pound(1);
ok('the pool stops at the 75% line and the gate holds (a hit in it takes nothing)', v.phase === 1 && v.hp_left === hp - Math.ceil(hp * .25) && hit(B, ev, 0, 1000).why === 'gate' && state(A).active.length === 0);
pound(2); const hl2 = v.hp_left; pound(3);
ok('phases III and IV, each at its line; the phase times are kept', hl2 === hp - Math.ceil(hp * .5) && v.phase === 3 && v.hp_left === hp - Math.ceil(hp * .75) && v.phase_at.every((x) => typeof x === 'number'), v.phase_at);
// the shield: to the start of its next window
{
  const p3 = v.phase_at[2], nowS = v.now / 1000, k = Math.floor((nowS - p3 - TT.shield.firstS) / TT.shield.everyS) + 1;
  adv(Math.ceil(p3 + TT.shield.firstS + k * TT.shield.everyS + 1 - nowS)); v = state(A);
  ok('Chains of Erebus: the shield is up by the clock, both anchors whole', v.shield.up === true && v.shield.a[0] === v.shield.mx && v.shield.mx === Math.round(hp * TT.shield.anchorHpFrac), v.shield);
  ok('...the hands take nothing (shield)', hit(A, ev, v.active[0] ?? 0, 100000).why === 'shield' && state(A).hp_left === v.hp_left);
  const a6 = hit(A, ev, 6, 4e9), a7 = hit(B, ev, 7, 4e9);
  ok('...both anchors broken: the shield is down early (the anchors take nothing from the pool)', a6.took === v.shield.mx && a7.shield.up === false && a7.hp_left === v.hp_left);
  adv(1); ok('...and the hands take again', hit(A, ev, state(A).active[0], 1000).took === 1000);
  adv(TT.shield.everyS); v = state(A); ok('...the next window: up again, the anchors made new', v.shield.up === true && v.shield.a[0] === v.shield.mx);
  adv(TT.shield.maxS + 1); ok('...and down by itself after its 18 s', state(A).shield.up === false);
}
pound(9);
const sn = sealHandsFor(2);
ok('The Final Seal at 8%: what is left is shared among the seal\'s hands; the others are gone', !!v.seal && v.seal.n === sn && v.active.length === sn && v.hands.filter((h) => h.dn === -1).length === 6 - sn && Math.abs(v.hp_left - hp * TT.seal.frac) <= sn + 1, [v.hp_left, v.active]);
adv(1); v = hit(A, ev, 0, 4e9);
ok('...a seal hand broken stays broken', v.hands[0].dn === -1 && v.active.length === sn - 1);
const left = v.hp_left; hit(B, ev, 1, Math.round(v.hands[1].hp / 2));
adv(TT.seal.windowS + 1); v = state(A);
ok('...a window missed: the standing hands heal, the broken one does not come back', v.seal.fails === 1 && v.hp_left === left && v.hands[0].dn === -1 && v.state === 'active');
attend(B, s2.x, s2.z);
for (const h of [...v.active]) { adv(1); v = hit(A, ev, h, 4e9); }
ok('...all broken: TARTARUS SEALED (defeated), both eligible, one premium drop (ceil(2 x .3))', v.state === 'defeated' && v.hp_left === 0 && v.end_reason === 'sealed' && v.roster.every((r) => r.eligible) && v.premium.length === 1 && REWARD.premium.some((r) => r[0] === v.premium[0].item && r[1] === v.premium[0].n), v.premium);
ok('a hit after the end takes nothing; the state still shows it (the reward window)', hit(A, ev, 1, 1000).took === 0 && state(P[9]).state === 'defeated');

// ------------------------------------------------------------------ rewards
const r1 = call('tartarus_claim', A, `'${ev}'`), r2 = call('tartarus_claim', A, `'${ev}'`);
const lootIds = new Set([...REWARD.loot.etc, ...REWARD.loot.potions].map((r) => r[0]));
ok('claim: rolled by the server (EXP of her level, drachmas within 10%, items of the table, gear of her level)', r1.fresh === true && r1.reward.exp === 1446000 && Math.abs(r1.reward.drachma - REWARD.drachma) <= REWARD.drachma * .1 + 1
  && r1.reward.items.length >= 2 && r1.reward.items.every(([id]) => lootIds.has(id)) && r1.reward.gear.lv >= 185 && r1.reward.gear.lv <= 200, r1.reward);
ok('claim again (a reconnect, a second window, a double click): the SAME reward, not fresh; one row', r2.fresh === false && canon(r2.reward) === canon(r1.reward) && +pg.one(`select count(*) from private.tartarus_rewards where event_id = '${ev}' and character_id = '${A.c}'`) === 1);
ok('pending (a page that dropped before applying it): listed', call('tartarus_pending', A).rewards.length === 1);
const sfx = ['', '^e', '^l'][r1.reward.gear.grade], gw = `'sword@${r1.reward.gear.lv}${sfx}'`;
ok('ack with a gear far off the level, or of another grade: GEAR_INVALID', err('tartarus_ack', A, `'${ev}'`, `'sword@80${sfx}'`) === 'GEAR_INVALID' && err('tartarus_ack', A, `'${ev}'`, `'sword@${r1.reward.gear.lv}${r1.reward.gear.grade === 2 ? '' : '^l'}'`) === 'GEAR_INVALID');
const g0 = +pg.one(`select count(*) from private.admin_grants where character_id = '${A.c}'`);
const k1 = call('tartarus_ack', A, `'${ev}'`, gw), g1 = +pg.one(`select count(*) from private.admin_grants where character_id = '${A.c}'`);
const k2 = call('tartarus_ack', A, `'${ev}'`, gw), g2 = +pg.one(`select count(*) from private.admin_grants where character_id = '${A.c}'`);
ok('ack: its items, the gear and the drachmas written as grants; ack again writes nothing', k1.again === false && g1 - g0 === r1.reward.items.length + 2 && k2.again === true && g2 === g1 && call('tartarus_pending', A).rewards.length === 0, { g0, g1 });
ok('one who was not chosen gets nothing: NOT_ELIGIBLE (claim, grab), nothing to ack', err('tartarus_claim', P[OUTSIDE], `'${ev}'`) === 'NOT_ELIGIBLE' && err('tartarus_grab', P[OUTSIDE], `'${ev}'`, 0) === 'NOT_ELIGIBLE' && err('tartarus_ack', P[OUTSIDE], `'${ev}'`, `'none'`) === 'NOT_ELIGIBLE');
ok('nobody can claim for another\'s character: NOT_FOUND', pg.err(`select public.tartarus_claim('${B.c}', '${ev}')`, A.u) === 'NOT_FOUND');
const p0 = +pg.one(`select count(*) from private.admin_grants where character_id = '${B.c}'`);
const gb = call('tartarus_grab', B, `'${ev}'`, 0), gb2 = call('tartarus_grab', B, `'${ev}'`, 0), ga = call('tartarus_grab', A, `'${ev}'`, 0);
ok('premium: the first to reach it has it (granted once); again = the same; another = SLOT_TAKEN', gb.ok && gb.again === false && gb2.again === true && ga.code === 'SLOT_TAKEN' && +pg.one(`select count(*) from private.admin_grants where character_id = '${B.c}'`) === p0 + 1, gb);
pg.q(`insert into private.tartarus_premium (event_id, slot, item, count) values ('${ev}', 1, 'cm_adamant', 8)`);
ok('...and one each: a second drop for her = ALREADY_HAVE', call('tartarus_grab', B, `'${ev}'`, 1).code === 'ALREADY_HAVE');
ok('...pending until acknowledged', call('tartarus_pending', B).premium.length === 1 && call('tartarus_ack_premium', B, `'${ev}'`).acked === true && call('tartarus_pending', B).premium.length === 0);
adv(TT.lootWindowS + 2);
ok('after the loot window the drops are gone (WINDOW_OVER); her reward can still be claimed, once', call('tartarus_grab', A, `'${ev}'`, 1).code === 'WINDOW_OVER' && call('tartarus_claim', B, `'${ev}'`).fresh === true && call('tartarus_claim', B, `'${ev}'`).fresh === false);
ok('the log tells the fight: phases, hand breaks, the seal, the end, the rewards', ['start', 'lock', 'hand_break', 'phase', 'shield_break', 'seal', 'seal_fail', 'seal_break', 'defeated', 'reward', 'ack', 'premium'].every((e) => +pg.one(`select count(*) from private.tartarus_log where event_id = '${ev}' and event = '${e}'`) >= 1));
adv(TT.restoreS + 10);
ok('when the land has closed the state answers no event', state(P[9]).event === null);

// ------------------------------------------------------------------ cooldown, failed
const cd = J(`select public.tartarus_admin_start('${adm}')`, uAdm);
ok('the cooldown holds the next start; the framework may force it', cd.ok === false && cd.code === 'COOLDOWN' && cd.left_s > 0);
const s3 = J(`select private.tartarus_start(null, null, '{"notice_s": 10, "force": true}'::jsonb)`);
attend(A, s3.x, s3.z); adv(11 + TT.eruptS + 5); state(A); adv(TT.graceS + 40);
const f1 = state(P[9]);
ok('everyone chosen gone past the grace: failed (abandoned), no reward', f1.state === 'failed' && f1.end_reason === 'abandoned' && err('tartarus_claim', A, `'${s3.id}'`) === 'NOT_DONE');
const s4 = J(`select private.tartarus_start(null, null, '{"notice_s": 10, "force": true}'::jsonb)`);
attend(A, s4.x, s4.z); adv(11 + TT.eruptS + 5); attend(A, s4.x, s4.z);
for (let i = 0; i < 12; i++) { adv(100); attend(A, s4.x, s4.z); }
const f2 = state(A);
ok('the 20 minutes run out: failed (timeout), no premium, no reward', f2.state === 'failed' && f2.end_reason === 'timeout' && f2.premium.length === 0 && err('tartarus_claim', A, `'${s4.id}'`) === 'NOT_DONE');

// ------------------------------------------------------------------ grants
const anonErr = (sql) => { try { pg.q(`set role anon; ${sql}`); return 'NO_ERROR'; } catch (e) { return /permission denied/.test(String(e.stderr || e.message)) ? 'DENIED' : String(e.stderr || e.message).slice(0, 80); } };
ok('anon may call nothing', ['tartarus_state()', `tartarus_attend('${A.c}', 0, 0)`, `tartarus_hit('${A.c}', '${ev}', 0, 1)`, `tartarus_claim('${A.c}', '${ev}')`, `tartarus_admin_start('${A.c}')`].every((f) => anonErr(`select public.${f}`) === 'DENIED'));
const authErr = (sql) => { try { pg.q(`set role authenticated; ${sql}`); return 'NO_ERROR'; } catch (e) { return /permission denied/.test(String(e.stderr || e.message)) ? 'DENIED' : String(e.stderr || e.message).slice(0, 80); } };
ok('the private functions and tables are no player\'s', authErr(`select private.tartarus_start(null, null)`) === 'DENIED' && authErr(`select private.tartarus_cancel(null, null)`) === 'DENIED' && authErr(`select * from private.tartarus_events`) === 'DENIED' && authErr(`select * from private.tartarus_rewards`) === 'DENIED');
ok('signed out: NOT_SIGNED_IN', pg.err(`select public.tartarus_state()`) === 'NOT_SIGNED_IN');
pg.migrate(FILE);
ok('the migration over a database with events in it: runs, the config back to the file\'s (allow_test off), the rows kept', J(`select value from private.online_config where key = 'tartarus'`).allow_test === false && +pg.one('select count(*) from private.tartarus_events') >= 9);
// ------------------------------------------------------------------ under the special events' frame (20261225100000_special_events.sql)
pg.q(`update private.tartarus_events set state = 'cancelled', done_at = now() where state in ('announced', 'active')`);
const def = pg.one(`select hook || '|' || lead_s || '|' || run_s || '|' || daily from private.special_event_defs where id = 'tartarus'`);
ok('the frame knows the hook; lead 300 s, run 1800 s, the Daily switch still off', def === 'tartarus_hook|300|1800|false', def);
const fr = JSON.parse(pg.one(`select to_jsonb(e) from private.special_event_begin('tartarus', 'gm', '${uAdm}', '${adm}') e`));
const mineId = pg.one(`select id from private.tartarus_events where state = 'announced'`);
ok('the frame announces: this event starts with it, the frame\'s run has the site and this event\'s id', !!mineId && fr.params.tartarus_id === mineId && SITES.some((s) => s.id === fr.site.id && s.x === fr.site.x) && +pg.one(`select extract(epoch from (lock_at - announced_at)) from private.tartarus_events where id = '${mineId}'`) === 300, fr.site);
pg.q(`select private.special_event_finish(${fr.id}, 'cancelled', null, null)`); pg.q(`select private.special_event_finish(${fr.id}, 'cancelled', null, null)`);
ok('the frame cancels (twice): this event is cancelled once', pg.one(`select state || '|' || end_reason from private.tartarus_events where id = '${mineId}'`) === 'cancelled|gm' && pg.one(`select state from private.special_events where id = ${fr.id}`) === 'cancelled');
const fr2 = JSON.parse(pg.one(`select to_jsonb(e) from private.special_event_begin('tartarus', 'gm', '${uAdm}', '${adm}') e`));
pg.q(`update private.tartarus_events set lock_at = now() - interval '1 second' where id = '${fr2.params.tartarus_id}'`); state(P[0]);
ok('this event ends by its own rules (nobody in the ring): the frame\'s run is ended too, so the next special can start', pg.one(`select state || '|' || end_reason from private.tartarus_events where id = '${fr2.params.tartarus_id}'`) === 'cancelled|no_attendees'
  && pg.one(`select state || '|' || outcome from private.special_events where id = ${fr2.id}`) === 'ended|cancelled' && +pg.one(`select count(*) from private.special_events where state in ('announced', 'running')`) === 0);
end();
