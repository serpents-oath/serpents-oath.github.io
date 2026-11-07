// End-to-end run of the real launcher (Electron) against the local mock GitHub/site, with screenshots.
//   ELECTRON=... PLAYWRIGHT=... CONTENT=<built content dir> KEY=<test private key> SHOTS=<dir> xvfb-run -a -s "-screen 0 1920x1080x24" node e2e.mjs
//   The maximize / restore checks need a window manager on that display (a bare Xvfb never maximizes), e.g.
//   xvfb-run ... sh -c 'openbox & sleep 2; node e2e.mjs'. app/trust.json must hold KEY's public key for the run.
// Each check prints PASS/FAIL; the exit code is the number of failures.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { startWorld, publish, launch, waitFor, ui, ELECTRON, APP, passHerculesNotice } from './e2e-harness.mjs';
import { tmpdir, sha } from './helpers.mjs';

const CONTENT0 = process.env.CONTENT, KEY = process.env.KEY, SHOTS = process.env.SHOTS;
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name + '.png') });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const step = (s) => console.log(`---- ${new Date().toISOString().slice(11, 19)} ${s}`);

// the built content carries HERCULES Anti-Cheat (hercules/, from launcher/build/build-content.mjs), which asks for game
// round 33 or newer; these releases are numbered from 30, so a copy says 30
const CONTENT = await tmpdir('so-content30');
fs.cpSync(CONTENT0, CONTENT, { recursive: true });
{ const hp = path.join(CONTENT, 'hercules', 'hercules.json'), h = JSON.parse(fs.readFileSync(hp, 'utf8')); h.requires.gameRound = 30; fs.writeFileSync(hp, JSON.stringify(h, null, 1) + '\n'); }
const NFILES = (function count(d) { return fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(path.join(d, e.name)) : 1), 0); })(CONTENT);
const server = await startWorld();
let serial = 1000;
await publish(server, { content: CONTENT, tag: 'v30', round: 30, key: KEY, serial: serial++ });
const games = await tmpdir('so-games');
const ud = await tmpdir('so-ud');
const defaultDir = path.join(games, 'AppData', 'Local', 'Programs', "The Serpent's Oath");
const myGames = path.join(games, 'Mes Jeux ü'); fs.mkdirSync(myGames, { recursive: true }); fs.writeFileSync(path.join(myGames, 'notes.txt'), 'not the game');
const root = path.join(myGames, "The Serpent's Oath");
// saves from the old ZIP build, in the same user-data folder (Chromium Local Storage): they must survive everything
const fakeOldSave = path.join(ud, 'old-zip-build-marker.txt'); fs.writeFileSync(fakeOldSave, 'pretend save');

// ---------- 1. fresh player: compact window, INSTALL inside the launcher ----------
step('1.');
let { app, page } = await launch({ server, userData: ud, defaultDir, pick: myGames });
await waitFor(async () => (await ui(page)).kind === 'install', { what: 'INSTALL' });
const geo = await app.evaluate(({ BrowserWindow, screen }) => {
  const w = BrowserWindow.getAllWindows()[0], b = w.getBounds(), wa = screen.getPrimaryDisplay().workArea;
  return { b, wa, max: w.isMaximized(), full: w.isFullScreen(), resizable: w.isResizable(), min: w.getMinimumSize() };
});
check('the launcher is 3:2, and so is its smallest size', Math.abs(geo.b.width / geo.b.height - 1.5) < 0.01 && Math.abs(geo.min[0] / geo.min[1] - 1.5) < 0.01, JSON.stringify(geo));
// a resize by hand that leaves 3:2 (as a snap would) is put back when it ends ('resized' is Windows / macOS only)
if (process.platform !== 'linux') {
  const fixed = await app.evaluate(async ({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0], b0 = w.getBounds(); w.setBounds({ ...b0, width: b0.width + 200 }); w.emit('resized'); await new Promise((r) => setTimeout(r, 300)); const b = w.getBounds(); w.setBounds(b0); return b; });
  check('a size that left 3:2 is put back to 3:2', Math.abs(fixed.width / fixed.height - 1.5) < 0.01, JSON.stringify(fixed));
}
const frac = (geo.b.width * geo.b.height) / (geo.wa.width * geo.wa.height);
check('initial window is about 25% of the work area, not maximized/fullscreen, resizable', frac <= 0.255 && !geo.max && !geo.full && geo.resizable, `${geo.b.width}x${geo.b.height} on ${geo.wa.width}x${geo.wa.height} = ${(frac * 100).toFixed(1)}%`);
await sleep(2500); // let the first clip and the news arrive
let u = await ui(page);
check('fresh install shows DOWNLOAD (not CAMPAIGN) with the real version and size', u.primary === 'DOWNLOAD' && /30/.test(u.sub), `${u.primary} / ${u.sub}`);
check('news from the site source is shown (parsed updates.js)', u.news >= 5, `${u.news} entries`);
await shot(page, '01-fresh-install-en');

