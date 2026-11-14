// The launcher's own update, end to end in the real launcher (Electron, development run) against the local mock
// GitHub. Since Roy 07.11 it is a step of the one update job (lib/updateflow.js): nothing asks the player; UPDATE (or
// "update automatically") brings the game, HERCULES and the launcher in one run, the launcher package is verified against
// the signed manifest, the job waits for an open game window, hands over to the setup / a script and the launcher quits
// to restart. The hand-over is recorded instead of started (SO_LAUNCHER_TEST_SELFUPDATE_SPAWN) and the installation kind
// is given (SO_LAUNCHER_TEST_INSTALL), since this runs on Linux.
//   ELECTRON=... PLAYWRIGHT=... [SHOTS=<dir>] xvfb-run -a -s "-screen 0 1920x1080x24" node e2e-selfupdate.mjs
// Each check prints PASS/FAIL; exit code = failures.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startWorld, publish, launch as launch0, waitFor as waitFor0, ui, APP, addHercules } from './e2e-harness.mjs';
import { tmpdir, testKeys, sha, RELEASE_TOOL } from './helpers.mjs';

const launch = async (o) => { const r = await launch0(o); r.page.setDefaultTimeout(120000); return r; };
const waitFor = (fn, o = {}) => waitFor0(fn, { ...o, timeout: Math.max(o.timeout || 0, 120000) });
const SHOTS = process.env.SHOTS || null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// the checks below speak of launcher 1.4.0 updating to 1.5.0: this run's launcher says it is 1.4.0 (put back on exit)
const PKG = path.join(APP, 'package.json'), pkgBefore = fs.readFileSync(PKG);
fs.writeFileSync(PKG, JSON.stringify({ ...JSON.parse(pkgBefore), version: '1.4.0' }, null, 2) + '\n');
process.on('exit', () => fs.writeFileSync(PKG, pkgBefore));
const pkg = JSON.parse(fs.readFileSync(PKG, 'utf8'));

const keys = await testKeys();
const TRUST = path.join(APP, 'trust.json'), trustBefore = fs.existsSync(TRUST) ? fs.readFileSync(TRUST) : null;
fs.writeFileSync(TRUST, JSON.stringify({ manifestPublicKey: keys.pubPem, note: 'TEST KEY - development only' }, null, 1) + '\n');
process.on('exit', () => { if (trustBefore) fs.writeFileSync(TRUST, trustBefore); else fs.rmSync(TRUST, { force: true }); });

const content = await tmpdir('so-su-content');
const writeContent = (round) => { fs.writeFileSync(path.join(content, 'index.html'), `<!doctype html><meta charset="utf-8"><p>round ${round}</p>`); fs.writeFileSync(path.join(content, 'game.js'), `window.ROUND=${round};`); };
writeContent(34);
addHercules(content, { edit: (p) => { p.requires.gameRound = 30; } });
const server = await startWorld({ withClips: false });
// a release with the launcher's setup next to the content, then finalize again (it goes into the signed manifest);
// serial: the same serial as the installed game makes a launcher-only release (nothing new for the game)
const SETUP = crypto.randomBytes(3 * 1024 * 1024);
async function release(tag, { latest, min = '1.0.0', serial, round = 34, setup = true }) {
  const out = await publish(server, { content, tag, round, key: keys.priv, serial, launcherLatest: latest, launcherMin: min });
  if (setup) fs.writeFileSync(path.join(out, 'SerpentsOath-Setup.exe'), SETUP);
  execFileSync(process.execPath, [RELEASE_TOOL, 'finalize', '--dir', out, '--key', keys.priv, '--asset-base', server.base + 'releases/download/', '--serial', String(serial)]);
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
    buttons: [...b.querySelectorAll('button')].map((x) => ({ t: x.textContent, a: x.dataset.a || '', off: x.disabled })),
    anyUpdateLauncherButton: !!document.querySelector('button[data-a=launcher-update]'), notice: !document.querySelector('#hnotice').hidden,
    acts: [...document.querySelectorAll('#st-acts button')].map((x) => x.dataset.a), phases: ['#ph-game', '#ph-herc', '#ph-launcher'].map((s) => { const li = document.querySelector(s); return li.hidden ? '-' : li.dataset.st; }) };
});
const state = () => { try { return JSON.parse(fs.readFileSync(path.join(ud, 'launcher', 'state.json'), 'utf8')); } catch { return {}; } };
const writeState = (patch) => fs.writeFileSync(path.join(ud, 'launcher', 'state.json'), JSON.stringify({ ...state(), ...patch }));
const marker = () => { try { return JSON.parse(fs.readFileSync(path.join(defaultDir, '.serpents-oath-install.json'), 'utf8')); } catch { return null; } };
const exited = (app) => new Promise((r) => { const p = app.process(); if (p.exitCode != null) r(true); else p.once('exit', () => r(true)); });
const closeGame = (app) => app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) if (w.getTitle() === "The Serpent's Oath" && w.webContents.getURL().startsWith('file:') && !w.webContents.getURL().includes('/ui/')) w.close(); });
const gameRunning = (app) => app.evaluate(() => globalThis.__soTest.model().game.running);
// watch the launcher's page until it quits (or a timeout), collecting what it showed
async function watchUntilQuit(app, page, { timeout = 90000, onSample } = {}) {
  const seen = []; let quit = false;
  const gone = exited(app); gone.then(() => { quit = true; });
  for (let k = 0; k < timeout / 100 && !quit; k++) {
    try { const s = { ...(await ui(page)), ...(await banner(page)) }; seen.push(s); if (onSample) await onSample(s); } catch { break; }
    await sleep(100);
  }
  await Promise.race([gone, sleep(30000)]);
  return { seen, quit };
}

