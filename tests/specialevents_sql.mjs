// specialevents (Roy 19.11: "/specialevent should open a LIST of the possible EVENTS: TARTARUS and THE GOLDEN GOOSE; these
// specials should appear once a day at a random hour"): the server part on a plain local Postgres (the Supabase stand-in + the
// whole setup.sql, as tests/gmcmds_sql.mjs), migration server/supabase/migrations/20261225100000_special_events.sql:
//   tools      the registry's and the goose sites' SQL blocks agree with their sources; every site point is dry road
//   command    /specialevent: forbidden below admin; the list; start (confirmation, announced, one live run, the same event
//              again answers "already", another one EVENT_BUSY); cancel (and again: nothing); daily on / off; unknown; the audit
//   machine    announced -> running -> ended by the pages' tick, each step told once on chat:global; the secret stays secret
//   schedule   a time per event per day, at least the gap apart, never in a player's answer; due: one start whoever asks;
//              late (nobody was there): a new time, not a run; no time left: missed; another special too close: moved;
//              the daily switch off: not planned; the day counts only when it started
//   goose      a site of the list, not the last ones'; the run stays on its stretch at a goose's speed; the ping (far, near,
//              time near, a jump, another zone, the rate); the panic (x1.12, 3 at most, 4.5 s apart, told); the catch (the
//              first one, too far, after the end); the egg at the end; never both
//   rewards    drachmas once per account and run (a second settle, a second end, a reconnect's tick), the ledger, the
//              catcher's bundle, the idle bystander nothing, a cancelled run nothing, nothing ever taken
//   rates      /startevent starts a rate event as /specialevent did; /specialevent exp 2 no longer does
//   PG_USER=pgse PG_PORT=9761 node tests/specialevents_sql.mjs   (needs the Postgres 16 server binaries and root; skipped without)
// Prints one line per check and "SPECIALEVENTS SQL: n passed, m failed"; exits 1 on any failure.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
process.env.PG_USER ||= 'pgse'; process.env.PG_PORT ||= '9761';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { startPg, pgAvailable, TEST_COMPLETE_PROFILES } = await import('./sql/pg.mjs');
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' && !cond ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 600) : ''}`); return !!cond; };
const done = () => { console.log(`SPECIALEVENTS SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };

// ------------------------------------------------------------------ tools (no database)
const tool = (f) => { try { return execFileSync('node', [path.join(ROOT, f), '--check'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch (e) { return 'FAILED ' + (e.stderr || e.message); } };
const tr = tool('tools/gm/make-registry-sql.mjs'), ts = tool('tools/events/make-goose-sites.mjs');
ok('tools: the registry\'s SQL block agrees with registry.js (the migration and setup.sql)', /the SQL agrees/.test(tr), tr);
ok('tools: the goose sites\' SQL block agrees with the terrain (the migration and setup.sql)', /the SQL agrees/.test(ts), ts);
const GS = await import('../tools/events/make-goose-sites.mjs');
const sites = GS.buildSites();
const step = (s) => s.pts.slice(1).map((q, i) => Math.hypot(q[0] - s.pts[i][0], q[1] - s.pts[i][1]));
ok('tools: 8 sites or more, each a 90 m stretch of dry road (a point every 5 m of road, every point on a road and above water)', sites.length >= 8
  && sites.every((s) => s.pts.length === 19 && s.pts.every((q) => GS.pointOk(q[0], q[1])) && step(s).every((d) => d > 4.3 && d < 5.2)), sites.map((s) => [s.id, s.pts.length]));

if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); done(); }
const pg = await startPg({ db: process.env.PG_DB || 'specialevents_test', upTo: '0' });
pg.migrate('../setup.sql');
pg.q(TEST_COMPLETE_PROFILES);
pg.q(`do $$ begin if to_regclass('private.invite_config') is not null then update private.invite_config set required = false; end if; end $$;`);
// (the stand-in's realtime.send keeps nothing: here it keeps what the server tells the pages)
pg.q(`create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $f$ insert into realtime.messages (payload, event, topic, private) values ($1, $2, $3, $4) $f$`);
// a ping at the goose's own place of this moment + dx (one call: the machine here is slow, and the goose runs 5.4 m/s);
// after: her last ping was so many seconds ago (null: as it is; -1: none)
pg.q(`create or replace function public.__gp(p_id bigint, p_dx numeric, p_catch boolean, p_after numeric) returns jsonb language plpgsql as $f$
declare e private.special_events; g numeric[];
begin
  delete from private.rate_buckets where key like 'goose:%';
  select * into e from private.special_events where id = p_id;
  g := private.goose_pos(e.params -> 'path', extract(epoch from clock_timestamp() - e.started_at) * 1000 - (e.params ->> 'reveal_ms')::numeric);
  if p_after = -1 then update private.goose_part set last_at = null where instance_id = p_id and account_id = auth.uid();
  elsif p_after is not null then update private.goose_part set last_at = clock_timestamp() - make_interval(secs => p_after), x = g[1] + p_dx, z = g[2] where instance_id = p_id and account_id = auth.uid(); end if;
  return public.goose_ping(p_id, g[1] + p_dx, g[2], p_catch) || jsonb_build_object('gx', g[1], 'gz', g[2]);
end $f$`);
const gpn = (u, id, dx, c = false, after = null) => J(`select public.__gp(${id}, ${dx}, ${c}, ${after == null ? 'null' : after})`, u);
// (the test holds a run's end back: thirty real seconds pass quickly on a loaded machine)
const hold = (id) => pg.q(`update private.special_events set ends_at = now() + interval '30 minutes' where id = ${id}`);
const pgq = (s) => `'${String(s).replace(/'/g, "''")}'`;
const J = (sql, u) => JSON.parse(pg.one(sql, u));
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const char = (u, name) => pg.one(`select (public.create_character('${name}', '${LOOK}'::jsonb)).id`, u);
const enter = (u, c, zone = 'elaia') => pg.q(`insert into private.rt_active (account_id, character_id, at) values ('${u}', '${c}', now()) on conflict (account_id) do update set character_id = excluded.character_id, at = excluded.at;
  insert into public.social_presence (character_id, seen_at, zone) values ('${c}', now(), '${zone}') on conflict (character_id) do update set seen_at = now(), zone = '${zone}'`);
