// The launcher's first page, the account (Roy 30.10), in the real launcher (Electron) against a fake Supabase Auth
// (fake-auth.mjs, real HTTP; SO_LAUNCHER_TEST_AUTH) and the "system browser" stood in by main's net.fetch
// (SO_LAUNCHER_FAKE_BROWSER): the form checks (empty fields, the age gate, the terms required), the Terms reader, register,
// log out, remember me across a restart (and off), Google with "finish your account", forgot password, and BETA ONLINE
// handing the session to the game window (a small fake game reads window.soShell.session).
//   ELECTRON=... PLAYWRIGHT=... [SHOTS=<dir>] xvfb-run -a -s "-screen 0 1920x1080x24" node e2e-account.mjs
// Each check prints PASS/FAIL; exit code = failures. SHOTS: sign-in, register, terms, finish, forgot in en and he.
import fs from 'node:fs';
import path from 'node:path';
import { startWorld, publish, launch as launch0, waitFor as waitFor0, APP } from './e2e-harness.mjs';
import { tmpdir, testKeys } from './helpers.mjs';
import { FakeAuth } from './fake-auth.mjs';

const SHOTS = process.env.SHOTS || null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(SHOTS, name + '.png'), animations: 'disabled' }); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = (fn, o = {}) => waitFor0(fn, { ...o, timeout: Math.max(o.timeout || 0, 60000) });
const iso = (d) => d.toISOString().slice(0, 10);
const yearsAgo = (n) => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - n); return d; };

const fa = await new FakeAuth().start();
const TERMS = fa.termsVersion;
fa.addUser({ username: 'Selene', email: 'selene@example.com', password: 'selene-pass-7', birth_date: '1994-03-02', gender: 'female', terms_version: TERMS });
fa.addUser({ username: 'Old_Timer', email: 'old_timer@players.serpents-oath.invalid', password: 'old-timer-pass1' }); // made in the game before: no age / terms

// a small installed game (the account does not need the real one): it reports what the launcher handed it
const keys = await testKeys();
const TRUST = path.join(APP, 'trust.json'), trustBefore = fs.existsSync(TRUST) ? fs.readFileSync(TRUST) : null;
fs.writeFileSync(TRUST, JSON.stringify({ manifestPublicKey: keys.pubPem, note: 'TEST KEY - development only' }, null, 1) + '\n');
process.on('exit', () => { if (trustBefore) fs.writeFileSync(TRUST, trustBefore); else fs.rmSync(TRUST, { force: true }); });
const content = await tmpdir('so-acct-content');
fs.writeFileSync(path.join(content, 'index.html'), `<!doctype html><meta charset="utf-8"><title>game</title><script src="game.js"></script>`);
fs.writeFileSync(path.join(content, 'game.js'), `window.__handed = JSON.stringify({ mode: window.soShell && soShell.mode, session: window.soShell && soShell.session });`);
fs.writeFileSync(path.join(content, 'style.css'), 'body{background:#000}');
fs.writeFileSync(path.join(content, 'fonts.css'), '/* fonts */');
const server = await startWorld({ withClips: false });
await publish(server, { content, tag: 'v40', round: 40, key: keys.priv, serial: 4000, launcherLatest: '1.2.0' });
const games = await tmpdir('so-acct-games');
const defaultDir = path.join(games, 'The Serpent\'s Oath');