await page.click('#primary');
await waitFor(async () => (await ui(page)).panel, { what: 'install panel' });
const p1 = await page.textContent('#ip-path');
check('INSTALL opens the in-launcher install panel with the default per-user location', p1 === defaultDir, p1);
await shot(page, '02-install-panel');
await page.click('#ip-change');
await waitFor(async () => (await page.textContent('#ip-path')) === root, { what: 'changed location' });
check('Change location: a non-empty folder gets its own "The Serpent\'s Oath" subfolder (no overwrite)', (await page.textContent('#ip-msg')).length > 0, await page.textContent('#ip-msg'));
await shot(page, '03-install-changed-location');

// slow the big file down so the progress can be watched (and photographed mid-way on a busy test box)
server.faults.set('/releases/download/v30/content-game.js.gz', { slowChunk: 64 * 1024, slowMs: 300 });
server.log.length = 0;
await page.click('#ip-go');
const samples = [], hsamples = []; // the game's download, then HERCULES' own phase (its own percentage, from 0)
let lag = 0, midShot = false, ringMid = null, nameMid = null;
// option 7: Medusa's medallion on CAMPAIGN; its gold ring is the download's progress (0..1 filled)
const ringFill = () => page.evaluate(() => { const r = document.querySelector('#ring'), C = 2 * Math.PI * 54; return 1 - parseFloat(r.style.strokeDashoffset) / C; });
await waitFor(async () => {
  const t0 = Date.now(); const s = await ui(page); lag = Math.max(lag, Date.now() - t0);
  if (s.kind === 'busy' && /%/.test(s.meta) && s.herc === 'active') hsamples.push(Number(/(\d+)%/.exec(s.meta)[1]));
  else if (s.kind === 'busy' && /%/.test(s.meta)) { samples.push(Number(/(\d+)%/.exec(s.meta)[1])); if (!midShot && samples.at(-1) > 30) { midShot = true; ringMid = await ringFill(); nameMid = await page.evaluate(() => { const t = document.querySelector('#primary-t'); return t.scrollWidth <= t.clientWidth + 1 ? t.textContent : ''; }); await shot(page, '04-installing-progress'); } }
  return s.kind === 'campaign';
}, { timeout: 120000, every: 200, what: 'install to finish' });
const mono = samples.every((v, i) => !i || v >= samples[i - 1]);
check('option 7: the medallion\'s gold ring fills with the download', ringMid != null && Math.abs(ringMid * 100 - samples.find((v) => v > 30)) < 12, `ring ${ringMid == null ? '-' : Math.round(ringMid * 100)}%`);
check('option 7: a longer name (DOWNLOADING) is shown whole on CAMPAIGN, not cut', nameMid === 'DOWNLOADING', String(nameMid));
check('install progress is a real, rising percentage (byte-based)', samples.length >= 5 && mono && samples.at(-1) >= 90, samples.join(','));
check('then the HERCULES phase, with its own real percentage (never above 100)', hsamples.every((v) => v >= 0 && v <= 100), hsamples.join(',') || '(too quick to sample)');
check('the launcher UI stays responsive during the download', lag < 1000, `slowest UI round-trip ${lag} ms`);
u = await ui(page);
check('after install: CAMPAIGN is the primary action, status says installed and verified', u.primary === 'CAMPAIGN' && /verified/i.test(u.status), u.status);
await shot(page, '05-installed-ready');
// (Roy 2.11) the medallion is the new Medusa art (an <img>, assets/medusa-emblem.png), no longer the pixel gorgon
const medal = await page.evaluate(() => { const c = document.querySelector('#gorgon'); return { src: c.getAttribute('src'), w: c.naturalWidth, ready: document.querySelector('#primary').classList.contains('ready') }; });
check('option 7: Medusa is drawn on CAMPAIGN and CAMPAIGN calls (ready)', medal.src === 'assets/medusa-emblem.png' && medal.w > 100 && medal.ready, JSON.stringify(medal));
const listing = fs.readdirSync(root).sort();
check('install folder holds only the markers (game, HERCULES, the signed release it came from) and the game files (no setup leftovers)', JSON.stringify(listing) === JSON.stringify(['.hercules-install.json', '.serpents-oath-install.json', '.so-release.json', '.so-release.json.sig', 'game']), listing.join(','));
check('unrelated files next to the chosen folder are untouched', fs.readFileSync(path.join(myGames, 'notes.txt'), 'utf8') === 'not the game');
check('each content file (the game and HERCULES) was downloaded exactly once', server.hits(/content-/).length === NFILES, server.hits(/content-/).map((h) => h.path).join(' '));
server.faults.delete('/releases/download/v30/content-game.js.gz');
check('after the installation: no HERCULES notice (Roy 07.11: HERCULES is verified inside the job), CAMPAIGN ready', !(await page.isVisible('#hnotice')) && (await ui(page)).kind === 'campaign' && !(await passHerculesNotice(page)));

