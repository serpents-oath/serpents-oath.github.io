// The launcher's own update, end to end in the real launcher (Electron, development run) against the local mock
// GitHub (launcher 1.4.0: "Update launcher" downloads, verifies against the signed manifest and hands over to the
// setup / a script, then quits). The hand-over is recorded instead of started (SO_LAUNCHER_TEST_SELFUPDATE_SPAWN) and
// the installation kind is given (SO_LAUNCHER_TEST_INSTALL), since this runs on Linux.
//   ELECTRON=... PLAYWRIGHT=... [SHOTS=<dir>] xvfb-run -a -s "-screen 0 1920x1080x24" node e2e-selfupdate.mjs
// Each check prints PASS/FAIL; exit code = failures.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startWorld, publish, launch as launch0, waitFor as waitFor0, ui, APP, addHercules, passHerculesNotice } from './e2e-harness.mjs';
import { tmpdir, testKeys, sha, RELEASE_TOOL } from './helpers.mjs';

const launch = async (o) => { const r = await launch0(o); r.page.setDefaultTimeout(120000); return r; };
const waitFor = (fn, o = {}) => waitFor0(fn, { ...o, timeout: Math.max(o.timeout || 0, 120000) });
const SHOTS = process.env.SHOTS || null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pkg = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8'));

const keys = await testKeys();
const TRUST = path.join(APP, 'trust.json'), trustBefore = fs.existsSync(TRUST) ? fs.readFileSync(TRUST) : null;
fs.writeFileSync(TRUST, JSON.stringify({ manifestPublicKey: keys.pubPem, note: 'TEST KEY - development only' }, null, 1) + '\n');
process.on('exit', () => { if (trustBefore) fs.writeFileSync(TRUST, trustBefore); else fs.rmSync(TRUST, { force: true }); });

const content = await tmpdir('so-su-content');
fs.writeFileSync(path.join(content, 'index.html'), '<!doctype html><meta charset="utf-8"><p>round 34</p>');
fs.writeFileSync(path.join(content, 'game.js'), 'window.ROUND=34;');
addHercules(content, { edit: (p) => { p.requires.gameRound = 30; } });
const server = await startWorld({ withClips: false });
let serial = 5000;
// a release with launcher packages: the files next to the content, then finalize again (they go into the signed manifest)
const SETUP = crypto.randomBytes(3 * 1024 * 1024);
async function release(tag, { latest, min = '1.0.0' }) {
  const out = await publish(server, { content, tag, round: 34, key: keys.priv, serial: serial++, launcherLatest: latest, launcherMin: min });
  fs.writeFileSync(path.join(out, 'SerpentsOath-Setup.exe'), SETUP);
  execFileSync(process.execPath, [RELEASE_TOOL, 'finalize', '--dir', out, '--key', keys.priv, '--asset-base', server.base + 'releases/download/', '--serial', String(serial++)]);
  return out;
}
const games = await tmpdir('so-su-games');
const ud = await tmpdir('so-su-ud');
const defaultDir = path.join(games, "The Serpent's Oath");
const appDir = path.join(await tmpdir('so-su-prog'), "The Serpent's Oath Launcher");
const spawnFile = path.join(await tmpdir('so-su-spawn'), 'spawn.json');
const env = {
  SO_LAUNCHER_PLATFORM: 'win32-x64',
  SO_LAUNCHER_TEST_INSTALL: JSON.stringify({ kind: 'win-setup', assetKind: 'setup', appDir, exe: path.join(appDir, "The Serpent's Oath.exe") }),
  SO_LAUNCHER_TEST_SELFUPDATE_SPAWN: spawnFile,
  SO_LAUNCHER_KEEP_LAUNCHER: '1',
};
const banner = (page) => page.evaluate(() => {
  const b = document.querySelector('#banner');
  return { shown: !b.hidden, text: b.querySelector('span')?.textContent || '', state: b.dataset.state, must: b.classList.contains('must'), bad: b.classList.contains('bad'),
    buttons: [...b.querySelectorAll('button')].map((x) => ({ t: x.textContent, a: x.dataset.a || '', off: x.disabled })) };
});
const state = () => { try { return JSON.parse(fs.readFileSync(path.join(ud, 'launcher', 'state.json'), 'utf8')); } catch { return {}; } };
const exited = (app) => new Promise((r) => { const p = app.process(); if (p.exitCode != null) r(true); else p.once('exit', () => r(true)); });