// ---------- 1. the game installed by a launcher that is the latest (1.4.0): no notice after the install ----------
check(`this launcher is ${pkg.version}`, pkg.version === '1.4.0', pkg.version);
await release('v34', { latest: '1.4.0', serial: 5000, setup: false });
let { app, page } = await launch({ server, userData: ud, defaultDir, env });
await waitFor(async () => (await ui(page)).kind === 'install', { what: 'DOWNLOAD' });
await page.click('#primary');
await waitFor(async () => (await ui(page)).panel, { what: 'install panel' });
await page.click('#ip-go');
await waitFor(async () => (await ui(page)).kind === 'campaign', { timeout: 120000, what: 'game installed' });
let b = await banner(page);
check('after the install: no HERCULES notice, no launcher banner (nothing newer), CAMPAIGN', !b.notice && !b.shown && (await ui(page)).primary === 'CAMPAIGN', JSON.stringify(b));
await app.close();

// ---------- 2. a launcher-only release (1.5.0, same game): UPDATE is the launcher's, the banner informs, no button asks ----------
await release('v34b', { latest: '1.5.0', serial: 5000 });
({ app, page } = await launch({ server, userData: ud, defaultDir, env }));
await waitFor(async () => (await ui(page)).kind === 'update', { what: 'UPDATE for the launcher' });
let u = await ui(page); b = await banner(page);
check('a newer launcher with a package for this system: the main button is UPDATE with "Launcher 1.5.0 is ready", not a question', u.primary === 'UPDATE' && !u.disabled && /Launcher 1\.5\.0/.test(u.sub), `${u.primary} / ${u.sub}`);
check('the banner only says the update brings launcher 1.5.0 and restarts by itself: no button, and no "Update launcher" button anywhere', b.shown && b.state === 'self' && b.buttons.length === 0 && !b.anyUpdateLauncherButton && /1\.5\.0/.test(b.text) && !b.must, JSON.stringify(b));
check('the status line says launcher 1.5.0 is out, with "Play version 34" (the installed game stays playable)', /Launcher 1\.5\.0 is out/.test(u.status) && b.acts.includes('campaign'), `${u.status} ${b.acts}`);
await shot(page, 'su-2-update-launcher-en');
await page.click('#lang'); await page.click('#lang-menu [data-l=he]'); await sleep(250);
u = await ui(page); b = await banner(page);
check('Hebrew: עדכון, the banner in Hebrew, still no button', u.primary === 'עדכון' && /המשגר/.test(b.text) && b.buttons.length === 0, `${u.primary} / ${b.text}`);
await shot(page, 'su-2-update-launcher-he');
await page.click('#lang'); await page.click('#lang-menu [data-l=es]'); await sleep(250);
check('Spanish: ACTUALIZAR', (await ui(page)).primary === 'ACTUALIZAR' && (await banner(page)).buttons.length === 0);
await page.click('#lang'); await page.click('#lang-menu [data-l=en]'); await sleep(250);