// ---------- 2. ONLINE + its arrow menu (BETA ONLINE by default, through the HERCULES gate), LEARN MORE, window controls, Hebrew ----------
step('2.');
const on = () => page.evaluate(() => { const o = document.querySelector('#online'); return { t: document.querySelector('#online-t').textContent, s: document.querySelector('#online-s').textContent, tag: document.querySelector('#online-tag').textContent, beta: o.classList.contains('beta'), disabled: o.disabled, menu: !!document.querySelector('#online-more') && !!document.querySelector('#online-menu') }; });
let o = await on();
check('BETA ONLINE (the default) with a BETA tag, enabled once the game is installed, with its arrow menu', o.t === 'BETA ONLINE' && o.tag === 'BETA' && o.beta && !o.disabled && o.menu && /online/i.test(o.s), JSON.stringify(o));
await page.click('#online-more'); await sleep(200);
check('the arrow opens the menu: ONLINE (SOON) and BETA ONLINE (chosen)', await page.evaluate(() => !document.querySelector('#online-menu').hidden && [...document.querySelectorAll('#online-menu .lopt')].map((b) => b.dataset.m + ':' + b.getAttribute('aria-checked')).join() === 'online:false,beta:true'));
await page.click('#online-menu [data-m=online]'); await sleep(200);
o = await on();
check('choosing ONLINE: the button reads ONLINE with SOON and opens the coming-soon notice (nothing starts)', o.t === 'ONLINE' && o.tag === 'SOON' && !o.beta, JSON.stringify(o));
await page.click('#online'); await sleep(200);
check('ONLINE (not the beta) opens the coming-soon notice, no game window', await page.isVisible('#modal') && app.windows().length === 1);
await page.keyboard.press('Escape');
await page.click('#online-more'); await page.click('#online-menu [data-m=beta]'); await sleep(200);
o = await on();
check('choosing BETA ONLINE again brings back the gold BETA ONLINE button', o.t === 'BETA ONLINE' && o.beta && !o.disabled, JSON.stringify(o));

