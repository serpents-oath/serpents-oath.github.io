// 20261230110000_auto_username.sql (Roy 20.11: no username is asked for at sign-up, the public name is generated, and the
// player may change it: at once the first time, then once in 90 days) on a plain local Postgres (tests/sql/pg.mjs;
// skipped when there is none), without the test fixture that finishes every account:
//   * the launcher's registration with no username gets "Player" + digits, valid by username_problem and unique;
//     a sign-up that brings a username is as before (taken, invalid, the game's username-only form);
//   * a Google account's complete_profile with no username gets a generated name; with one it is as before;
//   * generated names do not collide (a crowded space moves on to longer numbers; an old in-game account's sign-in
//     address keeps its name);
//   * change_username: signed-out and profile-less refused; the first change at once; the second inside 90 days refused
//     (USERNAME_CHANGE_WAIT, the time in account_status().username_next_change); allowed after 90 days; invalid, reserved,
//     the same and taken names refused (a refused change does not start the wait); the history is kept;
//   * what finds an account by its name follows the change: login_email, forum_user, the forum's author card on an old
//     post, admin_reset_password, username_status; an existing account is not renamed and may change too;
//   * no function here gives an address to another player.
//   node tests/auto_username_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' && !cond ? '  ' + JSON.stringify(info) : ''}`); };
const lit = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
if (!pgAvailable()) ok('sql: (skipped: no local Postgres)', true);
else {
  const pg = await startPg({ db: 'auto_username_test', completeProfiles: false });
  const api = (uid, sql) => `set request.jwt.claims = '${JSON.stringify(uid ? { role: 'authenticated', sub: uid } : { role: 'anon' })}'; set role ${uid ? 'authenticated' : 'anon'}; ${sql}`;
  const call = (uid, sql) => pg.q(api(uid, sql), uid), err = (uid, sql) => pg.err(api(uid, sql), uid);
  const J = (uid, sql) => JSON.parse(call(uid, sql).filter((l) => l.startsWith('{') || l.startsWith('['))[0]);
  const signup = (email, meta, app = '{"provider":"email"}') => pg.err(`insert into auth.users (email, raw_user_meta_data, raw_app_meta_data) values (${lit(email)}, ${lit(JSON.stringify(meta))}, ${lit(app)})`);
  const idOf = (email) => pg.one(`select id from auth.users where email = ${lit(email)}`);
  const nameOf = (uid) => pg.one(`select username from public.profiles where id = ${lit(uid)}`);
  const TV = pg.one(`select private.legal() ->> 'terms_version'`);
  const full = (u) => ({ ...(u === undefined ? {} : { username: u }), birth_date: '2000-05-05', gender: 'female', terms_version: TV });
  const GEN = /^Player\d{4}$/;

  // ---- sign-up with no username
  ok('register with no username: taken', signup('a@x.com', full()) === 'NO_ERROR');
  const A = idOf('a@x.com');
  ok('... its public name is Player + 4 digits', GEN.test(nameOf(A)), nameOf(A));
  ok('... valid by the username rules, with its normalized form', pg.one(`select public.username_problem(username) is null and username_norm = public.norm_name(username) from public.profiles where id = ${lit(A)}`) === 't');
  ok('... the account is ready (details and terms stored, never changed yet)', (() => { const s = J(A, `select public.account_status()`); return s.ready === true && s.username === nameOf(A) && s.username_next_change === null && s.gender === 'female'; })());
  ok('an empty or blank username is the same as none', signup('a2@x.com', full('')) === 'NO_ERROR' && signup('a3@x.com', full('   ')) === 'NO_ERROR' && GEN.test(nameOf(idOf('a2@x.com'))) && GEN.test(nameOf(idOf('a3@x.com'))));
  ok('the details are still checked (under 13, no terms)', signup('kid@x.com', { birth_date: new Date().toISOString().slice(0, 10), gender: 'male', terms_version: TV }) === 'TOO_YOUNG' && signup('nt@x.com', { birth_date: '2000-05-05', gender: 'male' }) === 'TERMS_REQUIRED'
    && pg.one(`select count(*) from auth.users where email in ('kid@x.com', 'nt@x.com')`) === '0');
  ok('a sign-up that brings a username is as before', signup('m@x.com', full('Medea')) === 'NO_ERROR' && nameOf(idOf('m@x.com')) === 'Medea');
  ok('... taken and invalid names are refused as before', signup('m2@x.com', full('MEDEA')) === 'USERNAME_TAKEN' && signup('m3@x.com', full('1abc')) === 'USERNAME_INVALID');
  ok('the game\'s own form (a username and its own address) is as before', signup('oldie@players.serpents-oath.invalid', { username: 'oldie' }) === 'NO_ERROR' && nameOf(idOf('oldie@players.serpents-oath.invalid')) === 'oldie');
  ok('... and with no username it is still refused (the name is its sign-in there)', signup('nobody@players.serpents-oath.invalid', {}) === 'USERNAME_INVALID');
  for (let i = 0; i < 30; i++) signup(`bulk${i}@x.com`, full());
  ok('30 more sign-ups: every name generated, all different', pg.one(`select count(*) || '/' || count(distinct username_norm) from public.profiles p join auth.users u on u.id = p.id where u.email like 'bulk%'`) === '30/30'
    && pg.one(`select bool_and(username ~ '^Player[0-9]{4}$') from public.profiles p join auth.users u on u.id = p.id where u.email like 'bulk%'`) === 't');

  // ---- Google: complete_profile with no username
  ok('Google: the account is made with no profile', signup('g@gmail.com', { sub: '1', iss: 'google', name: 'G Player' }, '{"provider":"google"}') === 'NO_ERROR' && nameOf(idOf('g@gmail.com')) === undefined);
  const G = idOf('g@gmail.com');
  let s = J(G, `select public.complete_profile(null, '2000-05-05', 'other', ${lit(TV)})`);
  ok('Google: finishing with no username gives a generated name, ready', s.ready === true && GEN.test(s.username) && s.username_next_change === null, s);
  signup('g2@gmail.com', { sub: '2', iss: 'google' }, '{"provider":"google"}');
  s = J(idOf('g2@gmail.com'), `select public.complete_profile('Gaia_g', '2000-05-05', 'other', ${lit(TV)})`);
  ok('Google: finishing with a username is as before', s.username === 'Gaia_g' && s.ready === true);
  signup('g3@gmail.com', { sub: '3', iss: 'google' }, '{"provider":"google"}');
  ok('Google: ... a taken one refused as before', err(idOf('g3@gmail.com'), `select public.complete_profile('gaia_G', '2000-05-05', 'other', ${lit(TV)})`) === 'USERNAME_TAKEN');

  // ---- collisions: every 4-digit name taken -> a longer number; an old in-game address keeps its name
  pg.q(`insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) select gen_random_uuid(), 'fill' || i || '@x.com', '{"sub":"f","iss":"x"}', '{"provider":"google"}' from generate_series(1000, 9999) i;
        insert into public.profiles (id, username, username_norm) select u.id, 'Player' || substr(u.email, 5, 4), 'player' || substr(u.email, 5, 4) from auth.users u where u.email like 'fill%' on conflict do nothing`);
  ok('(every Player0000-style name is taken now)', pg.one(`select count(*) from public.profiles where username ~ '^Player[0-9]{4}$'`) === '9000');
  ok('a crowded space: the next sign-up gets a longer number, still valid and unique', signup('late@x.com', full()) === 'NO_ERROR' && /^Player\d{6}$/.test(nameOf(idOf('late@x.com'))), nameOf(idOf('late@x.com')));
  pg.q(`delete from auth.users where email like 'fill%'`);
  ok('(the crowd is gone again)', pg.one(`select count(*) from public.profiles where username ~ '^Player[0-9]{4}$'`) < 100);
  ok('a name whose old in-game address belongs to someone else counts as in use', pg.one(`select private.username_in_use('oldie')`) === 't' && pg.one(`select private.username_in_use('oldie', ${lit(idOf('oldie@players.serpents-oath.invalid'))})`) === 'f' && pg.one(`select private.username_in_use('nobody_has_it')`) === 'f');

  // ---- change_username
  ok('change: signed-out is refused', err(null, `select public.change_username('Anyone')`) !== 'NO_ERROR');
  ok('change: an account with no profile is refused', err(idOf('g3@gmail.com'), `select public.change_username('Anyone')`) === 'NO_PROFILE');
  const before = nameOf(A);
  ok('change: invalid names are refused (short, bad characters, a digit first, reserved, empty)', ['ab', 'has space', '9lives', 'Admin', '', 'way_too_long_a_name_x'].every((n) => err(A, `select public.change_username(${lit(n)})`) === 'USERNAME_INVALID'));
  ok('change: a taken name is refused (any case), and an old in-game account\'s name', err(A, `select public.change_username('medea')`) === 'USERNAME_TAKEN' && err(A, `select public.change_username('GAIA_G')`) === 'USERNAME_TAKEN');
  ok('change: the same name is refused', err(A, `select public.change_username(${lit(before)})`) === 'USERNAME_SAME');
  ok('change: refused tries changed nothing and did not start the wait', nameOf(A) === before && J(A, `select public.account_status()`).username_next_change === null && pg.one(`select count(*) from private.username_history`) === '0');
  s = J(A, `select public.change_username('  Atalanta  ')`);
  ok('change: the first change is immediate', s.username === 'Atalanta' && nameOf(A) === 'Atalanta' && pg.one(`select username_norm from public.profiles where id = ${lit(A)}`) === 'atalanta', s);
  const nx = Date.parse(s.username_next_change);
  ok('change: account_status says when the next one is allowed (90 days on)', Math.abs(nx - Date.now() - 90 * 86400e3) < 600e3, s.username_next_change);
  ok('change: a second change inside 90 days is refused', err(A, `select public.change_username('Hippolyta')`) === 'USERNAME_CHANGE_WAIT' && nameOf(A) === 'Atalanta');
  ok('change: ... the error carries the time (detail)', (() => { try { call(A, `select public.change_username('Hippolyta')`); return false; } catch (e) { const m = String(e.stderr || e.message).match(/DETAIL:\s+(\S+)/); return !!m && Math.abs(Date.parse(m[1]) - nx) < 2000; } })());
  pg.q(`update public.profiles set username_changed_at = now() - interval '89 days 23 hours' where id = ${lit(A)}`);
  ok('change: still refused one hour before the 90 days', err(A, `select public.change_username('Hippolyta')`) === 'USERNAME_CHANGE_WAIT');
  pg.q(`update public.profiles set username_changed_at = now() - interval '90 days 1 minute' where id = ${lit(A)}`);
  ok('change: after 90 days account_status says it is allowed', J(A, `select public.account_status()`).username_next_change === null);
  s = J(A, `select public.change_username('Hippolyta')`);
  ok('change: ... and it is', s.username === 'Hippolyta' && s.username_next_change !== null);
  ok('change: the old name is free again for another account', pg.one(`select public.username_status('Atalanta')`, null) === 'AVAILABLE' && J(G, `select public.change_username('Atalanta')`).username === 'Atalanta');
  ok('change: the history is kept (who, from, to)', pg.q(`select old_name || '>' || new_name from private.username_history where account_id = ${lit(A)} order by id`).join() === `${before}>Atalanta,Atalanta>Hippolyta`);
  ok('change: the history is closed to players', err(A, `select * from private.username_history`) !== 'NO_ERROR');
  const M = idOf('m@x.com');
  ok('an existing account was not renamed and may change too, at once', nameOf(M) === 'Medea' && J(M, `select public.account_status()`).username_next_change === null && J(M, `select public.change_username('Medea_of_Colchis')`).username === 'Medea_of_Colchis');
  const O = idOf('oldie@players.serpents-oath.invalid');
  ok('an old in-game account may change too; its old name stays its own (its sign-in address)', J(O, `select public.change_username('Odysseus')`).username === 'Odysseus' && err(M, `select public.username_status('oldie')`) === 'NO_ERROR' && pg.one(`select private.username_in_use('oldie', ${lit(M)})`) === 't');

  // ---- what finds an account by its name follows the change
  pg.q(`update auth.users set encrypted_password = extensions.crypt('Golden-fleece1', extensions.gen_salt('bf', 4)) where id = ${lit(A)}`);
  ok('login_email: the new name signs in, the old ones do not', call(null, `select public.login_email('hippolyta', 'Golden-fleece1')`)[0] === 'a@x.com' && (call(null, `select coalesce(public.login_email(${lit(before)}, 'Golden-fleece1'), '-')`)[0] === '-'));
  ok('username_status: the new name is taken, the first one free', call(null, `select public.username_status('Hippolyta')`)[0] === 'TAKEN' && call(null, `select public.username_status(${lit(before)})`)[0] === 'AVAILABLE');
  if (pg.one(`select to_regprocedure('public.forum_new_topic(text,text,text)') is not null`) === 't') {
    pg.q(`update public.profiles set username_changed_at = null where id = ${lit(A)}`);
    ok('forum: a topic by the account', err(A, `select public.forum_new_topic('quests', 'A question about names', 'Does my old post follow my new name?')`) === 'NO_ERROR');
    const T1 = +pg.one(`select id from public.forum_topics where title = 'A question about names'`);
    ok('forum: the post shows the name of the day', J(null, `select public.forum_topic(${T1}, 1)`).posts[0].author.u === 'Hippolyta');
    J(A, `select public.change_username('Penthesilea')`);
    const T = J(null, `select public.forum_topic(${T1}, 1)`);
    ok('forum: after a change the old post shows the new name', T.posts[0].author.u === 'Penthesilea', T.posts[0].author);
    ok('forum: forum_user finds the new name, not the old one', J(null, `select public.forum_user('penthesilea')`).username === 'Penthesilea' && err(null, `select public.forum_user('Hippolyta')`) === 'NOT_FOUND');
    ok('forum: the page never shows an address', !/@x\.com/.test(JSON.stringify(T)) && !/@x\.com/.test(JSON.stringify(J(null, `select public.forum_user('penthesilea')`))) && !/@x\.com/.test(JSON.stringify(J(null, `select public.forum_home()`))));
  }
  // (the local stand-in for auth.users has no updated_at column, so the reset itself stops there: past NO_SUCH_USER is what is checked)
  ok('admin_reset_password finds the account by its new name, not by the old one (SQL Editor)', pg.err(`select public.admin_reset_password(${lit(nameOf(A))}, 'A-new-password1')`) !== 'NO_SUCH_USER' && pg.err(`select public.admin_reset_password('Hippolyta', 'A-new-password1')`) === 'NO_SUCH_USER');
  ok('a generated name is never an address', pg.one(`select count(*) from public.profiles where username like '%@%'`) === '0');
  ok('anon cannot change a name or make one', err(null, `select private.new_username()`) !== 'NO_ERROR' && err(A, `select private.new_username()`) !== 'NO_ERROR');
  ok('the file can be run again', (() => { try { pg.migrate('20261230110000_auto_username.sql'); return nameOf(A) === 'Penthesilea' || nameOf(A) === 'Hippolyta'; } catch (e) { return false; } })());
  console.log(`\nAUTO USERNAME SQL: ${pass} passed, ${fail} failed`);
}
process.exit(fail ? 1 : 0);