// ---------- 1. a newer launcher (1.5.0) with a package for this system: "Update launcher", not the website ----------
await release('v34', { latest: '1.5.0' });
let { app, page } = await launch({ server, userData: ud, defaultDir, env });
await waitFor(async () => (await banner(page)).state === 'self', { what: 'update banner' });
let b = await banner(page);
check(`a newer launcher: the banner offers "Update launcher" (not the website link), launcher ${pkg.version} -> 1.5.0`, pkg.version === '1.4.0' && b.buttons.length === 1 && b.buttons[0].t === 'Update launcher' && /1\.5\.0/.test(b.text) && !b.must, JSON.stringify(b));
await shot(page, 'su-1-banner-en');
await page.click('#lang'); await page.click('#lang-menu [data-l=he]'); await sleep(250);
b = await banner(page);
check('Hebrew: לעדכן את המשגר', b.buttons[0]?.t === 'לעדכן את המשגר', b.buttons[0]?.t);
await shot(page, 'su-1-banner-he');
await page.click('#lang'); await page.click('#lang-menu [data-l=es]'); await sleep(250);
check('Spanish: Actualizar lanzador', (await banner(page)).buttons[0]?.t === 'Actualizar lanzador');
await page.click('#lang'); await page.click('#lang-menu [data-l=en]'); await sleep(250);

// ---------- 2. never while the game window is open ----------
await page.click('#primary');
await waitFor(async () => (await ui(page)).panel, { what: 'install panel' });
await page.click('#ip-go');
await waitFor(async () => (await ui(page)).kind === 'campaign', { timeout: 120000, what: 'game installed' });
await passHerculesNotice(page);
await page.click('#primary');
await waitFor(async () => app.evaluate(() => globalThis.__soTest.model().game.running), { timeout: 120000, what: 'game window' });
await sleep(500);
b = await banner(page);
check('while the game is open the update button is disabled and says to close the game', b.buttons[0]?.off === true && /Close the game/.test(b.text), JSON.stringify(b));
const r0 = await page.evaluate(() => window.soLauncher.action('launcher-update'));
check('and the action itself refuses (SU_GAME_OPEN), nothing downloaded', r0 && r0.code === 'SU_GAME_OPEN' && !server.hits(/SerpentsOath-Setup\.exe/).length, JSON.stringify(r0));
await shot(page, 'su-2-game-open');
await app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) if (w.getTitle() === "The Serpent's Oath" && w.webContents.getURL().startsWith('file:') && !w.webContents.getURL().includes('/ui/')) w.close(); });
await waitFor(async () => !(await app.evaluate(() => globalThis.__soTest.model().game.running)), { what: 'game closed' });
await page.evaluate(() => window.soLauncher.action('launcher-dismiss'));

// ---------- 3. a package that fails verification: error in the banner, the website offered, nothing started ----------
server.faults.set('/releases/download/v34/SerpentsOath-Setup.exe', { corrupt: true });
await waitFor(async () => { const x = await banner(page); return x.state === 'self' && !x.buttons[0].off; }, { what: 'button enabled again' });
await page.click('#banner [data-a=launcher-update]');
await waitFor(async () => (await banner(page)).state === 'error', { timeout: 60000, what: 'verification error' });
b = await banner(page);
check('a corrupted download fails its SHA-256 check: the banner says so and offers try again + the website download', /security check/.test(b.text) && b.bad && b.buttons.some((x) => x.a === 'launcher-site') && b.buttons.some((x) => x.a === 'launcher-update'), JSON.stringify(b));
check('nothing was handed over, the launcher keeps running, no update record', !fs.existsSync(spawnFile) && app.process().exitCode == null && !state().selfUpdate);
await shot(page, 'su-3-verify-failed');
server.faults.delete('/releases/download/v34/SerpentsOath-Setup.exe');

// ---------- 4. the real thing: download with progress, verify, hand over the silent setup, quit ----------
server.faults.set('/releases/download/v34/SerpentsOath-Setup.exe', { slowChunk: 128 * 1024, slowMs: 120 });
server.log.length = 0;
await page.click('#banner [data-a=launcher-update]');
const seen = [];
let midShot = false;
const gone = exited(app);
let quit = false;
gone.then(() => { quit = true; });
for (let k = 0; k < 600 && !quit; k++) {
  try {
    const s = await ui(page);
    seen.push({ status: s.status, bar: s.bar, meta: s.meta, primary: s.primary });
    if (!midShot && /Downloading launcher/.test(s.status) && /[1-9]\d?%/.test(s.meta)) { midShot = true; await shot(page, 'su-4-downloading'); }
  } catch { break; }
  await sleep(100);
}
await Promise.race([gone, sleep(30000)]);
const dl = seen.filter((s) => /Downloading launcher 1\.5\.0/.test(s.status));
const pcts = dl.map((s) => Number((/(\d+)%/.exec(s.meta) || [])[1])).filter(Number.isFinite);
check('the download shows in the launcher\'s progress line (status, %, bytes, the bar moving)', dl.length > 3 && pcts.some((p) => p > 0 && p < 100) && dl.some((s) => s.bar && s.bar !== '0px' && s.bar !== '0'), `${dl.length} samples, % ${[...new Set(pcts)].slice(0, 8).join(',')}`);
check('the main button shows UPDATING while it runs', seen.some((s) => s.primary === 'UPDATING'));
check('"Restarting with the new launcher" before it goes', seen.some((s) => /Restarting with the new launcher/.test(s.status)));
const rec = fs.existsSync(spawnFile) ? JSON.parse(fs.readFileSync(spawnFile, 'utf8')) : null;
const dlFile = rec && rec.file;
check('the verified setup is handed over silently: /S /RELAUNCH /D=<the launcher\'s own folder>, detached, verbatim', rec && rec.args.join(' ') === `/S /RELAUNCH /D=${appDir}` && rec.options.detached && rec.options.windowsVerbatimArguments && rec.options.argv0 === `"${dlFile}"`, JSON.stringify(rec));
check('the handed-over file is exactly the release\'s setup (SHA-256)', dlFile && fs.existsSync(dlFile) && sha(fs.readFileSync(dlFile)) === sha(SETUP));
check('the launcher quit by itself after the hand-over', quit);
const st = state();
check('the update is recorded for the next start (from 1.4.0 to 1.5.0)', st.selfUpdate && st.selfUpdate.from === '1.4.0' && st.selfUpdate.to === '1.5.0' && st.selfUpdate.kind === 'win-setup', JSON.stringify(st.selfUpdate));
server.faults.delete('/releases/download/v34/SerpentsOath-Setup.exe');

