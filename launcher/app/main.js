'use strict';
// The Serpent's Oath - launcher (Electron main process).
// One app, two kinds of window:
//   - the launcher window (frameless, custom title bar): install / verify / update / news / showcase / CAMPAIGN / EXIT
//   - the game window: the installed game's index.html, exactly as the old standalone build ran it (same user-data
//     folder, same file:// origin, so every existing save in %APPDATA%\SerpentsOath carries over)
// All file, network and process work happens here, never in the pages (they get a narrow IPC API from the preloads).
const { app, BrowserWindow, ipcMain, shell, screen, dialog, net, session, Menu, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const DEV = !app.isPackaged; // test hooks below exist only in a development run, never in the shipped launcher
const env = (k) => (DEV ? process.env[k] || null : null);

// Saves (localStorage) and launcher state live in a fixed per-user folder: %APPDATA%\SerpentsOath on Windows,
// ~/Library/Application Support/SerpentsOath on macOS. The same folder the old ZIP build used.
app.setPath('userData', env('SO_LAUNCHER_USERDATA') || path.join(app.getPath('appData'), 'SerpentsOath'));

const { makeConfig } = require('./lib/config');
const { GameManager } = require('./lib/install');
const { loadNews, cachePath } = require('./lib/news');
const { cmpSemver } = require('./lib/manifest');
const { defaultInstallDir } = require('./lib/paths');
const { createAuth } = require('./lib/auth');
const { createVault } = require('./lib/vault');
const { Account } = require('./lib/account');
const { startLoopback } = require('./lib/loopback');

const pkg = require('./package.json');
const LAUNCHER_VERSION = pkg.version;
const trust = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'trust.json'), 'utf8')); } catch { return {}; } })();
const cfg = makeConfig({ testBase: env('SO_LAUNCHER_TEST_BASE'), testAuth: env('SO_LAUNCHER_TEST_AUTH') });
// the Terms / Privacy version the player accepts (ui/legal.js, made from the game's js/online/legal.js)
const LEGAL = (() => { try { const t = fs.readFileSync(path.join(__dirname, 'ui', 'legal.js'), 'utf8'); const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); return { version: j.version, minAge: j.minAge }; } catch { return { version: null, minAge: 13 }; } })();
const PLATFORM = env('SO_LAUNCHER_PLATFORM') || `${process.platform}-${process.arch}`;
const STATE_DIR = path.join(app.getPath('userData'), 'launcher');
const ICON = path.join(__dirname, process.platform === 'win32' ? 'icon.ico' : 'icon.png');
const log = (...a) => { if (DEV || process.argv.includes('--verbose')) console.log('[launcher]', ...a); };

if (!app.requestSingleInstanceLock()) { app.quit(); } else { start(); }