// ---------- 3. a package that fails verification: the game is untouched, the banner says why (Try again + website), nothing handed over ----------
server.faults.set('/releases/download/v34b/SerpentsOath-Setup.exe', { corrupt: true });
await page.click('#primary');
await waitFor(async () => (await banner(page)).state === 'error', { timeout: 60000, what: 'verification error' });
b = await banner(page); u = await ui(page);
check('a corrupted download fails its SHA-256 check: the banner says so and offers Try again + the website download', /security check/.test(b.text) && b.bad && b.buttons.some((x) => x.a === 'launcher-site') && b.buttons.some((x) => x.a === 'launcher-update'), JSON.stringify(b));
// (1.7.6, Roy 13.11) after a failed launcher update the game is still playable: CAMPAIGN is the main button again and
// BETA ONLINE stays enabled; the banner's Try again runs the launcher update
check('nothing was handed over, the launcher keeps running, no restart record, the game still installed; CAMPAIGN and BETA ONLINE stay enabled (1.7.6)', !fs.existsSync(spawnFile) && app.process().exitCode == null && !state().selfUpdate && marker()?.round === 34 && u.primary === 'CAMPAIGN' && !u.disabled && !(await page.evaluate(() => document.querySelector('#online').disabled)) && /keep playing/.test(b.text), `${u.primary} / ${b.text}`);
await shot(page, 'su-3-verify-failed');
server.faults.delete('/releases/download/v34b/SerpentsOath-Setup.exe');
// a fresh start (the failure above belongs to that run): UPDATE again
await app.close();
({ app, page } = await launch({ server, userData: ud, defaultDir, env }));
await waitFor(async () => (await ui(page)).kind === 'update', { what: 'UPDATE for the launcher again' });

