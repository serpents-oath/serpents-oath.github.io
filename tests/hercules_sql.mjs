// HERCULES Anti-Cheat on the server (server/supabase/migrations/20261110200000_hercules.sql): every migration on a plain
// local Postgres (tests/sql/pg.mjs; skipped when there is none), then hercules_attest():
//   * signed in only; a malformed report refused (INFO_INVALID); only the check names kept (no paths, no tokens);
//   * the answer: ok with the server's min_version and protocol; an older HERCULES or another protocol -> ok false (VERSION /
//     PROTOCOL), which the launcher shows as the version-mismatch screen; the minimum is a config row (no code change);
//   * one row per account per throttle_s, old rows pruned; players cannot read the table or the GM board;
//   * the migration can be run again.
//   node tests/hercules_sql.mjs        Env: PG_DB (default hercules_test), PG_USER / PG_PORT (tests/sql/pg.mjs)
import { startPg, pgAvailable } from './sql/pg.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const J = (o) => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;

if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
else {
  const pg = await startPg({ db: process.env.PG_DB || 'hercules_test' });
  ok('the HERCULES migration applies on a fresh database, after the anticheat (only later files, e.g. the character roles, follow it)', pg.files.indexOf(pg.files.find((f) => /_hercules\.sql$/.test(f))) > pg.files.indexOf('20261110180000_anticheat_rules.sql') && pg.files.slice(pg.files.findIndex((f) => /_hercules\.sql$/.test(f)) + 1).every((f) => /_character_roles\.sql$/.test(f)), pg.files.slice(-3));
  const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
  const info = (o = {}) => ({ version: '1.0.0', protocol: 1, launcher: '1.3.0', platform: 'win32-x64', mode: 'online', game_round: 40, serial: 7000, checks: [{ name: 'files', ok: true }, { name: 'runtime', ok: true }], ...o });
  const attest = (uid, o) => JSON.parse(pg.one(`select public.hercules_attest(${J(o)})`, uid));
  const rows = (uid) => +pg.one(`select count(*) from private.hercules_attestations where account_id = '${uid}'`);
  const u = user('theseus');

  ok('not signed in: refused', pg.err(`select public.hercules_attest(${J(info())})`) === 'NOT_SIGNED_IN');
  for (const [what, bad] of [['no version', info({ version: undefined })], ['a version that is not one', info({ version: '1.0' })], ['a protocol that is not a number', info({ protocol: '1' })], ['an unknown mode', info({ mode: 'god' })], ['not an object', [1, 2]]]) {
    ok(`malformed (${what}): INFO_INVALID`, pg.err(`select public.hercules_attest(${J(bad)})`, u) === 'INFO_INVALID');
  }
  ok('a huge report: INFO_INVALID', pg.err(`select public.hercules_attest(${J(info({ pad: 'x'.repeat(5000) }))})`, u) === 'INFO_INVALID');
  ok('malformed reports store nothing', rows(u) === 0);

  let r = attest(u, info({ checks: [{ name: 'files', ok: true, path: 'C:\\Users\\me' }, { name: 'runtime', ok: 'yes' }, 'junk', { token: 'secret' }] }));
  ok('a current HERCULES: ok, with min_version, protocol and the server time', r.ok === true && r.min_version === '1.0.0' && r.protocol === 1 && !!r.server_time && r.reason === null, r);
  const row = JSON.parse(pg.one(`select to_jsonb(a) from private.hercules_attestations a where account_id = '${u}'`));
  ok('the record: version, launcher, platform, mode, round, serial', row.ok && row.version === '1.0.0' && row.launcher === '1.3.0' && row.platform === 'win32-x64' && row.mode === 'online' && row.game_round === 40 && row.serial === 7000, row);
  ok('only check names and a strict ok are kept (no paths, no tokens, junk dropped)', JSON.stringify(row.checks) === JSON.stringify([{ ok: true, name: 'files' }, { ok: false, name: 'runtime' }]), row.checks);
  r = attest(u, info());
  ok('within throttle_s: answered, not stored again', r.ok === true && rows(u) === 1);
  pg.q(`update private.hercules_attestations set at = now() - interval '40 days' where account_id = '${u}'`);
  attest(u, info({ mode: 'campaign' }));
  ok('after throttle_s: stored; rows older than keep_days pruned', rows(u) === 1 && pg.one(`select mode from private.hercules_attestations where account_id = '${u}'`) === 'campaign');

  // the minimum version, from the config
  pg.q(`update private.online_config set value = value || '{"min_version": "1.2.0", "throttle_s": 0}' where key = 'hercules'`);
  r = attest(u, info({ version: '1.1.9' }));
  ok('an older HERCULES than min_version: ok false, reason VERSION, the minimum named', r.ok === false && r.reason === 'VERSION' && r.min_version === '1.2.0', r);
  ok('versions compare as numbers (1.10.0 is newer than 1.2.0)', attest(u, info({ version: '1.10.0' })).ok === true);
  r = attest(u, info({ protocol: 2 }));
  ok('another runtime protocol: ok false, reason PROTOCOL', r.ok === false && r.reason === 'PROTOCOL', r);
  ok('refusals are recorded too (for the GMs)', +pg.one(`select count(*) from private.hercules_attestations where account_id = '${u}' and not ok`) === 2);

  // nobody but the database reads it
  ok('players cannot read the attestations or the GM board, nor call the private helpers',
    pg.one(`select has_table_privilege('authenticated', 'private.hercules_attestations', 'select')`) === 'f'
    && pg.one(`select has_table_privilege('authenticated', 'private.hercules_board', 'select')`) === 'f'
    && pg.one(`select has_function_privilege('authenticated', 'private.hercules_cfg(text, text)', 'execute')`) === 'f'
    && pg.one(`select has_function_privilege('authenticated', 'public.hercules_attest(jsonb)', 'execute')`) === 't'
    && pg.one(`select has_function_privilege('anon', 'public.hercules_attest(jsonb)', 'execute')`) === 'f');
  const b = pg.q(`select username || '|' || version || '|' || attestations from private.hercules_board where account_id = '${u}'`);
  ok('the GM board: the latest attestation per account, with the count', b.length === 1 && /^theseus\|/.test(b[0]), b);
  ok('a client report still goes through ac_client_report and never bans (integrity, low, source client)', (() => {
    pg.q(`select public.ac_client_report('integrity', ${J({ source: 'hercules', when: 'pre-launch', part: 'hercules', files: [{ path: 'hercules/hercules-badge.png', problem: 'hash' }] })})`, u);
    return pg.one(`select severity || '|' || source from private.anticheat_flags where account_id = '${u}' and kind = 'client_integrity'`) === 'low|client'
      && pg.one(`select count(*) from private.anticheat_kicks where account_id = '${u}'`) === '0';
  })());
  // run again: safe, the config kept
  pg.migrate(pg.files.at(-1));
  ok('the migration runs again safely and keeps the tuned config', pg.one(`select value ->> 'min_version' from private.online_config where key = 'hercules'`) === '1.2.0' && rows(u) >= 1);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
