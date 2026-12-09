// The launcher's account (app/lib/account.js + auth.js + vault.js + loopback.js + ui/rules.js) against a fake Supabase
// (test/fake-auth.mjs, real HTTP): the form rules (username, email, password strength, the age gate of 13, the terms),
// "Sign in / Register" (Roy 09.12: the email first, looked up; sign in by email only; a database without the lookup), register, remember me (kept, restored, forgotten), log out, Google (no Facebook) through the
// loopback redirect with PKCE and the "finish your account" step, forgot password (code and link), the session handed to
// the game (refresh, rotation, sign-out from the game), offline start, and the legal texts / Supabase settings in sync.
//   node --test launcher/test/account.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { require, tmpdir } from './helpers.mjs';
import { FakeAuth } from './fake-auth.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(here, '..', 'app');
const R = require(path.join(APP, 'ui', 'rules.js'));
const { createAuth } = require(path.join(APP, 'lib', 'auth.js'));
const { createVault } = require(path.join(APP, 'lib', 'vault.js'));
const { Account, cleanForm, FORM } = require(path.join(APP, 'lib', 'account.js'));
const { OFFICIAL } = require(path.join(APP, 'lib', 'config.js'));
const { LEGAL } = await import(pathToFileURL(path.join(here, '..', '..', 'js', 'online', 'legal.js')).href);

const TODAY = new Date(2026, 9, 30); // 30 Oct 2026
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const ADULT = iso(1995, 5, 17);
const CODE = 'ABCD2345';

async function setup(t, { fa: faOpts = {}, vaultFile = null, safeStorage = null, openUrl = null } = {}) {
  const fa = await new FakeAuth({ today: () => TODAY, ...faOpts }).start();
  t.after(() => fa.stop());
  fa.codes.set(CODE, null); // (one invitation code, one use)
  const dir = await tmpdir('so-acct');
  const file = vaultFile || path.join(dir, 'launcher', 'account.dat');
  const mk = () => new Account({
    auth: createAuth({ url: fa.url, key: 'test-publishable-key', fetch: (...a) => fetch(...a) }),
    vault: createVault({ file, safeStorage }),
    // the "system browser": follows the redirects (the fake /authorize -> the launcher's loopback address)
    openUrl: openUrl || ((u) => fetch(u, { redirect: 'follow' }).then((r) => r.text())),
    legal: { version: LEGAL.version, minAge: LEGAL.minAge },
    today: () => TODAY,
  });
  return { fa, file, mk, acct: mk() };
}
const regForm = (o = {}) => ({ username: 'Perseus', email: 'perseus@example.com', password: 'Gorgon-slayer9', password2: 'Gorgon-slayer9', birthDate: ADULT, gender: 'male', acceptTerms: true, remember: false, inviteCode: CODE, ...o });

// ---------------------------------------------------------------------------------------------------- the rules
test('rules: the invitation code is 8 letters and digits (A-Z, 2-9), any case, spaces dropped', () => {
  assert.equal(R.INVITE_LENGTH, 8);
  assert.equal(R.cleanInvite(' abcd 2345 '), 'ABCD2345');
  assert.equal(R.inviteProblem('abcd2345'), null);
  assert.equal(R.inviteProblem(''), 'EMPTY'); assert.equal(R.inviteProblem('   '), 'EMPTY');
  for (const bad of ['ABCD234', 'ABCD23456', 'ABCD2341', 'ABCD-23!']) assert.equal(R.inviteProblem(bad), 'INVITE_FORMAT', bad);
  assert.equal(R.registerProblems(regForm({ inviteCode: 'x' }), TODAY).inviteCode, 'INVITE_FORMAT');
  assert.equal(R.finishProblems({ birthDate: ADULT, gender: 'male', acceptTerms: true }, { needInvite: true }, TODAY).inviteCode, 'EMPTY');
  assert.equal(R.finishProblems({ birthDate: ADULT, gender: 'male', acceptTerms: true }, {}, TODAY).inviteCode, undefined);
});

test('rules: usernames as the server (3-16, letters/digits/_, a letter first, reserved names)', () => {
  assert.equal(R.usernameProblem('Val'), null);
  assert.equal(R.usernameProblem('ולרי_2'), null);
  assert.equal(R.usernameProblem(''), 'EMPTY');
  assert.equal(R.usernameProblem('ab'), 'LENGTH');
  assert.equal(R.usernameProblem('a'.repeat(17)), 'LENGTH');
  assert.equal(R.usernameProblem('9lives'), 'START');
  assert.equal(R.usernameProblem('bad name'), 'CHARS');
  assert.equal(R.usernameProblem('Admin'), 'RESERVED');
});
test('rules: email addresses', () => {
  assert.equal(R.emailProblem('a@b.co'), null);
  assert.equal(R.emailProblem(''), 'EMPTY');
  for (const bad of ['a@b', 'a b@c.de', '@c.de', 'a@.de', 'a@b..c']) assert.equal(R.emailProblem(bad), 'FORMAT', bad);
});
test('rules: password strength (8+, a letter and a digit/symbol, not the username, not one repeated character, at most 72 bytes)', () => {
  assert.equal(R.passwordProblem('Gorgon-slayer9'), null);
  assert.equal(R.passwordProblem(''), 'EMPTY');
  assert.equal(R.passwordProblem('Ab1'), 'SHORT');
  assert.equal(R.passwordProblem('abcdefghij'), null);
  assert.equal(R.passwordProblem('1234567890'), null);
  assert.equal(R.passwordProblem('aaaaaaaa'), null);
  assert.equal(R.passwordProblem('perseus123', { username: 'Perseus' }), null);
  assert.equal(R.passwordProblem('x1' + 'ש'.repeat(40)), 'LONG'); // 82 bytes
  assert.ok(R.passwordScore('Gorgon-slayer9!') > R.passwordScore('gorgon12'));
});
test('rules: the age gate is 13 (a 13th birthday today passes, tomorrow does not), no future or pre-1900 dates', () => {
  assert.equal(R.MIN_AGE, 13);
  assert.equal(R.birthProblem(iso(2013, 10, 30), TODAY), null);
  assert.equal(R.birthProblem(iso(2013, 10, 31), TODAY), 'TOO_YOUNG');
  assert.equal(R.birthProblem(iso(2020, 1, 1), TODAY), 'TOO_YOUNG');
  assert.equal(R.birthProblem(iso(2027, 1, 1), TODAY), 'FUTURE');
  assert.equal(R.birthProblem(iso(1899, 12, 31), TODAY), 'TOO_OLD');
  assert.equal(R.birthProblem('2001-02-29', TODAY), 'INVALID');
  assert.equal(R.birthProblem('', TODAY), 'EMPTY');
  assert.equal(R.ageOn(iso(2000, 10, 31), TODAY), 25);
});
test('rules: the registration form needs everything, matching passwords, a gender and the terms', () => {
  assert.deepEqual(R.registerProblems(regForm(), TODAY), {});
  const p = R.registerProblems({ username: '', email: 'x', password: 'abcdefgh1', password2: 'abcdefgh2', birthDate: '', gender: '', acceptTerms: false }, TODAY);
  assert.deepEqual(p, { email: 'FORMAT', inviteCode: 'EMPTY', password2: 'MISMATCH', birthDate: 'EMPTY', gender: 'EMPTY', acceptTerms: 'REQUIRED' });
  assert.equal(R.registerProblems(regForm({ acceptTerms: 'yes' }), TODAY).acceptTerms, 'REQUIRED');
});