const exec = (u, line, nonce = null) => J(`select public.gm_exec(${pgq(line)}, '{}'::jsonb, ${nonce ? `'${nonce}'` : 'null'}, null)`, u);
const fresh = () => pg.q('delete from private.rate_buckets');
const confirmed = (u, line) => { fresh(); const a = exec(u, line); if (a.error !== 'CONFIRM') return { first: a }; return { ...exec(u, line, a.nonce), first: a }; };
const tick = (u) => J('select public.special_event_tick()', u);
const told = (k) => +pg.one(`select count(*) from realtime.messages where event = 'special_event' and topic = 'chat:global' and payload ->> 'k' = '${k}'`);
const row = (id) => J(`select to_jsonb(s) from private.special_events s where s.id = ${id}`);
const purse = (c) => +pg.one(`select drachma from public.characters where id = '${c}'`);
const ping = (u, id, x, z, c = false) => { fresh(); return J(`select public.goose_ping(${id}, ${x}, ${z}, ${c})`, u); };
const shift = (id, secs) => pg.q(`update private.special_events set announced_at = announced_at - interval '${secs} seconds', started_at = started_at - interval '${secs} seconds', ends_at = ends_at - interval '${secs} seconds' where id = ${id}`);
const wipe = () => pg.q(`delete from private.special_event_plan; delete from private.special_events; delete from realtime.messages`);
pg.q(`update private.online_config set value = value || '{"burst": 1000, "per_s": 100}'::jsonb where key = 'gm'`);
// (the day's schedule off until its own part: the command and the goose are tested without it)
const daily = (on) => pg.q(`update private.online_config set value = value || '{"daily": ${on}}'::jsonb where key = 'special_events'`);
daily(false);

const uP = user('sepl'), uG = user('segm'), uA = user('seadmin'), uQ = user('seq'), uI = user('seidle');
const P = char(uP, 'Phaidra'), G = char(uG, 'Lykon'), A = char(uA, 'Adam'), Q = char(uQ, 'Dolon'), I = char(uI, 'Arete');
for (const [u, c] of [[uP, P], [uG, G], [uA, A], [uQ, Q], [uI, I]]) enter(u, c);
pg.q(`update public.characters set role = 'gm' where id = '${G}'; update public.characters set role = 'admin' where id = '${A}'; update public.characters set level = 20 where id in ('${P}', '${Q}', '${I}')`);
enter(uA, A);

// ------------------------------------------------------------------ the command
fresh();
ok('command: a player and a GM may not use /specialevent (FORBIDDEN)', exec(uP, '/specialevent').error === 'FORBIDDEN' && exec(uG, '/specialevent golden_goose').error === 'FORBIDDEN');
const l0 = exec(uA, '/specialevent');
ok('command: /specialevent with no words: the list (tartarus and golden_goose, idle, the goose daily, tartarus not)', l0.ok && l0.data.list === true && l0.data.events.map((e) => e.id).join() === 'tartarus,golden_goose'
  && l0.data.events.every((e) => e.state === 'idle') && l0.data.events[1].daily === true && l0.data.events[0].daily === false && l0.data.tz === 'Asia/Jerusalem', l0);
ok('command: an unknown event: EVENT_UNKNOWN; the old rate words mean nothing here any more (/specialevent exp 2 30)', exec(uA, '/specialevent kraken').error === 'EVENT_UNKNOWN' && exec(uA, '/specialevent exp 2 30').error === 'EVENT_UNKNOWN'
  && +pg.one('select count(*) from private.gm_events') === 0);
fresh();
const s1 = exec(uA, '/specialevent golden_goose');
ok('command: /specialevent golden_goose asks for the confirmation first; nothing is announced yet', s1.error === 'CONFIRM' && s1.preview.event === 'golden_goose' && s1.preview.starts_in_s === 60
  && +pg.one('select count(*) from private.special_events') === 0, s1);
