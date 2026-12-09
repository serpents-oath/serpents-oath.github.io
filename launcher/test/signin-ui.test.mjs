// Roy 09.12, one "Sign in / Register", on the launcher's real page (app/ui/index.html in headless Chromium with a stubbed
// window.soLauncher, as test/name-ui.test.mjs does; skipped where playwright / Chromium are not installed):
//   * the first page asks for the email only (and offers Google); an empty or bad address is refused there, nothing sent;
//   * CONTINUE sends auth('lookup', { email }); an address with an account -> the password step (the address shown, no
//     "Create an account"), which sends auth('signin', { email, password, remember }); "Use a different email" goes back;
//   * an address with no account -> the registration form with the address filled in, and the "no account yet" line;
//   * not known (an older database: registered null) -> the password step with "New here? Create an account", which opens
//     the registration form with the address;
//   * "Back to sign in" on the code page -> the password step with the address; the layout is not mirrored in Hebrew.
//   node --test launcher/test/signin-ui.test.mjs     (ONE headless browser; SHOTS=<dir> also saves the three steps, en + he)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { UI, loadPlaywright, chromiumPath } from './ui-sweep.mjs';

const pw = await loadPlaywright();
const skip = pw ? false : 'playwright is not installed';
const SHOTS = process.env.SHOTS || null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const account = (a) => ({ status: 'signed-out', username: null, email: null, storage: 'os', remember: true, terms: { version: '1', minAge: 13 }, inviteRequired: false, nameChangeAt: null, ...a });
const model = (a) => ({
  phase: 'ready', install: { status: 'ready', dir: 'C:\\Games\\SerpentsOath', round: '33', tag: 'r33', serial: 5, problems: 0 },
  remote: { state: 'ok', round: '33', tag: 'r33', serial: 5, dlSize: 1, size: 1, error: null }, job: null, game: { running: false, launching: false, error: null, mode: null },
  hercules: { status: 'ready', code: null, version: '1.2.0', problems: [], detail: null }, launch: { state: 'IDLE', mode: null, error: null, progress: null, busy: false }, herculesNotice: null,
  launcher: { version: '1.5.0', latest: null, updateAvailable: false, tooOld: false, self: null, error: null, result: null },
  installPanel: null, settings: { autoUpdate: false }, notice: null, defaultDir: 'C:\\Games', account: account(a),
});
const STUB = ({ model, lang }) => {
  try { localStorage.setItem('so-launcher-lang', lang); localStorage.setItem('serpents-oath-lang', lang); } catch { /* none */ }
  let cb = null;
  window.__push = (m) => cb && cb(m);
  window.__auth = []; window.__answer = { ok: true };
  window.soLauncher = {
    hello: async () => ({ version: '1.5.0', platform: 'win32', locale: 'en', systemLangs: [], clips: [], mediaBase: '', test: false, model }),
    news: async () => ({ entries: [], source: 'none' }),
    action: async () => ({ ok: true }), win: () => {}, auth: async (name, form) => { window.__auth.push([name, form]); return typeof window.__answer === 'function' ? window.__answer(name, form) : window.__answer; }, setLang: () => {},
    onModel: (f) => { cb = f; }, onWin: () => {},
  };
};