// ---------------------------------------------------------------------------------------------------- sign in, remember, log out
test('sign in with the email (Roy 09.12: no username sign-in); a wrong password; remember me off keeps nothing on disk', async (t) => {
  const { fa, file, acct } = await setup(t);
  fa.addUser({ username: 'Ariadne', email: 'ari@example.com', password: 'Thread-0f-gold', birth_date: ADULT, gender: 'female', terms_version: LEGAL.version });
  await acct.start();
  assert.equal(acct.status, 'signed-out');
  let r = await acct.signIn({ email: 'ari@example.com', password: 'nope-nope-1', remember: false });
  assert.equal(r.ok, false); assert.equal(r.error, 'BAD_CREDENTIALS'); assert.equal(r.fields.password, 'BAD_CREDENTIALS');
  r = await acct.signIn({ email: '', password: '' });
  assert.deepEqual(r.fields, { email: 'EMPTY', password: 'EMPTY' });
  r = await acct.signIn({ email: 'ariadne', password: 'Thread-0f-gold' });
  assert.deepEqual(r.fields, { email: 'FORMAT' }, 'a username is not an address: refused on the field, nothing sent');
  r = await acct.signIn({ email: 'ari@example.com', password: 'Thread-0f-gold', remember: false });
  assert.equal(r.ok, true); assert.equal(acct.status, 'signed-in'); assert.equal(acct.view().username, 'Ariadne', 'the public name is shown as before');
  assert.ok(!fs.existsSync(file), 'nothing remembered');
  assert.ok(!fa.log.some((l) => l.path === '/rest/v1/rpc/login_email'), 'no username lookup any more');
  await acct.signOut();
  r = await acct.signIn({ email: 'ARI@example.com', password: 'Thread-0f-gold' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(!JSON.stringify(acct.view()).includes(acct.session.access_token), 'the page never sees a token');
});

test('remember me: the session survives a restart (skips the sign-in page); log out forgets it and revokes it', async (t) => {
  const { fa, file, mk, acct } = await setup(t);
  fa.addUser({ username: 'Theseus', email: 'theseus@example.com', password: 'Labyrinth-77', birth_date: ADULT, gender: 'male', terms_version: LEGAL.version });
  await acct.start();
  assert.equal((await acct.signIn({ email: 'theseus@example.com', password: 'Labyrinth-77', remember: true })).ok, true);
  assert.ok(fs.existsSync(file), 'kept on disk');
  const raw = fs.readFileSync(file, 'utf8');
  assert.ok(!raw.includes('Labyrinth-77'), 'never the password');
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600, 'readable by the user only');
  assert.equal(acct.view().storage, 'file'); // (no OS secure storage in this test: see the vault test below)
  // a new launcher run
  const second = mk();
  await second.start();
  assert.equal(second.status, 'signed-in'); assert.equal(second.view().username, 'Theseus'); assert.equal(second.remember, true);
  // the refresh token rotated: the file holds the new one, the old one is spent
  assert.notEqual(JSON.parse(JSON.parse(fs.readFileSync(file, 'utf8')).data).refresh_token, JSON.parse(JSON.parse(raw).data).refresh_token);
  const rtBefore = second.session.refresh_token;
  await second.signOut();
  assert.equal(second.status, 'signed-out');
  assert.ok(!fs.existsSync(file), 'forgotten');
  assert.ok(!fa.refresh.has(rtBefore), 'revoked on the server');
  const third = mk(); await third.start();
  assert.equal(third.status, 'signed-out');
});

test('remember me: a remembered session the server no longer knows -> the sign-in page, and the file is deleted', async (t) => {
  const { fa, file, mk, acct } = await setup(t);
  fa.addUser({ username: 'Icarus', email: 'icarus@example.com', password: 'Wax-wings-1', birth_date: ADULT, gender: 'male', terms_version: LEGAL.version });
  await acct.signIn({ email: 'icarus@example.com', password: 'Wax-wings-1', remember: true });
  fa.refresh.clear();
  const again = mk(); await again.start();
  assert.equal(again.status, 'signed-out'); assert.equal(again.notice, 'SESSION_EXPIRED'); assert.ok(!fs.existsSync(file));
});

test('remember me while offline: the launcher opens (status offline), keeps the file, and tries again later', async (t) => {
  const { fa, file, mk, acct } = await setup(t);
  fa.addUser({ username: 'Daedalus', email: 'dae@example.com', password: 'Maze-maker-2', birth_date: ADULT, gender: 'male', terms_version: LEGAL.version });
  await acct.signIn({ email: 'dae@example.com', password: 'Maze-maker-2', remember: true });
  fa.down = true;
  const off = mk(); await off.start();
  assert.equal(off.status, 'offline'); assert.equal(off.view().username, 'Daedalus'); assert.ok(fs.existsSync(file));
  assert.equal(await off.sessionForGame(), null, 'nothing to hand over while offline');
  fa.down = false;
  const s = await off.sessionForGame();
  assert.equal(off.status, 'signed-in'); assert.ok(s && s.access_token && s.user.username === 'Daedalus');
});

test('the vault uses the OS secure storage when there is one (and says when there is none)', async () => {
  const dir = await tmpdir('so-vault');
  const fake = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from('ENC:' + Buffer.from(s).toString('hex')), decryptString: (b) => Buffer.from(String(b).slice(4), 'hex').toString(), getSelectedStorageBackend: () => 'gnome_libsecret' };
  const v = createVault({ file: path.join(dir, 'a.dat'), safeStorage: fake, platform: 'linux' });
  assert.equal(v.mode(), 'os');
  v.save({ refresh_token: 'rt_secret' });
  assert.ok(!fs.readFileSync(path.join(dir, 'a.dat'), 'utf8').includes('rt_secret'), 'encrypted on disk');
  assert.deepEqual(v.load(), { refresh_token: 'rt_secret' });
  assert.equal(createVault({ file: path.join(dir, 'b.dat'), safeStorage: { ...fake, getSelectedStorageBackend: () => 'basic_text' }, platform: 'linux' }).mode(), 'file');
  assert.equal(createVault({ file: path.join(dir, 'c.dat'), safeStorage: fake, platform: 'win32' }).mode(), 'os');
  // another machine's file (cannot be decrypted): forgotten, not an error
  const broken = createVault({ file: path.join(dir, 'a.dat'), safeStorage: { ...fake, decryptString: () => { throw new Error('bad key'); } }, platform: 'win32' });
  assert.equal(broken.load(), null); assert.ok(!fs.existsSync(path.join(dir, 'a.dat')));
});

