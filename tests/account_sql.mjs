// The account at the launcher, on the server (server/supabase/migrations/20261109160000_account_profile.sql): every
// migration on a plain local Postgres (tests/sql/pg.mjs; skipped when there is none), WITHOUT the test fixture that
// finishes every account, then:
//   * the sign-up trigger's three kinds of account: the old in-game one (synthetic address), the launcher's registration
//     (a real address with birth date, gender and the accepted terms, all checked: under 13, no terms, a bad gender, a
//     taken username are refused), Google / Facebook (no profile, never refused);
//   * complete_profile(): the age gate (13), the terms (current version only), the gender, the username for an OAuth
//     account (rules, taken), the birth date locked once stored; account_status();
//   * row level security: a player reads and edits only their own profile row, and only its gender directly;
//   * the online game's locks for an account that is not ready: no characters readable, none created, none entering the
//     world (rt_hello); all open once it is finished; new terms close them again until accepted;
//   * login_email(): the address only with the right password, nothing for a wrong one or an unknown name, the try limit.
//   node tests/account_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const lit = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const isoYearsAgo = (y, dDays = 0) => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - y); d.setUTCDate(d.getUTCDate() + dDays); return d.toISOString().slice(0, 10); };

if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
else {
  const pg = await startPg({ db: process.env.PG_DB || 'account_test', completeProfiles: false });
  const TV = pg.one(`select private.legal() ->> 'terms_version'`);
  ok('the legal settings: the terms version and the minimum age of 13', TV === '2026-10-30' && pg.one(`select (public.legal_info() ->> 'min_age')`) === '13', TV);
  const signup = (email, meta, app = {}, pw = null) => pg.err(`insert into auth.users (email, raw_user_meta_data, raw_app_meta_data, encrypted_password) values (${lit(email)}, ${lit(JSON.stringify(meta))}, ${lit(JSON.stringify(app))}, ${pw ? `extensions.crypt(${lit(pw)}, extensions.gen_salt('bf', 4))` : 'null'})`);
  const idOf = (email) => pg.one(`select id from auth.users where email = ${lit(email)}`);
  const prof = (id) => { const r = pg.one(`select coalesce(username,'')||'|'||coalesce(birth_date::text,'')||'|'||coalesce(gender,'')||'|'||coalesce(terms_version,'')||'|'||(terms_accepted_at is not null) from public.profiles where id = '${id}'`); return r || null; };

  // ---- the sign-up trigger
  ok('old in-game account (synthetic address): made, without the new details', signup('oldie@players.serpents-oath.invalid', { username: 'oldie' }, { provider: 'email' }, 'oldie-pass-1') === 'NO_ERROR'
    && prof(idOf('oldie@players.serpents-oath.invalid')) === 'oldie||||false');
  ok('old rule kept: a username that is not the address\'s, without a full registration, is refused', signup('bob@players.serpents-oath.invalid', { username: 'mallory' }) === 'USERNAME_MISMATCH');
  const reg = (email, o = {}) => signup(email, { username: 'newbie', birth_date: isoYearsAgo(20), gender: 'female', terms_version: TV, ...o }, { provider: 'email' }, 'newbie-pass-1');
  ok('registration: under 13 is refused', reg('kid@example.com', { username: 'kiddo', birth_date: isoYearsAgo(13, 1) }) === 'TOO_YOUNG');
  ok('registration: exactly 13 today is taken', reg('teen@example.com', { username: 'teen13', birth_date: isoYearsAgo(13) }) === 'NO_ERROR');
  ok('registration: no terms accepted is refused', reg('a1@example.com', { username: 'noterms', terms_version: '' }) === 'TERMS_REQUIRED');
  ok('registration: an old terms version is refused', reg('a2@example.com', { username: 'oldterms', terms_version: '2020-01-01' }) === 'TERMS_OUTDATED');
  ok('registration: a gender outside the list is refused', reg('a3@example.com', { username: 'badgen', gender: 'x' }) === 'GENDER_INVALID');
  ok('registration: a birth date that is not a date is refused', reg('a4@example.com', { username: 'baddate', birth_date: '2001-02-30' }) === 'BIRTH_DATE_INVALID');
  ok('registration: a bad username is refused', reg('a5@example.com', { username: '1abc' }) === 'USERNAME_INVALID');
  ok('registration: a real address with everything: made, complete, the terms time stored', reg('newbie@example.com') === 'NO_ERROR'
    && prof(idOf('newbie@example.com')) === `newbie|${isoYearsAgo(20)}|female|${TV}|true`);
  ok('registration: a username taken (any case) is refused', reg('n2@example.com', { username: 'NEWBIE' }) === 'USERNAME_TAKEN');
  ok('Google sign-up: no profile, not refused', signup('g.user@gmail.com', { sub: '1234', iss: 'https://accounts.google.com', name: 'G User', email: 'g.user@gmail.com' }, { provider: 'google', providers: ['google'] }) === 'NO_ERROR' && prof(idOf('g.user@gmail.com')) === null);
  ok('Facebook sign-up (provider not yet set on insert): no profile, not refused', signup('f.user@example.com', { provider_id: '998', name: 'F User', username: '!!bad!!' }, {}) === 'NO_ERROR' && prof(idOf('f.user@example.com')) === null);
  ok('Facebook sign-up with provider set and a username of its own that breaks our rules: still not refused', signup('f2.user@example.com', { username: '!!', sub: '77' }, { provider: 'facebook' }) === 'NO_ERROR' && prof(idOf('f2.user@example.com')) === null);
  ok('an email sign-up with no username at all is still refused', signup('nobody@example.com', {}, { provider: 'email' }) === 'USERNAME_INVALID');

  const OLD = idOf('oldie@players.serpents-oath.invalid'), NEW = idOf('newbie@example.com'), G = idOf('g.user@gmail.com');
  const status = (uid) => JSON.parse(pg.one('select public.account_status()', uid));
  ok('account_status: the old account is not ready (no birth date)', (() => { const s = status(OLD); return s.has_profile && !s.ready && s.problem === 'BIRTH_DATE_INVALID' && s.min_age === 13; })(), status(OLD));
  ok('account_status: the registered account is ready', status(NEW).ready === true);
  ok('account_status: the Google account has no profile yet', (() => { const s = status(G); return !s.has_profile && !s.ready && s.problem === 'NO_PROFILE'; })());

  // ---- the online game's locks (an account that is not ready)
  const mk = (uid, name) => pg.err(`select public.create_character(${lit(name)}, '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)`, uid);
  ok('not ready: no character can be made (PROFILE_INCOMPLETE)', mk(OLD, 'Oldhero') === 'PROFILE_INCOMPLETE');
  ok('ready: a character is made', mk(NEW, 'Newhero') === 'NO_ERROR');
  // a character the old account had before the change (made directly, as before the migration)
  pg.q(`alter table public.characters disable trigger characters_account_ready; insert into public.characters (account_id, slot, name, name_norm, hp, mp, appearance) values ('${OLD}', 0, 'Veteran', 'veteran', 100, 50, '{"v":1,"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'); alter table public.characters enable trigger characters_account_ready;`);
  const seen = (uid) => +pg.one('set role authenticated; select count(*) from public.characters', uid);
  ok('not ready: its own characters cannot be read (the character select shows none)', seen(OLD) === 0);
  ok('ready: its own characters are read, and only its own', seen(NEW) === 1);
  const VET = pg.one(`select id from public.characters where name_norm = 'veteran'`);
  const KEY = 'k'.repeat(87);
  ok('not ready: the character cannot enter the world (rt_hello)', pg.err(`select public.rt_hello('${VET}', '${KEY}')`, OLD) === 'PROFILE_INCOMPLETE');

  // ---- complete_profile
  const cp = (uid, u, b, g, t) => pg.err(`select public.complete_profile(${lit(u)}, ${lit(b)}::date, ${lit(g)}, ${lit(t)})`, uid);
  ok('finish: under 13 is refused', cp(OLD, null, isoYearsAgo(12), 'male', TV) === 'TOO_YOUNG');
  ok('finish: the terms are required', cp(OLD, null, isoYearsAgo(30), 'male', null) === 'TERMS_REQUIRED');
  ok('finish: the gender is required', cp(OLD, null, isoYearsAgo(30), null, TV) === 'GENDER_INVALID');
  ok('finish: a birth date in the future is refused', cp(OLD, null, '2999-01-01', 'male', TV) === 'BIRTH_DATE_INVALID');
  ok('finish: signed out is refused', cp(null, null, isoYearsAgo(30), 'male', TV) === 'NOT_SIGNED_IN');
  ok('finish: the old account is finished (its username kept, the one sent ignored)', cp(OLD, 'ignored', isoYearsAgo(30), 'male', TV) === 'NO_ERROR' && prof(OLD) === `oldie|${isoYearsAgo(30)}|male|${TV}|true`);
  ok('finish: the birth date cannot be changed afterwards', cp(OLD, null, isoYearsAgo(40), 'male', TV) === 'BIRTH_DATE_LOCKED');
  ok('finished: its characters are readable again and it enters the world', seen(OLD) === 1 && pg.err(`select public.rt_hello('${VET}', '${KEY}')`, OLD) === 'NO_ERROR');
  // (Roy 20.11: with no username the server makes the name, tests/auto_username_sql.mjs; a username that IS given is checked as before)
  ok('finish (Google): a bad username is refused', cp(G, '1x', isoYearsAgo(25), 'other', TV) === 'USERNAME_INVALID' && prof(G) === null);
  ok('finish (Google): a taken username is refused', cp(G, 'Newbie', isoYearsAgo(25), 'other', TV) === 'USERNAME_TAKEN');
  ok('finish (Google): under 13 is refused before anything is made', cp(G, 'gamer_g', isoYearsAgo(10), 'other', TV) === 'TOO_YOUNG' && prof(G) === null);
  ok('finish (Google): the profile is made, ready', cp(G, 'gamer_g', isoYearsAgo(25), 'other', TV) === 'NO_ERROR' && status(G).ready && status(G).username === 'gamer_g');
  ok('finish (Google): then a character can be made', mk(G, 'Gherald') === 'NO_ERROR');

  // ---- row level security on profiles
  const asUser = (uid, sql) => pg.err(`set role authenticated; ${sql}`, uid);
  ok('RLS: a player reads only their own profile', pg.one('set role authenticated; select count(*) from public.profiles', NEW) === '1');
  ok('RLS: a player may change their own gender directly', asUser(NEW, `update public.profiles set gender = 'other' where id = '${NEW}'`) === 'NO_ERROR' && prof(NEW).includes('|other|'));
  ok('RLS: another player\'s row is untouched by an update', (() => { asUser(NEW, `update public.profiles set gender = 'male' where id = '${G}'`); return prof(G).includes('|other|'); })());
  ok('RLS: the birth date cannot be changed directly', asUser(NEW, `update public.profiles set birth_date = '2020-01-01' where id = '${NEW}'`) !== 'NO_ERROR');
  ok('RLS: the terms cannot be set directly', asUser(NEW, `update public.profiles set terms_version = 'x', terms_accepted_at = now() where id = '${NEW}'`) !== 'NO_ERROR');
  ok('RLS: is_admin cannot be set directly', asUser(NEW, `update public.profiles set is_admin = true where id = '${NEW}'`) !== 'NO_ERROR');
  ok('the attempts table is not open to players', asUser(NEW, 'select * from private.login_attempts') !== 'NO_ERROR');

  // ---- new terms: every account must accept them again
  pg.q(`create or replace function private.legal() returns jsonb language sql immutable set search_path = '' as $$ select '{"terms_version": "2027-01-01", "min_age": 13}'::jsonb $$`);
  ok('new terms: an account that accepted the old ones is not ready (TERMS_OUTDATED) and its characters are hidden', status(NEW).problem === 'TERMS_OUTDATED' && seen(NEW) === 0);
  ok('new terms: accepting them (same birth date) makes it ready again', cp(NEW, null, isoYearsAgo(20), 'female', '2027-01-01') === 'NO_ERROR' && seen(NEW) === 1);
  pg.migrate('20261109160000_account_profile.sql'); // (puts the real terms version back)

  // ---- login_email
  const le = (u, p) => pg.one(`select coalesce(public.login_email(${lit(u)}, ${lit(p)}), '<null>')`);
  ok('login_email: the right password gives the address (any case of the username)', le('NewBie', 'newbie-pass-1') === 'newbie@example.com');
  ok('login_email: the old account gives its synthetic address', le('oldie', 'oldie-pass-1') === 'oldie@players.serpents-oath.invalid');
  ok('login_email: a wrong password gives nothing', le('newbie', 'wrong-pass') === '<null>');
  ok('login_email: an unknown username gives nothing (the same answer)', le('nosuchname', 'whatever1') === '<null>');
  ok('login_email: an account without a password (Google) gives nothing', le('gamer_g', 'anything1') === '<null>');
  for (let i = 0; i < 9; i++) le('newbie', 'wrong-' + i);
  ok('login_email: after 10 failed tries in 15 minutes: RATE_LIMITED, even with the right password', pg.err(`select public.login_email('newbie', 'newbie-pass-1')`) === 'RATE_LIMITED');
  ok('login_email: another username is not held up', le('oldie', 'oldie-pass-1') === 'oldie@players.serpents-oath.invalid');
  ok('login_email: anon may call it, the table stays closed', pg.err(`set role anon; select public.login_email('oldie', 'x')`) === 'NO_ERROR' && pg.err('set role anon; select * from private.login_attempts') !== 'NO_ERROR');
  ok('account_status / complete_profile are not open to anon', pg.err('set role anon; select public.account_status()') !== 'NO_ERROR' && pg.err(`set role anon; select public.complete_profile('a', '2000-01-01', 'male', '${TV}')`) !== 'NO_ERROR');

  ok('sql: the migration runs again cleanly', (() => { try { pg.migrate('20261109160000_account_profile.sql'); return true; } catch (e) { return String(e.stderr || e).slice(0, 200); } })());
  // the fixture the other SQL tests use: a new profile there is finished
  const pg2 = await startPg({ db: process.env.PG_DB ? process.env.PG_DB + '_fx' : 'account_fixture' });
  const fx = pg2.one(`insert into auth.users (email, raw_user_meta_data) values ('fix@x.invalid', '{"username":"fix"}') returning id`);
  ok('the tests\' fixture finishes a new account (so the other SQL tests start from players who may play)', JSON.parse(pg2.one('select public.account_status()', fx)).ready === true);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