await app.evaluate(({ shell }) => { globalThis.__opened = []; shell.openExternal = async (url) => { globalThis.__opened.push(url); }; });
await page.click('#learn');
await sleep(300);
const opened = await app.evaluate(() => globalThis.__opened);
check('LEARN MORE opens the official site in the default browser (shell.openExternal)', opened.length === 1 && opened[0] === 'https://serpents-oath.github.io/', opened.join(','));

// "maximize" keeps 3:2 (lib/winshape.js): the largest 3:2 window in the work area (one side filled), not a system maximize
const winq = () => app.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('/ui/index.html')), b = w.getBounds(), wa = screen.getDisplayMatching(b).workArea; return { max: Math.abs(b.width - wa.width) <= 2 || Math.abs(b.height - wa.height) <= 2, sysMax: w.isMaximized(), min: w.isMinimized(), b, r: b.width / b.height }; });
const before = (await winq()).b;
await page.click('#w-max'); await waitFor(async () => (await winq()).max, { what: 'maximize' }); await sleep(500);
{ const q = await winq(); check('custom maximize button zooms to the largest 3:2 size (not a system maximize)', q.max && !q.sysMax && Math.abs(q.r - 1.5) < 0.01, JSON.stringify(q)); }
await shot(page, '07-maximized-en');
await page.click('#lang'); await sleep(200);
check('the globe opens the language menu (Hebrew, English, Spanish)', await page.evaluate(() => !document.querySelector('#lang-menu').hidden && document.querySelectorAll('#lang-menu .lopt').length === 3));
await page.click('#lang-menu [data-l=he]'); await sleep(400);
check('language switch: Hebrew, right-to-left, kept for the game', (await ui(page)).dir === 'rtl' && (await page.evaluate(() => localStorage.getItem('serpents-oath-lang') + localStorage.getItem('so-launcher-lang'))) === 'hehe');
await shot(page, '08-maximized-he');
await page.click('#w-max'); await waitFor(async () => !(await winq()).max, { what: 'restore' }); await sleep(400);
{ const q = await winq(); check('custom restore button restores the compact size (the same as before)', !q.max && Math.abs(q.b.width - before.width) <= 2 && Math.abs(q.b.height - before.height) <= 2, JSON.stringify(q)); }
await shot(page, '09-compact-he');
await shot(page, '10-online-he');
await page.click('#lang'); await page.click('#lang-menu [data-l=en]'); await sleep(200);
await page.click('#w-min'); await waitFor(async () => (await winq()).min, { what: 'minimize' });
check('custom minimize button minimizes', (await winq()).min);
await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.restore(); w.show(); });
await sleep(300);
const resize = await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setSize(1200, 800); return w.getSize(); });
check('the window can be resized', resize[0] === 1200 && resize[1] === 800, resize.join('x'));
await sleep(300); await shot(page, '11-resized-1200x800');
await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setSize(1020, 680); });
await sleep(400);
const exitVisible = await page.evaluate(() => { const r = document.querySelector('#exit').getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0 && r.width > 0; });
check('at the minimum size EXIT is still visible at the bottom', exitVisible);
await shot(page, '12-minimum-1020x680');
await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setBounds(globalThis.__b || { width: 882, height: 588 }); w.center(); });