// ---------------------------------------------------------------------------------------------------- register
test('register: every field checked first (age gate 13, terms required, passwords, gender); a taken username; success signs in', async (t) => {
  const { fa, acct } = await setup(t);
  fa.addUser({ username: 'Medusa', email: 'medusa@example.com', password: 'Stone-gaze-1', birth_date: ADULT, gender: 'female', terms_version: LEGAL.version });
  await acct.start();
  let r = await acct.register(regForm({ birthDate: iso(2014, 1, 1) }));
  assert.equal(r.ok, false); assert.equal(r.fields.birthDate, 'TOO_YOUNG');
  r = await acct.register(regForm({ acceptTerms: false }));
  assert.equal(r.fields.acceptTerms, 'REQUIRED');
  r = await acct.register(regForm({ password2: 'something-else1' }));
  assert.equal(r.fields.password2, 'MISMATCH');
  r = await acct.register(regForm({ password: 'short1', password2: 'short1' }));
  assert.equal(r.fields.password, 'SHORT');
  r = await acct.register(regForm({ gender: 'robot' }));
  assert.equal(r.fields.gender, 'EMPTY');
  assert.equal(fa.log.filter((l) => l.path === '/auth/v1/signup').length, 0, 'nothing sent while the form is wrong');
  r = await acct.register(regForm({ inviteCode: '' }));
  assert.equal(r.fields.inviteCode, 'EMPTY');
  r = await acct.register(regForm({ inviteCode: 'ZZZZZZZZ' })); // (well formed, but the server has no such code)
  assert.equal(r.ok, false); assert.equal(r.error, 'SIGNUP_REJECTED');
  assert.equal(fa.byEmail('perseus@example.com'), null, 'no account without a good code');
  r = await acct.register(regForm({ email: 'medusa@example.com' }));
  assert.equal(r.error, 'EMAIL_TAKEN'); assert.equal(r.fields.email, 'EMAIL_TAKEN');
  r = await acct.register(regForm());
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(acct.status, 'signed-in');
  const sent = fa.log.filter((l) => l.path === '/auth/v1/signup' && l.body.email === 'perseus@example.com').pop().body.data;
  assert.deepEqual(sent, { birth_date: ADULT, gender: 'male', terms_version: LEGAL.version, invite_code: CODE }, 'the accepted terms version and the invitation code go along; no username (Roy 20.11), even when the form carries one');
  assert.match(acct.view().username, /^Player\d{4}$/, 'the server gave the account its public name');
  assert.equal(fa.codes.get(CODE), fa.byEmail('perseus@example.com').id, 'the code is used up');
  await acct.signOut();
  r = await acct.register(regForm({ username: 'perseus2', email: 'p2@example.com', inviteCode: ' abcd 2345 ' }));
  assert.equal(r.ok, false, 'a code works once');
  const u = fa.byEmail('perseus@example.com');
  assert.equal(u.profile.terms_version, LEGAL.version); assert.ok(u.profile.terms_accepted_at);
});