// ---------- 4. the real thing, with the game open: the download runs, the hand-over waits for the game to close, then the restart ----------
await page.click('#st-acts [data-a=campaign]');
await waitFor(() => gameRunning(app), { timeout: 120000, what: 'game window' });
await sleep(500);
b = await banner(page);
check('while the game is open the banner says to close the game (no button); UPDATE still there', /Close the game/.test(b.text) && b.buttons.length === 0 && (await ui(page)).primary === 'UPDATE', JSON.stringify(b));
server.faults.set('/releases/download/v34b/SerpentsOath-Setup.exe', { slowChunk: 128 * 1024, slowMs: 120 });
server.log.length = 0;
// (a launch still in progress ignores the press: this test game has no HERCULES runtime, so the launch counts as
// started only after its 20 s handshake wait)
await waitFor(() => app.evaluate(() => !globalThis.__soTest.model().launch.busy), { timeout: 60000, what: 'the launch to finish' });
await page.click('#primary');
let midShot = false, closedAt = null;
const w4 = await watchUntilQuit(app, page, {
  timeout: 120000,
  onSample: async (s) => {
    if (!midShot && /Downloading launcher/.test(s.status) && /[1-9]\d?%/.test(s.meta)) { midShot = true; await shot(page, 'su-4-downloading'); }
    if (!closedAt && /close the game/i.test(s.status)) { closedAt = Date.now(); check('the launcher package downloaded, the job waits for the game to close (nothing handed over yet)', !fs.existsSync(spawnFile), s.status); await closeGame(app); }
  },
});
const dl = w4.seen.filter((s) => /Downloading launcher 1\.5\.0/.test(s.status));
const pcts = dl.map((s) => Number((/(\d+)%/.exec(s.meta) || [])[1])).filter(Number.isFinite);
check('the download shows in the launcher\'s one progress line (status, %, bytes, the bar moving)', dl.length > 3 && pcts.some((p) => p > 0 && p < 100) && dl.some((s) => s.bar && s.bar !== '0px' && s.bar !== '0'), `${dl.length} samples, % ${[...new Set(pcts)].slice(0, 8).join(',')}`);
check('the main button shows UPDATING while it runs; the step strip shows the launcher step alone (launcher-only job)', w4.seen.some((s) => s.primary === 'UPDATING') && dl.some((s) => s.phases.join() === '-,-,active'), dl[0] && dl[0].phases.join());
check('it waited for the game to close', !!closedAt);
check('"Restarting to finish the update…" before it goes', w4.seen.some((s) => /Restarting to finish the update/.test(s.status)));
const rec = fs.existsSync(spawnFile) ? JSON.parse(fs.readFileSync(spawnFile, 'utf8')) : null;
const dlFile = rec && rec.file;
check('the verified setup is handed over silently: /S /RELAUNCH /D=<the launcher\'s own folder>, detached, verbatim', rec && rec.args.join(' ') === `/S /RELAUNCH /D=${appDir}` && rec.options.detached && rec.options.windowsVerbatimArguments && rec.options.argv0 === `"${dlFile}"`, JSON.stringify(rec));
check('the handed-over file is exactly the release\'s setup (SHA-256)', dlFile && fs.existsSync(dlFile) && sha(fs.readFileSync(dlFile)) === sha(SETUP));
check('the launcher quit by itself after the hand-over', w4.quit);
const st = state();
check('the update is recorded for the next start (from 1.4.0 to 1.5.0)', st.selfUpdate && st.selfUpdate.from === '1.4.0' && st.selfUpdate.to === '1.5.0' && st.selfUpdate.kind === 'win-setup', JSON.stringify(st.selfUpdate));
const watchRec = (() => { try { return JSON.parse(fs.readFileSync(spawnFile.replace(/\.json$/, '-watch.json'), 'utf8')); } catch { return null; } })();
check('(1.7.6) the setup\'s watch script was started beside it, hidden and detached, told the setup\'s pid', watchRec && /powershell\.exe$/i.test(watchRec.file) && watchRec.args.includes('-SetupPid') && /setup-watch\.ps1$/.test(watchRec.args[watchRec.args.indexOf('-File') + 1]) && watchRec.options.detached, JSON.stringify(watchRec));
const flogText = (() => { try { return fs.readFileSync(path.join(ud, 'launcher', 'launcher.log'), 'utf8'); } catch { return ''; } })();
check('(1.7.6) launcher.log: the start, the displays with their refresh rate, the GPU, and "QUIT self-update: ..." as the way it went', /START launcher 1\.4\.0/.test(flogText) && /DISPLAY \d+ \(primary\): \d+x\d+ @[\d.]+x [\d.?]+Hz/.test(flogText) && /GPU (0|info|:)/.test(flogText) && /QUIT self-update: handed over to the setup \(win-setup\) to become launcher 1\.5\.0/.test(flogText), flogText.split('\n').filter((l) => /QUIT|DISPLAY|GPU/.test(l)).join(' | '));
server.faults.delete('/releases/download/v34b/SerpentsOath-Setup.exe');

// ---------- 5. the next start: the update did not take (this is still 1.4.0): said so, Try again + website; it is not retried by itself ----------
({ app, page } = await launch({ server, userData: ud, defaultDir, env }));
await waitFor(async () => { const x = await banner(page); return x.state === 'error' && x.buttons.some((y) => y.a === 'launcher-update'); }, { what: 'not applied' });
b = await banner(page);
check('a start after an update that did not take says so (the launcher was kept) and offers Try again + website', /did not finish/.test(b.text) && b.buttons.some((x) => x.a === 'launcher-update') && b.buttons.some((x) => x.a === 'launcher-site'), JSON.stringify(b));
check('the record is cleared', !state().selfUpdate);
u = await ui(page);
check('(1.7.6) the game is still playable: CAMPAIGN, BETA ONLINE enabled, the banner says so', u.primary === 'CAMPAIGN' && !u.disabled && !(await page.evaluate(() => document.querySelector('#online').disabled)) && /keep playing/.test(b.text), `${u.primary} / ${b.text}`);
await shot(page, 'su-5-not-applied');
await app.close();
// a start after an update that worked (the record says "to 1.4.0", this launcher is 1.4.0): "updated", no update banner
writeState({ selfUpdate: { from: '1.3.0', to: '1.4.0', kind: 'win-setup', at: new Date().toISOString() } });
await release('v34c', { latest: '1.4.0', serial: 5000 });
({ app, page } = await launch({ server, userData: ud, defaultDir, env }));
await waitFor(async () => (await banner(page)).state === 'done', { what: 'updated notice' });
b = await banner(page);
check('a start after a successful update: "The launcher was updated to 1.4.0"', /updated to 1\.4\.0/.test(b.text), b.text);
await shot(page, 'su-5-updated');
await app.close();

