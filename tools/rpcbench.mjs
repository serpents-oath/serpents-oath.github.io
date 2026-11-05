// Server cost of the online game's steady calls (perf-online 05.11), on a LOCAL Postgres only (tests/sql/pg.mjs: every
// migration on a fresh database; never the live project). Each player, while playing, calls:
//   social_state     every 20 s (js/online/social/rules.js POLL_MS): marks her online, reads party / guild / friends / invites
//   report_progress  at most every 10 s with saves, else every 60 s (js/online/progress.js)
//   save_character_world  at most every 15 s (js/online/play.js), with her whole world record
//   rt_who           when other players come into view (up to 64 ids a call; js/online/realtime.js), rt_guilds likewise
// This makes PLAYERS characters (in parties of 4 and one guild, friends with each other), then times each call N times
// inside the database (plpgsql loop, clock_timestamp: the function's own time, no network, no PostgREST) and prints the
// mean, p95 and max per call, and what that makes per second for PLAYERS online at those rates.
//   node tools/rpcbench.mjs                 PLAYERS=60 N=200 WORLD=<a world record .json> (default: a synthetic ~30 KB one)
// Needs root and /usr/lib/postgresql/16/bin (as the *_sql tests). The database is perf_bench (dropped and made again).
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { startPg, pgAvailable } from '../tests/sql/pg.mjs';

if (!pgAvailable()) { console.log('rpcbench: no local Postgres here (skipped)'); process.exit(0); }
const PLAYERS = +(process.env.PLAYERS || 60), N = +(process.env.N || 200);
const pg = await startPg({ db: 'perf_bench' });
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";
// a world record: the one given, else a synthetic one of the usual shape and size (inventory, quests, flags, the map's fog)
let world = process.env.WORLD && existsSync(process.env.WORLD) ? readFileSync(process.env.WORLD, 'utf8') : null;
if (!world) {
  const items = {}; for (let i = 0; i < 120; i++) items['item_' + i] = 1 + (i % 7);
  const flags = {}; for (let i = 0; i < 300; i++) flags['flag_' + i] = true;
  world = JSON.stringify({ v: 1, hero: { level: 30, exp: 12345, items, gear: { body: 'item_1', head: 'item_2' } }, quests: { done: Array.from({ length: 80 }, (_, i) => 'q' + i) }, flags, fog: 'x'.repeat(12000) });
}
console.log(`rpcbench: ${PLAYERS} players, ${N} calls each kind, world record ${world.length} bytes`);