const ENV = { SO_LAUNCHER_TEST_AUTH: fa.url, SO_LAUNCHER_FAKE_BROWSER: '1' };
async function launch(userData, { lang = 'en' } = {}) {
  const r = await launch0({ server, userData, defaultDir, env: ENV, account: true, askLang: lang !== 'en' });
  r.page.setDefaultTimeout(60000);
  if (lang !== 'en') { await r.page.waitForSelector('#lmodal', { state: 'visible' }); await r.page.click(`#lmodal [data-l=${lang}]`); await sleep(300); }
  return r;
}
const acct = (page) => page.evaluate(() => ({
  gate: !document.querySelector('#gate').hidden, page: document.querySelector('#g-form')?.dataset.page || '',
  msg: document.querySelector('#g-msg')?.textContent || '', kind: document.querySelector('#g-msg')?.className || '',
  bad: [...document.querySelectorAll('#g-form .g-fld.bad')].map((f) => f.dataset.f).join(),
  errs: Object.fromEntries([...document.querySelectorAll('#g-form .g-fld.bad')].map((f) => [f.dataset.f, f.querySelector('.g-err')?.textContent || ''])),
  busy: document.querySelector('#g-card').classList.contains('busy'), main: !document.querySelector('#main')?.hidden,
  name: document.querySelector('#b-acct')?.hidden ? '' : document.querySelector('#b-acct-name')?.textContent || '',
  logout: !document.querySelector('#logout').hidden, dir: document.documentElement.dir,
  store: document.querySelector('#g-form .g-store')?.textContent || '',
  user: document.querySelector('#g-form input[name=username]') ? 1 : 0,
}));
const onPage = (page, p) => waitFor(async () => { const a = await acct(page); return a.gate && a.page === p && !a.busy ? a : null; }, { what: 'page ' + p });
const signedIn = (page) => waitFor(async () => { const a = await acct(page); return !a.gate && a.logout ? a : null; }, { what: 'signed in' });
const settle = (page) => waitFor(async () => { const a = await acct(page); return !a.busy ? a : null; }, { what: 'not busy' });
const submit = async (page) => { await page.click('#g-form .g-go'); await sleep(250); return settle(page); };
async function fillReg(page, v) {
  for (const k of ['username', 'email', 'password', 'password2']) if (v[k] != null) await page.fill(`#g-form input[name=${k}]`, v[k]);
  if (v.birth) { const [y, m, d] = v.birth.split('-'); await page.selectOption('#g-form .g-birth [data-part=d]', d); await page.selectOption('#g-form .g-birth [data-part=m]', m); await page.selectOption('#g-form .g-birth [data-part=y]', y); }
  if (v.gender) await page.check(`#g-form input[name=gender][value=${v.gender}]`);
  if (v.terms != null) await page.setChecked('#gf-acceptTerms', v.terms);
}
const vault = (ud) => path.join(ud, 'launcher', 'account.dat');

