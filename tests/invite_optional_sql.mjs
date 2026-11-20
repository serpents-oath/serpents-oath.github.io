// 20261230100000_invite_optional.sql (Roy 20.11: no invitation code is needed to register, for now) on a plain local
// Postgres (tests/sql/pg.mjs; skipped when there is none). The migrations up to the one before it are applied with the
// codes ON (as the live project is), then the file itself, then the codes are turned on and off again:
//   * before: legal_info() does not say invite_required; an email sign-up with no code is refused; a Google account waits;
//   * after: legal_info() says invite_required = false (and still the terms version and the minimum age; anon may ask);
//     an email sign-up with no code works; the Google account that waited is let in (needs_invite false) and is ready
//     once its details are filled in, with no code; the codes that exist are untouched;
//   * update private.invite_config set required = true: legal_info() says true and sign-up is refused again;
//   * the file can be run again.
//   node tests/invite_optional_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' && !cond ? '  ' + JSON.stringify(info) : ''}`); };
const lit = (v) => `'${String(v).replace(/'/g, "''")}'`;
if (!pgAvailable()) ok('sql: (skipped: no local Postgres)', true);
else {
  const FILE = '20261230100000_invite_optional.sql';
  const pg = await startPg({ db: 'invite_optional_test', upTo: '20261230099999', invites: true, completeProfiles: false });
  const api = (uid, sql) => `set request.jwt.claims = '${JSON.stringify(uid ? { role: 'authenticated', sub: uid } : { role: 'anon' })}'; set role ${uid ? 'authenticated' : 'anon'}; ${sql}`;
  const call = (uid, sql) => pg.q(api(uid, sql), uid), err = (uid, sql) => pg.err(api(uid, sql), uid);
  const J = (uid, sql) => JSON.parse(call(uid, sql).filter((l) => l.startsWith('{') || l.startsWith('['))[0]);
  const signup = (email, meta, app = '{"provider":"email"}') => pg.err(`insert into auth.users (email, raw_user_meta_data, raw_app_meta_data) values (${lit(email)}, ${lit(JSON.stringify(meta))}, ${lit(app)})`);
  const idOf = (email) => pg.one(`select id from auth.users where email = ${lit(email)}`);
  const TV = pg.one(`select private.legal() ->> 'terms_version'`);
  const full = (u, code) => ({ username: u, birth_date: '2000-05-05', gender: 'female', terms_version: TV, ...(code === undefined ? {} : { invite_code: code }) });

  // ---- before the file: the codes are on
  ok('before: legal_info() does not say invite_required (an old server)', !('invite_required' in J(null, `select public.legal_info()`)));
  ok('before: an email sign-up with no code is refused', signup('early@x.com', full('early1')) === 'INVITE_REQUIRED');
  const code = pg.one(`select code from public.invite_new(1, 'kept')`);
  ok('before: a Google account is made and waits for a code', signup('g@x.com', { sub: '1', iss: 'google' }, '{"provider":"google"}') === 'NO_ERROR');
  const G = idOf('g@x.com');
  ok('before: ... needs_invite, not ready', J(G, `select public.account_status()`).needs_invite === true && J(G, `select public.account_status()`).ready === false);

  // ---- the file
  pg.migrate(FILE);
  const li = J(null, `select public.legal_info()`);
  ok('after: legal_info() says invite_required = false, to anyone (anon)', li.invite_required === false, li);
  ok('after: ... and still the terms version and the minimum age', li.terms_version === TV && li.min_age === 13 && Object.keys(li).length === 3, li);
  ok('after: ... to a signed-in account too', J(G, `select public.legal_info()`).invite_required === false);
  ok('after: an email sign-up with no code works', signup('open@x.com', full('openone')) === 'NO_ERROR' && pg.one(`select count(*) from public.profiles where username = 'openone'`) === '1');
  ok('after: ... and is ready', J(idOf('open@x.com'), `select public.account_status()`).ready === true);
  ok('after: the old game sign-up (a username only) works too', signup('beta1@x.com', { username: 'beta1' }) === 'NO_ERROR');
  let s = J(G, `select public.account_status()`);
  ok('after: the Google account that waited is let in by itself (needs_invite false; its details are still missing)', s.needs_invite === false && s.ready === false && s.problem === 'NO_PROFILE', s);
  s = J(G, `select public.complete_profile('Gaia_g', '2000-05-05', 'female', ${lit(TV)})`);
  ok('after: ... and is ready once its details are filled in, with no code', s.ready === true && s.needs_invite === false, s);
  ok('after: a new Google account needs no code', signup('g2@x.com', { sub: '2', iss: 'google' }, '{"provider":"google"}') === 'NO_ERROR' && J(idOf('g2@x.com'), `select public.account_status()`).needs_invite === false);
  ok('after: the codes are untouched (the system stays)', pg.one(`select count(*) from private.invite_codes where code = ${lit(code)} and used_by is null`) === '1');
  ok('after: anon still cannot read the switch or make codes', err(null, `select * from private.invite_config`) !== 'NO_ERROR' && err(null, `select * from public.invite_new(1)`) !== 'NO_ERROR');

  // ---- back on with one line
  pg.q(`update private.invite_config set required = true`);
  ok('on again: legal_info() says invite_required = true', J(null, `select public.legal_info()`).invite_required === true);
  ok('on again: an email sign-up with no code is refused', signup('shut@x.com', full('shutone')) === 'INVITE_REQUIRED');
  ok('on again: ... and a good code opens it', signup('shut@x.com', full('shutone', code)) === 'NO_ERROR');
  // (what the file's header says: an account made while the codes were off has no code, so it waits for one again)
  ok('on again: an account made while the codes were off needs a code again', J(idOf('open@x.com'), `select public.account_status()`).needs_invite === true);
  pg.q(`insert into private.invite_grandfathered (account_id) select id from auth.users on conflict do nothing`);
  ok('on again: ... unless Roy lets the existing accounts in first (the line in the header)', J(idOf('open@x.com'), `select public.account_status()`).ready === true && J(G, `select public.account_status()`).ready === true);

  // ---- the file again
  pg.migrate(FILE);
  ok('the file can be run again (the codes are off again)', J(null, `select public.legal_info()`).invite_required === false && signup('again@x.com', full('againone')) === 'NO_ERROR');
  console.log(`\nINVITE OPTIONAL SQL: ${pass} passed, ${fail} failed`);
}
process.exit(fail ? 1 : 0);