// ---------- 2b. ONLINE launches the online game through the HERCULES gate (splash, then the game in online mode) ----------
step('2b.');
await sleep(400);
const fits = await page.evaluate(() => { const t = document.querySelector('#primary-t'); return t.scrollWidth <= t.clientWidth + 1; });
check('option 7: with ONLINE beside it, CAMPAIGN keeps its whole name', fits);
await shot(page, '06-online-beta-en');
await page.click('#online');
const gw0 = await waitFor(async () => app.windows().find((w) => w.url().includes('/game/index.html')), { timeout: 120000, what: 'online game window' });
const mode0 = await waitFor(() => gw0.evaluate(() => window.soShell && window.soShell.mode).catch(() => null), { timeout: 60000, what: 'soShell.mode' });
check('ONLINE launches the installed game with soShell.mode === "online"', mode0 === 'online', String(mode0));
await waitFor(async () => /running/.test((await ui(page)).status), { what: 'online game running' });
o = await on();
check('while the online game runs, ONLINE says so and CAMPAIGN does not', /Playing/.test(o.s) && !/Playing/.test((await ui(page)).sub), `${o.s} / ${(await ui(page)).sub}`);
await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('/game/index.html')).destroy(); });
await waitFor(async () => !(await ui(page)).status.match(/running/) && app.windows().length === 1, { what: 'online game closed' });
await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; if (w.isMinimized()) w.restore(); });
await page.click('#lang'); await page.click('#lang-menu [data-l=he]'); await sleep(300);
o = await on();
check('Hebrew: ONLINE in Hebrew with its BETA tag and a Hebrew sub-line', o.t === 'אונליין' && o.tag === 'בטא' && /בטא/.test(o.s), JSON.stringify(o));
await shot(page, '06d-online-beta-he');
await page.click('#lang'); await page.click('#lang-menu [data-l=en]'); await sleep(300);

// ---------- 3. CAMPAIGN: the installed game runs, with the same save storage ----------
step('3.');
// v31b: the game has no language choice of its own; it starts in the launcher's (Hebrew here, then English again)
await page.click('#lang'); await page.click('#lang-menu [data-l=he]'); await sleep(300);
await page.click('#primary');
const gameWin = await waitFor(async () => app.windows().find((w) => w.url().includes('/game/index.html')), { what: 'game window' });
const gameUrl = gameWin.url();
check('CAMPAIGN opens the installed game from the chosen folder (spaces, apostrophe, non-ASCII path)', decodeURIComponent(gameUrl) === 'file://' + path.join(root, 'game', 'index.html'), decodeURIComponent(gameUrl));
const booted = await waitFor(() => gameWin.evaluate(() => document.querySelectorAll('#ui *').length > 3 && typeof window.soShell === 'object' && window.soShell.launcher === true).catch(() => false), { timeout: 90000, what: 'game boot' }).catch(() => false);
check('the game boots from the split content files (UI built, launcher shell API present)', booted);
const glang = await gameWin.evaluate(() => [window.soShell.lang, document.documentElement.lang, document.documentElement.dir].join(',')).catch((e) => String(e));
check('the game starts in the language chosen in the launcher (Hebrew, RTL)', glang === 'he,he,rtl', glang);
await page.click('#lang'); await page.click('#lang-menu [data-l=en]'); await sleep(300);
await sleep(3000);
const within = (p, ms) => Promise.race([p, sleep(ms).then(() => 'timeout')]);
await within(gameWin.screenshot({ path: path.join(SHOTS, '13-game-running.png') }).catch(() => {}), 30000);
// the software-rendered 3D game is heavy on this test box: minimise it so the rest of the run is not starved
await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('/game/index.html')); w.setFullScreen(false); w.minimize(); });
step('game booted'); await within(gameWin.evaluate(() => localStorage.setItem('so-e2e-save', 'kept')), 30000);
check('the launcher shows the game as running', /running/.test((await ui(page)).status));
await page.click('#primary'); await sleep(800);
check('CAMPAIGN again focuses the running game instead of opening a second copy', app.windows().filter((w) => w.url().includes('/game/index.html')).length === 1);
await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('/game/index.html')).minimize(); });

