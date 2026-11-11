// HERCULES' third-party program check on the server (server/supabase/migrations/20261211120000_hercules_scan.sql): every
// migration on a plain local Postgres (tests/sql/pg.mjs; skipped when there is none), then hercules_scan_report():
//   * signed in only; a malformed report refused (INFO_INVALID): only a signature id, a level, how and when are taken;
//   * stored once per account and signature per throttle_s, at most hour_max rows an hour; old rows pruned;
//   * a 'block' tool adds a low client flag ('client_tool') that never bans or kicks; a 'warn' one adds none;
//   * players cannot read the table or the GM board; the migration can be run again.
//   node tests/hercules_scan_sql.mjs        Env: PG_DB (default hercules_scan_test), PG_USER / PG_PORT (tests/sql/pg.mjs)
import { startPg, pgAvailable } from './sql/pg.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const J = (o) => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;

if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
else {
  const pg = await startPg({ db: process.env.PG_DB || 'hercules_scan_test' });
  ok('the migration applies on a fresh database, after the HERCULES one', pg.files.indexOf('20261211120000_hercules_scan.sql') > pg.files.findIndex((f) => /_hercules\.sql$/.test(f)));
  const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
  const info = (o = {}) => ({ sig: 'cheat-engine', level: 'block', how: 'title', when: 'pre-online', list: '2026.11.11', launcher: '1.7.5', hercules: '1.1.0', platform: 'win32-x64', ...o });
  const report = (uid, o) => pg.one(`select public.hercules_scan_report(${J(o)})`, uid);
  const rows = (uid) => +pg.one(`select count(*) from private.hercules_scan_hits where account_id = '${uid}'`);
  const u = user('perseus'), v = user('andromeda');

  ok('not signed in: refused', pg.err(`select public.hercules_scan_report(${J(info())})`) === 'NOT_SIGNED_IN');
  for (const [what, bad] of [['no signature', info({ sig: undefined })], ['a signature that is not an id', info({ sig: 'C:\\Tools\\ce.exe' })], ['an unknown level', info({ level: 'ban' })],
    ['an unknown moment', info({ when: 'campaign' })], ['a how that is free text', info({ how: 'window title: Cheat Engine 7.5' })], ['not an object', [1]], ['a huge report', info({ pad: 'x'.repeat(2000) })]]) {
    ok(`malformed (${what}): INFO_INVALID`, pg.err(`select public.hercules_scan_report(${J(bad)})`, u) === 'INFO_INVALID');
  }
  ok('malformed reports store nothing', rows(u) === 0);

  ok('a match: stored', report(u, info({ procs: ['chrome.exe', 'secret.exe'] })) === 't');
  const row = JSON.parse(pg.one(`select to_jsonb(h) - 'id' - 'at' - 'account_id' from private.hercules_scan_hits h where account_id = '${u}'`));
  ok('the record holds only the signature, level, how, moment and versions (an extra field such as a process list is dropped)',
    JSON.stringify(Object.keys(row).sort()) === JSON.stringify(['hercules', 'how', 'launcher', 'level', 'list', 'phase', 'platform', 'sig']) && row.sig === 'cheat-engine' && row.phase === 'pre-online' && row.how === 'title', row);
  ok('the same signature again within throttle_s: answered, not stored', report(u, info()) === 'f' && rows(u) === 1);
  ok('another signature: stored', report(u, info({ sig: 'fiddler', level: 'warn', how: 'process', when: 'online' })) === 't' && rows(u) === 2);

  const flags = (uid) => pg.q(`select kind || '|' || severity || '|' || source || '|' || (detail ->> 'sig') from private.anticheat_flags where account_id = '${uid}'`);
  ok('a blocking tool: one low client flag (client_tool) on the anticheat record; a warn tool: none', JSON.stringify(flags(u)) === JSON.stringify(['client_tool|low|client|cheat-engine']), flags(u));
  ok('never a ban or a kick', pg.one(`select count(*) from private.anticheat_kicks where account_id = '${u}'`) === '0');

  // the hour cap and pruning
  pg.q(`update private.online_config set value = value || '{"throttle_s": 0, "hour_max": 3}' where key = 'hercules_scan'`);
  for (let i = 0; i < 5; i++) report(v, info({ sig: 'artmoney' }));
  ok('at most hour_max rows an hour per account', rows(v) === 3, rows(v));
  pg.q(`update private.hercules_scan_hits set at = now() - interval '100 days' where account_id = '${v}'`);
  report(v, info({ sig: 'x64dbg' }));
  ok('rows older than keep_days are pruned when the account reports again', rows(v) === 1 && pg.one(`select sig from private.hercules_scan_hits where account_id = '${v}'`) === 'x64dbg');

  ok('players cannot read the record or the GM board, nor call the helper; only signed-in players may report',
    pg.one(`select has_table_privilege('authenticated', 'private.hercules_scan_hits', 'select')`) === 'f'
    && pg.one(`select has_table_privilege('authenticated', 'private.hercules_scan_board', 'select')`) === 'f'
    && pg.one(`select has_function_privilege('authenticated', 'private.hercules_scan_num(text, numeric)', 'execute')`) === 'f'
    && pg.one(`select has_function_privilege('authenticated', 'public.hercules_scan_report(jsonb)', 'execute')`) === 't'
    && pg.one(`select has_function_privilege('anon', 'public.hercules_scan_report(jsonb)', 'execute')`) === 'f');
  const b = pg.q(`select username || '|' || sig || '|' || level || '|' || hits from private.hercules_scan_board where account_id = '${u}' order by sig`);
  ok('the GM board: per account and signature, with the level and the count', JSON.stringify(b) === JSON.stringify(['perseus|cheat-engine|block|1', 'perseus|fiddler|warn|1']), b);

  pg.migrate('20261211120000_hercules_scan.sql');
  ok('the migration runs again safely and keeps the tuned config and the rows', pg.one(`select value ->> 'hour_max' from private.online_config where key = 'hercules_scan'`) === '3' && rows(u) === 2);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