function start() {
  let launcherWin = null, gameWin = null, mgr = null;
  let jobAbort = null, applyRelease = null, closeWhenDone = false, quitting = false;
  let manifest = null;
  let gameMode = 'campaign';
  let gameSession = null; // the session handed to the BETA ONLINE window (null: the game shows its own sign-in) // which game the open game window is: 'campaign' or 'online' (BETA ONLINE); game-preload.js asks

  // ---------- the model the launcher page renders (main is the only writer) ----------
  const model = {
    phase: 'initializing',
    install: { status: 'unknown', dir: null, round: null, tag: null, problems: 0 },
    remote: { state: 'unknown', round: null, tag: null, dlSize: null, size: null, error: null, checkedAt: null },
    job: null, // { kind, phase, done, total, speed, file, retry }
    game: { running: false, launching: false, error: null, mode: null }, // mode: the open game window's ('campaign' | 'online')
    launcher: { version: LAUNCHER_VERSION, latest: null, updateAvailable: false, tooOld: false, keyMissing: !trust.manifestPublicKey },
    installPanel: null, // { dir, check, adopt }
    // Roy 28.10: "only the launcher installs, and then instead of CAMPAIGN, if the game isn't there, there's DOWNLOAD, and if
    // there's an update, there's UPDATE". A newer release waits for the player's UPDATE press unless they opted in here.
    settings: { autoUpdate: false },
    notice: null, // { kind: 'error' | 'info' | 'ok', code }
    defaultDir: null,
    account: null, // lib/account.js view(): who is signed in, what is missing (never a token)
  };
  // ---------- the account (Roy 30.10: the sign-in is the launcher's first page; BETA ONLINE then skips the game's own) ----------
  const LOOP_TEXT = {
    en: { okH: 'Signed in', okP: 'You can close this tab and go back to the launcher.', badH: 'Sign-in did not finish', badP: 'Go back to the launcher and try again.' },
    he: { okH: 'נכנסתם', okP: 'אפשר לסגור את הלשונית ולחזור למשגר.', badH: 'הכניסה לא הושלמה', badP: 'חזרו למשגר ונסו שוב.' },
    es: { okH: 'Sesión iniciada', okP: 'Puedes cerrar esta pestaña y volver al lanzador.', badH: 'No se completó el inicio de sesión', badP: 'Vuelve al lanzador e inténtalo de nuevo.' },
  };
  const account = new Account({
    auth: createAuth({ url: cfg.supabaseUrl, key: cfg.supabaseKey, fetch: (...a) => net.fetch(...a) }),
    vault: createVault({ file: path.join(STATE_DIR, 'account.dat'), safeStorage }),
    // Google / Facebook open in the player's own browser (never inside the launcher); a test run "clicks through" instead
    openUrl: (u) => (env('SO_LAUNCHER_FAKE_BROWSER') ? net.fetch(u).then((r) => r.text()) : shell.openExternal(u)),
    legal: LEGAL,
    // test runs only (with the fake Supabase): a short "send a new code" wait, and the return ports the test may use
    ...(env('SO_LAUNCHER_TEST_AUTH') && env('SO_LAUNCHER_TEST_RESEND_MS') ? { resendCooldownMs: +env('SO_LAUNCHER_TEST_RESEND_MS') } : {}),
    ...(env('SO_LAUNCHER_TEST_AUTH') && env('SO_LAUNCHER_TEST_LOOPBACK_PORTS') ? { loopback: (o) => startLoopback({ ...o, ports: env('SO_LAUNCHER_TEST_LOOPBACK_PORTS').split(',').map(Number) }) } : {}),
    loopTexts: () => ({ lang: model.lang || 'en', ...(LOOP_TEXT[model.lang] || LOOP_TEXT.en) }),
    log: (...a) => log('account', ...a),
  });
  model.account = account.view();
  account.on('change', (v) => { model.account = v; push(); });

  const push = () => { if (launcherWin && !launcherWin.isDestroyed()) launcherWin.webContents.send('model', model); };
  const set = (patch) => { Object.assign(model, patch); push(); };

  function initialBounds() {
    // about a quarter of the usable screen (work area = minus taskbar/dock), in a calm 3:2 shape, centred
    const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const wa = d.workArea;
    const aspect = 1.5, area = wa.width * wa.height * 0.25;
    let h = Math.round(Math.sqrt(area / aspect)), w = Math.round(h * aspect);
    const minW = Math.min(560, wa.width), minH = Math.min(380, wa.height);
    w = Math.min(Math.max(w, minW), wa.width); h = Math.min(Math.max(h, minH), wa.height);
    return { x: Math.round(wa.x + (wa.width - w) / 2), y: Math.round(wa.y + (wa.height - h) / 2), width: w, height: h, minWidth: minW, minHeight: minH };
  }

  function createLauncherWindow() {
    const b = initialBounds();
    launcherWin = new BrowserWindow({
      ...b, title: "The Serpent's Oath", show: false, frame: false, resizable: true, maximizable: true, minimizable: true,
      fullscreenable: false, backgroundColor: '#160e08', icon: ICON, autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true,
        webSecurity: true, spellcheck: false, devTools: DEV, autoplayPolicy: 'no-user-gesture-required',
      },
    });
    launcherWin.setMenuBarVisibility(false);
    launcherWin.once('ready-to-show', () => { if (!env('SO_LAUNCHER_HIDDEN')) launcherWin.show(); });
    lockDown(launcherWin.webContents, pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href);
    const sendWin = () => launcherWin && !launcherWin.isDestroyed() && launcherWin.webContents.send('win', { maximized: launcherWin.isMaximized() });
    launcherWin.on('maximize', sendWin); launcherWin.on('unmaximize', sendWin);
    launcherWin.on('close', (e) => {
      // EXIT / close: a download is cancelled cleanly (it resumes next time); files being swapped in are finished first
      if (model.job && ['installing', 'verifying-update', 'rolling-back'].includes(model.job.phase)) {
        e.preventDefault(); closeWhenDone = true; set({ notice: { kind: 'info', code: 'FINISHING' } }); return;
      }
      if (jobAbort) jobAbort.abort();
    });
    launcherWin.on('closed', () => { launcherWin = null; });
    launcherWin.loadFile(path.join(__dirname, 'ui', 'index.html'));
  }

  // Never navigate away from our own page; never open other windows; links only through the fixed list below.
  function lockDown(wc, home) {
    wc.on('will-navigate', (e, url) => { if (url.split('#')[0] !== home) e.preventDefault(); });
    wc.on('will-redirect', (e, url) => { if (url.split('#')[0] !== home) e.preventDefault(); });
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.setVisualZoomLevelLimits(1, 1);
  }

  const fromLauncher = (e) => launcherWin && e.sender === launcherWin.webContents;

  // ---------- the game ----------
  // mode: 'campaign' (CAMPAIGN) or 'online' (BETA ONLINE): the same installed game, told which one it is (soShell.mode).
  // A game window already open is brought forward as it is, whichever mode it was started in.
  async function launchGame(mode = 'campaign') {
    if (gameWin && !gameWin.isDestroyed()) { if (gameWin.isMinimized()) gameWin.restore(); gameWin.show(); gameWin.focus(); return; }
    if (model.install.status !== 'ready' || model.game.launching) return;
    if (model.job && ['installing', 'verifying-update'].includes(model.job.phase)) return;
    const st = await mgr.readState();
    const marker = st.installDir ? await mgr.readMarker(st.installDir) : null;
    let entry = null;
    try { entry = marker && marker.complete ? mgr.entryPath(st.installDir, marker) : null; } catch { entry = null; }
    if (!entry || !fs.existsSync(entry)) {
      set({ game: { running: false, launching: false, error: 'ENTRY_MISSING' } });
      await detect();
      return;
    }
    gameMode = mode === 'online' ? 'online' : 'campaign';
    // BETA ONLINE: the signed-in session goes to the game window (game-preload.js soShell.session), fresh. If it cannot be
    // renewed the player is signed out here and the sign-in page comes back (nothing starts).
    gameSession = null;
    if (gameMode === 'online' && account.status !== 'skipped') {
      set({ game: { ...model.game, launching: true, error: null, mode: gameMode } });
      gameSession = await account.sessionForGame();
      if (!gameSession && account.status === 'signed-out') { set({ game: { running: false, launching: false, error: null } }); return; }
    }
    set({ game: { running: false, launching: true, error: null, mode: gameMode }, notice: null });
    const GAME_URL = pathToFileURL(entry).href;
    const sameDoc = (url) => url.split('#')[0].split('?')[0] === GAME_URL;
    const wa = screen.getPrimaryDisplay().workAreaSize;
    const minW = Math.min(1280, wa.width), minH = Math.min(720, wa.height);
    gameWin = new BrowserWindow({
      title: "The Serpent's Oath", width: minW, height: minH, minWidth: Math.min(960, wa.width), minHeight: Math.min(540, wa.height),
      center: true, show: false, backgroundColor: '#141a33', autoHideMenuBar: true, icon: ICON,
      webPreferences: {
        preload: path.join(__dirname, 'game-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true,
        webSecurity: true, spellcheck: false, devTools: DEV || process.argv.includes('--devtools'), autoplayPolicy: 'no-user-gesture-required',
      },
    });
    const gw = gameWin;
    gw.setMenuBarVisibility(false);
    let shown = false;
    gw.once('ready-to-show', () => { shown = true; gw.maximize(); gw.show(); gw.focus(); });
    gw.webContents.on('before-input-event', (e, input) => {
      if (input.type !== 'keyDown') return;
      if (input.key === 'F11' || (input.key === 'Enter' && input.alt && !input.control && !input.shift)) { e.preventDefault(); gw.setFullScreen(!gw.isFullScreen()); }
    });
    const tellFs = () => !gw.isDestroyed() && gw.webContents.send('game:fullscreen', gw.isFullScreen());
    gw.on('enter-full-screen', tellFs); gw.on('leave-full-screen', tellFs);
    gw.webContents.setVisualZoomLevelLimits(1, 1);
    const isExternal = (url) => /^https:\/\//i.test(url);
    gw.webContents.on('will-navigate', (e, url) => { if (sameDoc(url)) return; e.preventDefault(); if (isExternal(url)) shell.openExternal(url); });
    gw.webContents.on('will-redirect', (e, url) => { if (!sameDoc(url)) e.preventDefault(); });
    gw.webContents.setWindowOpenHandler(({ url }) => { if (isExternal(url)) shell.openExternal(url); return { action: 'deny' }; });
    let crashes = 0;
    gw.webContents.on('render-process-gone', (_e, d) => {
      if (d.reason === 'clean-exit' || gw.isDestroyed()) return;
      if (++crashes <= 2) gw.reload(); // a GPU-driver hiccup: reload, as the old shell did
      else { set({ game: { ...model.game, error: 'CRASHED' } }); gw.destroy(); }
    });
    gw.webContents.on('did-fail-load', (_e, code, desc, url, isMain) => {
      if (!isMain) return;
      log('game failed to load', code, desc);
      set({ game: { running: false, launching: false, error: 'LAUNCH_FAILED' } });
      if (!gw.isDestroyed()) gw.destroy();
    });
    gw.webContents.on('did-finish-load', () => {
      set({ game: { running: true, launching: false, error: null, mode: gameMode } });
      if (launcherWin && !launcherWin.isDestroyed() && !env('SO_LAUNCHER_KEEP_LAUNCHER')) launcherWin.minimize();
      setTimeout(() => { if (!shown && !gw.isDestroyed()) { shown = true; gw.maximize(); gw.show(); } }, 3000);
    });
    gw.on('closed', () => {
      gameWin = null;
      set({ game: { running: false, launching: false, error: model.game.error === 'CRASHED' ? 'CRASHED' : null } });
      if (launcherWin && !launcherWin.isDestroyed()) { if (launcherWin.isMinimized()) launcherWin.restore(); launcherWin.show(); }
      if (applyRelease) { const r = applyRelease; applyRelease = null; r(); }
    });
    try { await gw.loadURL(GAME_URL); } catch (e) { log('loadURL', e.message); /* did-fail-load reports it */ }
  }

  // ---------- startup: verify what is installed, then check the release, then update ----------
  async function detect() {
    set({ phase: 'verifying', job: { kind: 'verify', phase: 'verifying', done: 0, total: 0 } });
    let r;
    try {
      r = await mgr.detect({ onProgress: (done, total) => { model.job = { kind: 'verify', phase: 'verifying', done, total }; push(); } });
    } catch (e) {
      log('detect', e);
      r = { status: 'missing', installDir: null, marker: null, problems: [] };
    }
    const m = r.marker || {};
    set({ job: null, install: { status: r.status, dir: r.installDir, round: m.round || null, tag: m.tag || null, serial: m.serial || 0, problems: r.problems.length } });
    return r;
  }

  async function checkRemote() {
    set({ phase: 'checking', remote: { ...model.remote, state: 'checking', error: null } });
    try {
      manifest = await mgr.fetchManifest();
      const latest = manifest.launcher.latest;
      set({
        remote: { state: 'ok', round: manifest.game.round, tag: manifest.game.tag, serial: manifest.serial, dlSize: manifest.files.reduce((s, f) => s + f.dlSize, 0), size: manifest.totalSize, error: null, checkedAt: new Date().toISOString() },
        launcher: { ...model.launcher, latest, updateAvailable: cmpSemver(LAUNCHER_VERSION, latest) < 0, tooOld: false },
      });
      return manifest;
    } catch (e) {
      manifest = null;
      log('manifest', e.code, e.message);
      const st = await mgr.readState().catch(() => ({}));
      const state = e.code === 'OFFLINE' || e.code === 'SERVER' ? 'offline' : e.code === 'NO_RELEASE' ? 'no-release' : 'error';
      set({
        remote: { ...model.remote, state, error: e.code || 'ERROR', lastOk: st.lastCheck || null },
        launcher: { ...model.launcher, tooOld: e.code === 'LAUNCHER_TOO_OLD' || e.code === 'UNSUPPORTED' },
      });
      return null;
    }
  }

  async function startup() {
    const st = await mgr.readState().catch(() => ({}));
    set({ settings: { autoUpdate: st.autoUpdate === true } }); // off unless the player ticked it (state.json, next to installDir)
    await detect();
    await checkRemote();
    await afterCheck();
  }

  // Is a newer release than the installed one published? (the page shows UPDATE then; launcher.js derives the same)
  const updateAvailable = () => !!(manifest && model.install.status === 'ready' && model.remote.state === 'ok' && manifest.serial > (model.install.serial || 0));

  // decide what happens after a check. Nothing is downloaded here unless the player turned on "update automatically"
  // (Roy 28.10): a missing game waits for DOWNLOAD, a newer release for UPDATE, a damaged one for REPAIR.
  async function afterCheck() {
    const inst = model.install;
    if (inst.status === 'ready' && manifest) {
      if (updateAvailable() && model.settings.autoUpdate) return runJob('update');
      set({ phase: 'ready' });
      return;
    }
    set({ phase: manifest ? 'ready' : model.remote.state === 'offline' ? 'offline' : 'ready' });
  }

  async function runJob(kind, rootOverride) {
    if (model.job && model.job.kind !== 'verify') return;
    if (!manifest) await checkRemote();
    if (!manifest) { set({ notice: { kind: 'error', code: model.remote.error || 'OFFLINE' } }); return; }
    const st = await mgr.readState();
    const root = rootOverride || st.installDir;
    if (!root) return;
    jobAbort = new AbortController();
    set({ phase: kind === 'update' ? 'updating' : kind === 'repair' ? 'repairing' : 'installing', job: { kind, phase: 'planning', done: 0, total: 0 }, notice: null, installPanel: null, game: { ...model.game, error: null } });
    const onPhase = (p) => { model.job = { ...model.job, phase: p.phase, done: 0, total: p.total || 0, file: null, speed: null }; push(); };
    const onProgress = (p) => { model.job = { ...model.job, ...p }; push(); };
    const onRetry = (r) => { model.job = { ...model.job, retry: r.attempt }; push(); };
    mgr.on('phase', onPhase); mgr.on('progress', onProgress); mgr.on('retry', onRetry);
    try {
      await mgr.run({
        root, manifest, mode: kind, signal: jobAbort.signal,
        mayApply: () => !(gameWin && !gameWin.isDestroyed()),
        waitApply: () => new Promise((r) => { applyRelease = r; }),
      });
      set({ job: null, notice: { kind: 'ok', code: kind === 'install' ? 'INSTALLED' : kind === 'repair' ? 'REPAIRED' : 'UPDATED' } });
    } catch (e) {
      log('job failed', kind, e.code, e.message);
      set({ job: null, notice: e.code === 'ABORTED' ? null : { kind: 'error', code: e.code || 'ERROR', job: kind } });
    } finally {
      mgr.off('phase', onPhase); mgr.off('progress', onProgress); mgr.off('retry', onRetry);
      jobAbort = null; applyRelease = null;
    }
    await detect();
    set({ phase: model.install.status === 'ready' ? 'ready' : 'ready' });
    if (closeWhenDone && launcherWin && !launcherWin.isDestroyed()) launcherWin.close();
  }

  // ---------- the INSTALL flow (all inside the launcher page) ----------
  async function openInstall(dir) {
    if (!manifest) await checkRemote();
    const target = dir || model.defaultDir;
    const check = await mgr.checkLocation(target, manifest);
    set({ installPanel: { dir: target, check: { ok: check.ok, root: check.root || null, reason: check.reason || null, adopt: !!check.adopt, free: check.free ?? null, need: check.need ?? null } }, notice: null });
  }

  async function chooseFolder(purpose) {
    const testPick = env('SO_LAUNCHER_PICK');
    if (testPick) return testPick;
    const r = await dialog.showOpenDialog(launcherWin, {
      title: purpose === 'locate' ? (model.lang === 'he' ? 'איפה המשחק מותקן?' : 'Where is the game installed?') : (model.lang === 'he' ? 'בחירת תיקיית התקנה' : 'Choose where to install'),
      defaultPath: model.installPanel?.dir || model.defaultDir || app.getPath('home'),
      properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'],
    });
    return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
  }

  async function confirmInstall() {
    const p = model.installPanel;
    if (!p || !manifest) return;
    const check = await mgr.checkLocation(p.dir, manifest); // re-check right before writing anything
    if (!check.ok) { set({ installPanel: { ...p, check: { ...p.check, ok: false, reason: check.reason } } }); return; }
    if (check.adopt) return adopt(check.root);
    await mgr.writeState({ installDir: check.root });
    await runJob('install', check.root);
  }

  async function adopt(root) {
    await mgr.writeState({ installDir: root });
    set({ installPanel: null, notice: { kind: 'ok', code: 'ADOPTED' } });
    await detect();
    await afterCheck();
  }

  async function locate() {
    const dir = await chooseFolder('locate');
    if (!dir) return;
    const check = await mgr.checkLocation(dir, manifest);
    if (check.ok && check.adopt) return adopt(check.root);
    set({ notice: { kind: 'error', code: 'NOT_FOUND_THERE' } });
  }

  // ---------- IPC from the launcher page (sender-checked; fixed actions only) ----------
  ipcMain.handle('launcher:hello', (e) => {
    if (!fromLauncher(e)) return null;
    return {
      version: LAUNCHER_VERSION, platform: PLATFORM, locale: app.getLocale(), systemLangs: app.getPreferredSystemLanguages?.() || [],
      clips: cfg.clips, mediaBase: cfg.mediaBase, test: cfg.test, model,
    };
  });
  ipcMain.handle('launcher:news', async (e) => (fromLauncher(e) ? loadNews({ cfg, fetch: net.fetch.bind(net) }, cachePath(STATE_DIR)) : null));
  ipcMain.on('launcher:lang', (e, l) => { if (fromLauncher(e) && (l === 'he' || l === 'en' || l === 'es')) model.lang = l; });
  // the account's actions: a fixed list, each with a small form of known fields (strings / booleans, length-capped)
  const FORM = { identifier: 254, password: 200, password2: 200, username: 32, email: 254, birthDate: 10, gender: 8, code: 12, provider: 10, acceptTerms: 0, remember: 0 };
  const clean = (f) => {
    const o = {};
    if (!f || typeof f !== 'object') return o;
    for (const [k, max] of Object.entries(FORM)) {
      const v = f[k];
      if (max === 0) { if (v === true || v === false) o[k] = v; }
      else if (typeof v === 'string') o[k] = v.slice(0, max);
    }
    return o;
  };
  ipcMain.handle('launcher:auth', async (e, name, form) => {
    if (!fromLauncher(e)) return null;
    const f = clean(form);
    switch (name) {
      case 'signin': return account.signIn(f);
      case 'register': return account.register(f);
      case 'oauth': return account.oauth(f.provider, { remember: f.remember === true });
      case 'cancel': return account.cancel();
      case 'finish': return account.finish(f);
      case 'forgot': return account.forgot(f);
      case 'reset': return account.resetPassword(f);
      case 'end-reset': return account.endRecovery();
      case 'confirm-back': account.backFromConfirm(); return { ok: true };
      case 'resend': return account.resendConfirm();
      case 'verify': return account.verifyConfirm(f);
      case 'retry': await account.retry(); return { ok: true };
      case 'to-signin': account.backFromConfirm(); return { ok: true };
      case 'signout':
        if (gameWin && !gameWin.isDestroyed() && gameMode === 'online') gameWin.close(); // the online game cannot outlive its account
        return account.signOut();
      default: return null;
    }
  });
  ipcMain.on('launcher:win', (e, what) => {
    if (!fromLauncher(e) || !launcherWin) return;
    if (what === 'minimize') launcherWin.minimize();
    else if (what === 'maximize') { if (launcherWin.isMaximized()) launcherWin.unmaximize(); else launcherWin.maximize(); }
    else if (what === 'close') launcherWin.close();
  });
  const LINKS = { learnMore: cfg.learnMore, launcherDownload: cfg.launcherDownload, news: cfg.newsPage };
  ipcMain.handle('launcher:action', async (e, name, arg) => {
    if (!fromLauncher(e)) return null;
    switch (name) {
      case 'primary': {
        const s = model.install.status;
        if (s === 'ready') return updateAvailable() ? runJob('update') : launchGame(); // UPDATE, else CAMPAIGN
        if (s === 'damaged') return runJob('repair');
        if (s === 'partial') return runJob('install');
        return openInstall(); // not-installed / missing
      }
      case 'campaign': return launchGame(); // also "play the installed version" while UPDATE is offered
      case 'auto-update': { // the "update automatically" box (off by default)
        const on = arg === 'true'; // (preload.js passes every argument as a string)
        await mgr.writeState({ autoUpdate: on });
        set({ settings: { ...model.settings, autoUpdate: on } });
        if (on && updateAvailable() && !model.job) return runJob('update');
        return on;
      }
      case 'online': return model.install.status === 'ready' ? launchGame('online') : null; // BETA ONLINE (v31b)
      case 'install-open': return openInstall();
      case 'install-change': { const d = await chooseFolder('install'); if (d) await openInstall(d); return d; }
      case 'install-confirm': return confirmInstall();
      case 'install-cancel': set({ installPanel: null }); return null;
      case 'locate': return locate();
      case 'repair': return runJob('repair');
      case 'cancel': if (jobAbort && model.job && model.job.phase === 'downloading') jobAbort.abort(); return null;
      case 'retry': { set({ notice: null }); await checkRemote(); if (['partial', 'damaged'].includes(model.install.status) && arg === 'job') return runJob(model.install.status === 'partial' ? 'install' : 'repair'); return afterCheck(); }
      case 'discard-partial': {
        const st = await mgr.readState();
        if (st.installDir && model.install.status === 'partial') await mgr.cleanupPartial(st.installDir);
        await detect(); return afterCheck();
      }
      case 'dismiss': set({ notice: null }); return null;
      case 'open': if (LINKS[arg]) await shell.openExternal(LINKS[arg]); return !!LINKS[arg];
      default: return null;
    }
  });

  // ---------- the game window's tiny shell API (fullscreen, as js/display.js expects) ----------
  const fromGame = (e) => gameWin && e.sender === gameWin.webContents;
  ipcMain.handle('game:setFullScreen', (e, on) => { if (!fromGame(e)) return false; gameWin.setFullScreen(!!on); return gameWin.isFullScreen(); });
  ipcMain.handle('game:isFullScreen', (e) => (fromGame(e) ? gameWin.isFullScreen() : false));
  // v31b: the game's language is the launcher's (game-preload.js asks once, as the page starts; js/i18n.js resolveLang)
  ipcMain.on('game:lang', (e) => { e.returnValue = fromGame(e) && (model.lang === 'he' || model.lang === 'en' || model.lang === 'es') ? model.lang : null; });
  // the account's session for BETA ONLINE (Roy 30.10: "the moment you press BETA ONLINE and enter, it goes straight to the
  // characters area"): only to the game window, only in online mode; the game sends renewed tokens back (Supabase retires
  // the old refresh token each time) and null when it signs out (js/online/client.js)
  ipcMain.on('game:session', (e) => { e.returnValue = fromGame(e) && gameMode === 'online' ? (account.gameSession() || gameSession) : null; });
  ipcMain.on('game:session-update', (e, s) => { if (fromGame(e) && gameMode === 'online') account.fromGame(s); });
  // v31b: which game this window is ('online' from BETA ONLINE, else 'campaign'; game-preload.js soShell.mode, js/mode.js)
  ipcMain.on('game:mode', (e) => { e.returnValue = fromGame(e) ? gameMode : null; });
  // the launcher's version, for the game's bug reports (game-preload.js soShell.version)
  ipcMain.on('game:version', (e) => { e.returnValue = fromGame(e) ? app.getVersion() : null; });
  ipcMain.on('game:initialDisplay', (e, full) => { if (fromGame(e) && full) gameWin.setFullScreen(true); });

  app.on('second-instance', () => {
    const w = launcherWin || gameWin;
    if (!w) { createLauncherWindow(); return; }
    if (w.isMinimized()) w.restore();
    w.show(); w.focus();
  });
  app.on('activate', () => { if (!launcherWin && !gameWin) createLauncherWindow(); }); // macOS: click on the Dock icon
  app.on('web-contents-created', (_e, contents) => { contents.on('will-attach-webview', (e) => e.preventDefault()); });

  app.whenReady().then(async () => {
    // no menu bar on Windows; on macOS the standard app/edit/window menus (Cmd+Q, Cmd+H, copy/paste) stay available
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
    const allowed = new Set(['fullscreen', 'pointerLock', 'clipboard-sanitized-write']);
    session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(allowed.has(perm)));
    session.defaultSession.setPermissionCheckHandler((_wc, perm) => allowed.has(perm));
    model.defaultDir = env('SO_LAUNCHER_DEFAULT_DIR') || defaultInstallDir({ platform: process.platform, env: process.env, home: app.getPath('home') });
    mgr = new GameManager({
      cfg, fetch: net.fetch.bind(net), stateDir: STATE_DIR, publicKey: trust.manifestPublicKey || null,
      platform: PLATFORM, launcherVersion: LAUNCHER_VERSION, defaultDir: model.defaultDir,
      protectedDirs: [app.getPath('userData')],
    });
    createLauncherWindow();
    // the account first (the sign-in page is up at once); the updater runs beside it
    account.start({ skip: !!env('SO_LAUNCHER_NO_ACCOUNT') }).catch((e) => log('account start', e));
    launcherWin.webContents.once('did-finish-load', () => { push(); startup().catch((e) => { log('startup', e); set({ phase: 'error', notice: { kind: 'error', code: 'ERROR' } }); }); });
  });

  app.on('window-all-closed', () => { quitting = true; app.quit(); });
}