// players: users, characters, their signing keys (rt_hello), parties of 4, one guild, friends in a ring
const ids = [], uids = [];
for (let i = 0; i < PLAYERS; i++) {
  const u = pg.one(`insert into auth.users (email, raw_user_meta_data) values ('bench${i}@x.invalid', '{"username":"bench${i}"}') returning id`);
  const c = pg.one(`select (public.create_character('Bench${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, u);
  uids.push(u); ids.push(c);
  pg.q(`select public.rt_hello('${c}', '${('BHx' + i + 'k'.repeat(87)).slice(0, 87)}')`, u);
}
pg.q(`insert into public.parties (id, leader_id) select gen_random_uuid(), x from unnest(array[${ids.filter((_, i) => i % 4 === 0).map(lit).join(',')}]::uuid[]) x;
  insert into public.party_members (party_id, character_id) select p.id, c from public.parties p, unnest(array[${ids.map(lit).join(',')}]::uuid[]) with ordinality t(c, n)
    where p.leader_id = (array[${ids.map(lit).join(',')}]::uuid[])[((n - 1) / 4) * 4 + 1];`);
try {
  pg.q(`insert into public.guilds (name, name_norm, leader_id, emblem_v, fee_paid) values ('Benchers', 'benchers', '${ids[0]}', 1, 0)`);
  pg.q(`insert into public.guild_members (guild_id, character_id, rank) select (select id from public.guilds where name_norm = 'benchers'), c, case when c = '${ids[0]}' then 'leader' else 'member' end from unnest(array[${ids.map(lit).join(',')}]::uuid[]) c`);
} catch (e) { console.log('  (no guild:', String(e.stderr || e.message).split('\n')[0].slice(0, 120) + ')'); }
pg.q(`insert into public.friends (character_id, friend_id) select a, b from unnest(array[${ids.map(lit).join(',')}]::uuid[]) with ordinality t(a, n), lateral (select (array[${ids.map(lit).join(',')}]::uuid[])[(n % ${PLAYERS}) + 1] b) q on conflict do nothing`);
pg.q(`update public.characters set world = ${lit(world)}::jsonb where id = any (array[${ids.map(lit).join(',')}]::uuid[])`);

// one call kind, N times, inside the database (the players taking turns): mean, p95 and max ms per call. (psql writes
// the result NOTICE to stderr)
function measure(name, body, perMin) {
  const sql = `set test.uid = '${uids[0]}';\ndo $b$ declare t0 timestamptz; d float8[] := '{}'; i int; k int; v int; u uuid[] := array[${uids.map(lit).join(',')}]::uuid[]; c uuid[] := array[${ids.map(lit).join(',')}]::uuid[];
    begin
      for i in 1..${N} loop
        k := ((i - 1) % ${PLAYERS}) + 1;
        perform set_config('test.uid', (u[k])::text, false);
        t0 := clock_timestamp();
        ${body}
        d := d || extract(epoch from clock_timestamp() - t0) * 1000;
      end loop;
      raise notice 'R %', (select json_build_object('mean', round(avg(x)::numeric, 3), 'p95', round((percentile_cont(.95) within group (order by x))::numeric, 3), 'max', round(max(x)::numeric, 3)) from unnest(d) x);
    end $b$;`;
  const r = spawnSync('psql', ['-h', '/home/' + (process.env.PG_USER || 'pgt'), '-p', String(process.env.PG_PORT || 9749), '-U', 'postgres', '-d', pg.db, '-v', 'ON_ERROR_STOP=1'], { input: sql, encoding: 'utf8' });
  const m = /R (\{.*\})/.exec(r.stderr || '');
  if (!m) { console.log(`  ${name.padEnd(22)} ERROR ${(r.stderr || '').split('\n').find((l) => /ERROR/.test(l)) || r.stderr?.slice(0, 200)}`); return; }
  const o = JSON.parse(m[1]), load = perMin ? (o.mean * perMin / 60 * PLAYERS) : null;
  console.log(`  ${name.padEnd(22)} mean ${String(o.mean).padStart(7)} ms  p95 ${String(o.p95).padStart(7)}  max ${String(o.max).padStart(7)}${load != null ? `   x ${perMin}/min x ${PLAYERS} players = ${load.toFixed(1)} ms of DB time a second` : ''}`);
}
measure('social_state', `perform public.social_state(c[k], 'w.5.5');`, 3);
measure('rt_who (64 ids)', `perform * from public.rt_who(c[1:least(64, ${PLAYERS})]);`, null);
measure('rt_guilds (64 ids)', `perform * from public.rt_guilds(c[1:least(64, ${PLAYERS})]);`, null);
measure('report_progress', `perform public.report_progress(c[k], 1, (i % 50)::bigint, 10, null::bigint, null::bigint, null::uuid);`, 1);
measure('save_character_world', `select rev into v from public.characters where id = c[k]; perform public.save_character_world(c[k], (select world from public.characters where id = c[k]), v);`, 4);
const bytes = pg.one(`select octet_length(public.social_state('${ids[1]}', 'w.5.5')::text)`, uids[1]);
console.log(`  social_state reply: ${bytes} bytes (guild of ${PLAYERS}, party of 4, 1 friend) = ${(bytes * 3 * 60 / 1e6).toFixed(2)} MB an hour per player`);
console.log(`  (per player: social_state 3/min, report_progress ~1/min (up to 6 with saves), save_character_world up to 4/min)`);
const sz = pg.q(`select pg_size_pretty(pg_total_relation_size('public.characters')), pg_size_pretty(pg_total_relation_size('public.social_presence')), pg_size_pretty(pg_database_size(current_database()))`);
console.log('  sizes after: characters, social_presence, database =', sz.join(' '));
