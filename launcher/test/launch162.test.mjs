// Launcher 1.7.6 (Roy 13.11: "after the launcher runs an UPDATE it just QUITs by itself; it should stay, so I can press
// PLAY on CAMPAIGN or BETA"): what can be checked in Node and headless Chromium on Linux.
//   - the hand-over waits for the setup / script to really start; one that cannot start is SU_SPAWN and the job's
//     launcher step fails (the launcher stays open), never "restarting";
//   - win-setup: the watch script beside the silent setup (written next to the package, literal paths, records 'failed'
//     when the setup left no result, starts the launcher only when none is running); the setup's log is kept by cleanup;
//   - lib/logfile.js: launcher.log lines, "QUIT <where>: <why>" (first reason wins, one line), rotation, never throws,
//     the display / GPU lines;
//   - main.js wiring (source checks): every exit path writes a QUIT line, GPU info at start, backgroundThrottling off on
//     the game window, version 1.7.6;
//   - the page: after a failed launcher update CAMPAIGN and BETA ONLINE stay enabled and the banner says the game still
//     plays (en / he / es).
// Not here (no Windows): the real NSIS setup, the SplashWin plugin on screen, PowerShell running the watch script.
//   node --test launcher/test/launch162.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { require, LIB, tmpdir } from './helpers.mjs';
import { loadPlaywright, chromiumPath, UI } from './ui-sweep.mjs';

const { SelfUpdater, setupWatchScript, SETUP_LOG, RESULT } = require(path.join(LIB, 'selfupdate.js'));
const { UpdateFlow } = require(path.join(LIB, 'updateflow.js'));
const { createLogFile, displayLines, gpuLines } = require(path.join(LIB, 'logfile.js'));
const APP = path.join(LIB, '..');

const winInstall = (appDir = "C:\\Users\\Ana O'Neil\\AppData\\Local\\Programs\\The Serpent's Oath Launcher") => ({ kind: 'win-setup', assetKind: 'setup', appDir, exe: appDir + "\\The Serpent's Oath.exe" });
const updater = async (extra = {}) => new SelfUpdater({ cfg: {}, fetch: null, stateDir: await tmpdir('so-l162'), platform: 'win32-x64', version: '1.7.5', pid: 999999, ...extra });

// ---------- the hand-over: started for real, or SU_SPAWN ----------
test('hand-over: a setup that cannot be started (no such file) rejects with SU_SPAWN instead of "restarting"', async () => {
  const u = await updater(); // the real child_process.spawn
  const h = { type: 'script', spawn: { file: path.join(await tmpdir('so-l162-none'), 'missing-setup.exe'), args: [], options: { detached: true, stdio: 'ignore' } } };
  await assert.rejects(u.handover(h), (e) => e.code === 'SU_SPAWN' && /could not start/.test(e.message));
  // a spawn that throws at once (blocked by the system) is the same
  const t = await updater({ spawn: () => { throw Object.assign(new Error('EACCES'), { code: 'EACCES' }); } });
  await assert.rejects(t.handover(h), (e) => e.code === 'SU_SPAWN');
});

test('hand-over: resolves only once the process has started, with its pid; the setup\'s watch gets -SetupPid <that pid>', async () => {
  const calls = [];
  const realSpawn = require('child_process').spawn;
  const u = await updater({ spawn: (f, a, o) => { calls.push({ f, a }); return realSpawn(process.execPath, ['-e', 'setTimeout(()=>{},300)'], { stdio: 'ignore' }); } });
  const h = await u.setupHandover(winInstall(), { name: 'SerpentsOath-Setup.exe' }, path.join(u.dir, 'SerpentsOath-Setup.exe'));
  const r = await u.handover(h);
  assert.ok(Number.isInteger(r.pid) && r.pid > 0);
  assert.equal(calls.length, 2, 'the setup, then its watch');
  assert.deepEqual(calls[0].a, ['/S', '/RELAUNCH', '/D=' + winInstall().appDir]);
  assert.match(calls[1].f, /powershell\.exe$/i);
  assert.deepEqual(calls[1].a.slice(-4), ['-File', h.watch.script, '-SetupPid', String(r.pid)]);
});

