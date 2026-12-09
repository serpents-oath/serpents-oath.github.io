// Roy 20.11, on the launcher's real page (app/ui/index.html in headless Chromium with a stubbed window.soLauncher, as
// test/ui-sweep.mjs does; skipped where playwright / Chromium are not installed):
//   * "Create account" and "Finish your account" ask for no username (the server makes the public name); the email is asked;
//   * the invitation code field is there unless the account model says inviteRequired === false;
//   * the name in the footer opens "Change name": a bad name is refused on the field with nothing sent, a good one is sent
//     as auth('rename', { username }), the server's refusal shows on the field, and while the account waits for its 3
//     months the window says from which day and takes no name; offline, the name does not open it.
//   node --test launcher/test/name-ui.test.mjs      (ONE headless browser; PLAYWRIGHT / CHROMIUM as in test/minsize.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { UI, loadPlaywright, chromiumPath } from './ui-sweep.mjs';

const pw = await loadPlaywright();
const skip = pw ? false : 'playwright is not installed';
const account = (a) => ({ status: 'signed-in', username: 'Player4821', email: 'a@b.co', storage: 'os', remember: true, terms: { version: '1', minAge: 13 }, inviteRequired: true, nameChangeAt: null, ...a });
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
    action: async () => ({ ok: true }), win: () => {}, auth: async (name, form) => { window.__auth.push([name, form]); return window.__answer; }, setLang: () => {},
    onModel: (f) => { cb = f; }, onWin: () => {},
  };
};

