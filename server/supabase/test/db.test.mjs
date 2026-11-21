// Phase B, C and D server tests: the migration on Supabase's own Postgres, behind Supabase Auth and PostgREST (stack.mjs), driven
// through the game's own client (js/online/client.js) and by hand-made requests that a modified client could send.
//   node server/supabase/test/db.test.mjs            (needs docker and psql; about a minute)
// Prints one line per check and "DB: n passed, m failed"; exits 1 on any failure.
// The admin code used here is a dummy test value. The real one never appears in the repository.
import { deflateSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { startStack } from './stack.mjs';
import { SETUP, buildSetup } from '../make-setup.mjs';
import { createClient } from '../../../js/online/client.js';
import { SERVER_COPY, TARGET_HOURS, BANDS, hoursToReach, SHOP_TIERS, SHOP_MAX_LEVEL } from '../../../js/online/pacing.js';
import { usernameProblem, characterNameProblem, usernameLocalPart, normName, usernameEmail } from '../../../js/online/names.js';
import { BODIES, HAIRS, OUTFITS, SKINS, WEAPONS, HAIR_COLORS, EYES, EYE_COLORS, START, VAL_LOOK, validAppearance } from '../../../js/online/appearance.js';
import { createBugReporter, buildReport, QUEUE_KEY } from '../../../js/online/bugreport.js';
import path from 'node:path';
import { MIGRATIONS } from './stack.mjs';

const DOMAIN = 'players.serpents-oath.invalid';
const DUMMY_CODE = 'dummy-test-code-7Q';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const errCode = async (p) => { try { await p; return 'NO_ERROR'; } catch (e) { return e.code || String(e.message); } };

const s = await startStack({ log: (m) => console.log('[stack]', m) });
const client = (store = memStore()) => createClient({ url: s.url, key: s.keys.publishable, emailDomain: DOMAIN, storage: store });
// raw requests, as a hand-modified client would send them
const raw = async (method, path, { token, body, key = s.keys.publishable, headers = {} } = {}) => {
  const h = { apikey: key, 'content-type': 'application/json', ...headers };
  if (token) h.authorization = 'Bearer ' + token;
  const r = await fetch(s.url + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j };
};
const tokenOf = (c, store) => JSON.parse(store.getItem('so-online-session')).access_token;
// a real PNG of w x h (grey noise, so it does not compress to nothing), as base64
function png(w, h, noise = true) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4), c = Buffer.alloc(4); len.writeUInt32BE(data.length); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 0;
  const rows = Buffer.alloc((w + 1) * h); for (let i = 0; i < rows.length; i++) rows[i] = i % (w + 1) === 0 ? 0 : noise ? (Math.random() * 256) | 0 : 128;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}
const sqlStr = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);