test('hand-over: a watch script that cannot start does not stop the update (the setup relaunches by itself)', async () => {
  let n = 0;
  const lines = [];
  const u = await updater({ log: (...a) => lines.push(a.join(' ')), spawn: () => { n++; if (n === 2) throw new Error('blocked'); return null; } });
  const h = await u.setupHandover(winInstall(), { name: 'S.exe' }, path.join(u.dir, 'S.exe'));
  await u.handover(h);
  assert.equal(n, 2);
  assert.ok(lines.some((l) => /watch script did not start/.test(l)), lines.join('\n'));
});

test('update flow: SU_SPAWN fails the launcher step (step "launcher", the game part kept); nothing says restarting', async () => {
  const su = new (class extends require('events') {
    async check() { return { ok: true, install: winInstall() }; }
    async prepare() { return { type: 'setup', install: winInstall(), spawn: { file: 'x', args: [], options: {} } }; }
    async handover() { const { SelfUpdateError } = require(path.join(LIB, 'selfupdate.js')); throw new SelfUpdateError('could not start the update', 'SU_SPAWN'); }
  })();
  const flow = new UpdateFlow({ mgr: null, herc: null, selfUpdater: su, launcherVersion: '1.7.5' });
  let wrote = 0;
  await assert.rejects(flow.run({ kind: 'launcher', launcherInfo: { latest: '1.7.6' }, beforeHandover: () => { wrote++; } }), (e) => e.code === 'SU_SPAWN' && e.step === 'launcher' && e.flow && e.flow.restarting === false);
  assert.equal(wrote, 1, 'the restart record was written before (main.js clears it on the failure)');
});