test('the launcher page: no username at sign-up, the code field by the server\'s word, and "Change name" from the footer', { skip, timeout: 180000 }, async () => {
  const chromium = pw.chromium || pw.default.chromium;
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox', '--allow-file-access-from-files', '--disable-dev-shm-usage'] });
  const open = async (m, lang = 'en') => {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, reducedMotion: 'reduce', bypassCSP: true });
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(STUB, { model: m, lang });
    await page.goto(pathToFileURL(UI).href);
    await page.waitForFunction(() => document.documentElement.lang && (document.querySelector('#g-form') || document.querySelector('#b-acct')), null, { timeout: 10000 });
    await page.waitForTimeout(150);
    return { ctx, page, errors };
  };
  const fields = (page) => page.evaluate(() => [...document.querySelectorAll('#g-form .g-fld')].map((f) => f.dataset.f).join());
  try {
    // ---- sign-up
    for (const [inviteRequired, want] of [[true, 'inviteCode,email,password,password2,birthDate,gender,acceptTerms,remember'], [undefined, 'inviteCode,email,password,password2,birthDate,gender,acceptTerms,remember'], [false, 'email,password,password2,birthDate,gender,acceptTerms,remember']]) {
      const { ctx, page, errors } = await open(model({ status: 'signed-out', username: null, email: null, inviteRequired }));
      // (Roy 09.12) the email step first: an address with no account -> the registration form, the address filled in
      await page.evaluate(() => { window.__answer = { ok: true, email: 'new@example.com', registered: false }; });
      await page.fill('#g-form input[name=email]', 'new@example.com'); await page.click('#g-form .g-go'); await page.waitForTimeout(80);
      assert.equal(await page.inputValue('#g-form input[name=email]'), 'new@example.com');
      await page.evaluate(() => { window.__auth = []; window.__answer = { ok: true }; });
      assert.equal(await fields(page), want, `register, inviteRequired ${inviteRequired}`);
      assert.match(await page.textContent('#g-form'), /Player4821/, 'the form says the public name is automatic');
      await page.click('#g-form .g-go'); await page.waitForTimeout(80);
      const bad = await page.evaluate(() => [...document.querySelectorAll('#g-form .g-fld.bad')].map((f) => f.dataset.f).join());
      assert.equal(bad.includes('username'), false); assert.equal(bad.includes('inviteCode'), inviteRequired !== false, bad);
      assert.deepEqual(await page.evaluate(() => window.__auth), [], 'nothing sent while the form is empty');
      // the codes come back on (or go off) while the page is open
      await page.evaluate((m) => window.__push(m), model({ status: 'signed-out', username: null, email: null, inviteRequired: inviteRequired === false }));
      await page.waitForTimeout(80);
      assert.equal((await fields(page)).startsWith('inviteCode'), inviteRequired === false, 'the field follows the server');
      assert.deepEqual(errors, []);
      await ctx.close();
    }
    { // finish (Google): no username; the code only while needed
      const { ctx, page, errors } = await open(model({ status: 'incomplete', username: null, email: 'g@gmail.com', need: { invite: false, problem: 'NO_PROFILE', birthDate: null, gender: null } }));
      assert.equal(await fields(page), 'birthDate,gender,acceptTerms');
      await page.evaluate((m) => window.__push(m), model({ status: 'incomplete', username: null, email: 'g@gmail.com', need: { invite: true, problem: 'INVITE_REQUIRED', birthDate: null, gender: null } }));
      await page.waitForTimeout(80);
      assert.equal(await fields(page), 'inviteCode,birthDate,gender,acceptTerms');
      assert.deepEqual(errors, []);
      await ctx.close();
    }
    // ---- change name
    for (const lang of ['en', 'he', 'es']) {
      const { ctx, page, errors } = await open(model({}), lang);
      const st = () => page.evaluate(() => ({ open: !document.querySelector('#nmodal').hidden, err: document.querySelector('#n-err').textContent, cur: document.querySelector('#n-cur').textContent, rule: document.querySelector('#n-rule').textContent,
        off: document.querySelector('#n-in').disabled, save: document.querySelector('#n-ok').disabled, h: document.querySelector('#n-h').textContent, focus: document.activeElement?.id, dir: document.documentElement.dir,
        order: [...document.querySelectorAll('.n-acts > *')].map((b) => Math.round(b.getBoundingClientRect().left)), auth: window.__auth }));
      assert.equal(await page.evaluate(() => document.querySelector('#b-acct').getAttribute('role')), 'button');
      assert.equal((await st()).open, false);
      await page.focus('#b-acct'); await page.keyboard.press('Enter'); await page.waitForTimeout(60);
      let s = await st();
      assert.equal(s.open, true, lang); assert.ok(s.cur.includes('Player4821')); assert.ok(s.h && s.rule, 'texts in ' + lang); assert.equal(s.focus, 'n-in'); assert.equal(s.off, false);
      assert.equal(s.dir, 'ltr', 'the layout is not mirrored'); assert.ok(s.order[0] < s.order[1], 'Cancel left of Save in every language');
      await page.fill('#n-in', '9x'); await page.keyboard.press('Enter'); await page.waitForTimeout(60);
      s = await st();
      assert.ok(s.err, 'a bad name is refused on the field'); assert.deepEqual(s.auth, [], 'nothing sent');
      await page.evaluate(() => { window.__answer = { ok: false, error: 'USERNAME_TAKEN', fields: { username: 'USERNAME_TAKEN' } }; });
      await page.fill('#n-in', 'Medusa'); await page.click('#n-ok'); await page.waitForTimeout(60);
      s = await st();
      assert.deepEqual(s.auth, [['rename', { username: 'Medusa' }]]); assert.equal(s.open, true); assert.ok(s.err, 'the server\'s refusal is shown');
      await page.evaluate(() => { window.__answer = { ok: true, username: 'Atalanta' }; });
      await page.fill('#n-in', ' Atalanta '); await page.click('#n-ok'); await page.waitForTimeout(60);
      s = await st();
      assert.deepEqual(s.auth[1], ['rename', { username: 'Atalanta' }]); assert.equal(s.open, false, 'closed after the change');
      // main.js reports the new name and the wait: the footer follows; the window now only says from when
      await page.evaluate((m) => window.__push(m), model({ username: 'Atalanta', nameChangeAt: '2099-02-18T10:00:00Z' }));
      await page.waitForTimeout(60);
      assert.equal(await page.textContent('#b-acct-name'), 'Atalanta');
      await page.click('#b-acct'); await page.waitForTimeout(60);
      s = await st();
      assert.equal(s.open, true); assert.equal(s.off, true); assert.equal(s.save, true); assert.match(s.rule, /2099/); assert.ok(s.cur.includes('Atalanta'));
      await page.keyboard.press('Escape'); await page.waitForTimeout(40);
      assert.equal((await st()).open, false, 'Esc closes');
      // offline: the name is not a button
      await page.evaluate((m) => window.__push(m), model({ status: 'offline', username: 'Atalanta' }));
      await page.waitForTimeout(60);
      await page.click('#b-acct'); await page.waitForTimeout(40);
      assert.equal((await st()).open, false, 'offline: the name does not open the window');
      assert.deepEqual(errors, [], lang);
      await ctx.close();
    }
  } finally { await browser.close(); }
});