const s2 = exec(uA, '/specialevent golden_goose', s1.nonce);
const id1 = s2.data?.instance;
ok('command: confirmed: one run, announced (60 s ahead, 32 s long), by this admin, told to every page once', s2.ok && s2.data.started && !s2.data.already && s2.data.e.state === 'announced' && s2.data.e.event === 'golden_goose'
  && Math.abs(s2.data.e.starts - Date.now() - 60000) < 20000 && s2.data.e.ends - s2.data.e.starts === 32000 && row(id1).by_char === A && told('announce') === 1, s2);
const s3 = confirmed(uA, '/specialevent start golden_goose');
ok('command: the same event again: the same run ("already"), no confirmation, nothing started or told twice', s3.first.ok && s3.first.data.already === true && s3.first.data.instance === id1
  && +pg.one('select count(*) from private.special_events') === 1 && told('announce') === 1, s3);
fresh();
ok('command: another event while one is live: EVENT_BUSY (never two at once)', exec(uA, '/specialevent tartarus').error === 'EVENT_BUSY');
ok('command: the index itself refuses a second live row', pg.err(`insert into private.special_events (event_id, state, source, started_at, ends_at) values ('tartarus', 'announced', 'gm', now(), now())`) !== 'NO_ERROR');
const st1 = exec(uA, '/specialevent status');
ok('command: /specialevent status: the goose announced, with its times', st1.ok && st1.data.status && st1.data.events[1].state === 'announced' && st1.data.events[1].instance === id1 && st1.data.events[1].starts > Date.now(), st1.data);
const es = exec(uG, '/eventstatus');
ok('command: /eventstatus (a GM) names the live special too', es.ok && es.data.special?.id === id1 && Array.isArray(es.data.events), es.data);
const c1 = exec(uA, '/specialevent cancel');
ok('command: /specialevent cancel: the run is cancelled, told once, the list idle again', c1.ok && c1.data.cancelled && c1.data.ended === 1 && row(id1).state === 'cancelled' && row(id1).outcome === 'cancelled'
  && row(id1).ended_by === uA && told('cancel') === 1 && c1.data.events[1].state === 'idle', c1);
const c2 = exec(uA, '/specialevent cancel golden_goose');
ok('command: cancel again: nothing to cancel, nothing told again', c2.ok && c2.data.cancelled && c2.data.ended === 0 && told('cancel') === 1, c2);
const d1 = exec(uA, '/specialevent daily tartarus on'), d2 = exec(uA, '/specialevent daily golden_goose off');
ok('command: /specialevent daily <event> on|off sets the switch; a wrong word: USAGE; an unknown event: EVENT_UNKNOWN', d1.ok && d1.data.on === true && d1.data.events[0].daily === true && d2.ok && d2.data.events[1].daily === false
  && exec(uA, '/specialevent daily tartarus maybe').error === 'USAGE' && exec(uA, '/specialevent daily kraken on').error === 'EVENT_UNKNOWN', [d1, d2]);
exec(uA, '/specialevent daily tartarus off'); exec(uA, '/specialevent daily golden_goose on');
ok('command: every one is in the gm audit (the chain holds) and the events\' own log', +pg.one(`select count(*) from private.gm_audit where command = 'specialevent' and result = 'ok'`) >= 8 && +pg.one('select private.gm_audit_broken()') === 0
  && pg.one(`select string_agg(action, ',' order by id) from private.special_event_log where instance_id = ${id1}`) === 'announce,cancel');
ok('command: a player cannot call the private parts (special_event_cmd, special_event_begin, goose_settle)', pg.one(`select has_function_privilege('authenticated', 'private.special_event_begin(text, text, uuid, uuid, jsonb)', 'execute') or has_function_privilege('authenticated', 'private.goose_settle(bigint)', 'execute') or has_function_privilege('anon', 'public.special_event_tick()', 'execute') or has_function_privilege('anon', 'public.goose_ping(bigint, numeric, numeric, boolean)', 'execute')`) === 'f');

// ------------------------------------------------------------------ the machine + the goose
wipe();
const g1 = confirmed(uA, '/specialevent golden_goose'), id2 = g1.data.instance, r0 = row(id2);
const siteIds = sites.map((s) => s.id);
ok('goose: the announcement names a site of the list and the first point; the run itself is the server\'s secret', siteIds.includes(r0.site.id) && r0.site.place === r0.site.id && Array.isArray(r0.params.from) && !('path' in r0.params)
  && Array.isArray(r0.secret.path) && !JSON.stringify(g1.data.e).includes('secret') && !('path' in g1.data.e.params), r0.params);