// an update arrives while the game is open: it downloads, waits, and installs only after the game closes
const v31 = await tmpdir('so-v31');
fs.cpSync(CONTENT, v31, { recursive: true });
fs.appendFileSync(path.join(v31, 'style.css'), '\n/* round 31 */\n');
await publish(server, { content: v31, tag: 'v31', round: 31, key: KEY, serial: serial++ });
server.log.length = 0;
step('v31 published'); const cssBefore = sha(fs.readFileSync(path.join(root, 'game', 'style.css')));
await page.evaluate(() => { window.soLauncher.action('retry'); });
// Roy 28.10: a newer release is offered as UPDATE, never downloaded on its own (unless "update automatically" is ticked)
await waitFor(async () => (await ui(page)).kind === 'update', { what: 'UPDATE offered' });
check('a newer release while the game runs: UPDATE is offered and nothing is downloaded yet', !server.hits(/content-/).length);
await page.evaluate(() => { window.soLauncher.action('primary'); }); // UPDATE (not awaited: the job only ends after the game closes)
await waitFor(async () => /close the game/.test((await ui(page)).status), { what: 'waiting for game' });
check('update while the game runs: downloaded, then waits for the game to close', sha(fs.readFileSync(path.join(root, 'game', 'style.css'))) === cssBefore);
await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('/ui/index.html')); w.restore(); });
await shot(page, '14-update-waits-for-game');
step('closing game'); await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('/game/index.html')).close(); });
await waitFor(async () => /Updated/.test((await ui(page)).status), { what: 'update applied' });
check('after the game closes the update is applied and verified', sha(fs.readFileSync(path.join(root, 'game', 'style.css'))) === sha(fs.readFileSync(path.join(v31, 'style.css'))));
check('only the changed file was downloaded (style.css), unchanged files skipped', JSON.stringify(server.hits(/content-/).map((h) => path.basename(h.path))) === JSON.stringify(['content-style.css.gz']), server.hits(/content-/).map((h) => path.basename(h.path)).join(','));
check('the game and the launcher share the save storage (same user data, file:// origin)', (await page.evaluate(() => localStorage.getItem('so-e2e-save'))) === 'kept');
await shot(page, '15-updated');