// main.js passes each form through cleanForm (IPC launcher:auth) before Account sees it. Before 1.6.2 it had no inviteCode,
// so the code typed on "Create account" (and on Google's "finish your account") never arrived: every launcher sign-up was
// refused as "An invitation code is required" and nothing reached Supabase. The unit tests above call Account directly,
// so this test drives the same forms through cleanForm.
test('IPC forms: cleanForm keeps every field the page sends (the invitation code too), and register works through it', async (t) => {
  const page = fs.readFileSync(path.join(APP, 'ui', 'account.js'), 'utf8');
  const names = new Set([...page.matchAll(/\b(?:text|check)\('([A-Za-z0-9]+)'/g)].map((m) => m[1]));
  names.add('gender'); // the radio group (values() puts out.gender)
  assert.ok(names.has('inviteCode') && names.size >= 8, [...names].join(','));
  assert.ok('username' in FORM, 'the "Change name" window sends username (ui/launcher.js)');
  for (const n of names) assert.ok(n in FORM, `cleanForm drops the page's field "${n}"`);
  assert.equal(cleanForm({ inviteCode: ' abcd-2345 ' }).inviteCode, ' abcd-2345 ', 'kept as typed (Account cleans it)');
  assert.equal(cleanForm({ inviteCode: 'X'.repeat(40) }).inviteCode.length, 16, 'length-capped');
  assert.deepEqual(cleanForm({ inviteCode: 12345678, evil: 'x', acceptTerms: 'yes' }), {}, 'strings and booleans of known fields only');

  const { fa, acct } = await setup(t);
  await acct.start();
  const r = await acct.register(cleanForm(regForm({ inviteCode: CODE.toLowerCase() })));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(fa.log.filter((l) => l.path === '/auth/v1/signup').pop().body.data.invite_code, CODE, 'the code reaches the sign-up as invite_code, in capitals');
  assert.equal(fa.codes.get(CODE), fa.byEmail('perseus@example.com').id, 'and is used up');
});

test('register: a project that confirms addresses -> the code page; a wrong code, then the code from the mail signs in', async (t) => {
  const { fa, acct, file } = await setup(t, { fa: { confirmEmail: true } });
  await acct.start();
  const r = await acct.register(regForm({ remember: true }));
  assert.equal(r.ok, true); assert.equal(r.confirm, true); assert.equal(acct.status, 'confirm');
  const v = acct.view();
  assert.equal(v.confirmEmail, 'perseus@example.com'); assert.equal(v.confirm.from, 'register'); assert.ok(v.confirm.resendAt > Date.now() + 50000, 'a minute before "send a new code"');
  assert.equal(acct.gameSession(), null);
  // the code's shape is checked first (6 digits; spaces from a paste are fine)
  assert.deepEqual((await acct.verifyConfirm({ code: '12ab' })).fields, { code: 'CODE_DIGITS' });
  assert.deepEqual((await acct.verifyConfirm({ code: '' })).fields, { code: 'CODE' });
  const wrong = await acct.verifyConfirm({ code: fa.lastCode('perseus@example.com') === '000000' ? '111111' : '000000' });
  assert.equal(wrong.error, 'CODE_WRONG'); assert.deepEqual(wrong.fields, { code: 'CODE_WRONG' }); assert.equal(acct.status, 'confirm');
  // too soon for a new mail
  assert.equal((await acct.resendConfirm()).error, 'RESEND_WAIT');
  const code = fa.lastCode('perseus@example.com');
  const ok = await acct.verifyConfirm({ code: code.slice(0, 3) + ' ' + code.slice(3) });
  assert.equal(ok.ok, true); assert.equal(acct.status, 'signed-in'); assert.match(acct.view().username, /^Player\d{4}$/); assert.equal(acct.view().confirm, null);
  assert.equal(fa.byEmail('perseus@example.com').unconfirmed, false);
  assert.ok(fs.existsSync(file), 'remember me (chosen on the register form) is kept');
  assert.ok(fa.log.some((l) => l.path === '/auth/v1/verify' && l.body.type === 'signup' && l.body.email === 'perseus@example.com'));
});

test('confirm: "send a new code" after the cooldown (the old code stops working); 6 digits exactly; Supabase\'s own wait is respected', async (t) => {
  const { fa, mk } = await setup(t, { fa: { confirmEmail: true, resendEvery: 30 } });
  const acct = mk(); acct.resendCooldownMs = 0;
  await acct.start();
  await acct.register(regForm());
  const first = fa.lastCode('perseus@example.com');
  assert.equal(first.length, 6);
  assert.deepEqual((await acct.verifyConfirm({ code: first + '00' })).fields, { code: 'CODE_DIGITS' }); // (the project's OTP length is 6)
  // the launcher's own wait is over, Supabase's is not: it says how long is left, and the page counts that down
  const w = await acct.resendConfirm();
  assert.equal(w.error, 'RESEND_WAIT'); assert.ok(w.wait > 20 && w.wait <= 30, String(w.wait)); assert.ok(acct.view().confirm.resendAt > Date.now() + 20000);
  fa.byEmail('perseus@example.com').confirmSentAt -= 31000; acct.confirm.resendAt = 0;
  assert.equal((await acct.resendConfirm()).ok, true);
  const second = fa.lastCode('perseus@example.com');
  assert.notEqual(second, first);
  assert.equal((await acct.verifyConfirm({ code: first })).error, 'CODE_WRONG');
  assert.equal((await acct.verifyConfirm({ code: second })).ok, true);
});

test('confirm: an expired code says so; back to sign in; signing in unconfirmed -> the code page with a fresh code', async (t) => {
  const { fa, mk } = await setup(t, { fa: { confirmEmail: true, otpTtl: 0.05 } });
  let clock = Date.now();
  const acct = mk(); acct.now = () => clock; acct.codeTtlMs = 50;
  await acct.start();
  await acct.register(regForm());
  const code = fa.lastCode('perseus@example.com');
  await new Promise((r) => setTimeout(r, 80)); clock += 80;
  const late = await acct.verifyConfirm({ code });
  assert.equal(late.error, 'CODE_EXPIRED'); assert.deepEqual(late.fields, { code: 'CODE_EXPIRED' });
  acct.backFromConfirm();
  assert.equal(acct.status, 'signed-out'); assert.equal(acct.view().confirm, null);
  // a wrong password says nothing about the address; the right one leads to the code page and a new mail
  assert.equal((await acct.signIn({ email: 'perseus@example.com', password: 'Wrong-pass-11' })).error, 'BAD_CREDENTIALS');
  fa.otpTtl = 3600; acct.codeTtlMs = 3600000;
  const mails = fa.mail.length;
  const r = await acct.signIn({ email: 'perseus@example.com', password: 'Gorgon-slayer9', remember: false });
  assert.equal(r.ok, true); assert.equal(r.confirm, true); assert.equal(r.sent, true);
  assert.equal(acct.status, 'confirm'); assert.equal(acct.view().confirm.from, 'signin'); assert.equal(acct.view().confirm.email, 'perseus@example.com');
  assert.equal(fa.mail.length, mails + 1);
  assert.equal((await acct.verifyConfirm({ code: fa.lastCode('perseus@example.com') })).ok, true);
  assert.equal(acct.status, 'signed-in');
  // once confirmed, a plain sign-in
  await acct.signOut();
  assert.equal((await acct.signIn({ email: 'perseus@example.com', password: 'Gorgon-slayer9' })).status, 'signed-in');
});

test('confirm: signing in unconfirmed right after registering (Supabase refuses a second mail so soon): the code page still, counting down', async (t) => {
  const { fa, acct } = await setup(t, { fa: { confirmEmail: true, resendEvery: 60 } });
  await acct.start();
  await acct.register(regForm());
  acct.backFromConfirm();
  const r = await acct.signIn({ email: 'perseus@example.com', password: 'Gorgon-slayer9' });
  assert.equal(r.confirm, true); assert.equal(r.sent, true);
  assert.ok(acct.view().confirm.resendAt > Date.now() + 50000);
  assert.equal(fa.mail.filter((m) => m.kind === 'confirm').length, 1);
  assert.equal((await acct.verifyConfirm({ code: fa.lastCode('perseus@example.com') })).ok, true);
});

// ---------------------------------------------------------------------------------------------------- Google + finish
test('Google: system browser + loopback + PKCE; no profile yet -> "finish your account" (username, age, gender, terms)', async (t) => {
  let opened = null;
  const { fa, mk, file } = await setup(t, { openUrl: (u) => { opened = new URL(u); return fetch(u, { redirect: 'follow' }).then((x) => x.text()); } });
  const acct = mk();
  await acct.start();
  fa.addUser({ username: 'Taken_one', email: 't@example.com', password: 'whatever-1', birth_date: ADULT, gender: 'male', terms_version: LEGAL.version });
  const r = await acct.oauth('google', { remember: true });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(opened.pathname, '/auth/v1/authorize'); assert.equal(opened.searchParams.get('provider'), 'google');
  assert.equal(opened.searchParams.get('code_challenge_method'), 's256'); assert.ok(opened.searchParams.get('code_challenge').length >= 43);
  assert.match(opened.searchParams.get('redirect_to'), /^http:\/\/127\.0\.0\.1:4761[5-7]\/auth\/callback\?s=/);
  assert.equal(acct.status, 'incomplete'); assert.ok(!('username' in acct.view().need), 'no username is asked for (Roy 20.11)');
  assert.equal(acct.view().need.invite, true, 'a Google account needs an invitation code (account_status.needs_invite)');
  assert.equal(acct.gameSession(), null, 'the game gets no session before the account is finished');
  // the finish step's checks
  assert.equal((await acct.finish({ username: 'Gamer_g', birthDate: ADULT, gender: 'other', acceptTerms: true })).fields.inviteCode, 'EMPTY');
  assert.equal((await acct.finish({ username: 'Gamer_g', birthDate: ADULT, gender: 'other', acceptTerms: true, inviteCode: 'nope' })).fields.inviteCode, 'INVITE_FORMAT');
  assert.equal((await acct.finish({ username: 'Gamer_g', birthDate: iso(2015, 3, 3), gender: 'other', acceptTerms: true, inviteCode: CODE })).fields.birthDate, 'TOO_YOUNG');
  assert.equal((await acct.finish({ username: 'Gamer_g', birthDate: ADULT, gender: 'other', acceptTerms: false })).fields.acceptTerms, 'REQUIRED');
  assert.equal(fa.codes.get(CODE), null, 'nothing was redeemed while the form was wrong');
  const wrong = await acct.finish({ username: 'Gamer_g', birthDate: ADULT, gender: 'other', acceptTerms: true, inviteCode: 'ZZZZZZZZ' });
  assert.equal(wrong.ok, false); assert.equal(wrong.error, 'INVITE_INVALID'); assert.equal(wrong.fields.inviteCode, 'INVITE_INVALID');
  assert.equal(acct.view().need.invite, true, 'still asked for a code');
  const f = await acct.finish({ username: 'Gamer_g', birthDate: ADULT, gender: 'other', acceptTerms: true, inviteCode: 'abcd2345' });
  const calls = fa.log.filter((l) => /rpc\/(redeem_invite|complete_profile)$/.test(l.path)).map((l) => l.path.split('/').pop());
  assert.deepEqual(calls.slice(-2), ['redeem_invite', 'complete_profile'], 'redeem_invite first, then complete_profile');
  assert.equal(fa.log.filter((l) => l.path.endsWith('/redeem_invite')).pop().body.p_code, CODE);
  assert.equal(f.ok, true, JSON.stringify(f)); assert.equal(acct.status, 'signed-in'); assert.match(acct.view().username, /^Player\d{4}$/, 'the typed username is not used: the server makes the name');
  assert.equal(fa.byEmail('g.player@gmail.com').profile.terms_version, LEGAL.version);
  // remembered: the next start goes straight in
  assert.ok(fs.existsSync(file));
  const again = mk(); await again.start(); assert.equal(again.status, 'signed-in');
});

// (Roy 20.11: the codes are off for now; the other tests of that are at the end of this file)
test('codes off: a Google account that was waiting for a code finishes without one (no redeem_invite)', async (t) => {
  const { fa, mk } = await setup(t);
  const acct = mk();
  await acct.start();
  let r = await acct.oauth('google', { remember: false });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(acct.view().need.invite, true, 'codes on: asked for');
  fa.invites = false; fa.legalInvite = false; // update private.invite_config set required = false;
  r = await acct.finish({ username: 'Gamer_g', birthDate: ADULT, gender: 'other', acceptTerms: true });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(acct.status, 'signed-in');
  assert.equal(fa.log.filter((l) => l.path.endsWith('/redeem_invite')).length, 0);
  // and a new Google account while the codes are off is never asked for one
  const b = mk(); await b.start(); await b._inviteCheck();
  await new Promise((res) => setTimeout(res, 400)); // (the first sign-in's loopback port closes 300 ms after its answer)
  fa.oauthIdentity.google = { ...fa.oauthIdentity.google, email: 'second.gamer@gmail.com' };
  r = await b.oauth('google', { remember: false });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(b.status, 'incomplete'); assert.equal(b.view().need.invite, false);
});

// (Roy 20.11: the public name; the other tests of it are at the end of this file)
test('change name: a Google account gets its name with no username asked, and may change it at once', async (t) => {
  const { fa, mk } = await setup(t, { fa: { invites: false } });
  const acct = mk(); await acct.start();
  await new Promise((res) => setTimeout(res, 400)); // (the loopback port of the test before closes 300 ms after its answer)
  assert.equal((await acct.oauth('google', { remember: false })).ok, true);
  assert.equal(acct.status, 'incomplete');
  const f = await acct.finish({ birthDate: ADULT, gender: 'other', acceptTerms: true });
  assert.equal(f.ok, true, JSON.stringify(f));
  assert.match(acct.view().username, /^Player\d{4}$/);
  assert.equal(fa.log.filter((l) => l.path.endsWith('/complete_profile')).pop().body.p_username, null);
  assert.equal((await acct.changeName({ username: 'Gaia_g' })).ok, true); assert.equal(acct.view().username, 'Gaia_g');
});

test('Facebook is gone (Roy 2.11, v5): refused before any browser opens; the loopback refuses a wrong nonce; cancel', async (t) => {
  let opened = 0;
  const { acct } = await setup(t, { openUrl: async () => { opened++; } });
  await acct.start();
  const fbr = await acct.oauth('facebook');
  assert.equal(fbr.ok, false); assert.equal(fbr.error, 'PROVIDER_OFF'); assert.equal(opened, 0); assert.notEqual(acct.status, 'signed-in');
  // a page that never comes back: cancel
  const stuck = await setup(t, { openUrl: async (u) => { const red = new URL(new URL(u).searchParams.get('redirect_to')); const bad = await fetch(`http://127.0.0.1:${red.port}/auth/callback?s=wrong&code=x`); assert.equal(bad.status, 400); } });
  const p = stuck.acct.oauth('google');
  await new Promise((r) => setTimeout(r, 300));
  stuck.acct.cancel();
  const r = await p;
  assert.equal(r.ok, false); assert.equal(r.error, 'CANCELLED'); assert.equal(stuck.acct.status, 'unknown');
  assert.equal((await acct.oauth('myspace')).error, 'PROVIDER_OFF');
});

test('an old in-game account (no birth date / terms) and new terms: both are asked to finish, the username is not asked', async (t) => {
  const { fa, acct } = await setup(t);
  fa.addUser({ username: 'Oldie', email: 'oldie@players.serpents-oath.invalid', password: 'old-pass-12' });
  await acct.start();
  assert.equal((await acct.signIn({ email: 'oldie@players.serpents-oath.invalid', password: 'old-pass-12' })).ok, true);
  assert.equal(acct.status, 'incomplete');
  assert.equal((await acct.finish({ birthDate: ADULT, gender: 'male', acceptTerms: true })).ok, true);
  await acct.signOut();
  fa.addUser({ username: 'Stale', email: 'stale@example.com', password: 'stale-pass-1', birth_date: ADULT, gender: 'male', terms_version: '2020-01-01' });
  await acct.signIn({ email: 'stale@example.com', password: 'stale-pass-1' });
  assert.equal(acct.status, 'incomplete'); assert.equal(acct.view().need.problem, 'TERMS_OUTDATED'); assert.equal(acct.view().need.birthDate, ADULT);
  // the stored birth date is sent as it is, whatever the form says
  assert.equal((await acct.finish({ birthDate: iso(1980, 1, 1), gender: 'male', acceptTerms: true })).ok, true);
  assert.equal(fa.byName('stale').profile.birth_date, ADULT);
});

// ---------------------------------------------------------------------------------------------------- forgot password
test('forgot password: Supabase\'s reset mail; the code from it and a new password sign in', async (t) => {
  const { fa, acct } = await setup(t);
  fa.addUser({ username: 'Penelope', email: 'pen@example.com', password: 'Weave-unweave1', birth_date: ADULT, gender: 'female', terms_version: LEGAL.version });
  await acct.start();
  assert.equal((await acct.forgot({ email: 'not-an-address' })).fields.email, 'FORMAT');
  assert.equal((await acct.forgot({ email: 'pen@example.com' })).ok, true);
  const mail = fa.mail.find((m) => m.kind === 'recovery');
  assert.ok(mail && mail.link, 'a mail with a code and a link back to the launcher');
  const rec = fa.log.find((l) => l.path === '/auth/v1/recover');
  assert.match(rec.query.redirect_to, /^http:\/\/127\.0\.0\.1:4761[5-7]\/auth\/callback/); assert.ok(rec.body.code_challenge);
  assert.equal((await acct.resetPassword({ code: '000000', password: 'Ithaca-home-2', password2: 'Ithaca-home-2' })).error, 'CODE_INVALID');
  assert.equal((await acct.resetPassword({ code: mail.code, password: 'short', password2: 'short' })).fields.password, 'SHORT');
  const r = await acct.resetPassword({ code: mail.code, password: 'Ithaca-home-2', password2: 'Ithaca-home-2' });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(acct.status, 'signed-in');
  await acct.signOut();
  assert.equal((await acct.signIn({ email: 'pen@example.com', password: 'Ithaca-home-2' })).ok, true);
});

test('forgot password: the mail\'s link comes back to the launcher (no code to type)', async (t) => {
  const { fa, acct } = await setup(t);
  fa.addUser({ username: 'Odysseus', email: 'ody@example.com', password: 'Trojan-horse1', birth_date: ADULT, gender: 'male', terms_version: LEGAL.version });
  await acct.start();
  await acct.forgot({ email: 'ody@example.com' });
  const rec = fa.recoveries.get('ody@example.com');
  const changed = new Promise((r) => acct.on('change', (v) => { if (v.recovery && v.recovery.link) r(); }));
  await fetch(rec.link); // the player clicks the link in the mail
  await changed;
  const r = await acct.resetPassword({ password: 'Calypso-isle3', password2: 'Calypso-isle3' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(fa.byName('odysseus').password, 'Calypso-isle3');
});

// ---------------------------------------------------------------------------------------------------- the game hand-over
test('the session for the game: refreshed when it is about to end; rotated tokens from the game kept; sign-out from the game', async (t) => {
  const { fa, file, mk, acct } = await setup(t, { fa: { accessTtl: 200 } }); // < 5 minutes: refreshed before the hand-over
  fa.addUser({ username: 'Atalanta', email: 'ata@example.com', password: 'Golden-apple1', birth_date: ADULT, gender: 'female', terms_version: LEGAL.version });
  await acct.signIn({ email: 'ata@example.com', password: 'Golden-apple1', remember: true });
  const before = acct.session.refresh_token;
  const s = await acct.sessionForGame();
  assert.ok(s.access_token && s.refresh_token && s.user.id && s.user.username === 'Atalanta');
  assert.notEqual(s.refresh_token, before, 'refreshed before it was handed over');
  // the game refreshed it itself (rotation): the launcher keeps the newest, also on disk
  const d = await (await fetch(fa.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: 'test-publishable-key', 'content-type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh_token }) })).json();
  assert.equal(acct.fromGame({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at, user: { id: s.user.id } }), true);
  assert.equal(acct.fromGame({ access_token: 'x', refresh_token: 'y', user: { id: 'someone-else' } }), false, 'another account\'s session is not taken');
  const next = mk(); await next.start();
  assert.equal(next.status, 'signed-in', 'the next launch uses the game\'s newest token');
  // the game signed out: the launcher does too
  next.fromGame(null);
  assert.equal(next.status, 'signed-out'); assert.ok(!fs.existsSync(file));
});

test('the session for the game: a session that cannot be renewed -> none (the game shows its own sign-in), signed out', async (t) => {
  const { fa, acct } = await setup(t, { fa: { accessTtl: 100 } });
  fa.addUser({ username: 'Orpheus', email: 'orph@example.com', password: 'Lyre-strings4', birth_date: ADULT, gender: 'male', terms_version: LEGAL.version });
  await acct.signIn({ email: 'orph@example.com', password: 'Lyre-strings4' });
  fa.refresh.clear();
  assert.equal(await acct.sessionForGame(), null);
  assert.equal(acct.status, 'signed-out');
});

// ---------------------------------------------------------------------------------------------------- in sync
test('the launcher\'s legal texts are the game\'s (tools/sync-legal.mjs) and complete in he / en / es', () => {
  execFileSync(process.execPath, [path.join(here, '..', 'tools', 'sync-legal.mjs'), '--check']);
  for (const doc of ['terms', 'privacy']) for (const l of ['he', 'en', 'es']) {
    const d = LEGAL.docs[doc][l];
    assert.ok(d.title && d.intro && d.sections.length === LEGAL.docs[doc].en.sections.length, `${doc} ${l}`);
  }
  const terms = JSON.stringify(LEGAL.docs.terms.en), priv = JSON.stringify(LEGAL.docs.privacy.en);
  for (const w of ['minimum age', 'parent', 'password', 'Chat', 'no real-world', 'beta', 'Termination', 'intellectual property', 'liability', 'Changes to these Terms']) assert.ok(terms.toLowerCase().includes(w.toLowerCase()), 'terms: ' + w);
  for (const w of ['translation service', 'Retention', 'right', 'Children', '{CONTACT_EMAIL}']) assert.ok(priv.toLowerCase().includes(w.toLowerCase()), 'privacy: ' + w);
  assert.equal(LEGAL.FILL.CONTACT_EMAIL, 'serpents-oath@proton.me'); assert.match(LEGAL.FILL.GOVERNING_LAW, /TO BE FILLED IN/); // (Roy 31.10: the game's address)
  assert.equal(LEGAL.minAge, 13);
  // the server's version (private.legal()) is the same
  const mig = fs.readFileSync(path.join(here, '..', '..', 'server', 'supabase', 'migrations', '20261109160000_account_profile.sql'), 'utf8');
  assert.ok(mig.includes(`"terms_version": "${LEGAL.version}", "min_age": ${LEGAL.minAge}`));
});
// ---------------------------------------------------------------------------------------------------- the codes off (Roy 20.11)
test('rules: the registration form does not check the code only when needInvite is exactly false', () => {
  assert.deepEqual(R.registerProblems(regForm({ inviteCode: '' }), TODAY, { needInvite: false }), {});
  assert.deepEqual(R.registerProblems(regForm({ inviteCode: 'x' }), TODAY, { needInvite: false }), {}, 'not validated at all');
  assert.equal(R.registerProblems(regForm({ inviteCode: '' }), TODAY, { needInvite: true }).inviteCode, 'EMPTY');
  assert.equal(R.registerProblems(regForm({ inviteCode: '' }), TODAY, {}).inviteCode, 'EMPTY');
  assert.equal(R.registerProblems(regForm({ inviteCode: '' }), TODAY).inviteCode, 'EMPTY', 'as before when nothing is said');
});

test('codes off (legal_info.invite_required = false): register asks for no code and signs up without one', async (t) => {
  const { fa, acct } = await setup(t, { fa: { invites: false } });
  fa.legalInvite = false;
  assert.equal(acct.view().inviteRequired, true, 'before the server answers: the code is asked for');
  await acct.start(); await acct._inviteCheck();
  assert.equal(acct.view().inviteRequired, false);
  const r = await acct.register(regForm({ inviteCode: '' }));
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(acct.status, 'signed-in');
  assert.ok(fa.byEmail('perseus@example.com'));
  assert.equal(fa.codes.get(CODE), null, 'no code was used');
});

test('codes on: a server that says invite_required = true, one that does not say, and one that is down all ask for the code', async (t) => {
  for (const says of [true, undefined, null, 'false', 0]) {
    const { fa, acct } = await setup(t);
    fa.legalInvite = says;
    await acct.start(); await acct._inviteCheck();
    assert.equal(acct.view().inviteRequired, true, String(says));
    const r = await acct.register(regForm({ inviteCode: '' }));
    assert.equal(r.ok, false); assert.equal(r.fields.inviteCode, 'EMPTY', String(says));
    assert.equal(fa.log.filter((l) => l.path === '/auth/v1/signup').length, 0);
  }
  const { fa, acct } = await setup(t);
  await acct.start(); fa.down = true;
  assert.equal(await acct._inviteCheck(), false); assert.equal(acct.view().inviteRequired, true, 'not reached: asked for');
});

test('the codes are turned back on in the DB: the next sign-up asks for the code again (no new launcher)', async (t) => {
  const { fa, acct } = await setup(t, { fa: { invites: false } });
  fa.legalInvite = false;
  await acct.start(); await acct._inviteCheck();
  assert.equal(acct.view().inviteRequired, false);
  const seen = []; acct.on('change', (v) => seen.push(v.inviteRequired));
  fa.invites = true; fa.legalInvite = true; // update private.invite_config set required = true;
  let r = await acct.register(regForm({ inviteCode: '' }));
  assert.equal(r.ok, false); assert.equal(r.fields.inviteCode, 'EMPTY');
  assert.equal(acct.view().inviteRequired, true); assert.ok(seen.includes(true), 'the page is told (the field comes back)');
  r = await acct.register(regForm());
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(fa.codes.get(CODE), fa.byEmail('perseus@example.com').id);
});

test('the launcher talks to the game\'s own Supabase project (the same public URL and key as js/online/config.js)', () => {
  const cfg = fs.readFileSync(path.join(here, '..', '..', 'js', 'online', 'config.js'), 'utf8');
  assert.ok(cfg.includes(`'${OFFICIAL.supabaseUrl}'`)); assert.ok(cfg.includes(`'${OFFICIAL.supabaseKey}'`));
  assert.ok(!/service_role|secret/i.test(OFFICIAL.supabaseKey));
});

// ---------------------------------------------------------------------------------------------------- the public name (Roy 20.11)
test('the public name: sign-up sends no username and gets Player####; the address signs in; nothing asks for a username', async (t) => {
  const { fa, acct } = await setup(t);
  await acct.start();
  const r = await acct.register(regForm({ username: undefined }));
  assert.equal(r.ok, true, JSON.stringify(r));
  const name = acct.view().username;
  assert.match(name, /^Player\d{4}$/); assert.equal(R.usernameProblem(name), null, 'valid by the username rules');
  assert.equal(acct.view().email, 'perseus@example.com'); assert.equal(acct.view().nameChangeAt, null, 'never changed: it may be changed now');
  assert.equal(fa.log.filter((l) => l.path.endsWith('/username_status')).length, 0, 'no username to check');
  await acct.signOut();
  assert.equal((await acct.signIn({ email: 'perseus@example.com', password: 'Gorgon-slayer9' })).ok, true, 'sign-in with the address');
  await acct.signOut();
  const n = await acct.signIn({ email: name, password: 'Gorgon-slayer9' });
  assert.equal(n.ok, false, 'Roy 09.12: the public name no longer signs in (email only)'); assert.deepEqual(n.fields, { email: 'FORMAT' });
  // two accounts never share a generated name
  for (let i = 0; i < 40; i++) fa.addUser({ username: fa.newName(), email: `p${i}@example.com`, password: 'x' });
  assert.equal(new Set([...fa.users.values()].map((u) => u.profile.username_norm)).size, fa.users.size);
});

test('the public name: an existing account keeps its name (shown after signing in with the address)', async (t) => {
  const { fa, acct } = await setup(t);
  fa.addUser({ username: 'Atalanta', email: 'ata@example.com', password: 'Golden-apple1', birth_date: ADULT, gender: 'female', terms_version: LEGAL.version });
  await acct.start();
  assert.equal((await acct.signIn({ email: 'ata@example.com', password: 'Golden-apple1' })).ok, true);
  assert.equal(acct.view().username, 'Atalanta'); assert.equal(acct.view().nameChangeAt, null);
});

test('change name: the first change at once; a second inside 90 days refused with the day; allowed after; bad names refused', async (t) => {
  const { fa, acct, mk, file } = await setup(t);
  fa.addUser({ username: 'Medusa', email: 'medusa@example.com', password: 'Stone-gaze-1', birth_date: ADULT, gender: 'female', terms_version: LEGAL.version });
  await acct.start();
  assert.equal((await acct.changeName({ username: 'Anyone' })).error, 'SIGNED_OUT');
  assert.equal((await acct.register(regForm({ remember: true }))).ok, true);
  const first = acct.view().username;
  const calls = () => fa.log.filter((l) => l.path.endsWith('/change_username')).length;
  // checked here first, nothing sent
  for (const [name, why] of [['', 'EMPTY'], ['ab', 'LENGTH'], ['has space', 'CHARS'], ['9lives', 'START'], ['Admin', 'RESERVED'], ['x'.repeat(17), 'LENGTH']]) {
    const r = await acct.changeName({ username: name });
    assert.equal(r.ok, false); assert.equal(r.error, 'FORM'); assert.equal(r.fields.username, why, name);
  }
  let r = await acct.changeName({ username: first });
  assert.equal(r.error, 'USERNAME_SAME'); assert.equal(r.fields.username, 'USERNAME_SAME');
  assert.equal(calls(), 0);
  r = await acct.changeName({ username: 'medusa' });
  assert.equal(r.ok, false); assert.equal(r.error, 'USERNAME_TAKEN'); assert.equal(r.fields.username, 'USERNAME_TAKEN');
  assert.equal(acct.view().username, first); assert.equal(acct.view().nameChangeAt, null, 'a refused change does not start the wait');
  // the first change: immediate
  const seen = []; acct.on('change', (v) => seen.push(v.username));
  r = await acct.changeName({ username: '  Perseus_7 ' });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.username, 'Perseus_7');
  assert.equal(acct.view().username, 'Perseus_7'); assert.ok(seen.includes('Perseus_7'), 'the page is told');
  assert.equal(fa.log.filter((l) => l.path.endsWith('/change_username')).pop().body.p_username, 'Perseus_7');
  const next = Date.parse(acct.view().nameChangeAt);
  assert.ok(Math.abs(next - Date.now() - 90 * 86400e3) < 60000, 'the next change: 90 days on');
  assert.equal(JSON.parse(JSON.stringify(acct.view())).username, 'Perseus_7');
  // a second change too soon: the server refuses, with the day
  r = await acct.changeName({ username: 'Perseus_8' });
  assert.equal(r.ok, false); assert.equal(r.error, 'USERNAME_CHANGE_WAIT'); assert.equal(Date.parse(r.nextChange), next);
  assert.equal(acct.view().username, 'Perseus_7');
  fa.clockSkew = 89 * 86400e3;
  assert.equal((await acct.changeName({ username: 'Perseus_8' })).error, 'USERNAME_CHANGE_WAIT', 'day 89: still too soon');
  // after 90 days
  fa.clockSkew = 90 * 86400e3 + 60000;
  r = await acct.changeName({ username: 'Perseus_8' });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(acct.view().username, 'Perseus_8');
  // the old name is free for someone else; the remembered account shows the new name; the address signs in
  assert.equal(fa.byName('perseus_7'), null);
  assert.ok(fs.existsSync(file));
  const again = mk(); await again.start();
  assert.equal(again.status, 'signed-in'); assert.equal(again.view().username, 'Perseus_8');
  await again.signOut();
  assert.equal((await again.signIn({ email: 'perseus@example.com', password: 'Gorgon-slayer9' })).ok, true);
});

// ---------------------------------------------------------------------------------------------------- "Sign in / Register" (Roy 09.12)
test('Sign in / Register: the email first; an account -> the password; none -> the registration with the address; checked first', async (t) => {
  const { fa, acct } = await setup(t, { fa: { confirmEmail: true } });
  fa.addUser({ username: 'Ariadne', email: 'ari@example.com', password: 'Thread-0f-gold', birth_date: ADULT, gender: 'female', terms_version: LEGAL.version });
  const g = fa.addUser({ email: 'g.player@gmail.com', provider: 'google' });
  await acct.start();
  const looks = () => fa.log.filter((l) => l.path === '/rest/v1/rpc/email_registered');
  for (const [email, why] of [['', 'EMPTY'], ['ariadne', 'FORMAT'], ['a@b', 'FORMAT'], ['has space@x.com', 'FORMAT']]) {
    const r = await acct.lookup({ email });
    assert.equal(r.ok, false); assert.equal(r.error, 'FORM'); assert.deepEqual(r.fields, { email: why }, email);
  }
  assert.equal(looks().length, 0, 'nothing sent while the address is wrong');
  let r = await acct.lookup({ email: '  ARI@example.com ' });
  assert.deepEqual(r, { ok: true, email: 'ARI@example.com', registered: true });
  assert.equal(looks().pop().body.p_email, 'ARI@example.com');
  assert.equal((await acct.lookup({ email: g.email })).registered, true, 'a Google account\'s address is registered too');
  r = await acct.lookup({ email: 'newcomer@example.com' });
  assert.deepEqual(r, { ok: true, email: 'newcomer@example.com', registered: false });
  assert.equal(acct.status, 'signed-out', 'a lookup changes nothing');
  assert.equal(acct.view().busy, null);
  // the registration with that address: as before (here the project confirms addresses: the code page)
  r = await acct.register(regForm({ email: 'newcomer@example.com', username: undefined }));
  assert.equal(r.confirm, true); assert.equal(acct.view().confirm.email, 'newcomer@example.com');
  acct.backFromConfirm();
  // now the address has an account (not confirmed yet): the password step, and signing in leads to the code page
  assert.equal((await acct.lookup({ email: 'newcomer@example.com' })).registered, true);
  r = await acct.signIn({ email: 'newcomer@example.com', password: 'Gorgon-slayer9' });
  assert.equal(r.confirm, true); assert.equal(acct.status, 'confirm');
  acct.backFromConfirm();
  r = await acct.signIn({ email: 'ari@example.com', password: 'Thread-0f-gold' });
  assert.equal(r.ok, true); assert.equal(acct.view().username, 'Ariadne');
});

test('Sign in / Register: a database without email_registered, its rate limit, or no network -> not known (null), never blocked', async (t) => {
  const { fa, acct } = await setup(t);
  fa.addUser({ username: 'Ariadne', email: 'ari@example.com', password: 'Thread-0f-gold', birth_date: ADULT, gender: 'female', terms_version: LEGAL.version });
  await acct.start();
  fa.emailLookup = 'absent';
  let r = await acct.lookup({ email: 'ari@example.com' });
  assert.deepEqual(r, { ok: true, email: 'ari@example.com', registered: null }, 'an older database: not known');
  assert.equal(acct.view().busy, null); assert.equal(acct.view().notice, null);
  // the password step works as ever
  assert.equal((await acct.signIn({ email: 'ari@example.com', password: 'Thread-0f-gold' })).ok, true);
  await acct.signOut();
  // and "New here? Create an account" still makes an account
  assert.equal((await acct.lookup({ email: 'perseus@example.com' })).registered, null);
  assert.equal((await acct.register(regForm())).ok, true);
  await acct.signOut();
  fa.emailLookup = 'limited';
  assert.deepEqual(await acct.lookup({ email: 'ari@example.com' }), { ok: true, email: 'ari@example.com', registered: null }, 'RATE_LIMITED: not known');
  fa.emailLookup = 'ok'; fa.down = true;
  assert.deepEqual(await acct.lookup({ email: 'ari@example.com' }), { ok: true, email: 'ari@example.com', registered: null }, 'no network: not known (the sign-in itself then says so)');
  assert.equal((await acct.signIn({ email: 'ari@example.com', password: 'Thread-0f-gold' })).error, 'NETWORK');
  fa.down = false;
});

test('IPC: "lookup" is one of the account actions main.js passes on, with the email field', () => {
  const main = fs.readFileSync(path.join(APP, 'main.js'), 'utf8');
  assert.match(main, /case 'lookup': return account\.lookup\(f\);/);
  assert.deepEqual(cleanForm({ email: 'a@b.co', identifier: 'old' }), { email: 'a@b.co' }, 'the old identifier field is gone');
  const page = fs.readFileSync(path.join(APP, 'ui', 'account.js'), 'utf8');
  assert.match(page, /signin: 'lookup', password: 'signin'/, 'the email step looks up, the password step signs in');
});