const S = sites.find((s) => s.id === r0.site.id), path0 = r0.secret.path;
const onRoad = (q) => S.pts.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < .06);
const speeds = path0.slice(1).map((q, i) => { const d = Math.hypot(q[0] - path0[i][0], q[1] - path0[i][1]), dt = (q[2] - path0[i][2]) / 1000; return d < .01 ? 0 : d / dt; }).filter((v) => v > 0);
ok('goose: the run: every point on the stretch, from its middle, 5.4 m/s between points, longer than the chase at its fastest (30 s x 1.38)', path0.every(onRoad) && path0[0][2] === 0
  && Math.hypot(path0[0][0] - S.pts[9][0], path0[0][1] - S.pts[9][1]) < .06 && speeds.every((v) => Math.abs(v - 5.4) < .15) && path0.at(-1)[2] >= 30000 * 1.38, [speeds.slice(0, 4), path0.at(-1)]);
const tk0 = tick(uP);
ok('machine: a page\'s tick before the time: the announced run, as it is (no path)', tk0.live?.id === id2 && tk0.live.state === 'announced' && !('path' in tk0.live.params) && tk0.last == null && Math.abs(tk0.now - Date.now()) < 20000, tk0);
shift(id2, 61);
const tk1 = tick(uP), tk1b = tick(uQ);
ok('machine: past its time, the first tick makes it run (the path is public now), told once whoever asks', tk1.live?.state === 'running' && Array.isArray(tk1.live.params.path) && tk1b.live?.state === 'running' && told('run') === 1, tk1.live);
const pathAt = (pth, t) => { let a = pth[0]; if (t <= a[2]) return [a[0], a[1]]; for (let i = 1; i < pth.length; i++) { const b = pth[i]; if (t <= b[2]) { const k = b[2] > a[2] ? (t - a[2]) / (b[2] - a[2]) : 1; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; } a = b; } return [a[0], a[1]]; };
const gp = (t) => pg.one(`select private.goose_pos((select params -> 'path' from private.special_events where id = ${id2}), ${t})`).replace(/[{}]/g, '').split(',').map(Number);
ok('goose: private.goose_pos is the same walk the pages do (between two points, by time)', [0, 777, 5000, 12345, 29999].every((t) => { const a = gp(t), b = pathAt(path0, t); return Math.hypot(a[0] - b[0], a[1] - b[1]) < .02; }));
pg.q(`update private.special_events set params = params || '{"reveal_ms": 600000}'::jsonb where id = ${id2}`);
ok('goose: a ping before the chase (the reveal): NOT_YET', ping(uP, id2, path0[0][0], path0[0][1]).error === 'NOT_YET');
pg.q(`update private.special_events set params = params || '{"reveal_ms": 2000}'::jsonb where id = ${id2}`);
shift(id2, 3); hold(id2); // into the chase
const far = gpn(uP, id2, 40);
ok('goose: a page 40 m away: not near, nothing counted', far.ok && far.near === false && +pg.one(`select count(*) from private.goose_part where instance_id = ${id2}`) === 0, far);
const n1 = gpn(uP, id2, 9);
ok('goose: 9 m away: near, counted from now (0 ms yet, not eligible), no panic', n1.ok && n1.near && n1.ms === 0 && n1.eligible === false && n1.boosted === false && row(id2).params.boosts === 0, n1);
const n2 = gpn(uP, id2, 9, false, 2);
ok('goose: 2 s later, still near: about 2000 ms near', n2.ok && n2.ms >= 1990 && n2.ms <= 2200 && !n2.eligible, n2);
pg.q(`update private.goose_part set last_at = clock_timestamp() - interval '1 second' where instance_id = ${id2}`);
const jump = ping(uP, id2, n2.gx + 9, n2.gz + 80);
ok('goose: a jump of 80 m in a second is refused, nothing added', (jump.error === 'TOO_FAST' || jump.near === false) && +pg.one(`select ms from private.goose_part where instance_id = ${id2} and account_id = '${uP}'`) === n2.ms, jump);
const n3 = gpn(uP, id2, 9, false, 2.4);
ok('goose: 4 s near in all: eligible', n3.ok && n3.eligible === true && n3.ms >= 4000, n3);
const n4 = gpn(uP, id2, 9, false, 30);
ok('goose: a ping half a minute after the last one adds nothing (she was away)', n4.ok && n4.ms === n3.ms, n4);
enter(uQ, Q, 'r.cave-1');
ok('goose: a player the server knows to be in a cave (or cells away) cannot be "near" (TOO_FAR)', gpn(uQ, id2, 1).error === 'TOO_FAR' && (enter(uQ, Q, 'w.0.0'), gpn(uQ, id2, 1)).error === 'TOO_FAR');
const cell = (v) => Math.floor((v + 5018) / 1000);
enter(uQ, Q, `w.${cell(S.x)}.${cell(S.z)}`);
fresh(); pg.q(`insert into private.rate_buckets (key, credit, at) values ('goose:${uQ}', 0, now()) on conflict (key) do update set credit = 0, at = now()`);
const rl = J(`select public.goose_ping(${id2}, ${path0[0][0]}, ${path0[0][1]}, false)`, uQ);
ok('goose: the pings are rate limited per account (RATE)', rl.error === 'RATE', rl);
// the panic
const tBefore = row(id2).params.path;
const b1 = gpn(uQ, id2, 3);
const p1 = row(id2).params;
ok('goose: someone within 4 m: the goose panics: boost 1, x1.12, the rest of the run re-timed, told to every page (upd)', b1.ok && b1.boosted === true && p1.boosts === 1 && Math.abs(p1.mult - 1.12) < 1e-6 && told('upd') === 1
  && p1.path.at(-1)[2] < tBefore.at(-1)[2] && p1.path.length === tBefore.length + 1, [b1, p1.mult]);