// ---------- 6. too old for the latest release (launcher.minimum 1.5.0): UPDATE is the launcher's, marked as required, the installed game still playable ----------
fs.rmSync(spawnFile, { force: true });
await release('v35', { latest: '1.5.0', min: '1.5.0', serial: 5100 });
({ app, page } = await launch({ server, userData: ud, defaultDir, env }));
await waitFor(async () => (await ui(page)).kind === 'update', { what: 'UPDATE (required launcher)' });
b = await banner(page); u = await ui(page);
check('launcher.minimum above this launcher: the banner is marked as required, says UPDATE installs launcher 1.5.0, and has no button', b.must && /needs launcher 1\.5\.0/.test(b.text) && b.buttons.length === 0 && !b.anyUpdateLauncherButton, JSON.stringify(b));
check('the main button is UPDATE for launcher 1.5.0; "Play version 34" stays (the installed game is playable meanwhile)', u.primary === 'UPDATE' && !u.disabled && /1\.5\.0/.test(u.sub) && b.acts.includes('campaign'), `${u.primary} / ${u.sub} / ${b.acts}`);
await shot(page, 'su-6-required');
const gone6 = exited(app);
await page.click('#primary');
await Promise.race([gone6, sleep(60000)]);
check('the required update downloads, verifies and hands over the same way, by itself', fs.existsSync(spawnFile) && JSON.parse(fs.readFileSync(spawnFile, 'utf8')).args[0] === '/S' && app.process().exitCode != null);

// ---------- 7. no package for this installation in the release: the website link, as before (the one thing that is not automatic) ----------
fs.rmSync(spawnFile, { force: true });
writeState({ selfUpdate: null }); // (step 6's record)
({ app, page } = await launch({ server, userData: ud, defaultDir, env: { ...env, SO_LAUNCHER_TEST_INSTALL: JSON.stringify({ kind: 'win-portable', assetKind: 'zip', appDir, exe: path.join(appDir, 'x.exe') }) } }));
await waitFor(async () => (await banner(page)).state === 'site', { what: 'website banner' });
b = await banner(page); u = await ui(page);
check('no package for this installation (the portable ZIP is not in this release): the website download is offered, CAMPAIGN stays', b.buttons.length === 1 && b.buttons[0].a === 'launcher-site' && b.buttons[0].t === 'Get the new launcher' && u.primary === 'CAMPAIGN', JSON.stringify(b));
await app.close();

// ---------- 8. "update automatically" on: a release with a newer game and a newer launcher runs the whole job by itself: game, HERCULES, launcher, restart ----------
fs.rmSync(spawnFile, { force: true });
writeState({ selfUpdate: null, autoUpdate: true });
writeContent(36);
await release('v36', { latest: '1.5.0', serial: 6000, round: 36 });
server.log.length = 0;
({ app, page } = await launch({ server, userData: ud, defaultDir, env }));
const w8 = await watchUntilQuit(app, page, { timeout: 180000 });
const strips = [...new Set(w8.seen.map((s) => s.phases.join()))];
check('nothing was pressed: the job started by itself and ran its three steps in order (game, HERCULES, launcher)', strips.some((x) => x.startsWith('active,todo')) && strips.includes('done,active,todo') && strips.includes('done,done,active'), strips.join(' | '));
check('the game is at round 36 (its files went in before the launcher step), each content file fetched at most once', marker()?.round === 36 && server.hits(/content-game\.js/).length === 1, `round ${marker()?.round}`);
check('no HERCULES notice at any point; the launcher step then handed over and the launcher quit', !w8.seen.some((s) => s.notice) && fs.existsSync(spawnFile) && w8.quit);
check('the restart record says 1.4.0 -> 1.5.0', state().selfUpdate && state().selfUpdate.to === '1.5.0', JSON.stringify(state().selfUpdate));

await server.stop();
const fails = results.filter((r) => !r.ok);
console.log(`\n${results.length - fails.length}/${results.length} checks passed`);
process.exit(fails.length);