// ---------- the setup's watch script ----------
test('win-setup: the watch script is written beside the package (UTF-8 BOM, literal paths), the stale result removed', async () => {
  const u = await updater();
  await fsp.mkdir(u.dir, { recursive: true });
  await fsp.writeFile(path.join(u.dir, RESULT), 'ok\n');
  const h = await u.setupHandover(winInstall(), { name: 'SerpentsOath-Setup.exe' }, path.join(u.dir, 'SerpentsOath-Setup.exe'));
  assert.equal(fs.existsSync(path.join(u.dir, RESULT)), false, 'an old result never speaks for this update');
  const raw = await fsp.readFile(h.watch.script, 'utf8');
  assert.equal(raw.charCodeAt(0), 0xfeff);
  assert.match(raw, /^\ufeffparam\(\[int\]\$SetupPid = 0\)/);
  assert.ok(raw.includes("$Exe = 'C:\\Users\\Ana O''Neil\\AppData\\Local\\Programs\\The Serpent''s Oath Launcher\\The Serpent''s Oath.exe'"), 'apostrophes doubled');
  assert.ok(!/"[^"]*\$Exe[^"]*"/.test(raw.replace(/Log "[^"]*"/g, '')), 'no path inside an expandable string');
  assert.equal(h.spawn.args[0], '/S');
  assert.ok(h.watch.spawn.args.includes('-WindowStyle') && h.watch.spawn.options.detached && h.watch.spawn.options.windowsHide);
});

test('win-setup watch: waits for the setup, records "failed" when it left no result, starts the launcher only when none runs', () => {
  const ps = setupWatchScript({ exe: 'C:\\L\\The Serpent\'s Oath.exe', log: 'C:\\U\\self-update.log', result: 'C:\\U\\self-update-result.txt', setupLog: 'C:\\U\\setup-update.log', waitSeconds: 600 });
  const lines = ps.split('\r\n');
  assert.ok(lines.some((l) => /\$p\.WaitForExit\(600000\)/.test(l)), 'waits for the setup');
  const iFail = lines.findIndex((l) => /if \(-not \$r\).*'failed'/.test(l));
  const iLoop = lines.findIndex((l) => /for \(\$n = 0; \$n -lt 40;.*LauncherRunning.*exit 0/.test(l));
  const iStart = lines.findIndex((l) => /Start-Process -FilePath \$Exe/.test(l));
  assert.ok(iFail > 0 && iLoop > iFail && iStart > iLoop, 'no result -> failed; a running launcher ends it; only then start one');
  assert.ok(/Where-Object \{ \$_\.Path -and \(\$_\.Path -eq \$Exe\) \}/.test(ps), 'a launcher is "running" when a process runs its exe');
  // every brace opened is closed (a cheap syntax check; the script is never run here)
  for (const l of lines) assert.equal((l.match(/\{/g) || []).length, (l.match(/\}/g) || []).length, l);
});

test('cleanup keeps what tells the story of the last update: self-update.log, the result and setup-update.log', async () => {
  const u = await updater({ install: winInstall() });
  await fsp.mkdir(u.dir, { recursive: true });
  for (const n of ['self-update.log', RESULT, SETUP_LOG, 'SerpentsOath-Setup.exe', 'setup-watch.ps1']) await fsp.writeFile(path.join(u.dir, n), 'x');
  await u.cleanup(winInstall());
  assert.deepEqual((await fsp.readdir(u.dir)).sort(), [RESULT, 'self-update.log', SETUP_LOG].sort());
});

// ---------- launcher.log ----------
test('launcher.log: timestamped lines, QUIT <where>: <why> once (the first reason wins), no line breaks inside a line', async () => {
  const dir = path.join(await tmpdir('so-l162-log'), 'launcher');
  const L = createLogFile({ dir, now: () => new Date('2026-11-13T07:47:31.000Z') });
  assert.equal(L.file, path.join(dir, 'launcher.log'));
  L.write('START launcher 1.7.6', { a: 1 }, Object.assign(new Error('boom'), { code: 'E1' }));
  L.write('evil\nQUIT fake: injected');
  assert.equal(L.quit('self-update', 'handed over to the setup (pid 42)'), true);
  assert.equal(L.quit('will-quit', 'no reason recorded'), false);
  const t = fs.readFileSync(L.file, 'utf8').trim().split('\n');
  assert.deepEqual(t, [
    '2026-11-13T07:47:31.000Z START launcher 1.7.6 {"a":1} E1 boom',
    '2026-11-13T07:47:31.000Z evil QUIT fake: injected',
    '2026-11-13T07:47:31.000Z QUIT self-update: handed over to the setup (pid 42)',
  ]);
  assert.equal(t.filter((l) => /^\S+ QUIT /.test(l)).length, 1);
  assert.deepEqual(L.quitReason(), { where: 'self-update', why: 'handed over to the setup (pid 42)' });
});

test('launcher.log: a file over the limit becomes launcher.old.log at the start; a log that cannot be written never throws', async () => {
  const dir = await tmpdir('so-l162-rot');
  fs.writeFileSync(path.join(dir, 'launcher.log'), 'x'.repeat(2000));
  const L = createLogFile({ dir, maxBytes: 1000 });
  L.write('fresh');
  assert.equal(fs.statSync(path.join(dir, 'launcher.old.log')).size, 2000);
  assert.match(fs.readFileSync(path.join(dir, 'launcher.log'), 'utf8'), /fresh\n$/);
  const broken = { mkdirSync() { throw new Error('EROFS'); }, statSync() { throw new Error('EROFS'); }, renameSync() {}, rmSync() {}, appendFileSync() { throw new Error('EROFS'); } };
  const B = createLogFile({ dir: '/nowhere', fsImpl: broken });
  assert.equal(B.write('x'), false);
  assert.equal(B.quit('window-all-closed', 'x'), false);
});

test('launcher.log: displays with their refresh rate, the GPUs (active one marked) and the useful attributes', () => {
  const d = displayLines([
    { id: 1, size: { width: 2560, height: 1440 }, scaleFactor: 1.25, displayFrequency: 164.83, colorDepth: 24 },
    { id: 2, size: { width: 1920, height: 1080 }, scaleFactor: 1, displayFrequency: 60, internal: true },
    { id: 3, size: { width: 800, height: 600 }, scaleFactor: 1 },
  ], 1);
  assert.deepEqual(d, ['DISPLAY 1 (primary): 2560x1440 @1.25x 164.83Hz 24bit', 'DISPLAY 2: 1920x1080 @1x 60Hz internal', 'DISPLAY 3: 800x600 @1x ?Hz']);
  const g = gpuLines({
    gpuDevice: [{ vendorId: 0x8086, deviceId: 0xa780, active: false }, { vendorId: 0x10de, deviceId: 0x2c05, active: true, driverVendor: 'NVIDIA', driverVersion: '32.0.15.6614' }],
    auxAttributes: { glRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 Direct3D11 vs_5_0 ps_5_0, D3D11)', optimus: true, inProcessGpu: false },
    machineModelName: '',
  });
  assert.equal(g[0], 'GPU 0: Intel 0x8086 device 0xa780');
  assert.equal(g[1], 'GPU 1 (active): NVIDIA 0x10de device 0x2c05 driver NVIDIA 32.0.15.6614');
  assert.match(g[2], /^GPU attributes: glRenderer=ANGLE \(NVIDIA.*RTX 5070.*inProcessGpu=false optimus=true$/);
  assert.deepEqual(gpuLines(null), ['GPU info: none']);
});

// ---------- main.js wiring (the Electron main process cannot run here: its source is checked) ----------
test('main.js: every exit writes a QUIT line; GPU and displays logged at start; the game window is never throttled; 1.7.7', () => {
  const src = fs.readFileSync(path.join(APP, 'main.js'), 'utf8');
  const quits = [...src.matchAll(/\bapp\.(quit|exit)\(/g)].map((m) => src.slice(Math.max(0, m.index - 400), m.index));
  assert.ok(quits.length >= 3); // (1.7.7: the V-Sync restart is gone)
  for (const before of quits) assert.match(before, /flog\.quit\('[a-z-]+'/, 'a QUIT line right before every app.quit / app.exit');
  for (const w of ['single-instance', 'self-update', 'window-all-closed', 'will-quit']) // (1.7.7, vsync169: no 'vsync-restart' any more) assert.ok(src.includes(`flog.quit('${w}'`), w);
  assert.match(src, /backgroundThrottling: false/);
  assert.match(src, /app\.getGPUInfo\('basic'\)/);
  assert.match(src, /screen\.getAllDisplays\(\)/);
  assert.ok(!/appendSwitch\('(ignore-gpu-blocklist|enable-gpu-rasterization|disable-gpu-vsync-?x?|use-angle)/.test(src.replace("app.commandLine.appendSwitch('disable-gpu-vsync')", '')), 'no new GPU switches');
  assert.equal(JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8')).version, '1.8.0'); // (1.8.0: the launcher window is 16:9, Roy 09.12; 1.7.9: new logo and icons, sign-up without a username or invite field, Roy 20.11; 1.7.8: the home song, Roy 19.11)
  // 1.7.7 (vsync169): Chromium always without its V-Sync and frame rate limit, whatever gpu.json says; no restart for it
  assert.match(src, /\napp\.commandLine\.appendSwitch\('disable-gpu-vsync'\); app\.commandLine\.appendSwitch\('disable-frame-rate-limit'\);\n/);
  assert.ok(!/app\.relaunch\(\)/.test(src) && !/writeFile\(GPU_FILE/.test(src), 'gpu.json only read; nothing relaunches for V-Sync');
  // the self-update quits only after the hand-over has started (updateflow awaits it)
  assert.match(fs.readFileSync(path.join(LIB, 'updateflow.js'), 'utf8'), /await this\.selfUpdater\.handover\(h\)/);
});

// ---------- the page: a failed launcher update leaves the game playable ----------
const pw = await loadPlaywright();
const UISKIP = pw ? false : 'playwright is not installed';
const uiModel = (launcher) => ({
  phase: 'ready',
  install: { status: 'ready', dir: 'C:\\Games\\SerpentsOath', round: '37', version: 'v1.121126', tag: 'v37', serial: 5, problems: 0 },
  remote: { state: 'ok', round: '37', version: 'v1.121126', tag: 'v37', serial: 5, dlSize: 1, size: 1, error: null },
  job: null, game: { running: false, launching: false, error: null, mode: null },
  hercules: { status: 'ready', code: null, version: '1.2.0', problems: [], detail: null },
  launch: { state: 'IDLE', mode: null, error: null, progress: null, busy: false },
  herculesNotice: null,
  launcher: { version: '1.7.5', latest: '1.7.6', updateAvailable: true, tooOld: false, self: { ok: true, code: null, kind: 'win-setup' }, error: null, result: null, ...launcher },
  installPanel: null, settings: { autoUpdate: false, music: false }, notice: null, defaultDir: 'C:\\Games',
  account: { status: 'signed-in', username: 'MedusaSlayer', email: 'a@b.co', storage: 'os', remember: true, terms: { version: '1', minAge: 13 } },
});
const UISTUB = ({ model, lang }) => {
  try { localStorage.setItem('so-launcher-lang', lang); localStorage.setItem('serpents-oath-lang', lang); } catch { /* none */ }
  let cb = null;
  window.__push = (m) => cb && cb(m);
  window.soLauncher = {
    hello: async () => ({ version: '1.7.5', platform: 'win32-x64', locale: 'en', systemLangs: [], clips: [], mediaBase: '', test: false, model }),
    news: async () => ({ source: 'none', entries: [] }),
    action: async () => ({ ok: true }), win: () => {}, auth: async () => ({ ok: true }), setLang: () => {},
    onModel: (f) => { cb = f; }, onWin: () => {},
  };
};
const seen = (page) => page.evaluate(() => ({
  primary: document.querySelector('#primary-t').textContent, kind: document.querySelector('#primary').dataset.kind, disabled: document.querySelector('#primary').disabled,
  status: document.querySelector('#status-text').textContent, acts: [...document.querySelectorAll('#st-acts button')].map((b) => b.dataset.a),
  online: { disabled: document.querySelector('#online').disabled, beta: document.querySelector('#online').classList.contains('beta') },
  banner: { hidden: document.querySelector('#banner').hidden, text: document.querySelector('#banner span')?.textContent || '', buttons: [...document.querySelectorAll('#banner button')].map((b) => b.dataset.a || b.textContent) },
}));

test('the page: after a failed launcher update CAMPAIGN and BETA ONLINE stay enabled, the banner says why and that the game still plays (en, he, es)', { skip: UISKIP, timeout: 120000 }, async () => {
  const chromium = pw.chromium || pw.default.chromium;
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox', '--allow-file-access-from-files'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1, bypassCSP: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(UISTUB, { model: uiModel({}), lang: 'en' });
    await page.goto(pathToFileURL(UI).href);
    await page.waitForFunction(() => document.querySelector('#primary-t') && document.querySelector('#primary-t').textContent);
    await page.evaluate(() => { try { localStorage.removeItem('so-online-mode'); } catch {} });
    const show = async (m) => { await page.evaluate((x) => window.__push(x), m); return seen(page); };
    // as before: a newer launcher the job can install is UPDATE (unchanged)
    let s = await seen(page);
    assert.equal(s.primary, 'UPDATE'); assert.equal(s.online.disabled, true, 'BETA ONLINE waits for UPDATE, as before');
    // the update before this start did not finish (main.js selfUpdateOutcome): CAMPAIGN, BETA ONLINE, the banner
    const failed = uiModel({ error: 'SU_NOT_APPLIED', result: 'failed' });
    s = await show(failed);
    assert.equal(s.primary, 'CAMPAIGN'); assert.equal(s.kind, 'campaign'); assert.equal(s.disabled, false);
    assert.equal(s.online.beta, true); assert.equal(s.online.disabled, false, 'BETA ONLINE enabled');
    assert.equal(s.banner.hidden, false);
    assert.match(s.banner.text, /did not finish.*You can keep playing: CAMPAIGN and BETA ONLINE work with this launcher\./);
    assert.deepEqual(s.banner.buttons, ['launcher-update', 'launcher-site'], 'Try again and the website, as before');
    assert.match(s.status, /^Up to date/, 'the status line does not tell to press an UPDATE that is not there'); assert.deepEqual(s.acts, []);
    // the hand-over could not start in this run (SU_SPAWN): the launcher stayed open and says so; still playable
    s = await show(uiModel({ error: 'SU_SPAWN' }));
    assert.equal(s.primary, 'CAMPAIGN'); assert.match(s.banner.text, /could not be started.*keep playing/);
    // a game update is still UPDATE (the game itself must update first)
    s = await show({ ...failed, remote: { ...failed.remote, serial: 6, version: 'v1.131126' } });
    assert.equal(s.primary, 'UPDATE');
    // no game installed: the banner has no "keep playing"
    s = await show({ ...failed, install: { status: 'not-installed', dir: null, round: null, tag: null, serial: 0, problems: 0 } });
    assert.ok(!/keep playing/.test(s.banner.text));
    if (process.env.SHOTS) { await show(failed); await page.screenshot({ path: path.join(process.env.SHOTS, 'launch162_failed_banner.png') }); }
    await page.click('#lang'); await page.click('#lang-menu [data-l=he]');
    s = await show(failed);
    assert.equal(s.kind, 'campaign'); assert.match(s.banner.text, /אפשר להמשיך לשחק: CAMPAIGN ו-BETA ONLINE עובדים גם עם המשגר הזה\./);
    await page.click('#lang'); await page.click('#lang-menu [data-l=es]');
    s = await show(failed);
    assert.equal(s.kind, 'campaign'); assert.match(s.banner.text, /Puedes seguir jugando: CAMPAIGN y BETA ONLINE funcionan con este lanzador\./);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); }
});