const sp1 = p1.path.slice(1).map((q, i) => { const d = Math.hypot(q[0] - p1.path[i][0], q[1] - p1.path[i][1]), dt = (q[2] - p1.path[i][2]) / 1000; return [p1.path[i][2], d < .01 ? 0 : d / dt, q[2]]; }).filter((v) => v[1] > 0);
ok('goose: before the panic 5.4 m/s, after it 6.05 m/s; the place it was at that moment did not move', sp1.filter((v) => v[2] <= p1.boost_ms).every((v) => Math.abs(v[1] - 5.4) < .2) && sp1.filter((v) => v[0] >= p1.boost_ms + 400).every((v) => Math.abs(v[1] - 6.048) < .3)
  && (() => { const a = pathAt(tBefore, p1.boost_ms), b = pathAt(p1.path, p1.boost_ms); return Math.hypot(a[0] - b[0], a[1] - b[1]) < .05; })(), sp1.slice(0, 14));
const b2 = gpn(uQ, id2, 3);
ok('goose: again at once: no second panic inside 4.5 s', b2.ok && b2.boosted === false && row(id2).params.boosts === 1, b2);
for (let i = 0; i < 3; i++) { pg.q(`update private.special_events set params = params || jsonb_build_object('boost_ms', (params ->> 'boost_ms')::numeric - 5000) where id = ${id2}`); gpn(uQ, id2, 3, false, -1); }
const p3 = row(id2).params;
ok('goose: at most 3 panics, never past x1.38', p3.boosts === 3 && p3.mult <= 1.38 + 1e-9 && p3.mult > 1.37 && told('upd') === 3, [p3.boosts, p3.mult]);
// the catch
const k0 = gpn(uQ, id2, 8, true, -1);
ok('goose: a grab from 8 m: not a catch (the run goes on)', k0.ok && k0.caught === false && row(id2).state === 'running' && row(id2).outcome == null, k0);
const dr = { P: purse(P), Q: purse(Q), I: purse(I) };
const k1 = gpn(uQ, id2, 1.5, true, -1);
const r1 = row(id2);
ok('goose: a grab from 1.5 m: CAUGHT: the run ends at once, the catcher is named, told once (end), no egg', k1.ok && k1.caught === true && k1.e.state === 'ended' && r1.state === 'ended' && r1.outcome === 'caught'
  && r1.params.catcher.id === Q && r1.params.catcher.name === 'Dolon' && !('egg' in r1.params) && told('end') === 1, k1);
const coins = (lv, k) => Math.round(k * 1.5 * (2 + 1.2 * lv));
ok('rewards: the one who was near 4 s gets the participation drachmas (8 kills\' coins at level 20: 312); the catcher, who came late, gets them and the catch (624)', purse(P) - dr.P === coins(20, 8) && coins(20, 8) === 312 && purse(Q) - dr.Q === 624 && r1.params.rewarded === 2, [purse(P) - dr.P, purse(Q) - dr.Q]);
ok('rewards: each is told on her own channel (special_reward), and the reward ledger has them (dr_srv, goose)', +pg.one(`select count(*) from realtime.messages where event = 'special_reward' and topic in ('player:${P}', 'player:${Q}')`) === 2
  && +pg.one(`select coalesce(sum(amount), 0) from private.reward_ledger where src = 'goose' and kind = 'dr_srv'`) === 936);
const k2 = ping(uP, id2, k1.gx, k1.gz, true);
ok('goose: a grab after the end changes nothing (NOT_ACTIVE, the outcome stands)', k2.ok === false && k2.error === 'NOT_ACTIVE' && k2.e.outcome === 'caught' && row(id2).params.catcher.id === Q, k2);
pg.q(`select private.goose_settle(${id2}); select private.special_event_finish(${id2}, 'ended', 'egg', null); select private.goose_hook(${id2}, 'end')`);
ok('rewards: settled again, ended again, the hook again: not one drachma more, nothing told again', purse(P) - dr.P === 312 && purse(Q) - dr.Q === 624 && told('end') === 1 && row(id2).outcome === 'caught'
  && +pg.one(`select count(*) from private.special_event_rewards where instance_id = ${id2}`) === 3);
const tkM = tick(uQ), tkI = tick(uI);
ok('rewards: a page that comes back learns what it got from its tick (mine), and only its own; the run that just ended is "last"', tkM.live == null && tkM.last?.id === id2 && tkM.mine.length === 2 && tkM.mine.reduce((s, m) => s + m.drachma, 0) === 624
  && tkI.mine.length === 0, tkM);