// ---------- 5. the next start: the update did not take (this is still 1.4.0): said so, website offered ----------
({ app, page } = await launch({ server, userData: ud, defaultDir, env }));
// (the outcome is shown at once; the retry button joins it when the release check is back)
await waitFor(async () => { const x = await banner(page); return x.state === 'error' && x.buttons.some((y) => y.a === 'launcher-update'); }, { what: 'not applied' });
b = await banner(page);
check('a start after an update that did not take says so (the launcher was kept) and offers retry + website', /did not finish/.test(b.text) && b.buttons.some((x) => x.a === 'launcher-update') && b.buttons.some((x) => x.a === 'launcher-site'), JSON.stringify(b));
check('the record is cleared', !state().selfUpdate);
await shot(page, 'su-5-not-applied');
await app.close();
// a start after an update that worked (the record says "to 1.4.0", this launcher is 1.4.0): "updated", no update banner
const s2 = state(); s2.selfUpdate = { from: '1.3.0', to: '1.4.0', kind: 'win-setup', at: new Date().toISOString() };
fs.writeFileSync(path.join(ud, 'launcher', 'state.json'), JSON.stringify(s2));
await release('v34b', { latest: '1.4.0' });
({ app, page } = await launch({ server, userData: ud, defaultDir, env }));
await waitFor(async () => (await banner(page)).state === 'done', { what: 'updated notice' });
b = await banner(page);
check('a start after a successful update: "The launcher was updated to 1.4.0"', /updated to 1\.4\.0/.test(b.text), b.text);
await shot(page, 'su-5-updated');
await app.close();

// ---------- 6. too old for the latest release (launcher.minimum 1.5.0): the same one-click update, marked as required ----------
fs.rmSync(spawnFile, { force: true });
await release('v35', { latest: '1.5.0', min: '1.5.0' });
({ app, page } = await launch({ server, userData: ud, defaultDir, env }));
await waitFor(async () => (await banner(page)).state === 'self', { what: 'required update banner' });
b = await banner(page);
check('launcher.minimum above this launcher: the banner is required (marked) and still updates in place', b.must && /needs launcher 1\.5\.0/.test(b.text) && b.buttons[0]?.t === 'Update launcher', JSON.stringify(b));
const u6 = await ui(page);
check('the installed game stays playable meanwhile', u6.primary === 'CAMPAIGN' && !u6.disabled, `${u6.primary} ${u6.status}`);
await shot(page, 'su-6-required');
const gone6 = exited(app);
await page.click('#banner [data-a=launcher-update]');
await Promise.race([gone6, sleep(60000)]);
check('the required update downloads, verifies and hands over the same way', fs.existsSync(spawnFile) && JSON.parse(fs.readFileSync(spawnFile, 'utf8')).args[0] === '/S' && app.process().exitCode != null);

// ---------- 7. no package for this system in the release: the website link, as before ----------
fs.rmSync(spawnFile, { force: true });
{ const s7 = state(); delete s7.selfUpdate; fs.writeFileSync(path.join(ud, 'launcher', 'state.json'), JSON.stringify(s7)); } // (step 6's record)
({ app, page } = await launch({ server, userData: ud, defaultDir, env: { ...env, SO_LAUNCHER_TEST_INSTALL: JSON.stringify({ kind: 'win-portable', assetKind: 'zip', appDir, exe: path.join(appDir, 'x.exe') }) } }));
await waitFor(async () => (await banner(page)).state === 'site', { what: 'website banner' });
b = await banner(page);
check('no package for this installation (the portable ZIP is not in this release): the website download is offered', b.buttons.length === 1 && b.buttons[0].a === 'launcher-site' && b.buttons[0].t === 'Get the new launcher', JSON.stringify(b));
await app.close();

await server.stop();
const fails = results.filter((r) => !r.ok);
console.log(`\n${results.length - fails.length}/${results.length} checks passed`);
process.exit(fails.length);