try {
  // ============================================================== names: the browser's copy agrees with the server's
  {
    const names = ['Val', 'val', 'ab', 'abc', 'a'.repeat(16), 'a'.repeat(17), 'Athena', 'ATHENA', 'Hero One', 'Hero  One', ' Hero', 'Hero ', '_hero', 'he_ro',
      'he-ro', 'אורי', 'דנה_7', 'Dana7', '7dana', '123', '1 2 3', 'Zoë', 'ﬁre', 'Ａthena', 'admin', 'Admin', 'GM', 'a<b>c', 'x\u0007y', 'שם עם רווח', 'ab​cd', 'Rain', 'r a i n', 'Phil_on'];
    let uBad = [], cBad = [], lBad = [];
    for (const n of names) {
      const row = s.psql(`select coalesce(public.username_problem(${sqlStr(n)}),'') || '|' || coalesce(public.character_name_problem(${sqlStr(n)}),'') || '|' || public.username_local_part(public.norm_name(${sqlStr(n)}))`);
      const [u, c, l] = row.split('|');
      if (u !== (usernameProblem(n) || '')) uBad.push(`${n}: sql ${u} js ${usernameProblem(n)}`);
      if (c !== (characterNameProblem(n) || '')) cBad.push(`${n}: sql ${c} js ${characterNameProblem(n)}`);
      if (l !== usernameLocalPart(normName(n))) lBad.push(`${n}: sql ${l} js ${usernameLocalPart(normName(n))}`);
    }
    ok(`names: username rules agree in the browser and the server (${names.length} names)`, !uBad.length, uBad.join('; '));
    ok('names: character-name rules agree in the browser and the server', !cBad.length, cBad.join('; '));
    ok('names: the sign-in address agrees in the browser and the server', !lBad.length, lBad.join('; '));
    ok('names: "Athena" and "ATHENA" are one name', normName('Athena') === normName('ATHENA') && s.psql(`select public.norm_name('Athena') = public.norm_name('ATHENA')`) === 't');
  }

  // ============================================================== accounts
  const aStore = memStore(), A = client(aStore);
  const bStore = memStore(), B = client(bStore);
  {
    const u = await A.register('Alice', 'alice-pass-1');
    ok('register: a new account signs in at once (email confirmation off)', u?.username === 'Alice' && A.signedIn(), JSON.stringify(u));
    ok('register: the account is not an admin', u.isAdmin === false);
    ok('register: a username taken in another case is refused', (await errCode(client().register('ALICE', 'other-pass-1'))) === 'USERNAME_TAKEN');
    ok('register: an invalid username is refused before asking the server', (await errCode(client().register('a b', 'some-pass-1'))) === 'USERNAME_INVALID:CHARS');
    ok('register: a short password is refused', (await errCode(client().register('Shorty', 'abc'))) === 'PASSWORD_SHORT');
    await B.register('בועז', 'boaz-pass-12');
    ok('register: a Hebrew username works (its sign-in address is plain ASCII)', B.user?.username === 'בועז' && /^x-[0-9a-f]+@/.test(usernameEmail('בועז', DOMAIN)));
    ok('username_status: taken / available / invalid', (await A.usernameStatus('alice')) === 'TAKEN' && (await A.usernameStatus('Carol')) === 'AVAILABLE' && (await A.usernameStatus('no way')) === 'INVALID:CHARS');
    const dump = s.psql(`select string_agg(coalesce(encrypted_password,''), ',') from auth.users`, { user: 'supabase_admin' });
    ok('passwords: only bcrypt hashes are stored, never the passwords', /^\$2[aby]\$/.test(dump) && !/alice-pass-1|boaz-pass-12/.test(s.psql(`select string_agg(t::text, ',') from auth.users t`, { user: 'supabase_admin' })));
    ok('passwords: the profile row holds no secret', !/pass|hash/i.test(JSON.stringify(await A.select('profiles?select=*'))));

    // sign-ups that skip the game's checks (straight to Supabase Auth)
    const su = (email, username, password = 'direct-pass-1') => raw('POST', '/auth/v1/signup', { body: { email, password, data: username === undefined ? {} : { username } } });
    let r = await su(`mallory@${DOMAIN}`, 'alice2');
    ok('sign-up trigger: a username that is not the address\'s is refused', r.status >= 400 && !s.psql(`select 1 from auth.users where email = 'mallory@${DOMAIN}'`, { user: 'supabase_admin' }), `${r.status}`);
    r = await su(`bad name@${DOMAIN}`, 'bad name');
    ok('sign-up trigger: an invalid username is refused', r.status >= 400, `${r.status}`);
    r = await su(`nometa@${DOMAIN}`, undefined);
    ok('sign-up trigger: a sign-up without a username is refused', r.status >= 400, `${r.status}`);
    r = await raw('POST', '/auth/v1/signup', { body: { email: `eve@${DOMAIN}`, password: 'eve-pass-123', data: { username: 'eve', is_admin: true } } });
    const eveTok = r.body?.access_token;
    const eveProfile = await raw('GET', '/rest/v1/profiles?select=is_admin', { token: eveTok });
    ok('sign-up: is_admin in the sign-up data is ignored', r.status === 200 && eveProfile.body?.[0]?.is_admin === false, JSON.stringify(eveProfile.body));
    const meta = await raw('PUT', '/auth/v1/user', { token: eveTok, body: { data: { is_admin: true } } });
    ok('user metadata: a player can write is_admin there, and it changes nothing', meta.status === 200 && (await raw('GET', '/rest/v1/profiles?select=is_admin', { token: eveTok })).body?.[0]?.is_admin === false);

    // sessions
    ok('sign in: wrong password', (await errCode(client().signIn('alice', 'wrong-pass-1'))) === 'BAD_CREDENTIALS');
    ok('sign in: unknown user (same answer as a wrong password)', (await errCode(client().signIn('nobody_here', 'wrong-pass-1'))) === 'BAD_CREDENTIALS');
    const a2Store = memStore(), A2 = client(a2Store);
    const u2 = await A2.signIn('ALICE', 'alice-pass-1');
    ok('sign in: the username in any case, on a second "device"', u2.username === 'Alice' && u2.id === A.user.id);
    const A3 = client(aStore); // a reload: a new client over the same storage
    ok('restore: the stored session comes back after a reload', (await A3.restore())?.username === 'Alice');
    const sess = JSON.parse(aStore.getItem('so-online-session')); sess.expires_at = 0; aStore.setItem('so-online-session', JSON.stringify(sess));
    const A4 = client(aStore), oldRefresh = sess.refresh_token;
    ok('restore: an expired access token is refreshed', (await A4.restore())?.username === 'Alice' && JSON.parse(aStore.getItem('so-online-session')).refresh_token !== oldRefresh);
    const a2Saved = a2Store.getItem('so-online-session');
    await A2.signOut();
    ok('sign out: the session is gone locally', !A2.signedIn() && !a2Store.getItem('so-online-session'));
    const st2 = memStore(), a2s = JSON.parse(a2Saved); a2s.expires_at = 0; st2.setItem('so-online-session', JSON.stringify(a2s));
    ok('sign out: that session\'s refresh token is revoked on the server', (await client(st2).restore()) === null && !st2.getItem('so-online-session'));
    const garbage = memStore(); garbage.setItem('so-online-session', JSON.stringify({ access_token: 'not.a.jwt', refresh_token: 'nope', expires_at: 9e9, user: { id: A.user.id } }));
    ok('restore: a forged token is not accepted and is dropped', (await client(garbage).restore()) === null && !garbage.getItem('so-online-session'));
    ok('api key: a wrong key is reported as such', (await errCode(createClient({ url: s.url, key: 'sb_publishable_wrong', emailDomain: DOMAIN, storage: memStore() }).signIn('alice', 'alice-pass-1'))) === 'BAD_KEY');
    ok('api key: the legacy anon JWT works too', (await createClient({ url: s.url, key: s.keys.anon, emailDomain: DOMAIN, storage: memStore() }).signIn('alice', 'alice-pass-1'))?.username === 'Alice');
    ok('not configured: placeholders give NOT_CONFIGURED, no request', (await errCode(createClient({ url: 'https://YOUR-PROJECT-REF.supabase.co', key: 'YOUR-ANON-OR-PUBLISHABLE-KEY', storage: memStore() }).signIn('alice', 'alice-pass-1'))) === 'NOT_CONFIGURED');
    ok('network: an unreachable server gives NETWORK', (await errCode(createClient({ url: 'http://127.0.0.1:9', key: 'k', emailDomain: DOMAIN, storage: memStore() }).signIn('alice', 'alice-pass-1'))) === 'NETWORK');
  }

  // ============================================================== RLS: profiles
  const aTok = tokenOf(A, aStore), bTok = tokenOf(B, bStore);
  {
    let r = await raw('GET', '/rest/v1/profiles?select=id,username', { token: aTok });
    ok('RLS profiles: a player reads only their own profile', r.status === 200 && r.body.length === 1 && r.body[0].username === 'Alice', JSON.stringify(r.body));
    r = await raw('GET', `/rest/v1/profiles?select=id&id=eq.${B.user.id}`, { token: aTok });
    ok('RLS profiles: another player\'s profile is invisible', r.status === 200 && r.body.length === 0);
    r = await raw('GET', '/rest/v1/profiles?select=id');
    ok('RLS profiles: signed out, nothing is readable', r.status === 401 || (r.status === 200 && r.body.length === 0), `${r.status} ${JSON.stringify(r.body).slice(0, 80)}`);
    r = await raw('PATCH', `/rest/v1/profiles?id=eq.${A.user.id}`, { token: aTok, body: { is_admin: true }, headers: { prefer: 'return=representation' } });
    ok('RLS profiles: a player cannot set is_admin on their own profile', r.status >= 400 && (await A.select('profiles?select=is_admin'))[0].is_admin === false, `${r.status} ${r.body?.code}`);
    r = await raw('PATCH', `/rest/v1/profiles?id=eq.${B.user.id}`, { token: aTok, body: { username: 'hacked' } });
    ok('RLS profiles: nor change another player\'s', r.status >= 400);
    r = await raw('POST', '/rest/v1/profiles', { token: aTok, body: { id: A.user.id, username: 'x', username_norm: 'x', is_admin: true } });
    ok('RLS profiles: nor insert one', r.status >= 400);
    r = await raw('DELETE', `/rest/v1/profiles?id=eq.${B.user.id}`, { token: aTok });
    ok('RLS profiles: nor delete one', r.status >= 400 && s.psql(`select count(*) from public.profiles where id = '${B.user.id}'`, { user: 'supabase_admin' }) === '1');
    // straight SQL as the authenticated role, as PostgREST would run it (belt and braces: not only the HTTP layer)
    const asA = (sql) => s.psql(`begin; select set_config('request.jwt.claims', '{"sub":"${A.user.id}","role":"authenticated"}', true); set local role authenticated; ${sql}; commit;`);
    ok('RLS (SQL): update is_admin as authenticated is denied', /permission denied/.test(await errCode(Promise.resolve().then(() => asA('update public.profiles set is_admin = true')))));
    ok('RLS (SQL): the private schema is not readable', /permission denied/.test(await errCode(Promise.resolve().then(() => asA('select * from private.admin_secret')))));
    r = await raw('GET', '/rest/v1/admin_secret?select=*', { token: aTok, headers: { 'accept-profile': 'private' } });
    ok('REST: the private schema is not served', r.status >= 400, `${r.status}`);
  }

  // ============================================================== admin unlock
  {
    // who may unlock: a list in the database (20261110180000_anticheat_rules.sql), set from SQL only; an account not on it is
    // refused whatever code it types
    let r = await A.adminUnlock('anything');
    ok('admin: an account not on the list -> NOT_ALLOWED', r?.ok === false && r.error === 'NOT_ALLOWED', JSON.stringify(r));
    r = await raw('POST', '/rest/v1/rpc/admin_allow_add', { token: aTok, body: { p_name: 'alice' } });
    ok('admin: a player cannot put herself on the list through the API', r.status >= 400, `${r.status} ${r.body?.message}`);
    s.psql(`select public.admin_allow_add('alice'), public.admin_allow_add(${sqlStr(B.user.id)})`);
    r = await A.adminUnlock('anything');
    ok('admin: before Roy sets a code, unlock says NOT_CONFIGURED', r?.ok === false && r.error === 'NOT_CONFIGURED', JSON.stringify(r));
    r = await raw('POST', '/rest/v1/rpc/admin_set_code', { token: aTok, body: { p_plain: 'player-chosen-code' } });
    ok('admin: a player cannot set the code', r.status >= 400, `${r.status} ${r.body?.message}`);
    r = await raw('POST', '/rest/v1/rpc/admin_set_code', { body: { p_plain: 'anon-chosen-code' } });
    ok('admin: signed out, nor can anyone else', r.status >= 400);
    r = await raw('POST', '/rest/v1/rpc/admin_set_code', { key: s.keys.service, body: { p_plain: 'xyz' } });
    ok('admin: a code under 4 characters is refused', r.status >= 400 && /CODE_TOO_SHORT/.test(r.body?.message));
    // the SQL editor's way (the postgres role), as in the setup guide
    const said = s.psql(`select public.admin_set_code(${sqlStr(DUMMY_CODE)})`);
    ok('admin: the SQL editor (postgres) sets the code', /saved/.test(said), said);
    const stored = s.psql('select code_hash from private.admin_secret', { user: 'supabase_admin' });
    ok('admin: only a bcrypt hash is stored', /^\$2a\$10\$/.test(stored) && !stored.includes(DUMMY_CODE));
    r = await raw('POST', '/rest/v1/rpc/admin_set_code', { key: s.keys.service, headers: { authorization: 'Bearer ' + s.keys.service }, body: { p_plain: DUMMY_CODE } });
    ok('admin: the service_role key may set it too', r.status === 200, `${r.status} ${JSON.stringify(r.body)}`);
    ok('admin: the code\'s hash is not readable through any API', (await raw('GET', '/rest/v1/rpc/admin_secret', { token: aTok })).status >= 400);

    r = await A.adminUnlock('wrong-1');
    ok('admin: a wrong code -> WRONG_CODE, 4 tries left', r.ok === false && r.error === 'WRONG_CODE' && r.tries_left === 4, JSON.stringify(r));
    for (let i = 2; i <= 5; i++) r = await A.adminUnlock('wrong-' + i);
    ok('admin: the fifth wrong code leaves 0 tries', r.error === 'WRONG_CODE' && r.tries_left === 0, JSON.stringify(r));
    r = await A.adminUnlock(DUMMY_CODE);
    ok('admin: after 5 wrong codes even the right one is refused for a while', r.ok === false && r.error === 'RATE_LIMITED' && r.retry_after_s > 0 && r.retry_after_s <= 900, JSON.stringify(r));
    ok('admin: ... and the player is still not an admin', (await A.select('profiles?select=is_admin'))[0].is_admin === false && (await A.rpc('is_admin')) === false);
    r = await B.adminUnlock(DUMMY_CODE);
    ok('admin: another player with the right code unlocks', r.ok === true && B.user.isAdmin === true, JSON.stringify(r));
    ok('admin: is_admin is set on the server for that player only', (await B.rpc('is_admin')) === true && (await A.rpc('is_admin')) === false);
    ok('admin: the client cannot be fooled: is_admin is read from the server', (await client(bStore).restore())?.isAdmin === true && (await client(aStore).restore())?.isAdmin === false);
    // many accounts together cannot keep guessing: the global limit
    s.psql(`insert into private.admin_attempts (user_id, ok) select gen_random_uuid(), false from generate_series(1, 30)`, { user: 'supabase_admin' });
    const C = client(); await C.register('Carol', 'carol-pass-1');
    s.psql(`select public.admin_allow_add('carol')`);
    r = await C.adminUnlock(DUMMY_CODE);
    ok('admin: after 30 wrong codes from anyone in 15 minutes, everyone waits', r.error === 'RATE_LIMITED', JSON.stringify(r));
    s.psql('delete from private.admin_attempts', { user: 'supabase_admin' });
    r = await C.adminUnlock(DUMMY_CODE);
    ok('admin: once the window has passed, the right code works', r.ok === true);
    await C.rpc('admin_lock');
    ok('admin: admin_lock gives admin back', (await C.rpc('is_admin')) === false);
    ok('admin: unlocks and resets are logged', +s.psql(`select count(*) from private.admin_log where action in ('unlock', 'lock', 'set_code')`, { user: 'supabase_admin' }) >= 4);
    // require_admin: the guard the admin commands of later phases call
    const guard = (uid) => errCode(Promise.resolve().then(() => s.psql(`begin; select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', true); select private.require_admin(); commit;`, { user: 'supabase_admin' })));
    ok('admin: require_admin() passes an admin and stops a player', (await guard(B.user.id)) === 'NO_ERROR' && /NOT_ADMIN/.test(await guard(A.user.id)));
  }

  // ============================================================== admin password reset
  {
    const dStore = memStore(), D = client(dStore); await D.register('Dora', 'dora-old-pass');
    let r = await raw('POST', '/rest/v1/rpc/admin_reset_password', { token: aTok, body: { p_username: 'dora', p_new_password: 'taken-over-1' } });
    ok('reset: a player cannot reset a password', r.status >= 400 && (await client().signIn('dora', 'dora-old-pass')).username === 'Dora');
    const said = s.psql(`select public.admin_reset_password('DORA', 'dora-new-pass')`);
    ok('reset: the SQL editor resets it by username (any case)', /reset/.test(said), said);
    ok('reset: the old password no longer works', (await errCode(client().signIn('dora', 'dora-old-pass'))) === 'BAD_CREDENTIALS');
    ok('reset: the new one does', (await client().signIn('dora', 'dora-new-pass'))?.username === 'Dora');
    const ds = JSON.parse(dStore.getItem('so-online-session')); ds.expires_at = 0; dStore.setItem('so-online-session', JSON.stringify(ds));
    ok('reset: the old session is signed out (its refresh token no longer works)', (await client(dStore).restore()) === null);
    ok('reset: an unknown username says so', /NO_SUCH_USER/.test(await errCode(Promise.resolve().then(() => s.psql(`select public.admin_reset_password('nobody_x', 'whatever-123')`)))));
  }

  // ============================================================== characters
  const VAL = { body: 'f', hair: 'f_braids', skin: 'skin_2', outfit: 'f_white_dress', weapon: 'sword' };
  {
    ok('check name: available / taken later / invalid with its rule', (await A.rpc('check_character_name', { p_name: 'Ariadne' })) === 'AVAILABLE' && (await A.rpc('check_character_name', { p_name: 'Val' })) === 'INVALID:RESERVED' && (await A.rpc('check_character_name', { p_name: 'a  b' })) === 'INVALID:SPACES');
    const c1 = await A.rpc('create_character', { p_name: 'Ariadne', p_appearance: VAL });
    ok('create: a character with Val\'s look, level 1, full pools, slot 0', c1.slot === 0 && c1.level === 1 && c1.hp === 100 && c1.mp === 50 && c1.appearance.hair === 'f_braids' && c1.account_id === A.user.id, JSON.stringify(c1).slice(0, 160));
    ok('check name: now TAKEN, in any case, for another player too, and without saying whose', (await B.rpc('check_character_name', { p_name: 'ARIADNE' })) === 'TAKEN');
    ok('create: a taken name is refused', (await errCode(B.rpc('create_character', { p_name: 'ariadne', p_appearance: VAL }))) === 'NAME_TAKEN');
    ok('create: an invalid name is refused with its rule', (await errCode(A.rpc('create_character', { p_name: ' Spacey', p_appearance: VAL }))) === 'NAME_INVALID:SPACES');
    ok('create: a male hair on a female body is refused', (await errCode(A.rpc('create_character', { p_name: 'Mixy', p_appearance: { ...VAL, hair: 'm_crop' } }))) === 'APPEARANCE_INVALID');
    ok('create: an unknown weapon (a shield) is refused', (await errCode(A.rpc('create_character', { p_name: 'Shieldy', p_appearance: { ...VAL, weapon: 'shield' } }))) === 'APPEARANCE_INVALID');
    const extra = await A.rpc('create_character', { p_name: 'Theseus', p_appearance: { body: 'm', hair: 'm_curls', skin: 'skin_3', outfit: 'm_battle_kit', weapon: 'axe', level: 300, drachma: 1e9 } });
    ok('create: values smuggled into the appearance are dropped', extra.level === 1 && extra.drachma === 0 && !('level' in extra.appearance) && extra.appearance.v === 1);
    for (const n of ['Phaedra', 'Icarus', 'Daedalus']) await A.rpc('create_character', { p_name: n, p_appearance: VAL });
    ok('create: a sixth character is refused (SLOTS_FULL)', (await errCode(A.rpc('create_character', { p_name: 'Minos', p_appearance: VAL }))) === 'SLOTS_FULL');
    ok('create: ... and the name it asked for is still free', (await A.rpc('check_character_name', { p_name: 'Minos' })) === 'AVAILABLE');
    // the same name claimed at the same moment by two players: exactly one wins
    const race = await Promise.allSettled([B.rpc('create_character', { p_name: 'Pasiphae', p_appearance: VAL }), client(bStore).rpc('create_character', { p_name: 'pasiphae', p_appearance: VAL }), (async () => { const E = client(); await E.register('Ezra', 'ezra-pass-12'); return E.rpc('create_character', { p_name: 'PASIPHAE', p_appearance: VAL }); })()]);
    ok('create: one name claimed by several requests at once: one wins, the rest NAME_TAKEN', race.filter((x) => x.status === 'fulfilled').length === 1 && race.filter((x) => x.reason?.code === 'NAME_TAKEN').length === 2, race.map((x) => x.status + ':' + (x.reason?.code || '')).join());
    // six creates at once on one account with four slots used... (A is full; B has one) -> B: 4 more fit, the rest SLOTS_FULL
    const many = await Promise.allSettled(['Nyx', 'Eos', 'Selene', 'Helios', 'Hemera', 'Aether'].map((n) => client(bStore).rpc('create_character', { p_name: n, p_appearance: VAL })));
    const bRows = await B.select('characters?select=slot');
    ok('create: many creates at once never pass five', many.filter((x) => x.status === 'fulfilled').length === 4 && bRows.length === 5 && new Set(bRows.map((r) => r.slot)).size === 5, `${many.map((x) => x.status[0]).join('')} ${bRows.length}`);

    // reading: only one's own
    const mine = await A.select('characters?select=id,name,slot&order=slot');
    ok('RLS characters: a player lists their five, in slot order', mine.length === 5 && mine.map((c) => c.slot).join() === '0,1,2,3,4', mine.map((c) => c.name).join());
    let r = await raw('GET', `/rest/v1/characters?select=id&id=eq.${c1.id}`, { token: bTok });
    ok('RLS characters: another player\'s character is invisible', r.status === 200 && r.body.length === 0);
    r = await raw('GET', '/rest/v1/characters?select=id');
    ok('RLS characters: signed out, none', r.status === 401 || (r.status === 200 && r.body.length === 0));
    r = await raw('PATCH', `/rest/v1/characters?id=eq.${c1.id}`, { token: aTok, body: { level: 300 } });
    ok('RLS characters: a player cannot write their own level', r.status >= 400 && (await A.select(`characters?select=level&id=eq.${c1.id}`))[0].level === 1);
    r = await raw('POST', '/rest/v1/characters', { token: aTok, body: { account_id: A.user.id, slot: 4, name: 'Sneaky', name_norm: 'sneaky', hp: 1, mp: 1, appearance: VAL } });
    ok('RLS characters: nor insert one around the limit', r.status >= 400);
    r = await raw('DELETE', `/rest/v1/characters?id=eq.${c1.id}`, { token: bTok });
    ok('RLS characters: another player cannot delete it straight', r.status >= 400 || (await A.select(`characters?select=id&id=eq.${c1.id}`)).length === 1);

    // delete
    ok('delete: another player\'s character -> NOT_FOUND, and it stays', (await errCode(B.rpc('delete_character', { p_id: c1.id, p_confirm_name: 'Ariadne' }))) === 'NOT_FOUND' && (await A.select(`characters?select=id&id=eq.${c1.id}`)).length === 1);
    ok('delete: the wrong name typed -> CONFIRM_MISMATCH', (await errCode(A.rpc('delete_character', { p_id: c1.id, p_confirm_name: 'Ariadn' }))) === 'CONFIRM_MISMATCH');
    await A.rpc('delete_character', { p_id: c1.id, p_confirm_name: 'ARIADNE' });
    ok('delete: with the name (any case) it is gone, and its name is free again', (await A.select('characters?select=id')).length === 4 && (await A.rpc('check_character_name', { p_name: 'Ariadne' })) === 'AVAILABLE');
    const c6 = await A.rpc('create_character', { p_name: 'Minos', p_appearance: VAL });
    ok('create: the freed position (0) is taken by the next new character', c6.slot === 0);

    // reorder
    const list = await A.select('characters?select=id,name,slot&order=slot');
    const ids = list.map((c) => c.id);
    await A.rpc('reorder_characters', { p_order: [ids[4], ids[3], ids[0], ids[2], ids[1]] });
    const after = await A.select('characters?select=id,slot,level,name&order=slot');
    ok('reorder: the new order is kept; names and levels do not move', after.map((c) => c.id).join() === [ids[4], ids[3], ids[0], ids[2], ids[1]].join() && after.every((c) => c.level === 1), after.map((c) => c.name).join());
    ok('reorder: leaving a character out -> ORDER_INVALID', (await errCode(A.rpc('reorder_characters', { p_order: [ids[0], ids[1], ids[2], ids[3], null] }))) === 'ORDER_INVALID');
    ok('reorder: a character twice -> ORDER_INVALID', (await errCode(A.rpc('reorder_characters', { p_order: [ids[0], ids[0], ids[1], ids[2], ids[3]] }))) === 'ORDER_INVALID');
    const bOne = (await B.select('characters?select=id'))[0].id;
    ok('reorder: another player\'s character -> ORDER_INVALID', (await errCode(A.rpc('reorder_characters', { p_order: [ids[0], ids[1], ids[2], ids[3], bOne] }))) === 'ORDER_INVALID');
    ok('reorder: not five positions -> ORDER_INVALID', (await errCode(A.rpc('reorder_characters', { p_order: [ids[0], ids[1], ids[2], ids[3], ids[4], null] }))) === 'ORDER_INVALID');
    // with an empty position: 4 characters in positions 0,2,3,4
    await A.rpc('delete_character', { p_id: ids[2], p_confirm_name: list[2].name });
    await A.rpc('reorder_characters', { p_order: [ids[0], null, ids[1], ids[3], ids[4]] });
    const gap = await A.select('characters?select=id,slot&order=slot');
    ok('reorder: an empty position stays empty where it was put', gap.map((c) => c.slot).join() === '0,2,3,4');
    const next = await A.rpc('create_character', { p_name: 'Androgeus', p_appearance: VAL });
    ok('create: fills the empty position', next.slot === 1);

    // the world save
    const w0 = (await A.select(`characters?select=rev&id=eq.${next.id}`))[0].rev;
    const rev1 = await A.rpc('save_character_world', { p_id: next.id, p_rev: w0, p_world: { pos: [10, 20], hour: 9.5, flags: { met_x: 1 }, level: 300, drachma: 99999, hero: { level: 300, exp: 1, skills: ['all'], weapon: 'village_blade', items: { drachma: 5e6, potion: 3 } } } });
    const row = (await A.select(`characters?select=world,level,drachma,rev&id=eq.${next.id}`))[0];
    ok('world save: saved, rev goes up by one', rev1 === w0 + 1 && row.rev === rev1 && row.world.hour === 9.5 && row.world.pos[1] === 20);
    ok('world save: level, EXP, drachmas and skills hidden in it are stripped', row.level === 1 && row.drachma === 0 && !('level' in row.world) && !('level' in row.world.hero) && !('skills' in row.world.hero) && !('drachma' in row.world.hero.items) && row.world.hero.items.potion === 3 && row.world.hero.weapon === 'village_blade', JSON.stringify(row.world));
    ok('world save: an old rev -> STALE_REV (two devices cannot overwrite each other blindly)', (await errCode(A.rpc('save_character_world', { p_id: next.id, p_rev: w0, p_world: { hour: 1 } }))) === 'STALE_REV');
    ok('world save: another player\'s character -> NOT_FOUND', (await errCode(B.rpc('save_character_world', { p_id: next.id, p_rev: rev1, p_world: { hour: 1 } }))) === 'NOT_FOUND');
    ok('world save: over 256 KB -> WORLD_TOO_LARGE', (await errCode(A.rpc('save_character_world', { p_id: next.id, p_rev: rev1, p_world: { junk: 'x'.repeat(270000) } }))) === 'WORLD_TOO_LARGE');
    ok('world save: not an object -> WORLD_INVALID', (await errCode(A.rpc('save_character_world', { p_id: next.id, p_rev: rev1, p_world: [1, 2] }))) === 'WORLD_INVALID');

    // persistence across sessions: sign in fresh on another "device" and see the same
    const fresh = client(); await fresh.signIn('alice', 'alice-pass-1');
    const again = await fresh.select('characters?select=id,slot,world&order=slot');
    ok('persistence: a new session sees the same characters, order and world', again.map((c) => c.id + c.slot).join() === (await A.select('characters?select=id,slot&order=slot')).map((c) => c.id + c.slot).join() && again.find((c) => c.id === next.id).world.hour === 9.5);
    ok('signed out: the character functions need a session', (await raw('POST', '/rest/v1/rpc/create_character', { body: { p_name: 'Ghost', p_appearance: VAL } })).status >= 400);

    // ============================================================ the website's leaderboard
    {
      const aChars = await A.select('characters?select=id,name&order=slot'), [c1, c2, c3, c4] = aChars;
      const setLv = (id, lv, exp) => s.psql(`update public.characters set level = ${lv}, exp = ${exp} where id = '${id}'`, { user: 'supabase_admin' });
      const before = s.psql(`select level_reached_at from public.characters where id = '${c1.id}'`, { user: 'supabase_admin' });
      setLv(c3.id, 50, 20); await new Promise((r) => setTimeout(r, 30)); setLv(c2.id, 50, 20); setLv(c1.id, 50, 10); setLv(c4.id, 72, 0);
      ok('leaderboard: a level change moves level_reached_at', s.psql(`select level_reached_at from public.characters where id = '${c1.id}'`, { user: 'supabase_admin' }) !== before);
      const bChars = await B.select('characters?select=id'); setLv(bChars[0].id, 299, 0); // B is an admin (unlocked above)
      // anon: the publishable key alone, no session
      let r = await raw('GET', '/rest/v1/rpc/leaderboard_top');
      const top = r.body;
      ok('leaderboard: anyone (anon key, no session) can read it', r.status === 200 && Array.isArray(top) && top.length === 5, `${r.status} ${JSON.stringify(top).slice(0, 120)}`);
      ok('leaderboard: exactly the agreed fields: name, level, weapon, portrait_png_base64, reached_at, job', top.every((x) => Object.keys(x).sort().join() === 'job,level,name,portrait_png_base64,reached_at,weapon'));
      ok('leaderboard: level, then EXP, then who reached the level first', top.slice(0, 4).map((x) => x.name).join() === [c4.name, c3.name, c2.name, c1.name].join(), top.map((x) => `${x.name}:${x.level}`).join());
      ok('leaderboard: an admin\'s characters are left out', !top.some((x) => x.level === 299));
      const all = JSON.stringify((await raw('POST', '/rest/v1/rpc/leaderboard_top', { body: { p_limit: 10 } })).body);
      ok('leaderboard: no usernames, ids or addresses in it', !/Alice|alice|בועז|@|[0-9a-f]{8}-[0-9a-f]{4}-/.test(all) && !all.includes(A.user.id), all.slice(0, 120));
      ok('leaderboard: p_limit is kept within 1..10', (await raw('POST', '/rest/v1/rpc/leaderboard_top', { body: { p_limit: 50 } })).body.length <= 10 && (await raw('POST', '/rest/v1/rpc/leaderboard_top', { body: { p_limit: 0 } })).body.length === 1);
      r = await raw('GET', '/rest/v1/characters?select=name,level');
      ok('leaderboard RLS: anon cannot read the characters table itself', r.status === 401 || (r.status === 200 && r.body.length === 0), `${r.status}`);
      r = await raw('GET', '/rest/v1/profiles?select=username');
      ok('leaderboard RLS: nor the profiles', r.status === 401 || (r.status === 200 && r.body.length === 0));
      ok('leaderboard RLS (SQL): anon has no select on the tables at all', /permission denied/.test(await errCode(Promise.resolve().then(() => s.psql(`begin; set local role anon; select name from public.characters; commit;`)))));
      // portraits
      const pic = png(96, 96);
      await A.rpc('set_character_portrait', { p_id: c4.id, p_png_base64: 'data:image/png;base64,' + pic });
      r = await raw('GET', '/rest/v1/rpc/leaderboard_top?p_limit=1');
      ok('portrait: a PNG is stored and served to the site as base64', r.body[0].name === c4.name && r.body[0].portrait_png_base64 === pic && Buffer.from(r.body[0].portrait_png_base64, 'base64').subarray(1, 4).toString() === 'PNG');
      ok('portrait: not base64 -> PORTRAIT_INVALID', (await errCode(A.rpc('set_character_portrait', { p_id: c4.id, p_png_base64: '***not base64***' }))) === 'PORTRAIT_INVALID');
      ok('portrait: not a PNG (a JPEG) -> PORTRAIT_INVALID', (await errCode(A.rpc('set_character_portrait', { p_id: c4.id, p_png_base64: Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Array(60).fill(1)]).toString('base64') }))) === 'PORTRAIT_INVALID');
      ok('portrait: wider than 256 -> PORTRAIT_INVALID', (await errCode(A.rpc('set_character_portrait', { p_id: c4.id, p_png_base64: png(300, 40, false) }))) === 'PORTRAIT_INVALID');
      ok('portrait: over 30 KB -> PORTRAIT_TOO_LARGE', (await errCode(A.rpc('set_character_portrait', { p_id: c4.id, p_png_base64: png(256, 200) }))) === 'PORTRAIT_TOO_LARGE');
      ok('portrait: another player\'s character -> NOT_FOUND', (await errCode(B.rpc('set_character_portrait', { p_id: c4.id, p_png_base64: pic }))) === 'NOT_FOUND');
      r = await raw('PATCH', `/rest/v1/characters?id=eq.${c4.id}`, { token: aTok, body: { portrait_png: 'AAAA' } });
      ok('portrait: cannot be written around the checks', r.status >= 400 && (await raw('GET', '/rest/v1/rpc/leaderboard_top?p_limit=1')).body[0].portrait_png_base64 === pic);
      await A.rpc('set_character_portrait', { p_id: c4.id, p_png_base64: null });
      ok('portrait: null clears it', (await raw('GET', '/rest/v1/rpc/leaderboard_top?p_limit=1')).body[0].portrait_png_base64 === null);
    }

    // the account goes, its profile and characters go with it
    s.psql(`delete from auth.users where id = '${A.user.id}'`, { user: 'supabase_admin' });
    ok('account delete (dashboard): profile and characters go too', s.psql(`select count(*) from public.characters where account_id = '${A.user.id}'`, { user: 'supabase_admin' }) === '0' && s.psql(`select count(*) from public.profiles where id = '${A.user.id}'`, { user: 'supabase_admin' }) === '0');
  }

  // ============================================================== Phases C and D: the world clock, the start, skills, appearance, the full-body picture
  {
    const sortKeys = (o) => JSON.stringify(Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]])));
    const cStore = memStore(), C = client(cStore), D = client();
    await C.register('Cleo_cd', 'cleo-pass-123'); await D.register('Dora_cd', 'dora-pass-123');
    const wc = await C.rpc('world_clock'), anonWc = await raw('POST', '/rest/v1/rpc/world_clock', { body: {} });
    ok('world clock: the server\'s time in seconds, for players and the site alike', Math.abs(wc - Date.now() / 1000) < 120 && typeof anonWc.body === 'number' && Math.abs(anonWc.body - wc) < 60, `${wc} / ${anonWc.body}`);
    const start = JSON.parse(s.psql(`select value from private.online_config where key = 'start'`, { user: 'supabase_admin' }));
    ok('start: the server copy equals js/online/appearance.js START (a hamlet near Elaia, no skills)', sortKeys(start) === sortKeys(START) && start.near === 'elaia' && start.at === 'hamlet' && Array.isArray(start.skills) && start.skills.length === 0, JSON.stringify(start));
    // every combination of the ids, plus wrong ones, judged alike by the browser and the server
    const looks = [];
    for (const body of [...BODIES, 'x']) for (const hair of [...HAIRS.f, ...HAIRS.m, 'bald']) for (const outfit of [...OUTFITS.f, ...OUTFITS.m]) for (const skin of [...SKINS, 'skin_9']) for (const weapon of [...WEAPONS, 'shield']) looks.push({ body, hair, skin, outfit, weapon });
    for (const hc of [...HAIR_COLORS, 'green', null, 7]) for (const body of BODIES) looks.push({ body, hair: HAIRS[body][1], skin: 'skin_1', outfit: OUTFITS[body][0], weapon: 'spear', hair_color: hc });
    for (const eyes of [...EYES, 'big', null]) for (const ec of [...EYE_COLORS, 'red']) looks.push({ body: 'm', hair: 'm_crop', skin: 'skin_4', outfit: 'm_dark_chiton', weapon: 'axe', eyes, eye_color: ec }); // (Roy 29.10)
    const verdicts = s.psql(`select string_agg(case when public.valid_appearance(x) then '1' else '0' end, '' order by i) from jsonb_array_elements(${sqlStr(JSON.stringify(looks))}::jsonb) with ordinality t(x, i)`, { user: 'supabase_admin' });
    const js = looks.map((a) => (validAppearance(a) ? '1' : '0')).join(''), diff = looks.filter((a, i) => js[i] !== verdicts[i]);
    ok(`appearance: the browser and the server agree on all ${looks.length} looks (${[...js].filter((x) => x === '1').length} valid: 2 bodies x 3 hairs x 4 skins x 3 outfits x 3 weapons, 6 hair colours, 3 x 3 eyes)`, !diff.length && [...js].filter((x) => x === '1').length === 216 + 12 + 9, JSON.stringify(diff.slice(0, 2)));
    const kl = await C.rpc('create_character', { p_name: 'Kleio', p_appearance: { body: 'm', hair: 'm_locks', skin: 'skin_1', outfit: 'm_white_chiton', weapon: 'axe' } });
    const skillsOf = (X) => X.select(`character_skills?select=skill_id,rank,source&character_id=eq.${kl.id}`);
    ok('create: a man with the starter axe is made; no hair colour sent: the man\'s default (black)', kl.appearance.body === 'm' && kl.appearance.weapon === 'axe' && kl.appearance.hair_color === 'black' && kl.level === 1);
    const wh = await C.rpc('create_character', { p_name: 'Leuke', p_appearance: { ...VAL_LOOK, hair: 'f_loose', hair_color: 'white' } });
    ok('create: a white-haired woman: the hair colour is stored', wh.appearance.hair_color === 'white' && wh.appearance.hair === 'f_loose');
    ok('create: an unknown hair colour is refused', (await errCode(C.rpc('create_character', { p_name: 'Chloris', p_appearance: { ...VAL_LOOK, hair_color: 'green' } }))) === 'APPEARANCE_INVALID');
    ok('create: a new character starts with no skills (no Dash; only the basic attack)', (await skillsOf(C)).length === 0);
    s.psql(`insert into public.character_skills (character_id, skill_id, source, source_ref) values ('${kl.id}', 'charge', 'quest', 'tutorial_2')`, { user: 'supabase_admin' });
    const mine = await skillsOf(C);
    ok('skills: the owner reads its character\'s skills (rank 1 by default)', mine.length === 1 && mine[0].skill_id === 'charge' && mine[0].rank === 1 && mine[0].source === 'quest');
    ok('skills (RLS): another player sees none of them', (await skillsOf(D)).length === 0);
    let r = await raw('POST', '/rest/v1/character_skills', { token: tokenOf(C, cStore), body: { character_id: kl.id, skill_id: 'bound', source: 'shop' } });
    ok('skills (RLS): a player cannot grant itself a skill', r.status >= 400 && (await skillsOf(C)).length === 1, `${r.status}`);
    r = await raw('PATCH', `/rest/v1/character_skills?character_id=eq.${kl.id}`, { token: tokenOf(C, cStore), body: { rank: 5 } });
    ok('skills (RLS): nor raise its rank', (await skillsOf(C))[0].rank === 1, `${r.status}`);
    r = await raw('GET', '/rest/v1/character_skills?select=skill_id');
    ok('skills (RLS): the site (anon) reads none', r.status === 401 || (r.status === 200 && r.body.length === 0), `${r.status}`);
    // the full-body picture (js/online/portrait.js: 160 x 320)
    const full = png(160, 320, false);
    ok('portrait: a full-body 160 x 320 picture is taken', (await errCode(C.rpc('set_character_portrait', { p_id: kl.id, p_png_base64: 'data:image/png;base64,' + full }))) === 'NO_ERROR'
      && (await C.select(`characters?select=portrait_png&id=eq.${kl.id}`))[0].portrait_png === full);
    ok('portrait: up to 256 x 512', (await errCode(C.rpc('set_character_portrait', { p_id: kl.id, p_png_base64: png(256, 512, false) }))) === 'NO_ERROR');
    ok('portrait: taller than 512 -> PORTRAIT_INVALID', (await errCode(C.rpc('set_character_portrait', { p_id: kl.id, p_png_base64: png(120, 600, false) }))) === 'PORTRAIT_INVALID');
    ok('portrait: a 160 x 320 picture over 30 KB (noise) -> PORTRAIT_TOO_LARGE', (await errCode(C.rpc('set_character_portrait', { p_id: kl.id, p_png_base64: png(160, 320) }))) === 'PORTRAIT_TOO_LARGE');
    ok('portrait: the stored one is still the last good one', (await C.select(`characters?select=portrait_png&id=eq.${kl.id}`))[0].portrait_png.length < 20000);
    // the sanctuary's own read: the characters with their gear and weapon out of the last save
    await C.rpc('save_character_world', { p_id: kl.id, p_world: { hero: { gear: { body: 'battle_dress' }, weapon: 'village_axe' } }, p_rev: kl.rev | 0 });
    const row = (await C.select('characters?select=id,slot,name,level,exp,appearance,portrait_png,portrait_at,gear:world->hero->gear,weapon:world->hero->>weapon&order=slot.asc'))[0];
    ok('sanctuary read: name, level, look, picture and when it was painted, and the gear and weapon of the last save', row.name === 'Kleio' && row.weapon === 'village_axe' && row.gear?.body === 'battle_dress' && !!row.portrait_png && Math.abs(Date.parse(row.portrait_at) - Date.now()) < 120000, JSON.stringify({ ...row, portrait_png: !!row.portrait_png }));
    await C.rpc('delete_character', { p_id: kl.id, p_confirm_name: 'kleio' });
    ok('delete: its skills reach no one any more (no character holds them)', (await skillsOf(C)).length === 0 && (await C.select(`characters?select=id&id=eq.${kl.id}`)).length === 0);
    ok('phase C/D migration: no destructive words (the live project takes it through a connector)', !/drop|delete|truncate/i.test(readFileSync(new URL('../migrations/20261027120000_phase_cd.sql', import.meta.url), 'utf8')));
  }

  // ============================================================== online pacing config: the server's copy agrees
  {
    const srv = JSON.parse(s.psql(`select value from private.online_config where key = 'pacing'`, { user: 'supabase_admin' }));
    ok('pacing: the server copy equals js/online/pacing.js', JSON.stringify(srv) === JSON.stringify(Object.fromEntries(Object.keys(srv).map((k) => [k, SERVER_COPY[k]]))) && Object.keys(srv).length === Object.keys(SERVER_COPY).length, JSON.stringify(srv));
    ok('pacing: the bands add up to the target (~3,300 h to level 300) and join up', hoursToReach(300) === TARGET_HOURS && BANDS.every((b, i) => i === 0 || b.from === BANDS[i - 1].to) && BANDS.at(-1).to === 300);
    ok('pacing: shop tiers rise town by town and stop at the shop cap', SHOP_TIERS.every((t, i) => i === 0 || (t.levels[0] > SHOP_TIERS[i - 1].levels[0] && t.price > SHOP_TIERS[i - 1].price)) && SHOP_TIERS.at(-1).levels[1] === SHOP_MAX_LEVEL);
    ok('pacing: players cannot read the config table', /permission denied/.test(await errCode(Promise.resolve().then(() => s.psql(`begin; set local role authenticated; select * from private.online_config; commit;`)))));
  }

  // ============================================================== bug reports (20261026180000_bug_reports.sql)
  {
    const BUG_SQL = path.join(MIGRATIONS, '20261026180000_bug_reports.sql');
    const bugSrc = readFileSync(BUG_SQL, 'utf8');
    ok('bug reports: the migration holds no DROP and no DELETE (the live connector refuses them)', !/drop|delete/i.test(bugSrc));
    const adm = (sql) => s.psql(sql, { user: 'supabase_admin' });
    const fp = (n) => ('fp_test_' + n).padEnd(24, 'x');
    const args = (o = {}) => ({ p_text: 'The camera gets stuck in the wall.', p_mode: 'campaign', p_fingerprint: fp('a'), ...o });
    // anon: the publishable key, no session (the campaign)
    let r = await raw('POST', '/rest/v1/rpc/submit_bug_report', { body: args({ p_category: 'visual', p_build: 'r31', p_launcher: '1.1.0', p_platform: 'Linux; Chrome 130', p_lang: 'he', p_context: { area: 'Corinth', level: 7, pos: [120, -40], fps: 58 } }) });
    ok('bug reports: anon can submit (publishable key, no session)', r.status === 200 && r.body?.ok === true && Number.isInteger(r.body.id), `${r.status} ${JSON.stringify(r.body)}`);
    const row = JSON.parse(adm(`select row_to_json(b) from public.bug_reports b where id = ${r.body.id}`));
    ok('bug reports: every field is stored; status new; no account', row.text === 'The camera gets stuck in the wall.' && row.category === 'visual' && row.mode === 'campaign' && row.build === 'r31' && row.launcher === '1.1.0' && row.lang === 'he' && row.context.area === 'Corinth' && row.context.fps === 58 && row.status === 'new' && row.user_id === null && !!row.created_at, JSON.stringify(row).slice(0, 200));
    r = await raw('POST', '/rest/v1/rpc/submit_bug_report', { key: s.keys.anon, body: args({ p_fingerprint: fp('legacy') }) });
    ok('bug reports: the legacy anon JWT may submit too', r.status === 200 && r.body?.ok === true, `${r.status}`);
    // through the game's own code (js/online/bugreport.js): campaign -> anonymous; online signed in -> the account
    const bs = memStore(), camp = createBugReporter({ client: client(bs), mode: 'campaign', storage: bs, online: () => true });
    const sent = await camp.send({ text: 'Fell through the floor of the temple', category: 'gameplay', build: 'r31', lang: 'en', context: { area: 'Delphi', level: 3 } });
    ok('bug reports: the game\'s reporter (campaign) sends anonymously with its fingerprint', sent.status === 'sent' && adm(`select coalesce(user_id::text, 'null') || '|' || fingerprint || '|' || mode from public.bug_reports where id = ${sent.id}`) === `null|${bs.getItem('so-bug-fp')}|campaign`);
    const uStore = memStore(), U = client(uStore); await U.register('Bugsy', 'bugsy-pass-12');
    const onl = createBugReporter({ client: U, mode: 'online', storage: uStore, online: () => true });
    const s2 = await onl.send({ text: 'The chat box overlaps the map', category: 'visual' });
    ok('bug reports: online and signed in, the account is recorded', s2.status === 'sent' && adm(`select user_id || '|' || mode from public.bug_reports where id = ${s2.id}`) === `${U.user.id}|online`);
    // a modified client cannot claim another account: user_id comes from the session, never from the arguments
    r = await raw('POST', '/rest/v1/rpc/submit_bug_report', { body: { ...args({ p_fingerprint: fp('claim') }), p_user_id: U.user.id } });
    ok('bug reports: no way to pass a user id (unknown argument refused)', r.status >= 400, `${r.status}`);

    // nobody reads (or changes) the table through the API
    r = await raw('GET', '/rest/v1/bug_reports?select=*');
    ok('bug reports RLS: anon cannot read the table', r.status >= 400 || (Array.isArray(r.body) && r.body.length === 0), `${r.status} ${JSON.stringify(r.body).slice(0, 80)}`);
    r = await raw('GET', '/rest/v1/bug_reports?select=*', { token: tokenOf(U, uStore) });
    ok('bug reports RLS: a signed-in player cannot read it either, not even their own', r.status >= 400 || (Array.isArray(r.body) && r.body.length === 0), `${r.status}`);
    r = await raw('POST', '/rest/v1/bug_reports', { body: { text: 'straight into the table', mode: 'campaign', fingerprint: fp('direct') } });
    ok('bug reports RLS: no insert around the function', r.status >= 400, `${r.status}`);
    r = await raw('PATCH', `/rest/v1/bug_reports?id=eq.${sent.id}`, { token: tokenOf(U, uStore), body: { status: 'done' } });
    ok('bug reports RLS: no status change by a player', r.status >= 400 && adm(`select status from public.bug_reports where id = ${sent.id}`) === 'new', `${r.status}`);
    for (const role of ['anon', 'authenticated']) {
      ok(`bug reports RLS (SQL): ${role} has no select on the table`, /permission denied/.test(await errCode(Promise.resolve().then(() => s.psql(`begin; set local role ${role}; select text from public.bug_reports; commit;`)))));
    }

    // the fields, checked on the server
    const code = async (o) => errCode(Promise.resolve(raw('POST', '/rest/v1/rpc/submit_bug_report', { body: args({ p_fingerprint: fp('len'), ...o }) })).then((x) => { if (x.status >= 400) { const e = new Error(x.body?.message); e.code = x.body?.message; throw e; } return x; }));
    ok('bug reports: 9 characters -> TEXT_LENGTH', (await code({ p_text: '123456789' })) === 'TEXT_LENGTH');
    ok('bug reports: 9 characters padded with spaces -> TEXT_LENGTH (trimmed first)', (await code({ p_text: '   123456789 \n\n  ' })) === 'TEXT_LENGTH');
    ok('bug reports: 2001 characters -> TEXT_LENGTH', (await code({ p_text: 'x'.repeat(2001) })) === 'TEXT_LENGTH');
    ok('bug reports: no text -> TEXT_LENGTH', (await code({ p_text: null })) === 'TEXT_LENGTH');
    ok('bug reports: exactly 10 and 2000 characters (Hebrew counts as characters) are fine', (await code({ p_text: 'אבגדהוזחטי' })) === 'NO_ERROR' && (await code({ p_text: 'ש'.repeat(2000), p_fingerprint: fp('len2') })) === 'NO_ERROR');
    ok('bug reports: an unknown category -> CATEGORY_INVALID', (await code({ p_category: 'cheating' })) === 'CATEGORY_INVALID');
    ok('bug reports: an unknown mode -> MODE_INVALID', (await code({ p_mode: 'arcade' })) === 'MODE_INVALID');
    ok('bug reports: a missing or odd fingerprint -> FINGERPRINT_INVALID', (await code({ p_fingerprint: 'short' })) === 'FINGERPRINT_INVALID' && (await code({ p_fingerprint: 'has spaces in it, not allowed!' })) === 'FINGERPRINT_INVALID');
    ok('bug reports: a long platform / build / launcher / language -> FIELD_TOO_LONG', (await code({ p_platform: 'p'.repeat(201) })) === 'FIELD_TOO_LONG' && (await code({ p_build: 'b'.repeat(41) })) === 'FIELD_TOO_LONG' && (await code({ p_launcher: 'l'.repeat(41) })) === 'FIELD_TOO_LONG' && (await code({ p_lang: 'x'.repeat(13) })) === 'FIELD_TOO_LONG');
    ok('bug reports: a context that is not an object, or over 2 KB -> CONTEXT_INVALID', (await code({ p_context: [1, 2] })) === 'CONTEXT_INVALID' && (await code({ p_context: { junk: 'x'.repeat(2100) } })) === 'CONTEXT_INVALID');
    ok('bug reports: the game\'s reporter refuses a short text before sending', (await errCode(camp.send({ text: 'too short' }))) === 'TEXT_LENGTH');
    ok('bug reports: buildReport keeps the context small', JSON.stringify(buildReport({ text: 'abcdefghijkl', mode: 'campaign', context: { big: 'y'.repeat(5000) } }).p_context).length < 200);

    // rate limits: 5 an hour per anonymous fingerprint, 5 per account whatever the fingerprint, and a cap for everyone
    let codes = [];
    for (let i = 0; i < 6; i++) codes.push(await code({ p_fingerprint: fp('rl1'), p_text: 'rate limit test ' + i }));
    ok('bug reports: the 6th report in an hour from one fingerprint -> RATE_LIMITED', codes.slice(0, 5).every((c) => c === 'NO_ERROR') && codes[5] === 'RATE_LIMITED', codes.join());
    ok('bug reports: ... while another fingerprint still may', (await code({ p_fingerprint: fp('rl2') })) === 'NO_ERROR');
    codes = [];
    for (let i = 0; i < 5; i++) codes.push(await errCode(U.rpc('submit_bug_report', args({ p_mode: 'online', p_fingerprint: fp('acct' + i), p_text: 'from the account ' + i }))));
    ok('bug reports: an account is limited whatever fingerprint it sends (it already sent 1: 4 more, then RATE_LIMITED)', codes.slice(0, 4).every((c) => c === 'NO_ERROR') && codes[4] === 'RATE_LIMITED', codes.join());
    adm(`update public.bug_reports set created_at = created_at - interval '61 minutes' where fingerprint = '${fp('rl1')}'`);
    ok('bug reports: an hour later the fingerprint may send again', (await code({ p_fingerprint: fp('rl1') })) === 'NO_ERROR');
    const inWindow = +adm(`select count(*) from public.bug_reports where created_at > now() - interval '60 minutes'`);
    adm(`insert into public.bug_reports (text, mode, fingerprint) select 'filler report ' || g, 'campaign', 'filler_' || lpad(g::text, 12, '0') from generate_series(1, ${150 - inWindow}) g`);
    ok('bug reports: after 150 reports from anyone in an hour, everyone waits (a fresh fingerprint too)', (await code({ p_fingerprint: fp('fresh') })) === 'RATE_LIMITED' && (await errCode(createBugReporter({ client: client(), mode: 'campaign', storage: memStore(), online: () => true }).send({ text: 'a brand new player here' }))) === 'RATE_LIMITED');
    adm(`update public.bug_reports set created_at = created_at - interval '2 hours'`);
    ok('bug reports: once the hour has passed, reports go through again', (await code({ p_fingerprint: fp('fresh') })) === 'NO_ERROR');
    // concurrent submits from one fingerprint never pass the limit
    const burst = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => raw('POST', '/rest/v1/rpc/submit_bug_report', { body: args({ p_fingerprint: fp('burst'), p_text: 'burst report number ' + i }) })));
    ok('bug reports: 8 at once from one fingerprint: exactly 5 stored', burst.filter((x) => x.value?.status === 200).length === 5 && adm(`select count(*) from public.bug_reports where fingerprint = '${fp('burst')}'`) === '5');
    // the same report sent again (the queue flushed by two pages, a reload mid-send): stored once, the same id back
    const T = '2026-10-26T10:00:00.123Z', dupe = (o = {}) => raw('POST', '/rest/v1/rpc/submit_bug_report', { body: args({ p_fingerprint: fp('dup'), p_text: 'the bridge in Delphi has no collision', p_client_at: T, ...o }) });
    const twice = await Promise.all([dupe(), dupe()]);
    ok('bug reports: one report sent twice at once (same sender, time written and text): stored once, both get its id', twice.every((x) => x.status === 200 && x.body?.id === twice[0].body.id) && adm(`select count(*) from public.bug_reports where fingerprint = '${fp('dup')}'`) === '1', JSON.stringify(twice.map((x) => x.body)));
    ok('bug reports: the same text written at another time is another report', (await dupe({ p_client_at: '2026-10-26T10:05:00.000Z' })).body?.id > twice[0].body.id && adm(`select count(*) from public.bug_reports where fingerprint = '${fp('dup')}'`) === '2');
    for (let i = 0; i < 3; i++) await dupe({ p_client_at: null, p_text: 'filling the hour ' + i });
    ok('bug reports: a resend is not refused by the limit it reached itself (the 5 stored, then the first again)', (await code({ p_fingerprint: fp('dup'), p_text: 'a sixth one' })) === 'RATE_LIMITED' && (await dupe()).body?.id === twice[0].body.id);

    // the offline queue (the game's code): kept while the server cannot be reached, sent when it can
    const qs = memStore(); let up = false;
    const flaky = { signedIn: () => false, publicRpc: (fn, a) => (up ? client(qs).publicRpc(fn, a) : Promise.reject(Object.assign(new Error('NETWORK'), { code: 'NETWORK' }))) };
    const q = createBugReporter({ client: flaky, mode: 'campaign', storage: qs, online: () => true });
    ok('bug reports queue: a flush with nothing queued (the game\'s start) sends nothing', (await q.flush()) === 0); // (and must not block the flushes after it)
    const qr = await q.send({ text: 'written on the ferry with no signal', category: 'other' });
    ok('bug reports queue: a network failure keeps the report in localStorage', qr.status === 'queued' && q.queued() === 1 && JSON.parse(qs.getItem(QUEUE_KEY))[0].p_text === 'written on the ferry with no signal');
    up = true; const flushed = await q.flush();
    ok('bug reports queue: sent once the server answers, and the queue empties', flushed === 1 && q.queued() === 0 && adm(`select count(*) from public.bug_reports where text = 'written on the ferry with no signal' and client_at is not null`) === '1');

    // Roy's side: the daily list and the triage, service only
    r = await raw('POST', '/rest/v1/rpc/bug_reports_since', { body: { p_since: '2000-01-01T00:00:00Z' } });
    ok('digest: anon cannot call bug_reports_since', r.status >= 400 && !JSON.stringify(r.body).includes('camera'), `${r.status}`);
    r = await raw('POST', '/rest/v1/rpc/bug_reports_since', { token: tokenOf(U, uStore), body: { p_since: '2000-01-01T00:00:00Z' } });
    ok('digest: a signed-in player cannot either', r.status >= 400, `${r.status}`);
    ok('digest: nor through SQL as authenticated', /permission denied/.test(await errCode(Promise.resolve().then(() => s.psql(`begin; set local role authenticated; select * from public.bug_reports_since(now() - interval '1 day'); commit;`)))));
    r = await raw('POST', '/rest/v1/rpc/bug_reports_since', { key: s.keys.service, headers: { authorization: 'Bearer ' + s.keys.service }, body: { p_since: new Date(Date.now() - 86400e3 * 2).toISOString() } });
    ok('digest: the service_role key gets every report since a time, oldest first', r.status === 200 && Array.isArray(r.body) && r.body.length >= 10 && r.body.every((x, i) => i === 0 || x.created_at >= r.body[i - 1].created_at) && r.body.some((x) => x.text === 'The camera gets stuck in the wall.'), `${r.status} ${Array.isArray(r.body) ? r.body.length : JSON.stringify(r.body).slice(0, 80)}`);
    const since = s.psql(`select count(*) from public.bug_reports_since(now() - interval '1 day')`);
    ok('digest: the SQL editor (postgres) runs it too', +since >= 1, since);
    r = await raw('POST', '/rest/v1/rpc/set_bug_status', { body: { p_id: sent.id, p_status: 'done' } });
    ok('triage: anon cannot set a status', r.status >= 400 && adm(`select status from public.bug_reports where id = ${sent.id}`) === 'new');
    r = await raw('POST', '/rest/v1/rpc/set_bug_status', { token: tokenOf(U, uStore), body: { p_id: sent.id, p_status: 'done' } });
    ok('triage: nor a player', r.status >= 400 && adm(`select status from public.bug_reports where id = ${sent.id}`) === 'new');
    r = await raw('POST', '/rest/v1/rpc/set_bug_status', { key: s.keys.service, headers: { authorization: 'Bearer ' + s.keys.service }, body: { p_id: sent.id, p_status: 'will_fix', p_note: 'temple floor collider' } });
    ok('triage: the service_role key sets it, with a note', r.status === 200 && r.body?.status === 'will_fix' && r.body?.note === 'temple floor collider' && !!r.body?.triaged_at, `${r.status} ${JSON.stringify(r.body).slice(0, 120)}`);
    ok('triage: the SQL editor too; an unknown status or id is refused', /will_fix|wont_fix/.test(s.psql(`select (public.set_bug_status(${sent.id}, 'wont_fix')).status`)) && /STATUS_INVALID/.test(await errCode(Promise.resolve().then(() => s.psql(`select public.set_bug_status(${sent.id}, 'maybe')`)))) && /NOT_FOUND/.test(await errCode(Promise.resolve().then(() => s.psql(`select public.set_bug_status(999999999, 'done')`)))));
    ok('triage: the note stays when none is given', adm(`select note from public.bug_reports where id = ${sent.id}`) === 'temple floor collider');
    // the migration on its own, twice more (as the connector would apply it again): harmless, reports kept
    const before = adm('select count(*) from public.bug_reports');
    let again = 'ok'; try { s.psql(null, { file: BUG_SQL }); s.psql(null, { file: BUG_SQL }); } catch (e) { again = e.message; }
    ok('bug reports: the migration runs again, twice, and keeps every report', again === 'ok' && adm('select count(*) from public.bug_reports') === before, again.slice(0, 200));
  }

  // ============================================================== the migration can run again
  {
    ok('setup.sql: it is exactly the migrations, up to date', readFileSync(SETUP, 'utf8') === buildSetup());
    let again = 'ok'; try { s.psql(null, { file: SETUP }); s.psql(null, { file: SETUP }); } catch (e) { again = e.message; }
    ok('setup.sql: pasting it again, twice, over a live database is harmless', again === 'ok', again.slice(0, 200));
    ok('setup.sql: the accounts and characters are still there after it', +s.psql('select count(*) from public.profiles', { user: 'supabase_admin' }) >= 4 && +s.psql('select count(*) from public.characters', { user: 'supabase_admin' }) >= 5);
    ok('migration: the admin code survives a re-run', !!s.psql('select 1 from private.admin_secret', { user: 'supabase_admin' }));
  }
} catch (e) {
  fail++; console.log('FAIL  (crashed) ' + (e.stack || e));
} finally {
  await s.stop();
}
console.log(`DB: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