// no separate installer or console: every process in the app's tree is the launcher's own executable
const pid = await app.evaluate(() => process.pid);
const tree = fs.readdirSync('/proc').filter((d) => /^\d+$/.test(d)).map((d) => { try { const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8'); const pp = Number(st.slice(st.lastIndexOf(')') + 2).split(' ')[1]); return { pid: Number(d), ppid: pp, exe: fs.readlinkSync(`/proc/${d}/exe`) }; } catch { return null; } }).filter(Boolean);
const kids = []; const walk = (p) => { for (const c of tree.filter((t) => t.ppid === p)) { kids.push(c); walk(c.pid); } }; walk(pid);
check('no separate installer/console process: all child processes are the launcher binary', kids.every((k) => k.exe === fs.realpathSync(ELECTRON) || k.exe.endsWith('chrome_crashpad_handler')), [...new Set(kids.map((k) => path.basename(k.exe)))].join(','));

// a second launch focuses the first one instead of starting another launcher
const second = spawn(ELECTRON, ['--no-sandbox', APP], { env: { ...process.env, SO_LAUNCHER_TEST_BASE: server.base, SO_LAUNCHER_USERDATA: ud, SO_LAUNCHER_DEFAULT_DIR: defaultDir } });
const code2 = await new Promise((r) => { second.on('exit', (c) => r(c)); setTimeout(() => r('still running'), 20000); });
check('a second launcher instance exits and hands over to the first (single instance)', code2 === 0, String(code2));

// EXIT closes the launcher (nothing else is running)
const closed = new Promise((r) => app.process().on('exit', () => r(true)));
await page.click('#exit');
check('EXIT closes the launcher', await Promise.race([closed, sleep(10000).then(() => false)]));

// ---------- 4. next start: verified and up to date; offline; damaged; launch failure ----------
step('4.');
({ app, page } = await launch({ server, userData: ud, defaultDir }));
await waitFor(async () => /Up to date/.test((await ui(page)).status), { what: 'up to date' });
u = await ui(page);
check('next start: install location recognised, files verified, "Up to date" only after a successful check', u.primary === 'CAMPAIGN' && !u.disabled, u.status);
o = await on();
check('next start: BETA ONLINE enabled', o.t === 'BETA ONLINE' && !o.disabled && o.beta, JSON.stringify(o));
await sleep(1500); await shot(page, '16-up-to-date');
await app.close();

({ app, page } = await launch({ server: { base: 'http://127.0.0.1:9/' }, userData: ud, defaultDir }));
await waitFor(async () => /Offline/.test((await ui(page)).status), { what: 'offline' });
await sleep(4000);
u = await ui(page);
const empty = await page.evaluate(() => !document.querySelector('#show-empty').hidden);
const newsFoot = await page.textContent('#news-foot');
check('offline: says updates could not be checked, CAMPAIGN still playable', u.primary === 'CAMPAIGN' && !u.disabled && u.tone === 'warn', u.status);
check('offline: news comes from the saved copy, clearly labelled', /Saved copy/.test(newsFoot) && u.news > 0, newsFoot);
check('offline: the video shows its fallback instead of blocking anything', empty);
await shot(page, '17-offline');
await app.close();

fs.rmSync(path.join(root, 'game', 'fonts.css'));
server.log.length = 0;
({ app, page } = await launch({ server, userData: ud, defaultDir }));
await waitFor(async () => (await ui(page)).kind === 'repair', { what: 'REPAIR' });
check('a missing file is detected: REPAIR instead of CAMPAIGN', true, (await ui(page)).status);
await shot(page, '18-damaged-repair');
await page.click('#primary');
await waitFor(async () => /Repaired/.test((await ui(page)).status), { what: 'repaired' });
check('REPAIR downloads only the missing file', JSON.stringify(server.hits(/content-/).map((h) => path.basename(h.path))) === JSON.stringify(['content-fonts.css.gz']));
fs.rmSync(path.join(root, 'game', 'index.html'));
await page.click('#primary');
await waitFor(async () => (await ui(page)).kind === 'repair' && (await page.isVisible('#hmodal[data-code=GAME_DAMAGED]')), { what: 'launch failure -> repair' });
u = await ui(page);
check('CAMPAIGN with a missing start file: no fake launch, the launch gate says so and offers REPAIR', app.windows().length === 1 && (await page.isVisible('#hm-acts [data-a=hercules-repair]')), u.status);
await shot(page, '19-launch-failed');
// the dialog's own REPAIR (the game's files, then HERCULES) puts it right
await page.click('#hm-acts [data-a=hercules-repair]');
await waitFor(async () => (await ui(page)).kind === 'campaign' && !(await ui(page)).modal, { what: 'repaired again' });
check('the dialog\'s REPAIR restores the start file: CAMPAIGN again', fs.existsSync(path.join(root, 'game', 'index.html')));
await app.close();

// ---------- 5. security and release problems ----------
step('5.');
const bad = await publish(server, { content: v31, tag: 'v32', round: 32, key: KEY, serial: serial++ });
fs.writeFileSync(path.join(bad, 'game-manifest.json'), fs.readFileSync(path.join(bad, 'game-manifest.json'), 'utf8').replace('"round": 32', '"round": 33'));
({ app, page } = await launch({ server, userData: ud, defaultDir }));
await waitFor(async () => /security check/.test((await ui(page)).status), { what: 'insecure' });
u = await ui(page);
check('tampered manifest: refused (signature), nothing downloaded, the installed game still playable', u.primary === 'CAMPAIGN' && !u.disabled && fs.readFileSync(path.join(root, '.serpents-oath-install.json'), 'utf8').includes('"round": 31'), u.status);
await shot(page, '20-bad-signature');
await app.close();

await publish(server, { content: v31, tag: 'v33', round: 33, key: KEY, serial: serial++, launcherLatest: '2.0.0', launcherMin: '2.0.0' });
({ app, page } = await launch({ server, userData: ud, defaultDir }));
await waitFor(async () => /newer launcher/.test((await ui(page)).status), { what: 'too old' });
// (a development run cannot update itself: SU_UNSUPPORTED, so the website's link; a packaged launcher would show UPDATE for the launcher, e2e-selfupdate.mjs)
check('a release that needs a newer launcher: banner to get it from the website, old game still playable', !(await page.evaluate(() => document.querySelector('#banner').hidden)) && !(await ui(page)).disabled);
await shot(page, '21-launcher-too-old');
await app.close();

// ---------- 6. interrupted first install, then RESUME ----------
step('6.');
await publish(server, { content: v31, tag: 'v34', round: 34, key: KEY, serial: serial++ });
server.faults.set('/releases/download/v34/content-game.js.gz', { slowChunk: 32 * 1024, slowMs: 150 });
const ud2 = await tmpdir('so-ud2');
const root2 = path.join(games, 'second', "The Serpent's Oath");
({ app, page } = await launch({ server, userData: ud2, defaultDir: root2 }));
await waitFor(async () => (await ui(page)).kind === 'install', { what: 'INSTALL 2' });
await page.click('#lang'); await page.click('#lang-menu [data-l=he]'); await sleep(300); // option 7 shot: downloading, in Hebrew
await page.click('#primary'); await waitFor(async () => (await ui(page)).panel, { what: 'panel 2' });
await page.click('#ip-go');
await waitFor(async () => { const s = await ui(page); return /%/.test(s.meta) && Number(/(\d+)%/.exec(s.meta)[1]) > 20; }, { what: 'some progress' });
await shot(page, '22a-downloading-he');
const exited = new Promise((r) => app.process().on('exit', () => r(true)));
await page.click('#exit');
check('EXIT during a download cancels it cleanly and closes', await Promise.race([exited, sleep(15000).then(() => false)]));
server.faults.delete('/releases/download/v34/content-game.js.gz');
server.log.length = 0;
({ app, page } = await launch({ server, userData: ud2, defaultDir: root2 }));
await waitFor(async () => (await ui(page)).kind === 'resume', { what: 'RESUME' });
check('interrupted install: RESUME INSTALLATION is offered (not CAMPAIGN)', true, (await ui(page)).status);
await shot(page, '22-resume-install');
await page.click('#primary');
await waitFor(async () => (await ui(page)).kind === 'campaign', { what: 'resumed' });
const gh = server.hits(/content-game\.js\.gz/);
check('RESUME continues the partial download with an HTTP Range request', gh.length === 1 && /^bytes=\d+-$/.test(gh[0].range || ''), JSON.stringify(gh));
await app.close();

// ---------- 7. no launcher release yet (today's GitHub state) and the language that follows the game ----------
step('7.');
server.latestTag = null;
const ud3 = await tmpdir('so-ud3');
({ app, page } = await launch({ server, userData: ud3, defaultDir: path.join(games, 'third') }));
await waitFor(async () => /no launcher release/i.test((await ui(page)).status), { what: 'no release' });
check('no launcher release published yet: INSTALL is disabled and the reason is shown', (await ui(page)).disabled);
o = await on();
check('ONLINE without an installed game: disabled, like CAMPAIGN (asks to install first)', o.disabled && /Download the game first/.test(o.s), JSON.stringify(o));
await page.click('#online', { force: true }); await sleep(300);
check('ONLINE without an installed game opens nothing', app.windows().length === 1 && !(await ui(page)).modal);
await shot(page, '23b-online-not-installed');
await page.evaluate(() => { localStorage.setItem('serpents-oath-save', JSON.stringify({ lang: 'he', t: 1 })); localStorage.removeItem('so-launcher-lang'); localStorage.removeItem('serpents-oath-lang'); });
await shot(page, '23-no-release-yet');
await app.close();
({ app, page } = await launch({ server, userData: ud3, defaultDir: path.join(games, 'third'), askLang: true }));
await sleep(1500);
check('first launch asks the language once, offering the one the game saved (Hebrew, RTL)', (await ui(page)).dir === 'rtl' && (await page.evaluate(() => !document.querySelector('#lmodal').hidden && document.activeElement?.dataset.l === 'he')));
await shot(page, '24-no-release-he');
await app.close();

check('pre-existing files in the user-data (save) folder untouched', fs.readFileSync(fakeOldSave, 'utf8') === 'pretend save');
await server.stop();
const fails = results.filter((r) => !r.ok);
console.log(`\n${results.length - fails.length}/${results.length} checks passed`);
fs.writeFileSync(path.join(SHOTS, 'e2e-results.json'), JSON.stringify(results, null, 1));
process.exit(fails.length);