let app, page, a;
try {
  // ============================================================== 1. the first page, the checks, the terms, register
  const ud = await tmpdir('so-acct-ud');
  ({ app, page } = await launch(ud));
  a = await onPage(page, 'signin');
  check('first page: a fresh launcher opens on the sign-in page, the launcher itself hidden', a.gate && !a.main && !a.logout);
  check('first page: Google and Facebook, Forgot password, Remember me (on by default)', await page.evaluate(() => !!document.querySelector('#g-alt .g-soc.google') && !!document.querySelector('#g-alt .g-soc.facebook') && !!document.querySelector('#g-form .g-forgot') && document.querySelector('#gf-remember').checked));
  check('first page: says where "remember me" keeps the session', /secure storage|this computer/i.test(a.store), a.store);
  await shot(page, 'signin-en');
  a = await submit(page);
  check('sign in: empty fields are marked before anything is sent', a.page === 'signin' && /identifier/.test(a.bad) && /password/.test(a.bad) && /err/.test(a.kind), a.bad);
  await page.fill('#g-form input[name=identifier]', 'Selene'); await page.fill('#g-form input[name=password]', 'wrong-pass-1');
  a = await submit(page);
  check('sign in: a wrong password is refused with a message', a.page === 'signin' && /err/.test(a.kind) && a.msg.length > 5, a.msg);

  await page.click('#g-tab-register'); a = await onPage(page, 'register');
  await page.fill('#g-form input[name=password]', 'Gorgon-shield-77'); await sleep(150);
  await shot(page, 'register-en');
  a = await submit(page);
  check('register: an empty form marks every field (username, email, password, date, gender, terms)', ['username', 'email', 'password2', 'birthDate', 'gender', 'acceptTerms'].every((f) => a.bad.split(',').includes(f)), a.bad);
  await fillReg(page, { username: 'Perseus_7', email: 'perseus@example.com', password: 'Gorgon-shield-77', password2: 'Gorgon-shield-77', birth: iso(yearsAgo(11)), gender: 'male', terms: true });
  a = await submit(page);
  check('register: under 13 is refused (the age gate), with the reason on the date', a.page === 'register' && a.bad === 'birthDate' && /13/.test(a.errs.birthDate), JSON.stringify(a.errs));
  await fillReg(page, { birth: iso(yearsAgo(25)), terms: false });
  a = await submit(page);
  check('register: the terms are required', a.page === 'register' && a.bad === 'acceptTerms', a.bad);
  await page.fill('#g-form input[name=password2]', 'Gorgon-shield-78'); await page.fill('#g-form input[name=password]', 'Gorgon-shield-77'); await page.setChecked('#gf-acceptTerms', true);
  a = await submit(page);
  check('register: two different passwords are caught', a.bad === 'password2', a.bad);
  await page.fill('#g-form input[name=password]', 'perseus1'); await page.fill('#g-form input[name=password2]', 'perseus1');
  a = await submit(page);
  check('register: a weak password (too simple / the username) is refused', /password/.test(a.bad), a.bad);
  // the terms, read in the launcher
  await page.click('#g-form [data-doc=terms]');
  await page.waitForSelector('#legal', { state: 'visible' });
  const terms = await page.evaluate(() => ({ h: document.querySelector('#legal-h').textContent, n: document.querySelectorAll('#legal-body h3').length, len: document.querySelector('#legal-body').innerText.length, meta: document.querySelector('#legal-meta').textContent }));
  check('terms: the Terms of Service open in the launcher (sections, version, the draft note)', /Terms of Service/.test(terms.h) && terms.n >= 10 && terms.len > 4000 && new RegExp(TERMS).test(terms.meta), JSON.stringify(terms));
  await shot(page, 'terms-en');
  await page.click('#legal [data-doc=privacy]'); await sleep(150);
  check('terms: the Privacy Policy tab', /Privacy Policy/.test(await page.textContent('#legal-h')) && /translation/i.test(await page.textContent('#legal-body')));
  await page.keyboard.press('Escape'); await sleep(200);
  check('terms: Esc closes the reader, the form is kept', !(await page.isVisible('#legal')) && (await page.inputValue('#g-form input[name=username]')) === 'Perseus_7');
  await page.fill('#g-form input[name=password]', 'Gorgon-shield-77'); await page.fill('#g-form input[name=password2]', 'Gorgon-shield-77');
  await page.click('#g-form .g-go');
  a = await signedIn(page);
  check('register: success -> the launcher, the account name and Log out in the footer', a.main && a.name === 'Perseus_7' && a.logout, a.name);
  const per = fa.byName('perseus_7');
  check('register: the server got the date of birth, the gender and the accepted terms version', per && per.profile.gender === 'male' && per.profile.terms_version === TERMS && !!per.profile.terms_accepted_at && per.email === 'perseus@example.com');
  const rec = fs.existsSync(vault(ud)) ? JSON.parse(fs.readFileSync(vault(ud), 'utf8')) : null;
  const mode = fs.existsSync(vault(ud)) ? (fs.statSync(vault(ud)).mode & 0o777).toString(8) : '';
  check('remember me (on): the session is kept in account.dat (OS-encrypted when the OS offers it, else a 0600 file; no password)', rec && rec.v === 1 && mode === '600' && (rec.enc === 'os' ? !/rt_/.test(rec.data) : /rt_/.test(rec.data)) && !/Gorgon-shield/.test(JSON.stringify(rec)), rec ? `${rec.enc}/${rec.mode} ${mode}` : 'no file');
  await app.close();

  // ============================================================== 2. remember me across a restart; log out
  ({ app, page } = await launch(ud));
  a = await signedIn(page);
  check('remember me: a restart skips the sign-in page (same account)', a.name === 'Perseus_7');
  await page.click('#logout');
  a = await onPage(page, 'signin');
  check('log out: back to the sign-in page, the stored session deleted', !fs.existsSync(vault(ud)) && /ok/.test(a.kind), a.msg);
  check('log out: the refresh token is revoked on the server', fa.log.some((l) => l.path === '/auth/v1/logout'));
  await app.close();
  ({ app, page } = await launch(ud));
  a = await onPage(page, 'signin');
  check('after log out a restart asks again', a.gate);

  // remember me off: by email this time
  await page.fill('#g-form input[name=identifier]', 'selene@example.com'); await page.fill('#g-form input[name=password]', 'selene-pass-7');
  await page.setChecked('#gf-remember', false);
  await page.click('#g-form .g-go');
  a = await signedIn(page);
  check('sign in by email with remember me off -> the launcher; nothing on disk', a.name === 'Selene' && !fs.existsSync(vault(ud)));
  await app.close();
  ({ app, page } = await launch(ud));
  a = await onPage(page, 'signin');
  check('remember me off: a restart asks again', a.gate);

  // ============================================================== 3. an older in-game account: finish your account
  await page.fill('#g-form input[name=identifier]', 'Old_Timer'); await page.fill('#g-form input[name=password]', 'old-timer-pass1');
  await page.click('#g-form .g-go');
  a = await onPage(page, 'finish');
  check('finish: an older account (by username) must finish its account first; the username is not asked', a.user === 0);
  a = await submit(page);
  check('finish: date, gender and the terms are required', ['birthDate', 'gender', 'acceptTerms'].every((f) => a.bad.split(',').includes(f)), a.bad);
  await fillReg(page, { birth: iso(yearsAgo(30)), gender: 'other', terms: true });
  await page.click('#g-form .g-go');
  a = await signedIn(page);
  check('finish: done -> the launcher', a.name === 'Old_Timer' && fa.byName('old_timer').profile.terms_version === TERMS);
  await page.click('#logout'); await onPage(page, 'signin');

  // ============================================================== 4. Google: no profile yet -> finish (with a username)
  await page.click('#g-alt .g-soc.google');
  a = await onPage(page, 'finish');
  check('Google: through the browser and back (PKCE), a new account must finish: username asked', a.user === 1);
  await shot(page, 'finish-en');
  await page.fill('#g-form input[name=username]', 'Selene'); // taken
  await fillReg(page, { birth: iso(yearsAgo(20)), gender: 'female', terms: true });
  a = await submit(page);
  check('Google finish: a taken username is refused', a.page === 'finish' && /username/.test(a.bad), a.bad + ' ' + a.msg);
  await page.fill('#g-form input[name=username]', 'Gaia_Player');
  await page.click('#g-form .g-go');
  a = await signedIn(page);
  check('Google finish: done -> the launcher as the new name', a.name === 'Gaia_Player');
  await page.click('#logout'); await onPage(page, 'signin');

  // ============================================================== 5. forgot password
  await page.click('#g-form .g-forgot');
  a = await onPage(page, 'forgot');
  await page.fill('#g-form input[name=email]', 'selene@example.com');
  await shot(page, 'forgot-en');
  await page.click('#g-form .g-go');
  a = await onPage(page, 'reset');
  const mail = fa.mail.filter((m) => m.kind === 'recovery').pop();
  check('forgot: the reset mail is sent, the page asks for its code and a new password', mail && mail.to === 'selene@example.com' && /ok/.test(a.kind));
  await page.fill('#g-form input[name=code]', mail.code); await page.fill('#g-form input[name=password]', 'Fresh-gorgon-41'); await page.fill('#g-form input[name=password2]', 'Fresh-gorgon-41');
  await page.click('#g-form .g-go');
  a = await signedIn(page);
  check('forgot: the code and a new password sign in', a.name === 'Selene' && fa.byName('selene').password === 'Fresh-gorgon-41');

  // ============================================================== 6. BETA ONLINE hands the session to the game
  await page.evaluate(() => { localStorage.setItem('so-launcher-online', 'beta'); });
  await page.reload(); await page.waitForSelector('#primary', { state: 'attached' }); await sleep(800);
  // install the small game first (DOWNLOAD)
  await waitFor(async () => (await page.evaluate(() => document.querySelector('#primary').dataset.kind)) === 'install', { what: 'download button' });
  await page.click('#primary'); await page.waitForSelector('#ip-go', { state: 'visible' }); await page.click('#ip-go');
  await waitFor(async () => (await page.evaluate(() => document.querySelector('#primary').dataset.kind)) === 'campaign', { timeout: 90000, what: 'installed' });
  const online = await page.evaluate(() => document.querySelector('#online-t').textContent);
  if (online !== 'BETA ONLINE') { await page.click('#online-more'); await page.click('#online-menu [data-m=beta]'); await sleep(200); }
  const winP = app.waitForEvent('window', { timeout: 60000 });
  await page.click('#online');
  const game = await winP;
  await game.waitForFunction(() => window.__handed, null, { timeout: 30000 });
  const h = JSON.parse(await game.evaluate(() => window.__handed));
  const sel = fa.byName('selene');
  check('BETA ONLINE: the game window gets the signed-in session (online mode, the account\'s id, live tokens)', h.mode === 'online' && h.session && h.session.user.id === sel.id && fa.access.has(h.session.access_token) && fa.refresh.has(h.session.refresh_token), JSON.stringify(h).slice(0, 160));
  await app.close();
} catch (e) {
  check('crashed', false, String(e.stack || e).slice(0, 600));
  try { if (page) await page.screenshot({ path: path.join(SHOTS || '/tmp', 'e2e-account-crash.png') }); } catch { /* */ }
  try { await app?.close(); } catch { /* */ }
}

