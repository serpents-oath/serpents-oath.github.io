// The launcher music (Roy 07.11; since 1.7.8, Roy 19.11, the game's home song, assets/home.ogg): the launcher page's one <audio> plays behind the account page and the
// main page, fades between them, stops while the game starts / runs and while the window is hidden, and the title bar's
// speaker mutes it (the choice goes to main.js as the 'music' action and comes back in model.settings.music).
// Loads app/ui/index.html in headless Chromium with a stubbed window.soLauncher (as test/ui-sweep.mjs); skipped where
// playwright / Chromium are not installed.
//   node --test launcher/test/music.test.mjs      (PLAYWRIGHT=path to playwright's index.mjs, CHROMIUM=path to chrome, when not found)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadPlaywright, chromiumPath, UI } from './ui-sweep.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TRACK = path.join(here, '..', 'app', 'ui', 'assets', 'home.ogg');
const pw = await loadPlaywright();
const skip = pw ? false : 'playwright is not installed';

const model = (over = {}) => ({
  phase: 'ready',
  install: { status: 'ready', dir: 'C:\\Games\\SerpentsOath', round: '37', tag: 'v37', serial: 5, problems: 0 },
  remote: { state: 'ok', round: '37', tag: 'v37', serial: 5, dlSize: 412345678, size: 500000000, error: null },
  job: null, game: { running: false, launching: false, error: null, mode: null },
  hercules: { status: 'ready', code: null, version: '1.2.0', problems: [], detail: null },
  launch: { state: 'IDLE', mode: null, error: null, progress: null, busy: false },
  herculesNotice: null,
  launcher: { version: '1.7.0', latest: null, updateAvailable: false, tooOld: false, self: null, error: null, result: null },
  installPanel: null, settings: { autoUpdate: false, music: true }, notice: null, defaultDir: 'C:\\Games',
  account: { status: 'signed-in', username: 'MedusaSlayer', email: 'a@b.co', storage: 'os', remember: true, terms: { version: '1', minAge: 13 } },
  ...over,
});
const signedOut = { status: 'signed-out', username: null, email: null, storage: 'os', remember: true, terms: { version: '1', minAge: 13 } };

const STUB = ({ model, lang }) => {
  try { localStorage.setItem('so-launcher-lang', lang); localStorage.setItem('serpents-oath-lang', lang); } catch { /* none */ }
  let cb = null;
  window.__push = (m) => cb && cb(m);
  window.__actions = [];
  window.soLauncher = {
    hello: async () => ({ version: '1.7.0', platform: 'win32', locale: 'en', systemLangs: [], clips: [], mediaBase: '', test: false, model }),
    news: async () => ({ source: 'none', entries: [] }),
    action: async (name, arg) => { window.__actions.push([name, arg]); return { ok: true }; }, win: () => {}, auth: async () => ({ ok: true }), setLang: () => {},
    onModel: (f) => { cb = f; }, onWin: () => {},
  };
};
// the audio element's state, as the page sees it
const audio = (page) => page.evaluate(() => { const a = document.querySelector('#music'); return { paused: a.paused, volume: +a.volume.toFixed(3), src: a.currentSrc, ready: a.readyState, pressed: document.querySelector('#music-btn').getAttribute('aria-pressed'), label: document.querySelector('#music-btn').getAttribute('aria-label'), actions: window.__actions }; });
// frame-based waits (the fades run on a 40 ms timer)
const until = (page, fn, what) => page.waitForFunction(fn, null, { timeout: 15000, polling: 'raf' }).catch(() => { throw new Error('timed out waiting for ' + what); });

async function open(browser, m, lang = 'en') {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1, bypassCSP: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(STUB, { model: m, lang });
  await page.goto(pathToFileURL(UI).href);
  await page.waitForFunction(() => document.querySelector('#music-btn') && document.querySelector('#music-btn').getAttribute('aria-label'));
  return { ctx, page, errors };
}

test('the rendered track is in the launcher (assets/home.ogg, 1.5-4.5 MB)', () => {
  assert.ok(fs.existsSync(TRACK), TRACK);
  const mb = fs.statSync(TRACK).size / 1048576;
  assert.ok(mb >= 1.5 && mb <= 4.5, `${mb.toFixed(2)} MB`);
});