// the egg: nobody catches it
wipe();
const g2 = confirmed(uA, '/specialevent golden_goose'), id3 = g2.data.instance;
ok('goose: the next run is at another site (never one of the last two)', row(id3).site.id !== r0.site.id || sites.length < 2, [row(id3).site.id, r0.site.id]);
pg.q(`delete from private.special_events where id = ${id3}; delete from realtime.messages`);
const seen = new Set(); let prev2 = [];
let repeat = false;
for (let i = 0; i < 8; i++) { const e = J(`select to_jsonb(private.special_event_begin('golden_goose', 'gm', null, null, '{}'::jsonb))`); if (prev2.includes(e.site.id)) repeat = true; prev2 = [e.site.id, ...prev2].slice(0, 2); seen.add(e.site.id); pg.q(`update private.special_events set state = 'ended', ended_at = now() - interval '1 day' where id = ${e.id}`); }
ok('goose: 8 runs: several sites, never one of the two before it', seen.size >= 3 && !repeat, [...seen]);
pg.q(`delete from realtime.messages`);
const g3 = confirmed(uA, '/specialevent golden_goose'), id4 = g3.data.instance;
const S4 = sites.find((s) => s.id === row(id4).site.id);
enter(uP, P, `w.${cell(S4.x)}.${cell(S4.z)}`); enter(uI, I, `w.${cell(S4.x)}.${cell(S4.z)}`);
hold(id4); shift(id4, 61); tick(uP); shift(id4, 3); hold(id4);
gpn(uP, id4, 10); gpn(uI, id4, 10); gpn(uP, id4, 10, false, 2.4); const e3 = gpn(uP, id4, 10, false, 2.4);
const dr2 = { P: purse(P), I: purse(I), A: purse(A) };
pg.q(`update private.special_events set ends_at = started_at + interval '32 seconds' where id = ${id4}`); shift(id4, 40);
const lateGrab = gpn(uP, id4, 1, true);
const r4 = row(id4);
ok('goose: the 30 s pass with no catch: the grab that comes after is too late, the run ends with the EGG (once), where the goose stood', e3.eligible === true && lateGrab.ok === false && lateGrab.error === 'NOT_ACTIVE' && r4.state === 'ended' && r4.outcome === 'egg'
  && Array.isArray(r4.params.egg) && !('catcher' in r4.params) && told('end') === 1 && S4.pts.some((p) => Math.hypot(p[0] - r4.params.egg[0], p[1] - r4.params.egg[1]) < 5.1), [lateGrab, r4.params.egg]);
tick(uP); tick(uI); tick(uA);
ok('rewards: the egg: the one who chased gets the participation drachmas once; the bystander who pinged once and the admin far away get nothing; nobody loses a coin', purse(P) - dr2.P === 312 && purse(I) === dr2.I && purse(A) === dr2.A
  && told('end') === 1 && +pg.one(`select count(*) from private.special_event_rewards where instance_id = ${id4}`) === 1 && +pg.one(`select count(*) from public.characters where drachma < 0`) === 0, [purse(P) - dr2.P, purse(I) - dr2.I]);
// a cancelled chase gives nothing
wipe();
const g5 = confirmed(uA, '/specialevent golden_goose'), id5 = g5.data.instance, S5 = sites.find((s) => s.id === row(id5).site.id);
enter(uP, P, `w.${cell(S5.x)}.${cell(S5.z)}`);
hold(id5); shift(id5, 64); tick(uP); hold(id5);
{ gpn(uP, id5, 6); pg.q(`update private.goose_part set ms = 9000 where instance_id = ${id5}`); }
const dr3 = purse(P); fresh();
const cx = exec(uA, '/specialevent cancel');
ok('rewards: a chase cancelled half way: cancelled, no outcome but "cancelled", no reward to anyone', cx.ok && cx.data.ended === 1 && row(id5).state === 'cancelled' && purse(P) === dr3 && +pg.one(`select count(*) from private.special_event_rewards where instance_id = ${id5}`) === 0, [cx, row(id5).state, purse(P) - dr3]);
shift(id5, 100); tick(uP);
ok('machine: a cancelled run is never ended again by a later tick', row(id5).state === 'cancelled' && told('end') === 0, [row(id5).state, told('end')]);

// tartarus (its own rules: private.tartarus_hook, 20261227100000_tartarus_event.sql; tests/tartarus_sql.mjs): announced 5 minutes with its site,
// running, its own params kept and told, ended by time
wipe();
const t1 = confirmed(uA, '/specialevent tartarus'), idT = t1.data.instance;
ok('machine: tartarus: announced 300 s ahead, 30 minutes long, its site and its own event in the run', t1.ok && t1.first.preview.starts_in_s === 300 && t1.data.e.ends - t1.data.e.starts === 1800000 && typeof t1.data.e.site.x === 'number' && !!t1.data.e.params.tartarus_id, t1.data.e);
pg.q(`select private.special_event_patch(${idT}, '{"phase": 2, "boss_hp": 0.5}'::jsonb)`);
ok('machine: an event keeps params of its own (special_event_patch): stored, told (upd), in every page\'s tick', row(idT).params.phase === 2 && told('upd') === 1 && tick(uP).live.params.boss_hp === 0.5);
shift(idT, 301); const tT = tick(uP); shift(idT, 1801); const tT2 = tick(uG);
ok('machine: running at its time, ended at its end (outcome none), each told once', tT.live.state === 'running' && tT2.live == null && tT2.last.state === 'ended' && tT2.last.outcome == null && told('run') === 1 && told('end') === 1, tT2);