// ============================================================== 7. Hebrew (right to left): the same pages
try {
  const ud = await tmpdir('so-acct-he');
  fa.oauthIdentity.google = { email: 'he.player@gmail.com', name: 'He Player' };
  ({ app, page } = await launch(ud, { lang: 'he' }));
  a = await onPage(page, 'signin');
  check('Hebrew: the sign-in page, right to left, in Hebrew', a.dir === 'rtl' && /[֐-׿]/.test(await page.textContent('#g-h')));
  await shot(page, 'signin-he');
  await page.click('#g-tab-register'); await onPage(page, 'register');
  await page.fill('#g-form input[name=password]', 'Gorgon-shield-77');
  await page.click('#g-form .g-go'); await settle(page);
  await shot(page, 'register-he');
  await page.click('#g-form [data-doc=terms]'); await page.waitForSelector('#legal', { state: 'visible' });
  check('Hebrew: the terms in Hebrew', /תנאי/.test(await page.textContent('#legal-h')));
  await shot(page, 'terms-he');
  await page.keyboard.press('Escape');
  await page.click('#g-tab-signin'); await onPage(page, 'signin');
  await page.click('#g-form .g-forgot'); await onPage(page, 'forgot');
  await shot(page, 'forgot-he');
  await page.click('#g-alt .g-back'); await onPage(page, 'signin');
  await page.click('#g-alt .g-soc.google');
  a = await onPage(page, 'finish');
  check('Hebrew: "finish your account" after Google', a.user === 1);
  await shot(page, 'finish-he');
  await app.close();
} catch (e) {
  check('Hebrew crashed', false, String(e.stack || e).slice(0, 600));
  try { await app?.close(); } catch { /* */ }
}

await server.stop(); await fa.stop();
const fails = results.filter((r) => !r.ok);
console.log(`\n${results.length - fails.length}/${results.length} checks passed`);
process.exit(fails.length);