test('the music plays on the main page, the speaker mutes it (action music=false) and unmutes it', { skip, timeout: 120000 }, async () => {
  const chromium = pw.chromium || pw.default.chromium;
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox', '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const { ctx, page, errors } = await open(browser, model());
    await until(page, () => { const a = document.querySelector('#music'); return !a.paused && a.volume > .3; }, 'the music to start on the main page');
    let s = await audio(page);
    assert.equal(s.pressed, 'true'); assert.match(s.label, /Mute/); assert.match(s.src, /home\.ogg$/);
    await page.click('#music-btn');
    await until(page, () => document.querySelector('#music').paused, 'the music to stop after the mute');
    s = await audio(page);
    assert.equal(s.pressed, 'false'); assert.equal(s.volume, 0); assert.match(s.label, /Play the music/);
    assert.deepEqual(s.actions.filter((a) => a[0] === 'music'), [['music', 'false']]);
    await page.click('#music-btn');
    await until(page, () => { const a = document.querySelector('#music'); return !a.paused && a.volume > .3; }, 'the music to come back after the unmute');
    s = await audio(page);
    assert.equal(s.pressed, 'true');
    assert.deepEqual(s.actions.filter((a) => a[0] === 'music'), [['music', 'false'], ['music', 'true']]);
    // the label follows the language
    await page.click('#lang'); await page.click('#lang-menu [data-l=he]');
    s = await audio(page);
    assert.match(s.label, /המוזיקה פועלת/);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); }
});

test('muted in the kept state: starts silent, the speaker shows it; the model can mute it too', { skip, timeout: 120000 }, async () => {
  const chromium = pw.chromium || pw.default.chromium;
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox', '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const { ctx, page, errors } = await open(browser, model({ settings: { autoUpdate: false, music: false } }));
    await page.waitForTimeout(1500);
    let s = await audio(page);
    assert.equal(s.pressed, 'false'); assert.equal(s.paused, true); assert.equal(s.volume, 0);
    assert.deepEqual(s.actions.filter((a) => a[0] === 'music'), []);
    await page.evaluate((m) => window.__push(m), model({ settings: { autoUpdate: false, music: true } }));
    await until(page, () => { const a = document.querySelector('#music'); return !a.paused && a.volume > .3; }, 'the music after the model unmutes it');
    s = await audio(page); assert.equal(s.pressed, 'true');
    await page.evaluate((m) => window.__push(m), model({ settings: { autoUpdate: false, music: false } }));
    await until(page, () => document.querySelector('#music').paused, 'the music to stop after the model mutes it');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); }
});

test('it stops while the game starts and runs, and comes back when the game closes', { skip, timeout: 120000 }, async () => {
  const chromium = pw.chromium || pw.default.chromium;
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox', '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const { ctx, page, errors } = await open(browser, model());
    await until(page, () => { const a = document.querySelector('#music'); return !a.paused && a.volume > .3; }, 'the music to start');
    await page.evaluate((m) => window.__push(m), model({ launch: { state: 'CHECKING', mode: 'campaign', error: null, progress: null, busy: true } }));
    await until(page, () => document.querySelector('#music').paused, 'the music to stop for the launch gate');
    await page.evaluate((m) => window.__push(m), model({ game: { running: true, launching: false, error: null, mode: 'campaign' } }));
    await page.waitForTimeout(800);
    assert.equal((await audio(page)).paused, true, 'silent while the game runs');
    await page.evaluate((m) => window.__push(m), model());
    await until(page, () => { const a = document.querySelector('#music'); return !a.paused && a.volume > .3; }, 'the music after the game closed');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); }
});

test('one element across the pages: it plays on the sign-in page and keeps playing after the sign-in (a dip, no restart)', { skip, timeout: 120000 }, async () => {
  const chromium = pw.chromium || pw.default.chromium;
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox', '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const { ctx, page, errors } = await open(browser, model({ account: signedOut }));
    assert.equal(await page.evaluate(() => document.querySelector('#gate').hidden), false, 'the sign-in page is up');
    await until(page, () => { const a = document.querySelector('#music'); return !a.paused && a.volume > .3; }, 'the music to start on the sign-in page');
    const elements = await page.evaluate(() => document.querySelectorAll('audio').length);
    assert.equal(elements, 1);
    await page.evaluate((m) => window.__push(m), model());
    assert.equal(await page.evaluate(() => document.querySelector('#main').hidden), false, 'the main page is up');
    await until(page, () => document.querySelector('#music').volume < .2, 'the dip between the pages');
    await until(page, () => { const a = document.querySelector('#music'); return !a.paused && a.volume > .3; }, 'the music back on the main page');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); }
});