test('the launcher page: Sign in / Register, the email first, then the password or the registration form', { skip, timeout: 180000 }, async () => {
  const chromium = pw.chromium || pw.default.chromium;
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox', '--allow-file-access-from-files', '--disable-dev-shm-usage'] });
  const open = async (m, lang = 'en') => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce', bypassCSP: true });
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(STUB, { model: m, lang });
    await page.goto(pathToFileURL(UI).href);
    await page.waitForFunction(() => document.documentElement.lang && document.querySelector('#g-form .g-in, #g-form .g-otp-d'), null, { timeout: 10000 });
    await page.waitForTimeout(150);
    return { ctx, page, errors };
  };
  const st = (page) => page.evaluate(() => ({
    page: document.querySelector('#g-form').dataset.page, h: document.querySelector('#g-h').textContent, sub: document.querySelector('#g-sub').textContent,
    fields: [...document.querySelectorAll('#g-form .g-fld')].map((f) => f.dataset.f).join(), bad: [...document.querySelectorAll('#g-form .g-fld.bad')].map((f) => f.dataset.f).join(),
    email: document.querySelector('#g-form input[name=email]')?.value ?? null, toreg: !!document.querySelector('#g-form .g-toreg'), google: !!document.querySelector('#g-alt .g-soc.google'),
    focus: document.activeElement?.name || document.activeElement?.className, auth: window.__auth, dir: document.documentElement.dir,
  }));
  const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
  const cont = async (page, email) => { await page.fill('#g-form input[name=email]', email); await page.click('#g-form .g-go'); await page.waitForTimeout(120); };
  try {
    for (const lang of ['en', 'he']) {
      const { ctx, page, errors } = await open(model({}), lang);
      // ---- step 1: the email only
      let s = await st(page);
      assert.equal(s.page, 'signin'); assert.equal(s.fields, 'email', 'the email only'); assert.ok(s.google, 'Google stays on the first page');
      assert.equal(s.h, lang === 'he' ? 'כניסה / הרשמה' : 'Sign in / Register'); assert.equal(s.dir, 'ltr', 'the layout is not mirrored');
      assert.equal(s.focus, 'email');
      await shot(page, `launcher-step1-email-${lang}`);
      await page.click('#g-form .g-go'); await page.waitForTimeout(80);
      s = await st(page); assert.equal(s.bad, 'email'); assert.deepEqual(s.auth, [], 'empty: nothing sent');
      await cont(page, 'ariadne');
      s = await st(page); assert.equal(s.bad, 'email', 'a username is not an address'); assert.deepEqual(s.auth, []);
      // ---- an account: the password step
      await page.evaluate(() => { window.__answer = (n, f) => (n === 'lookup' ? { ok: true, email: f.email, registered: true } : { ok: false, error: 'BAD_CREDENTIALS', fields: { password: 'BAD_CREDENTIALS' } }); });
      await cont(page, ' ari@example.com ');
      s = await st(page);
      assert.deepEqual(s.auth, [['lookup', { email: 'ari@example.com' }]]);
      assert.equal(s.page, 'password'); assert.equal(s.fields, 'password,remember'); assert.ok(s.sub.includes('ari@example.com'), s.sub);
      assert.equal(s.toreg, false, 'a known account: no "Create an account"'); assert.equal(s.focus, 'password');
      await shot(page, `launcher-step2a-password-${lang}`);
      await page.click('#g-form .g-go'); await page.waitForTimeout(80);
      s = await st(page); assert.equal(s.bad, 'password'); assert.equal(s.auth.length, 1, 'no password: nothing sent');
      await page.fill('#g-form input[name=password]', 'Thread-0f-gold'); await page.click('#g-form .g-go'); await page.waitForTimeout(120);
      s = await st(page);
      assert.deepEqual(s.auth[1], ['signin', { password: 'Thread-0f-gold', remember: true, email: 'ari@example.com' }], 'email + password, no username');
      assert.equal(s.bad, 'password', 'a wrong password shows on its field');
      // "Use a different email": back to the first page, the address kept
      await page.click('#g-form .g-toentry'); await page.waitForTimeout(80);
      s = await st(page); assert.equal(s.page, 'signin'); assert.equal(s.email, 'ari@example.com');
      // ---- no account: the registration form with the address
      await page.evaluate(() => { window.__auth = []; window.__answer = (n, f) => ({ ok: true, email: f.email, registered: false }); });
      await cont(page, 'newcomer@example.com');
      s = await st(page);
      assert.equal(s.page, 'register'); assert.equal(s.email, 'newcomer@example.com', 'the address filled in');
      assert.equal(s.fields, 'email,password,password2,birthDate,gender,acceptTerms,remember', 'the registration form as it was');
      assert.equal(s.sub, lang === 'he' ? 'עדיין אין חשבון עם האימייל הזה. יוצרים אחד בדקה.' : 'There\'s no account with this email yet. Create one: it takes a minute.');
      await shot(page, `launcher-step2b-register-${lang}`);
      // "Already have an account? Sign in": the first page, with the address
      await page.click('#g-form .g-tosignin'); await page.waitForTimeout(80);
      s = await st(page); assert.equal(s.page, 'signin'); assert.equal(s.email, 'newcomer@example.com');
      // ---- not known (an older database without email_registered): the password step with "New here? Create an account"
      await page.evaluate(() => { window.__auth = []; window.__answer = (n, f) => ({ ok: true, email: f.email, registered: null }); });
      await cont(page, 'who@example.com');
      s = await st(page); assert.equal(s.page, 'password'); assert.equal(s.toreg, true, '"Create an account" stays one click away');
      await page.click('#g-form .g-toreg'); await page.waitForTimeout(80);
      s = await st(page); assert.equal(s.page, 'register'); assert.equal(s.email, 'who@example.com');
      assert.notEqual(s.sub, lang === 'he' ? 'עדיין אין חשבון עם האימייל הזה. יוצרים אחד בדקה.' : 'There\'s no account with this email yet. Create one: it takes a minute.', 'not known: the usual line');
      assert.deepEqual(errors, [], lang);
      await ctx.close();
    }
    { // the code page's "Back to sign in": the password step with the address
      const { ctx, page, errors } = await open(model({ status: 'confirm', confirm: { email: 'theseus@example.com', from: 'register', resendAt: Date.now() + 60000, sent: true } }));
      await page.click('#g-alt .g-back'); await page.waitForTimeout(40);
      await page.evaluate((m) => window.__push(m), model({}));
      await page.waitForTimeout(120);
      const s = await st(page);
      assert.equal(s.page, 'password'); assert.ok(s.sub.includes('theseus@example.com')); assert.equal(s.toreg, false);
      assert.deepEqual(s.auth, [['confirm-back', null]]);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  } finally { await browser.close(); }
});