// ------------------------------------------------------------------ the day's schedule
wipe(); daily(true);
pg.q(`update private.special_event_defs set daily = true`);
const tz = 'Asia/Jerusalem';
const plan = () => J(`select coalesce(jsonb_agg(to_jsonb(p) order by p.event_id), '[]'::jsonb) from private.special_event_plan p where p.day = (now() at time zone '${tz}')::date`);
const dayLeftMin = +pg.one(`select extract(epoch from ((((now() at time zone '${tz}')::date + 1)::timestamp at time zone '${tz}') - now())) / 60`);
const tkS = tick(uP);
let pl = plan();
const ms = (s) => new Date(s).getTime();
if (dayLeftMin > 260) {
  ok('schedule: the first tick of the day draws a time for each daily event, today, in the future, 2 hours or more apart', pl.length === 2 && pl.every((p) => p.status === 'planned' && ms(p.planned_at) > Date.now())
    && Math.abs(ms(pl[0].planned_at) - ms(pl[1].planned_at)) >= 120 * 60000 - 1000, pl);
} else ok(`schedule: (little of the day is left here: ${Math.round(dayLeftMin)} min; the two times are drawn only when 2 hours apart fits)`, pl.length === 2, pl);
ok('schedule: a player\'s tick tells nothing of the plan (no time, no plan, nothing live)', tkS.live == null && !/plann|plan"/.test(JSON.stringify(tkS)), tkS);
const adm = exec(uA, '/specialevent status').data;
ok('schedule: the admin\'s list shows today\'s time of each ("scheduled")', adm.events.every((e) => (e.state === 'scheduled' && e.planned > Date.now()) || e.plan === 'missed'), adm.events);
// times are random: 30 fresh draws are not one value, and spread over the day
pg.q(`delete from private.special_event_plan`);
const draws = [];
for (let i = 0; i < 30; i++) draws.push(+pg.one(`select extract(epoch from private.special_event_draw('golden_goose', current_date, now(), now() + interval '24 hours', interval '2 hours'))`));
ok('schedule: the time is random (30 draws: 30 different times, spread over more than 12 hours)', new Set(draws).size === 30 && Math.max(...draws) - Math.min(...draws) > 12 * 3600);
// a fixed plan: the goose is due now, tartarus in 3 hours
const setPlan = (ev, at, extra = '') => pg.q(`insert into private.special_event_plan (event_id, day, planned_at) values ('${ev}', (now() at time zone '${tz}')::date, ${at}) on conflict (event_id, day) do update set planned_at = excluded.planned_at, status = 'planned', instance_id = null, rolls = 0, note = null ${extra}`);
wipe(); setPlan('golden_goose', `now() - interval '20 seconds'`); setPlan('tartarus', `now() + interval '3 hours'`);
const a1 = tick(uP), a2 = tick(uQ), a3 = tick(uG);
ok('schedule: due: the first tick starts it (source daily), the next ones start nothing more: one run, one announcement, the day counted', a1.live?.event === 'golden_goose' && a1.live.source === 'daily' && a2.live.id === a1.live.id && a3.live.id === a1.live.id
  && +pg.one('select count(*) from private.special_events') === 1 && told('announce') === 1 && plan().find((p) => p.event_id === 'golden_goose').status === 'started', plan());
// the other one falls due while this one is live, and then inside the gap after it: moved, not started
setPlan('tartarus', `now() - interval '5 seconds'`);
tick(uP);
let pt = plan().find((p) => p.event_id === 'tartarus');
if (dayLeftMin > 135) ok('schedule: another special due while one is live: not started, a new time at least 2 hours after it', pt.status === 'planned' && pt.rolls === 1 && ms(pt.planned_at) > Date.now() + 119 * 60000 && +pg.one('select count(*) from private.special_events') === 1, pt);
else ok('schedule: another special due while one is live: not started; too little of the day is left here for a new time: missed', pt.status === 'missed' && +pg.one('select count(*) from private.special_events') === 1, pt);
// nobody was in the world at its time: the first page that comes later draws a new time; it did not run
wipe(); setPlan('golden_goose', `now() - interval '45 minutes'`); setPlan('tartarus', `now() + interval '5 hours'`);
const lt = tick(uP); pt = plan().find((p) => p.event_id === 'golden_goose');
if (dayLeftMin > 20) ok('schedule: its time passed with nobody in the world (45 minutes ago): it does NOT run now; a new time later today', lt.live == null && pt.status === 'planned' && pt.rolls === 1 && ms(pt.planned_at) > Date.now() + 170000, pt);
else ok('schedule: its time passed with nobody in the world and the day is nearly over: missed, not run', lt.live == null && pt.status === 'missed', pt);
// nobody online by the server's count: not started either
wipe(); setPlan('golden_goose', `now() - interval '10 seconds'`); setPlan('tartarus', `now() + interval '5 hours'`);
pg.q(`update public.social_presence set seen_at = now() - interval '1 day'`);
const nb = tick(uP);
ok('schedule: nobody in the world by the server\'s count: nothing starts', nb.live == null && plan().find((p) => p.event_id === 'golden_goose').status !== 'started', plan());
pg.q(`update public.social_presence set seen_at = now()`);
// no time left today
wipe(); setPlan('golden_goose', `now() - interval '45 minutes'`); setPlan('tartarus', `now() + interval '5 hours'`);
pg.q(`update private.online_config set value = value || jsonb_build_object('to_h', 0) where key = 'special_events'`);
tick(uP); pt = plan().find((p) => p.event_id === 'golden_goose');
ok('schedule: late and no time left in the day: missed (that day has no run; nothing started)', pt.status === 'missed' && +pg.one('select count(*) from private.special_events') === 0, pt);
pg.q(`update private.online_config set value = value || jsonb_build_object('to_h', 24) where key = 'special_events'`);
// yesterday's missed day does not hold today back
wipe(); pg.q(`insert into private.special_event_plan (event_id, day, planned_at) values ('golden_goose', (now() at time zone '${tz}')::date - 1, now() - interval '20 hours')`);
tick(uP);
ok('schedule: a day that passed unplayed is closed as missed, and today gets its own time', pg.one(`select status from private.special_event_plan where day = (now() at time zone '${tz}')::date - 1`) === 'missed' && plan().length === 2);
// the switch
wipe(); fresh();
exec(uA, '/specialevent daily tartarus off'); tick(uP);
ok('schedule: the daily switch off: that event gets no time today', plan().map((p) => p.event_id).join() === 'golden_goose', plan());
setPlan('golden_goose', `now() + interval '1 hour'`); fresh();
const off = exec(uA, '/specialevent daily golden_goose off');
ok('schedule: switched off after its time was drawn: today\'s time is dropped ("off"), and a due tick starts nothing', off.data.events[1].plan === 'off' && off.data.events[1].state === 'idle'
  && (pg.q(`update private.special_event_plan set planned_at = now() - interval '5 seconds'`), tick(uP)).live == null);
fresh();
const on = exec(uA, '/specialevent daily golden_goose on');
if (dayLeftMin > 20) ok('schedule: switched on again: a new time for today at once', on.data.events[1].state === 'scheduled' && on.data.events[1].planned > Date.now(), on.data.events[1]);
else ok('schedule: switched on again with the day nearly over: no time today', on.data.events[1].plan === 'missed', on.data.events[1]);
daily(false); wipe(); pg.q(`delete from private.special_event_plan`); tick(uP);
ok('schedule: the master switch off (online_config special_events.daily): no plan at all', plan().length === 0);
// a GM start does not use up the day
daily(true); wipe(); setPlan('golden_goose', `now() + interval '6 hours'`, ''); 
const gm1 = confirmed(uA, '/specialevent golden_goose');
ok('schedule: an admin\'s own start is not the day\'s run: the plan stays planned', gm1.ok && plan().find((p) => p.event_id === 'golden_goose').status === 'planned');
daily(false);

// ------------------------------------------------------------------ the rate events kept their commands
wipe(); fresh();
const rt1 = confirmed(uA, '/startevent exp 2 30 Double EXP');
ok('rates: /startevent exp 2 30 starts the rate event as /specialevent used to (confirmation, x2 on the server\'s EXP limits)', rt1.ok && rt1.name === 'startevent' && rt1.data.started && +pg.one(`select private.gm_event_mult('exp')`) === 2 && rt1.first.error === 'CONFIRM', rt1);
fresh();
const rt2 = exec(uA, '/startevent'), rt3 = exec(uA, '/startevent off');
ok('rates: /startevent (what runs), /startevent off (ends it); /exprate and /endevent as before', rt2.ok && rt2.data.status && rt2.data.events.length === 1 && rt3.ok && rt3.data.stopped && rt3.data.ended === 1
  && confirmed(uA, '/exprate 3 15').ok && (fresh(), exec(uA, '/endevent')).data.ended === 1, [rt2, rt3]);
ok('rates: a GM may not /startevent', (fresh(), exec(uG, '/startevent exp 2 5')).error === 'FORBIDDEN');

// ------------------------------------------------------------------ run again
pg.migrate('20261225100000_special_events.sql');
ok('migration: run again: the switches, the plan and the runs are kept; the two events and the 12 sites are there once', +pg.one('select count(*) from private.special_event_defs') === 2 && +pg.one('select count(*) from private.goose_sites') === sites.length
  && pg.one(`select daily from private.special_event_defs where id = 'golden_goose'`) === 't');
done();
