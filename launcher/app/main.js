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
const crypto = require('crypto');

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
const { Account, cleanForm } = require('./lib/account');
const { startLoopback } = require('./lib/loopback');
const { Hercules } = require('./lib/hercules');
const { HerculesScan, parseSignatures, EMPTY: emptyScanLists, warnText } = require('./lib/scan');
const { LaunchCoordinator } = require('./lib/launch');
const { createSplash } = require('./lib/splash');
const { SelfUpdater } = require('./lib/selfupdate');
const { UpdateFlow } = require('./lib/updateflow');
const { createAccessKeys } = require('./lib/stickykeys');
const Shape = require('./lib/winshape');
const { createLogFile, displayLines, gpuLines } = require('./lib/logfile');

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
// (1.7.6, Roy 13.11: "after the launcher runs an UPDATE it just QUITs by itself") launcher.log in the state folder: the
// start, the displays and the GPU, the self-update steps, and one "QUIT <where>: <why>" line for every way the launcher
// exits (lib/logfile.js). Only facts about the launcher and the machine; never account data.
const flog = createLogFile({ dir: STATE_DIR });
const flogBoth = (...a) => { log(...a); flog.write(...a); };
flog.write(`START launcher ${LAUNCHER_VERSION} pid ${process.pid} ${PLATFORM} electron ${process.versions.electron} chrome ${process.versions.chrome}${app.isPackaged ? '' : ' (development run)'} exe ${process.execPath}`);

// GPU (02.11, a friend's RTX 5070 Ti at ~70 FPS): on a laptop with two GPUs (Optimus / hybrid), run the GPU process on the
// discrete one, as a game should; the page's WebGL powerPreference 'high-performance' alone is not enough on Windows, where
// Chromium otherwise takes the system's default adapter (often the integrated one). No effect with one GPU; must be set
// before the app is ready. --integrated-gpu on the command line keeps the default (battery). Vsync stays on (no
// disable-gpu-vsync / disable-frame-rate-limit): the game never draws faster than the screen refreshes.
if ((process.platform === 'win32' || process.platform === 'darwin') && !process.argv.includes('--integrated-gpu')) app.commandLine.appendSwitch('force_high_performance_gpu');
// V-Sync (02.11, Roy: "see FPS above the refresh rate for comparison"): the game's Settings > Display "Unlimited (no
// V-Sync)" (js/vsync.js, opt-in, default off) is kept here in launcher/gpu.json. Chromium reads these switches only as the
// app starts, so a change takes effect at the next start: when the game window closes with a change pending, the launcher
// restarts itself (see gw 'closed'), and the next Play runs with it. Off: no vsync and no frame rate limit, for the game
// and the launcher window alike (frames can tear; the GPU runs flat out).
const GPU_FILE = path.join(STATE_DIR, 'gpu.json');
const gpuPrefs = (() => { try { return { vsync: JSON.parse(fs.readFileSync(GPU_FILE, 'utf8')).vsync !== false }; } catch { return { vsync: true }; } })();
const VSYNC_ON = gpuPrefs.vsync; // this run's (the switches below), whatever is chosen later
if (!VSYNC_ON) { app.commandLine.appendSwitch('disable-gpu-vsync'); app.commandLine.appendSwitch('disable-frame-rate-limit'); }
flog.write(`GPU switches: ${app.commandLine.hasSwitch('force_high_performance_gpu') ? 'force_high_performance_gpu' : 'default adapter'}, vsync ${VSYNC_ON ? 'on' : 'off (disable-gpu-vsync, disable-frame-rate-limit)'}`);

if (!app.requestSingleInstanceLock()) { flog.quit('single-instance', 'another launcher is already running (it is brought forward)'); app.quit(); } else { start(); }

function start() {
  let launcherWin = null, gameWin = null, mgr = null;
  let jobAbort = null, applyRelease = null, closeWhenDone = false, quitting = false;
  let manifest = null;
  let launcherInfo = null; // the signed manifest's launcher block (also when this launcher is too old for the release)
  let selfUpdater = null;
  let flow = null; // one update flow (lib/updateflow.js, Roy 07.11): the game, HERCULES and the launcher itself in one job
  let accessKeys = null; // Windows: the Sticky / Filter / Toggle Keys hotkeys off while the game window is open (lib/stickykeys.js)
  let gameMode = 'campaign';
  let gameSession = null; // the session handed to the BETA ONLINE window (null: the game shows its own sign-in) // which game the open game window is: 'campaign' or 'online' (BETA ONLINE); game-preload.js asks

  // ---------- the model the launcher page renders (main is the only writer) ----------
  const model = {
    phase: 'initializing',
    install: { status: 'unknown', dir: null, round: null, version: null, tag: null, problems: 0 },
    remote: { state: 'unknown', round: null, version: null, tag: null, dlSize: null, size: null, error: null, checkedAt: null },
    job: null, // { kind, step, steps, phase, done, total, speed, file, retry, version (the launcher the job brings) }
    game: { running: false, launching: false, error: null, mode: null }, // mode: the open game window's ('campaign' | 'online')
    // HERCULES Anti-Cheat (lib/hercules.js): the installed package as last inspected, the launch state machine (lib/launch.js),
    // and the mandatory "installation complete" notice after an install / update / repair (stays until HERCULES is verified)
    hercules: { status: 'unknown', code: null, version: null, problems: [], detail: null },
    launch: { state: 'IDLE', mode: null, error: null, progress: null, busy: false },
    // (Roy 07.11: the notice no longer follows a successful job; it is shown only when HERCULES FAILS its check in the flow)
    herculesNotice: null, // { stage: 'notice' | 'verifying' | 'verified' | 'failed', code, progress, repair }
    // the launcher's own update (lib/selfupdate.js, launcher 1.4.0+; Roy 07.11: part of every update job, lib/updateflow.js,
    // never a separate question): self = can it update itself from this release ({ ok, code }), error = why the last try
    // failed (the page then offers the website's download), result = what the update before this start did ('updated' | 'failed')
    launcher: { version: LAUNCHER_VERSION, latest: null, updateAvailable: false, tooOld: false, keyMissing: !trust.manifestPublicKey, self: null, error: null, result: null },
    installPanel: null, // { dir, check, adopt }
    // Roy 28.10: "only the launcher installs, and then instead of CAMPAIGN, if the game isn't there, there's DOWNLOAD, and if
    // there's an update, there's UPDATE". A newer release waits for the player's UPDATE press unless they opted in here.
    // (Roy 07.11) music: the trailer track behind the cinematic and the main page (ui/launcher.js); on unless muted here
    settings: { autoUpdate: false, music: true },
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
  const auth = createAuth({ url: cfg.supabaseUrl, key: cfg.supabaseKey, fetch: (...a) => net.fetch(...a) });
  const account = new Account({
    auth,
    vault: createVault({ file: path.join(STATE_DIR, 'account.dat'), safeStorage }),
    // Google opens in the player's own browser (never inside the launcher); a test run "clicks through" instead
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

  // the launcher keeps its 3:2 shape (lib/winshape.js): first size, smallest size, resize, "maximize" and restore
  const workArea = (w) => (w ? screen.getDisplayMatching(w.getBounds()) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint())).workArea;
  let zoom = null; // { prev: the bounds before "maximize" } while the launcher is zoomed to the largest 3:2 size
  const isZoomed = () => !!zoom;
  function setZoom(on) {
    const w = launcherWin; if (!w || w.isDestroyed()) return;
    const wa = workArea(w);
    if (on && !zoom) { zoom = { prev: w.getBounds() }; w.setBounds(Shape.zoomBounds(wa)); }
    else if (!on && zoom) { const prev = zoom.prev; zoom = null; w.setBounds(Shape.restoreBounds(prev, wa)); }
    sendWin();
  }
  const sendWin = () => launcherWin && !launcherWin.isDestroyed() && launcherWin.webContents.send('win', { maximized: isZoomed() });

  function createLauncherWindow() {
    const b = Shape.initialBounds(workArea(null));
    launcherWin = new BrowserWindow({
      // maximizable: false, so the system never fills the screen (rarely 3:2): our own zoom does (setZoom)
      ...b, title: "The Serpent's Oath", show: false, frame: false, resizable: true, maximizable: false, minimizable: true,
      fullscreenable: false, backgroundColor: '#160e08', icon: ICON, autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true,
        webSecurity: true, spellcheck: false, devTools: DEV, autoplayPolicy: 'no-user-gesture-required',
      },
    });
    launcherWin.setMenuBarVisibility(false);
    launcherWin.setAspectRatio(Shape.ASPECT);
    launcherWin.once('ready-to-show', () => { if (!env('SO_LAUNCHER_HIDDEN')) launcherWin.show(); });
    lockDown(launcherWin.webContents, pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href);
    // a system maximize all the same (Win+Up, a window manager): our zoom instead
    launcherWin.on('maximize', () => { const w = launcherWin; setImmediate(() => { if (w.isDestroyed()) return; w.unmaximize(); setZoom(true); }); });
    // the end of a resize: still 3:2 (a snap to half the screen is put back); resized by hand, it is no longer zoomed
    launcherWin.on('resized', () => {
      const w = launcherWin; if (!w || w.isDestroyed() || w.isMaximized() || w.isMinimized() || w.isFullScreen()) return;
      const wa = workArea(w), bnow = w.getBounds();
      if (zoom && !Shape.sameBounds(bnow, Shape.zoomBounds(wa))) { zoom = null; sendWin(); }
      const fix = Shape.conform(bnow, wa); if (fix) w.setBounds(fix);
    });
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

  // ---------- the game: CAMPAIGN and ONLINE both go through one LaunchCoordinator (lib/launch.js) ----------
  // mode: 'campaign' (CAMPAIGN) or 'online' (ONLINE): the same installed game, told which one it is (soShell.mode).
  // IDLE -> AUTHENTICATED -> MODE_SELECTED -> HERCULES_CHECKING -> HERCULES_READY -> SPLASH_VISIBLE -> GAME_STARTING -> GAME_READY.
  // A game window already open is brought forward as it is, whichever mode it was started in.
  let launchRec = null; // this launch's HERCULES attestation and handshake: { att, wcId, confirmed, badge: {...} }
  let herc = null, splash = null, watchTimer = null;
  // HERCULES' third-party program check (lib/scan.js; Roy 11.11): ONLINE only, before it starts and every policy.intervalS
  // while it runs. scanClose: why the launcher closed the online game window (shown when the launcher comes back).
  let scanner = null, scanTimer = null, scanIdle = null, scanClose = null;
  const signedIn = () => ['signed-in', 'offline', 'skipped'].includes(account.status);
  const coordinator = new LaunchCoordinator({
    log: (...a) => log(...a),
    steps: {
      signedIn,
      // 1. the player is signed in (or went on offline: CAMPAIGN only needs the local checks) and the game is installed
      async auth(mode) {
        if (model.install.status !== 'ready' || (model.job && model.job.kind !== 'verify')) return { ok: false, code: 'GAME_NOT_READY' };
        if (!signedIn()) return { ok: false, code: 'NOT_AUTHENTICATED', silent: true, signedOut: true };
        gameSession = null;
        if (mode === 'online' && account.status !== 'skipped') {
          // ONLINE: the signed-in session goes to the game window (game-preload.js soShell.session), fresh. If it cannot be
          // renewed the player is signed out here and the sign-in page comes back (nothing starts).
          gameSession = await account.sessionForGame();
          if (!gameSession && account.status === 'signed-out') return { ok: false, code: 'NOT_AUTHENTICATED', silent: true, signedOut: true };
        }
        return { ok: true };
      },
      // 2-5. HERCULES: installed, compatible, every file intact (and the game's own files again, right before launch),
      //      the runtime initialised; ONLINE also tells the server (hercules_attest)
      check: (mode, progress) => herculesGate(mode, progress),
      // 7. the logo alone for 5 s, once the gate said ready
      // Roy 10.11: once the gate is passed the launcher steps aside (minimized), so only the HERCULES splash and then the
      // game are on screen; it comes back if the game cannot open, and when the game window closes (gw 'closed')
      splash: async () => {
        const near = launcherWin && !launcherWin.isDestroyed() ? launcherWin.getBounds() : null;
        if (launcherWin && !launcherWin.isDestroyed() && !env('SO_LAUNCHER_KEEP_LAUNCHER')) launcherWin.minimize();
        const r = await splash.show({ near }); model.launch.splash = r;
      },
      open: async (mode, att) => {
        try { return await openGameWindow(mode, att); }
        catch (e) { restoreLauncher(); throw e; }
      },
    },
  });
  function restoreLauncher() { if (launcherWin && !launcherWin.isDestroyed()) { if (launcherWin.isMinimized()) launcherWin.restore(); launcherWin.show(); } }
  coordinator.on('change', (v) => {
    model.launch = { ...v, splash: model.launch.splash || null, badge: launchRec ? launchRec.badge : null, handshake: launchRec ? launchRec.confirmed : null };
    model.game = { ...model.game, launching: v.busy };
    push();
  });
  account.on('change', () => coordinator.authenticated(signedIn()));
  // CAMPAIGN / ONLINE (and "play the installed version"): a game already open comes forward; otherwise the coordinator
  async function launchGame(mode = 'campaign') {
    if (gameWin && !gameWin.isDestroyed()) { if (gameWin.isMinimized()) gameWin.restore(); gameWin.show(); gameWin.focus(); return { ok: true, code: 'FOCUSED' }; }
    if (model.job && model.job.kind !== 'verify') return { ok: false, code: 'BUSY' };
    return coordinator.launch(mode === 'online' ? 'online' : mode === 'campaign' ? 'campaign' : String(mode));
  }

  // the launch gate's HERCULES part. Returns { ok, code, details, attestation }; never opens anything.
  async function herculesGate(mode, progress) {
    const st = await mgr.readState();
    const root = st.installDir;
    const marker = root ? await mgr.readMarker(root) : null;
    let entry = null;
    try { entry = marker && marker.complete ? mgr.entryPath(root, marker) : null; } catch { entry = null; }
    if (!entry || !fs.existsSync(entry)) { detect().catch(() => {}); return { ok: false, code: 'GAME_DAMAGED', details: [{ path: marker?.entry || 'index.html', problem: 'missing' }] }; }
    // the game files once more, right before the launch (not only when the launcher opened; anticheat.md, launcher follow-up)
    const gameTotal = marker.files.reduce((s, f) => s + f.size, 0);
    const g = await mgr.inspect(root, { onProgress: (d) => progress(d, gameTotal) });
    if (g.status !== 'ready') {
      reportClient('integrity', { when: 'pre-launch', mode, part: 'game', files: g.problems.slice(0, 20) });
      set({ install: { ...model.install, status: g.status, problems: g.problems.length } });
      return { ok: false, code: 'GAME_DAMAGED', details: g.problems };
    }
    // HERCULES: the signed release manifest kept with it (signature re-checked offline), every file, compatibility
    const h = await herc.inspect(root, { gameMarker: marker, onProgress: (d, t) => progress(gameTotal + d, gameTotal + t) });
    setHercules(h);
    if (!h.ok) {
      if (h.status === 'damaged') reportClient('integrity', { when: 'pre-launch', mode, part: 'hercules', files: h.problems.slice(0, 20) });
      return { ok: false, code: h.code || 'DAMAGED', details: h.problems, detail: h.detail };
    }
    // the runtime, initialised for this one launch (the attestation and the one-time token the game window confirms)
    let att;
    try { att = await herc.bootstrap(root, h, { mode }); } catch (e) { log('hercules bootstrap', e.code, e.message); return { ok: false, code: e.code === 'DAMAGED' ? 'DAMAGED' : 'INIT_FAILED', details: e.problems || [], detail: e.message }; }
    // ONLINE: no known cheat tool or debugger may be running (lib/scan.js, the signed list from this package). CAMPAIGN is
    // never scanned.
    if (mode === 'online') {
      const lists = await loadScanLists(root, h);
      if (!lists) return { ok: false, code: 'DAMAGED', details: [{ path: 'hercules/hercules-signatures.json', problem: 'hash' }] };
      scanner.setLists(lists);
      const sc = await scanPrograms('pre-online');
      if (sc.block.length) {
        log('hercules scan: online refused', sc.block.map((x) => x.id).join(','));
        return { ok: false, code: sc.block.every((x) => x.kind === 'debug') ? 'DEBUGGER' : 'CHEAT_TOOL', details: sc.block.map((x) => ({ path: x.name, problem: x.kind === 'debug' ? 'debug' : 'running' })) };
      }
    }
    // ONLINE: the server hears about it (best effort: a server without hercules_attest yet, or no session, is noted, not fatal;
    // a server that asks for a newer HERCULES is a version mismatch)
    att.server = 'not-asked';
    if (mode === 'online') {
      const r = await attestOnline(att);
      att.server = r.state;
      if (r.state === 'refused') return { ok: false, code: 'VERSION_MISMATCH', detail: r.detail };
    }
    return { ok: true, attestation: att };
  }

  // ac_client_report (server/supabase/migrations/20261110140000_anticheat.sql): the launcher about the game's own files.
  // Only when signed in; only what is needed (which files, which check), never a token or a path outside the game.
  async function reportClient(kind, detail) {
    const s = account.gameSession();
    if (!s) return false;
    try { await auth.rpc('ac_client_report', { p_kind: kind, p_detail: { source: 'hercules', launcher: LAUNCHER_VERSION, hercules: model.hercules.version || knownHercules, platform: PLATFORM, ...detail } }, s.access_token); log('reported', kind); return true; }
    catch (e) { log('ac_client_report', e.code, e.status); return false; }
  }
  async function attestOnline(att) {
    const s = gameSession || account.gameSession();
    if (!s) return { state: 'no-session' };
    try {
      const r = await auth.rpc('hercules_attest', { p_info: { version: att.version, protocol: att.protocol, launcher: LAUNCHER_VERSION, platform: PLATFORM, mode: att.mode, game_round: att.gameRound, serial: att.serial, checks: att.checks } }, s.access_token);
      if (r && r.min_version && cmpSemver(att.version, r.min_version) < 0) return { state: 'refused', detail: `the server needs HERCULES ${r.min_version}` };
      return { state: r && r.ok === false ? 'refused' : 'attested' };
    } catch (e) {
      if (e.status === 404 || /PGRST202|Could not find the function/i.test(String(e.detail || ''))) return { state: 'unavailable' }; // (migration not applied yet)
      if (e.code === 'NETWORK' || e.code === 'TIMEOUT') return { state: 'offline' };
      log('hercules_attest', e.code, e.status);
      return { state: 'error' };
    }
  }

  // ---------- the third-party program check (lib/scan.js) ----------
  // the signature list: game/hercules/hercules-signatures.json, read once more and checked against the SHA-256 that
  // inspect() just verified against the signed release manifest (so an edited list is refused, not used). An older
  // package without it: only the launcher's own debug checks run. null: the file changed since inspect().
  async function loadScanLists(root, h) {
    const want = h.pkg && h.pkg.files.find((f) => f.path === 'hercules-signatures.json');
    if (!want) return emptyScanLists();
    let bytes;
    try { bytes = await fs.promises.readFile(path.join(root, 'game', 'hercules', want.path)); } catch { return null; }
    if (bytes.length !== want.size || crypto.createHash('sha256').update(bytes).digest('hex') !== want.sha256) return null;
    try { return parseSignatures(bytes); } catch (e) { log('hercules signatures', e.message); return emptyScanLists(); }
  }
  // the launcher's own debug state: debug signals block in a shipped launcher (or a strict development run)
  function debugState() {
    let inspectorUrl = null;
    try { inspectorUrl = require('inspector').url() || null; } catch { /* none */ }
    const wins = [launcherWin, gameWin].filter((w) => w && !w.isDestroyed());
    return {
      argv: process.argv, execArgv: process.execArgv, env: process.env, inspectorUrl,
      switches: ['inspect', 'inspect-brk', 'remote-debugging-port', 'remote-debugging-pipe'].filter((k) => app.commandLine.hasSwitch(k)),
      devtools: wins.some((w) => w.webContents.isDevToolsOpened()), strict: !DEV || env('SO_HERCULES_STRICT') === '1',
    };
  }
  // the launcher's own processes (main, GPU, the launcher and game pages): their DLLs and debuggers are checked, their
  // names and windows are never matched
  const ownPids = () => { try { return [...new Set([process.pid, ...app.getAppMetrics().map((m) => m.pid)])]; } catch { return [process.pid]; } };
  async function scanPrograms(when) {
    clearTimeout(scanIdle);
    const sc = await scanner.scan({ pids: ownPids(), debug: debugState() });
    log('hercules scan', when, sc.ok ? 'ok' : sc.error, sc.ms + 'ms', sc.hits.map((x) => x.id + ':' + x.level).join(',') || '-');
    for (const x of sc.hits) reportScan(x, when);
    if (!sc.ok) reportScan({ id: 'scan-unavailable', level: 'warn', kind: 'scan', how: String(sc.error || 'error').toLowerCase().slice(0, 16) }, when);
    // the Windows helper is kept only while it is used (an online session, or a retry soon after)
    if (!scanTimer) scanIdle = setTimeout(() => scanner.stop(), 120000);
    return sc;
  }
  // public.hercules_scan_report (server/supabase/migrations/20261211120000_hercules_scan.sql): only the matched signature's
  // id, level, how it matched and when, with the launcher / HERCULES / list versions. Never a process list, a path or a
  // window title. Once per signature and moment per 10 minutes. A server without it yet: ac_client_report (block hits only).
  const scanSent = new Map();
  async function reportScan(x, when) {
    const key = when + ':' + x.id, last = scanSent.get(key);
    if (last && Date.now() - last < 10 * 60 * 1000) return;
    scanSent.set(key, Date.now());
    const s = gameSession || account.gameSession();
    if (!s) return;
    const info = { sig: x.id, level: x.level, how: x.how, when, list: scanner.lists.list, launcher: LAUNCHER_VERSION, hercules: model.hercules.version || knownHercules, platform: PLATFORM };
    try { await auth.rpc('hercules_scan_report', { p_info: info }, s.access_token); }
    catch (e) {
      // (only blocking hits go to the older ac_client_report: it flags the account, a 'warn' tool should not)
      if (e.status === 404 || /PGRST202|Could not find the function/i.test(String(e.detail || ''))) { if (x.level === 'block') await reportClient(x.kind === 'debug' ? 'debugger' : 'other', { scan: info }); }
      else log('hercules_scan_report', e.code, e.status);
    }
  }
  // while ONLINE runs: the check again every policy.intervalS. A blocked program: a warning over the game at once; if it
  // still runs policy.graceS later, the online game window closes (the launcher shows why). Never in CAMPAIGN.
  function watchPrograms(gw) {
    stopPrograms();
    const pol = scanner.lists.policy;
    const every = +(env('SO_LAUNCHER_TEST_SCAN_MS') || 0) || pol.intervalS * 1000;
    let strike = null, busy = false;
    const tick = async () => {
      if (busy || gw.isDestroyed() || !launchRec) return;
      busy = true;
      try {
        const sc = await scanPrograms('online');
        if (gw.isDestroyed() || !launchRec) return;
        if (!sc.block.length) { strike = null; return; }
        const names = [...new Set(sc.block.map((x) => x.name))].join(', ');
        if (!strike) {
          strike = { at: Date.now() };
          const t = warnText(model.lang, names, pol.graceS);
          dialog.showMessageBox(gw, { type: 'warning', title: t.title, message: t.message, detail: t.detail, buttons: [t.ok], noLink: true }).catch(() => {});
        }
        if (pol.closeOnline && Date.now() - strike.at >= pol.graceS * 1000) {
          log('hercules scan: closing the online game', sc.block.map((x) => x.id).join(','));
          launchRec.locked = 'CHEAT_TOOL';
          scanClose = { code: sc.block.every((x) => x.kind === 'debug') ? 'DEBUGGER' : 'CHEAT_TOOL_RUN', details: sc.block.map((x) => ({ path: x.name, problem: x.kind === 'debug' ? 'debug' : 'running' })) };
          gw.destroy();
        }
      } catch (e) { log('hercules scan', e.message); } finally { busy = false; }
    };
    scanTimer = setInterval(tick, every);
    scanTimer.tick = tick;
  }
  function stopPrograms() { clearInterval(scanTimer); scanTimer = null; clearTimeout(scanIdle); if (scanner) scanner.stop(); }

  let knownHercules = null; // the last version seen intact (a damaged package's own version is unknown)
  function setHercules(h) {
    if (h.version) knownHercules = h.version;
    model.hercules = { status: h.status, code: h.code || null, version: h.version || null, problems: (h.problems || []).slice(0, 20), detail: h.detail || null };
    push();
  }
  async function inspectHercules() {
    const st = await mgr.readState().catch(() => ({}));
    if (!st.installDir || model.install.status !== 'ready') { setHercules({ status: model.install.status === 'ready' ? 'missing' : 'unknown', code: null }); return model.hercules; }
    const marker = await mgr.readMarker(st.installDir);
    setHercules(await herc.inspect(st.installDir, { gameMarker: marker }));
    return model.hercules;
  }

  async function openGameWindow(mode, att) {
    if (model.install.status !== 'ready') throw Object.assign(new Error('not installed'), { code: 'GAME_NOT_READY' });
    const st = await mgr.readState();
    const marker = st.installDir ? await mgr.readMarker(st.installDir) : null;
    const entry = mgr.entryPath(st.installDir, marker);
    gameMode = mode === 'online' ? 'online' : 'campaign';
    launchRec = { att, wcId: null, confirmed: false, badge: { shown: false, shownAt: null, doneAt: null } };
    set({ game: { running: false, launching: true, error: null, mode: gameMode }, notice: null });
    const GAME_URL = pathToFileURL(entry).href;
    const sameDoc = (url) => url.split('#')[0].split('?')[0] === GAME_URL;
    const wa = screen.getPrimaryDisplay().workAreaSize;
    const minW = Math.min(1280, wa.width), minH = Math.min(720, wa.height);
    gameWin = new BrowserWindow({
      title: "The Serpent's Oath", width: minW, height: minH, minWidth: Math.min(960, wa.width), minHeight: Math.min(540, wa.height),
      center: true, show: false, backgroundColor: '#141a33', autoHideMenuBar: true, icon: ICON,
      webPreferences: {
        // no --devtools switch in a shipped launcher (anticheat.md): the game's developer tools exist only in a development run
        preload: path.join(__dirname, 'game-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true,
        webSecurity: true, spellcheck: false, devTools: DEV, autoplayPolicy: 'no-user-gesture-required',
        // (1.7.6, low FPS reports) the game is never slowed down by Chromium's background throttling (timers and frames of a
        // window it thinks is hidden or covered, e.g. behind the minimized launcher or an overlay)
        backgroundThrottling: false,
      },
    });
    const gw = gameWin;
    launchRec.wcId = gw.webContents.id;
    // Shift is sprint: five Shift presses must not open the "Turn on Sticky Keys?" prompt over the game (Windows only,
    // never persisted, put back when this window closes; fails silently)
    accessKeys.disable().catch((e) => log('accesskeys', e && e.message));
    gw.setMenuBarVisibility(false);
    let shown = false;
    gw.once('ready-to-show', () => { shown = true; if (!env('SO_LAUNCHER_GAME_NOMAX')) gw.maximize(); gw.show(); gw.focus(); });
    gw.once('show', () => { try { const d = screen.getDisplayMatching(gw.getBounds()); flog.write(`game window (${gameMode}) on ${displayLines([d], screen.getPrimaryDisplay().id)[0]}`); } catch {} });
    gw.webContents.on('before-input-event', (e, input) => {
      if (input.type !== 'keyDown') return;
      if (input.key === 'F11' || (input.key === 'Enter' && input.alt && !input.control && !input.shift)) { e.preventDefault(); gw.setFullScreen(!gw.isFullScreen()); }
    });
    gw.webContents.on('devtools-opened', () => {
      reportClient('devtools', { when: 'running', mode: gameMode }); // (development runs only)
      // ONLINE with developer tools open: the game's shell bridge goes quiet (strict runs) and the program check runs now
      if (gameMode === 'online' && (!DEV || env('SO_HERCULES_STRICT') === '1') && launchRec) launchRec.locked = 'DEVTOOLS';
      if (gameMode === 'online' && scanTimer) scanTimer.tick();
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
      log('game renderer gone', d.reason, d.exitCode);
      if (d.reason === 'clean-exit' || gw.isDestroyed()) return;
      if (++crashes <= 2) gw.reload(); // a GPU-driver hiccup: reload, as the old shell did
      else { set({ game: { ...model.game, error: 'CRASHED' } }); gw.destroy(); }
    });
    gw.webContents.on('did-fail-load', (_e, code, desc, url, isMain) => {
      if (!isMain) return;
      log('game failed to load', code, desc);
      set({ game: { running: false, launching: false, error: 'LAUNCH_FAILED' } });
      restoreLauncher();
      if (!gw.isDestroyed()) gw.destroy();
    });
    gw.webContents.on('did-finish-load', () => {
      set({ game: { running: true, launching: false, error: null, mode: gameMode } });
      if (launcherWin && !launcherWin.isDestroyed() && !env('SO_LAUNCHER_KEEP_LAUNCHER')) launcherWin.minimize();
      setTimeout(() => { if (!shown && !gw.isDestroyed()) { shown = true; gw.maximize(); gw.show(); } }, 3000);
      // the page's HERCULES runtime confirms the launch token (game:hercules-ready); a page that never does (no runtime)
      // still counts as started after a while, but it was never confirmed (model.launch.handshake false, no badge)
      setTimeout(() => { if (!gw.isDestroyed() && coordinator.state === 'GAME_STARTING') { log('no HERCULES handshake from the game page'); coordinator.gameReady(); } }, 20000);
    });
    gw.on('closed', () => {
      log('game window closed');
      gameWin = null; launchRec = null;
      accessKeys.restore('game-closed').catch((e) => log('accesskeys', e && e.message));
      clearInterval(watchTimer); watchTimer = null;
      stopPrograms();
      set({ game: { running: false, launching: false, error: model.game.error === 'CRASHED' ? 'CRASHED' : null } });
      coordinator.gameClosed(scanClose); scanClose = null;
      if (launcherWin && !launcherWin.isDestroyed()) { if (launcherWin.isMinimized()) launcherWin.restore(); launcherWin.show(); }
      if (applyRelease) { const r = applyRelease; applyRelease = null; r(); }
      // V-Sync changed in the game: the switches need a fresh process; restart the launcher now (nothing else running)
      else if (gpuPrefs.vsync !== VSYNC_ON && !jobAbort && !quitting) { log('vsync', gpuPrefs.vsync, '-> restarting the launcher'); flog.quit('vsync-restart', `V-Sync changed to ${gpuPrefs.vsync ? 'on' : 'off'}: restarting the launcher (app.relaunch)`); quitting = true; app.relaunch(); app.exit(0); }
    });
    watchHercules(st.installDir, marker, gameMode);
    if (gameMode === 'online') watchPrograms(gw);
    try { await gw.loadURL(GAME_URL); } catch (e) { log('loadURL', e.message); /* did-fail-load reports it */ }
  }

  // while the game runs: the HERCULES package and the game files are hashed again every few minutes; a change is reported
  // (ac_client_report 'integrity', when signed in) and HERCULES shows as damaged in the launcher. It never stops the game.
  function watchHercules(root, marker, mode) {
    clearInterval(watchTimer);
    const every = +(env('SO_LAUNCHER_TEST_WATCH_MS') || 0) || 5 * 60 * 1000;
    let running = false, reported = false;
    watchTimer = setInterval(async () => {
      if (running || reported || !gameWin) return;
      running = true;
      try {
        const g = await mgr.inspect(root);
        const h = await herc.inspect(root, { gameMarker: marker });
        if (g.status !== 'ready' || !h.ok) {
          reported = true;
          // the integrity chain broke under the running game: its shell bridge stops answering (no session, no attestation)
          if (launchRec) launchRec.locked = 'INTEGRITY';
          if (!h.ok) setHercules(h);
          if (g.status !== 'ready') set({ install: { ...model.install, status: g.status, problems: g.problems.length } });
          await reportClient('integrity', { when: 'running', mode, files: [...g.problems, ...h.problems].slice(0, 20) });
        }
      } catch (e) { log('watch', e.message); } finally { running = false; }
    }, every);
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
    set({ job: null, install: { status: r.status, dir: r.installDir, round: m.round || null, version: m.version || null, tag: m.tag || null, serial: m.serial || 0, problems: r.problems.length } });
    return r;
  }

  async function checkRemote() {
    set({ phase: 'checking', remote: { ...model.remote, state: 'checking', error: null } });
    try {
      manifest = await mgr.fetchManifest();
      launcherInfo = manifest.launcher;
      const latest = manifest.launcher.latest;
      set({
        remote: { state: 'ok', round: manifest.game.round, version: manifest.game.version, tag: manifest.game.tag, serial: manifest.serial, dlSize: manifest.files.reduce((s, f) => s + f.dlSize, 0), size: manifest.totalSize, error: null, checkedAt: new Date().toISOString() },
        launcher: { ...model.launcher, latest, updateAvailable: cmpSemver(LAUNCHER_VERSION, latest) < 0, tooOld: false },
      });
      await checkSelf();
      return manifest;
    } catch (e) {
      manifest = null;
      log('manifest', e.code, e.message);
      const st = await mgr.readState().catch(() => ({}));
      const state = e.code === 'OFFLINE' || e.code === 'SERVER' ? 'offline' : e.code === 'NO_RELEASE' ? 'no-release' : 'error';
      // too old for this release: the error carries the release's signed launcher block, so the update can still run
      launcherInfo = e.code === 'LAUNCHER_TOO_OLD' && e.launcher ? e.launcher : null;
      set({
        remote: { ...model.remote, state, error: e.code || 'ERROR', lastOk: st.lastCheck || null },
        launcher: { ...model.launcher, tooOld: e.code === 'LAUNCHER_TOO_OLD' || e.code === 'UNSUPPORTED', ...(launcherInfo ? { latest: launcherInfo.latest } : {}) },
      });
      await checkSelf();
      return null;
    }
  }

  async function startup() {
    const st = await mgr.readState().catch(() => ({}));
    set({ settings: { autoUpdate: st.autoUpdate === true, music: st.music !== false } }); // off unless the player ticked it (state.json, next to installDir); the music is on unless muted
    await selfUpdateOutcome(st).catch((e) => log('self-update outcome', e.message));
    await detect();
    await inspectHercules().catch((e) => log('hercules inspect', e.message));
    // the "installation complete" notice is mandatory: closed without verifying, it comes back
    if (st.herculesNotice === true && model.install.status === 'ready') set({ herculesNotice: { stage: 'notice', version: model.hercules.version } });
    await checkRemote();
    await afterCheck();
  }

  // Is a newer release than the installed one published? (the page shows UPDATE then; launcher.js derives the same)
  const updateAvailable = () => !!(manifest && model.install.status === 'ready' && model.remote.state === 'ok' && manifest.serial > (model.install.serial || 0));
  // Does the release carry a newer launcher this one can become here? (the page shows UPDATE for that too; the launcher
  // step then runs inside the job, alone when the game itself has nothing new: launcher-only, or too old for the release)
  const launcherFailed = () => !!(model.launcher.error || model.launcher.result === 'failed');
  const launcherUpdateAvailable = () => !!(launcherInfo && cmpSemver(LAUNCHER_VERSION, launcherInfo.latest) < 0 && model.launcher.self && model.launcher.self.ok);

  // decide what happens after a check. Nothing is downloaded here unless the player turned on "update automatically"
  // (Roy 28.10): a missing game waits for DOWNLOAD, a newer release for UPDATE, a damaged one for REPAIR. With it on,
  // the whole job runs by itself (Roy 07.11), the launcher's own update included: a release with only a newer launcher,
  // or a launcher below launcher.minimum, updates the launcher alone. A self-update that did not take at the last start
  // (launcher.result 'failed') is never retried by itself: the banner says so and the player's Try again runs it.
  async function afterCheck() {
    const inst = model.install;
    if (inst.status === 'ready' && manifest) {
      if (updateAvailable() && model.settings.autoUpdate) return runJob('update');
    }
    if (launcherUpdateAvailable() && model.settings.autoUpdate && model.launcher.result !== 'failed' && !(gameWin && !gameWin.isDestroyed())) return runJob('launcher');
    if (inst.status === 'ready' && manifest) { set({ phase: 'ready' }); return; }
    set({ phase: manifest ? 'ready' : model.remote.state === 'offline' ? 'offline' : 'ready' });
  }

  // install / update / repair / hercules / launcher: one job (lib/updateflow.js, Roy 07.11): the game files
  // (lib/install.js, as before), then HERCULES Anti-Cheat (lib/hercules.js, with the runtime check the old notice asked
  // the player to run), then the launcher's own update when the release carries one (lib/selfupdate.js: the hand-over is
  // started and this launcher quits; the new one comes up by itself). kind 'hercules': without the game's files; kind
  // 'launcher': the launcher alone (also with no manifest at all: too old for the release, the signed launcher block from
  // the refusal). A job that finished the game but not HERCULES never reports success: the error says HERCULES, and the
  // gate stays shut. A job whose launcher step failed reports the game part as done and the launcher's failure in the banner.
  async function runJob(kind, rootOverride) {
    if (model.job && model.job.kind !== 'verify') return;
    if (coordinator.busy) return; // never while a launch is in progress
    const launcherOnly = kind === 'launcher';
    if (!manifest && !(launcherOnly && launcherInfo)) await checkRemote();
    if (launcherOnly) {
      if (!launcherInfo) { set({ notice: { kind: 'error', code: model.remote.error || 'OFFLINE', job: kind } }); return { ok: false, code: 'SU_NO_PACKAGE' }; }
      if (!launcherUpdateAvailable()) return { ok: false, code: model.launcher.self ? model.launcher.self.code : 'SU_NO_PACKAGE' };
    } else if (!manifest) { set({ notice: { kind: 'error', code: kind === 'hercules' ? 'H_NETWORK' : model.remote.error || 'OFFLINE', job: kind } }); return; }
    const st = await mgr.readState();
    const root = rootOverride || st.installDir;
    if (!root && !launcherOnly) return;
    jobAbort = new AbortController();
    const first = launcherOnly ? { step: 'launcher', phase: 'downloading' } : kind === 'hercules' ? { step: 'hercules', phase: 'hercules-verify' } : { step: 'game', phase: 'planning' };
    const withLauncher = launcherUpdateAvailable() ? launcherInfo : null;
    set({
      phase: kind === 'update' || launcherOnly ? 'updating' : kind === 'repair' || kind === 'hercules' ? 'repairing' : 'installing',
      job: { kind, ...first, steps: null, done: 0, total: 0, version: withLauncher ? withLauncher.latest : null },
      notice: null, installPanel: null, herculesNotice: null, game: { ...model.game, error: null },
      launcher: { ...model.launcher, error: null, result: null },
    });
    coordinator.clearError();
    const onSteps = (s) => { model.job = { ...model.job, steps: s }; push(); };
    const onStep = (s) => { model.job = { ...model.job, step: s.step, done: 0, total: 0, file: null, speed: null, retry: null }; push(); };
    const onPhase = (p) => { model.job = { ...model.job, step: p.step || model.job.step, phase: p.phase, done: 0, total: p.total || 0, file: null, speed: null }; push(); };
    const onProgress = (p) => { model.job = { ...model.job, ...p }; push(); };
    const onRetry = (r) => { model.job = { ...model.job, retry: r.attempt }; push(); };
    flow.on('steps', onSteps); flow.on('step', onStep); flow.on('phase', onPhase); flow.on('progress', onProgress); flow.on('retry', onRetry);
    let restarting = false;
    try {
      const r = await flow.run({
        kind, root, manifest, launcherInfo: withLauncher, signal: jobAbort.signal,
        mayApply: () => !(gameWin && !gameWin.isDestroyed()),
        waitApply: () => new Promise((res) => { applyRelease = res; }),
        beforeHandover: (h) => mgr.writeState({ selfUpdate: { from: LAUNCHER_VERSION, to: withLauncher.latest, kind: h.install.kind, at: new Date().toISOString() } }),
      });
      if (r.hercules) {
        const code = kind === 'hercules' ? (r.hercules.upToDate ? 'H_UPTODATE' : 'H_REPAIRED') : kind === 'install' ? 'INSTALLED' : kind === 'repair' ? 'REPAIRED' : 'UPDATED';
        // HERCULES was installed and verified inside the job (Roy 07.11): no "installation complete" notice; a pending one is cleared
        set({ notice: { kind: 'ok', code, hercules: { version: r.hercules.version, upToDate: r.hercules.upToDate } }, herculesNotice: null });
        await mgr.writeState({ herculesNotice: false });
      }
      if (r.restarting) {
        // the new launcher comes up by itself (the setup's /RELAUNCH, or the script); this one goes now, the job stays 'restarting'
        // (1.7.6: only now that the hand-over has really started, lib/selfupdate.js handover; SU_SPAWN keeps it open below)
        restarting = true; jobAbort = null;
        log('self-update: quitting for the new launcher', r.launcher.to);
        flog.quit('self-update', `handed over to the ${r.launcher.type === 'setup' ? 'setup' : 'update script'} (${r.launcher.kind}${r.launcher.pid ? ', pid ' + r.launcher.pid : ''}) to become launcher ${r.launcher.to}`);
        setTimeout(() => { quitting = true; app.quit(); }, env('SO_LAUNCHER_TEST_SELFUPDATE_SPAWN') ? 1500 : 300);
        return { ok: true, restarting: true };
      }
      set({ job: null });
    } catch (e) {
      const step = e.step || 'game';
      flogBoth('job failed', kind, step, e.code || '', e.message);
      if (step === 'launcher') {
        // the game and HERCULES parts (if any) are in place; the launcher's own failure goes to the banner, as before
        await mgr.writeState({ selfUpdate: null }).catch(() => {});
        const done = e.flow && e.flow.hercules ? { kind: 'ok', code: kind === 'install' ? 'INSTALLED' : kind === 'repair' ? 'REPAIRED' : kind === 'hercules' ? (e.flow.hercules.upToDate ? 'H_UPTODATE' : 'H_REPAIRED') : 'UPDATED', hercules: e.flow.hercules } : null;
        set({ job: null, notice: done, launcher: { ...model.launcher, error: e.code === 'ABORTED' ? null : e.code || 'SU_ERROR' } });
        if (done) await mgr.writeState({ herculesNotice: false });
      } else if (step === 'hercules' && e.bootstrap) {
        // the files are in place but the runtime did not pass its check: the existing repair notice, and the gate stays shut
        set({ job: null, herculesNotice: { stage: 'failed', code: e.code === 'DAMAGED' ? 'DAMAGED' : 'INIT_FAILED', detail: e.message || null, problems: (e.problems || []).slice(0, 20), version: e.hercules && e.hercules.version } });
        await mgr.writeState({ herculesNotice: true }).catch(() => {});
      } else {
        const code = e.code === 'ABORTED' ? null : step === 'hercules' ? 'H_' + (['NETWORK', 'DAMAGED', 'NOT_IN_RELEASE', 'VERSION_MISMATCH', 'BUSY', 'NO_KEY'].includes(e.code) ? e.code : ['OFFLINE', 'SERVER', 'HTTP', 'STALLED', 'INCOMPLETE'].includes(e.code) ? 'NETWORK' : 'ERROR') : e.code || 'ERROR';
        set({ job: null, notice: code ? { kind: 'error', code, job: kind, step, detail: e.problems || null } : null });
      }
    } finally {
      flow.off('steps', onSteps); flow.off('step', onStep); flow.off('phase', onPhase); flow.off('progress', onProgress); flow.off('retry', onRetry);
      if (!restarting) { jobAbort = null; applyRelease = null; }
    }
    if (launcherOnly && !model.install.dir) { set({ phase: 'ready' }); return { ok: !model.launcher.error, code: model.launcher.error }; }
    await detect();
    await inspectHercules().catch((e) => log('hercules inspect', e.message));
    set({ phase: 'ready' });
    if (closeWhenDone && launcherWin && !launcherWin.isDestroyed()) launcherWin.close();
    return { ok: !model.launcher.error && !(model.notice && model.notice.kind === 'error'), code: model.launcher.error || (model.notice && model.notice.code) || null };
  }

  // ---------- the launcher's own update (lib/selfupdate.js) ----------
  // Can this launcher update itself from the release's launcher block? (the page then shows UPDATE and the job's launcher
  // step runs it; the website's download is offered when it cannot)
  async function checkSelf() {
    const need = launcherInfo && cmpSemver(LAUNCHER_VERSION, launcherInfo.latest) < 0;
    let self = null;
    if (need) { try { const c = await selfUpdater.check(launcherInfo); self = { ok: c.ok, code: c.code || null, kind: c.install.kind }; } catch (e) { self = { ok: false, code: 'SU_ERROR' }; } }
    model.launcher = { ...model.launcher, self }; push();
  }

  // After a restart: did the update before it work? (the record is written just before the hand-over)
  async function selfUpdateOutcome(st) {
    const rec = st.selfUpdate;
    if (rec && rec.to) {
      const res = await selfUpdater.lastResult();
      const fresh = Date.now() - Date.parse(rec.at || 0) < 24 * 3600 * 1000;
      flog.write(`self-update before this start: ${rec.from} -> ${rec.to} (${rec.kind}), result file '${res || ''}', now ${LAUNCHER_VERSION}`);
      if (cmpSemver(LAUNCHER_VERSION, rec.to) >= 0) set({ launcher: { ...model.launcher, result: 'updated' } });
      else if (fresh) set({ launcher: { ...model.launcher, result: 'failed', error: 'SU_NOT_APPLIED', detail: res } });
      await mgr.writeState({ selfUpdate: null });
    }
    // what the update left behind (the downloaded package, an unpacked copy), once its setup / script is surely done
    // (never while a job runs: its launcher step may be downloading into that folder)
    setTimeout(() => { if (!(model.job && model.job.kind !== 'verify')) selfUpdater.cleanup().catch(() => {}); }, rec ? 60000 : 5000);
  }

  // the completion notice's "Continue to HERCULES verification": the gate's own checks, without launching anything
  async function verifyHercules() {
    if (!model.herculesNotice || model.herculesNotice.stage === 'verifying' || coordinator.busy) return;
    set({ herculesNotice: { ...model.herculesNotice, stage: 'verifying', progress: { done: 0, total: 0 }, code: null } });
    let r;
    try {
      const st = await mgr.readState();
      const marker = st.installDir ? await mgr.readMarker(st.installDir) : null;
      r = await herc.inspect(st.installDir, { gameMarker: marker, onProgress: (done, total) => { model.herculesNotice = { ...model.herculesNotice, progress: { done, total } }; push(); } });
      setHercules(r);
      if (r.ok) await herc.bootstrap(st.installDir, r, { mode: 'campaign' }); // the runtime initialises (no token is kept)
    } catch (e) { r = { ok: false, code: e.code === 'DAMAGED' ? 'DAMAGED' : 'INIT_FAILED', detail: e.message }; }
    if (r.ok) {
      await mgr.writeState({ herculesNotice: false });
      set({ herculesNotice: { ...model.herculesNotice, stage: 'verified', progress: null, version: r.version } });
    } else set({ herculesNotice: { ...model.herculesNotice, stage: 'failed', progress: null, code: r.code || 'DAMAGED', detail: r.detail || null, problems: (r.problems || []).slice(0, 20) } });
  }

  // "Repair HERCULES" (the gate's error, the notice): whatever brings it back. A newer release: the whole update (the
  // package belongs to the release); damaged game files: the repair (both phases); otherwise HERCULES alone.
  function repairHercules(code) {
    if (model.install.status === 'damaged' || code === 'GAME_DAMAGED') return runJob('repair');
    if (model.install.status !== 'ready') return null;
    if (updateAvailable()) return runJob('update');
    return runJob('hercules');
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
  // the account's actions: a fixed list, each with a small form of known fields (lib/account.js cleanForm)
  ipcMain.handle('launcher:auth', async (e, name, form) => {
    if (!fromLauncher(e)) return null;
    const f = cleanForm(form);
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
    else if (what === 'maximize') setZoom(!isZoomed()); // the largest 3:2 size and back (lib/winshape.js)
    else if (what === 'close') launcherWin.close();
  });
  const LINKS = { learnMore: cfg.learnMore, launcherDownload: cfg.launcherDownload, news: cfg.newsPage, forum: cfg.forumPage, wiki: cfg.wikiPage };
  ipcMain.handle('launcher:action', async (e, name, arg) => {
    if (!fromLauncher(e)) return null;
    switch (name) {
      case 'primary': {
        const s = model.install.status;
        // UPDATE (the game, HERCULES and the launcher in one job), UPDATE for the launcher alone, else CAMPAIGN
        // (1.7.6) after a launcher update that failed (this run, or the one before this start) the button is CAMPAIGN again:
        // the game still plays with this launcher; the banner's Try again runs the launcher update
        if (s === 'ready') return updateAvailable() ? runJob('update') : launcherUpdateAvailable() && !launcherFailed() ? runJob('launcher') : launchGame('campaign');
        if (!manifest && launcherUpdateAvailable()) return runJob('launcher'); // too old for the release: the launcher first
        if (s === 'damaged') return runJob('repair');
        if (s === 'partial') return runJob('install');
        return openInstall(); // not-installed / missing
      }
      case 'campaign': return launchGame('campaign'); // also "play the installed version" while UPDATE is offered
      case 'auto-update': { // the "update automatically" box (off by default)
        const on = arg === 'true'; // (preload.js passes every argument as a string)
        await mgr.writeState({ autoUpdate: on });
        set({ settings: { ...model.settings, autoUpdate: on } });
        if (on && updateAvailable() && !model.job) return runJob('update');
        if (on && launcherUpdateAvailable() && !model.job && model.launcher.result !== 'failed' && !(gameWin && !gameWin.isDestroyed())) return runJob('launcher');
        return on;
      }
      case 'music': { // (Roy 07.11) the trailer music's mute button; remembered in state.json like the auto-update box
        const on = arg === 'true';
        await mgr.writeState({ music: on });
        set({ settings: { ...model.settings, music: on } });
        return on;
      }
      case 'online': return model.install.status === 'ready' ? launchGame('online') : null; // ONLINE (the online beta), through the same gate
      case 'install-open': return openInstall();
      case 'install-change': { const d = await chooseFolder('install'); if (d) await openInstall(d); return d; }
      case 'install-confirm': return confirmInstall();
      case 'install-cancel': set({ installPanel: null }); return null;
      case 'locate': return locate();
      case 'repair': return runJob('repair');
      case 'cancel': if (jobAbort && model.job && model.job.phase === 'downloading') jobAbort.abort(); return null;
      case 'retry': {
        const was = model.notice; set({ notice: null }); await checkRemote();
        if (was && was.step === 'hercules' && arg === 'job') return runJob(was.job === 'install' || was.job === 'hercules' ? 'hercules' : was.job); // HERCULES' phase again
        if (['partial', 'damaged'].includes(model.install.status) && arg === 'job') return runJob(model.install.status === 'partial' ? 'install' : 'repair');
        return afterCheck();
      }
      case 'discard-partial': {
        const st = await mgr.readState();
        if (st.installDir && model.install.status === 'partial') await mgr.cleanupPartial(st.installDir);
        await detect(); return afterCheck();
      }
      case 'dismiss': set({ notice: null }); return null;
      // HERCULES: the completion notice, the launch gate's error dialog
      case 'hercules-verify': return verifyHercules();
      case 'hercules-notice-close': if (model.herculesNotice && model.herculesNotice.stage === 'verified') set({ herculesNotice: null }); return null;
      case 'hercules-repair': { const code = model.launch.error && model.launch.error.code; coordinator.clearError(); return repairHercules(code || (model.herculesNotice && model.herculesNotice.code)); }
      case 'hercules-install': return model.install.status === 'ready' ? runJob(updateAvailable() ? 'update' : 'hercules') : null;
      case 'launch-retry': { const m = (model.launch.error && model.launch.error.mode) || 'campaign'; coordinator.clearError(); if (model.remote.state !== 'ok') await checkRemote(); return launchGame(m); }
      case 'launch-dismiss': coordinator.clearError(); return null;
      case 'launcher-update': return runJob('launcher'); // the banner's Try again after a failed launcher step (never a question)
      case 'launcher-dismiss': set({ launcher: { ...model.launcher, error: null, result: null } }); return null;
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
  // (HERCULES 11.11: only to the game window a passed launch gate opened, and never once its integrity chain broke)
  ipcMain.on('game:session', (e) => { e.returnValue = trusted(e) && gameMode === 'online' ? (account.gameSession() || gameSession) : null; });
  ipcMain.on('game:session-update', (e, s) => { if (trusted(e) && gameMode === 'online') account.fromGame(s); });
  // v31b: which game this window is ('online' from BETA ONLINE, else 'campaign'; game-preload.js soShell.mode, js/mode.js)
  ipcMain.on('game:mode', (e) => { e.returnValue = fromGame(e) ? gameMode : null; });
  // the launcher's version, for the game's bug reports (game-preload.js soShell.version)
  ipcMain.on('game:version', (e) => { e.returnValue = fromGame(e) ? app.getVersion() : null; });
  // HERCULES (game-preload.js soShell.hercules): this launch's attestation, only to the game window this launch opened and
  // only after the gate passed; the page's runtime confirms it with the one-time token (-> GAME_READY), and tells when the
  // badge was shown (so a reload of the same launch never shows it twice). A game page without an attestation is not protected.
  const ourGame = (e) => fromGame(e) && launchRec && launchRec.att && launchRec.wcId === e.sender.id;
  // ...and its integrity chain still holds: launchRec.locked (a file changed while it runs, developer tools opened in
  // ONLINE, a cheat tool closed the session) makes the bridge refuse the attestation, the handshake and the session
  const trusted = (e) => ourGame(e) && !launchRec.locked;
  ipcMain.on('game:hercules', (e) => {
    if (!trusted(e)) { e.returnValue = null; return; }
    const a = launchRec.att;
    e.returnValue = { ok: true, protocol: a.protocol, version: a.version, mode: a.mode, token: a.token, gameRound: a.gameRound, checks: a.checks, server: a.server || null };
  });
  ipcMain.handle('game:hercules-ready', (e, token) => {
    if (!ourGame(e)) return { ok: false, code: 'NO_LAUNCH' };
    if (launchRec.locked) return { ok: false, code: 'LOCKED' };
    if (typeof token !== 'string' || token !== launchRec.att.token) return { ok: false, code: 'BAD_TOKEN' };
    launchRec.confirmed = true;
    // one-time: the token is used up; a reload of this same game window (after a renderer crash) gets a fresh one
    launchRec.att = { ...launchRec.att, token: crypto.randomBytes(24).toString('base64url') };
    coordinator.gameReady();
    model.launch = { ...model.launch, handshake: true }; push();
    return { ok: true, badgeShown: !!launchRec.badge.shown };
  });
  ipcMain.on('game:hercules-badge', (e, what) => {
    if (!ourGame(e) || !launchRec.confirmed) return;
    if (what === 'shown' && !launchRec.badge.shown) launchRec.badge = { ...launchRec.badge, shown: true, shownAt: Date.now() };
    else if (what === 'done') launchRec.badge = { ...launchRec.badge, doneAt: Date.now() };
    model.launch = { ...model.launch, badge: launchRec.badge }; push();
  });
  // the refresh rate of the screen the game window is on (the F3 performance overlay, js/perfhud.js: is the frame rate the screen's?)
  ipcMain.handle('game:displayHz', (e) => { if (!fromGame(e) || gameWin.isDestroyed()) return null; try { return screen.getDisplayMatching(gameWin.getBounds()).displayFrequency || null; } catch { return null; } });
  // V-Sync (js/vsync.js): this run's and the chosen one; the choice goes to launcher/gpu.json for the next start
  ipcMain.on('game:vsync', (e) => { e.returnValue = fromGame(e) ? { on: VSYNC_ON, want: gpuPrefs.vsync } : null; });
  ipcMain.handle('game:setVsync', async (e, on) => {
    if (!fromGame(e)) return null;
    gpuPrefs.vsync = on !== false;
    try { await fs.promises.mkdir(STATE_DIR, { recursive: true }); await fs.promises.writeFile(GPU_FILE, JSON.stringify({ vsync: gpuPrefs.vsync })); } catch (err) { log('gpu.json', err.message); }
    return { on: VSYNC_ON, want: gpuPrefs.vsync };
  });
  ipcMain.on('game:initialDisplay', (e, full) => { if (fromGame(e) && full) gameWin.setFullScreen(true); });

  app.on('second-instance', () => {
    const w = launcherWin || gameWin;
    if (!w) { createLauncherWindow(); return; }
    if (w.isMinimized()) w.restore();
    w.show(); w.focus();
  });
  app.on('activate', () => { if (!launcherWin && !gameWin) createLauncherWindow(); }); // macOS: click on the Dock icon
  app.on('web-contents-created', (_e, contents) => { contents.on('will-attach-webview', (e) => e.preventDefault()); });

  // (1.7.6, the low-FPS reports) the displays with their refresh rate, and the GPU Chromium uses, into launcher.log
  function logMachine() {
    try { const prim = screen.getPrimaryDisplay().id; for (const l of displayLines(screen.getAllDisplays(), prim)) flog.write(l); } catch (e) { flog.write('displays:', e); }
    try { flog.write('GPU features:', app.getGPUFeatureStatus()); } catch (e) { flog.write('GPU features:', e); }
    app.getGPUInfo('basic').then((i) => { for (const l of gpuLines(i)) flog.write(l); }, (e) => flog.write('GPU info:', e));
  }

  app.whenReady().then(async () => {
    // no menu bar on Windows; on macOS the standard app/edit/window menus (Cmd+Q, Cmd+H, copy/paste) stay available
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
    const allowed = new Set(['fullscreen', 'pointerLock', 'clipboard-sanitized-write']);
    session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(allowed.has(perm)));
    session.defaultSession.setPermissionCheckHandler((_wc, perm) => allowed.has(perm));
    logMachine();
    model.defaultDir = env('SO_LAUNCHER_DEFAULT_DIR') || defaultInstallDir({ platform: process.platform, env: process.env, home: app.getPath('home') });
    mgr = new GameManager({
      cfg, fetch: net.fetch.bind(net), stateDir: STATE_DIR, publicKey: trust.manifestPublicKey || null,
      platform: PLATFORM, launcherVersion: LAUNCHER_VERSION, defaultDir: model.defaultDir,
      protectedDirs: [app.getPath('userData')],
    });
    herc = new Hercules({
      cfg, fetch: net.fetch.bind(net), publicKey: trust.manifestPublicKey || null, platform: PLATFORM, launcherVersion: LAUNCHER_VERSION,
      lock: (root) => mgr.lock(root, false),
    });
    scanner = new HerculesScan({ platform: process.platform, log: (...a) => log(...a) });
    selfUpdater = new SelfUpdater({
      cfg, fetch: net.fetch.bind(net), stateDir: STATE_DIR, platform: PLATFORM, version: LAUNCHER_VERSION,
      execPath: process.execPath, isPackaged: app.isPackaged, log: (...a) => flogBoth(...a),
      protect: () => [model.install.dir], // never move a folder that holds the installed game
      // test runs only (a development run against the mock release server): which kind of installation to act as, and
      // the hand-over recorded to a file instead of started (the launcher still quits)
      ...(env('SO_LAUNCHER_TEST_BASE') && env('SO_LAUNCHER_TEST_INSTALL') ? { install: JSON.parse(env('SO_LAUNCHER_TEST_INSTALL')) } : {}),
      ...(env('SO_LAUNCHER_TEST_BASE') && env('SO_LAUNCHER_TEST_SELFUPDATE_SPAWN') ? { spawn: (file, args, options) => { const f = env('SO_LAUNCHER_TEST_SELFUPDATE_SPAWN'); fs.writeFileSync(/powershell/i.test(file) && args.includes('-SetupPid') ? f.replace(/(\.json)?$/, '-watch.json') : f, JSON.stringify({ file, args, options })); return null; } } : {}),
    });
    flow = new UpdateFlow({ mgr, herc, selfUpdater, launcherVersion: LAUNCHER_VERSION, log: (...a) => log(...a) });
    accessKeys = createAccessKeys({
      store: { read: async () => (await mgr.readState()).accessKeys || null, write: (v) => mgr.writeState({ accessKeys: v }) },
      log: (...a) => log(...a),
    });
    accessKeys.recover().catch((e) => log('accesskeys recover', e && e.message)); // a run that died with them off
    splash = createSplash({
      BrowserWindow, screen, uiDir: path.join(__dirname, 'ui'), log: (...a) => log(...a),
      opaque: env('SO_SPLASH_OPAQUE') != null ? env('SO_SPLASH_OPAQUE') === '1' : null,
    });
    // the tests (a development run against the local mock release server only) look at the launch from the main process
    if (DEV && env('SO_LAUNCHER_TEST_BASE')) globalThis.__soTest = { coordinator, splash, herc, scanner: () => scanner, launchRec: () => launchRec, model: () => model };
    createLauncherWindow();
    // the account first (the sign-in page is up at once); the updater runs beside it
    account.start({ skip: !!env('SO_LAUNCHER_NO_ACCOUNT') }).catch((e) => log('account start', e));
    launcherWin.webContents.once('did-finish-load', () => { push(); startup().catch((e) => { log('startup', e); set({ phase: 'error', notice: { kind: 'error', code: 'ERROR' } }); }); });
  });

  app.on('window-all-closed', () => { flog.quit('window-all-closed', 'every launcher window was closed (EXIT or the window\'s close)'); quitting = true; app.quit(); });
  // the accessibility hotkeys back before the process goes (also after an uncaught error); a hard kill is undone at
  // the next start (accessKeys.recover)
  app.on('will-quit', () => { flog.quit('will-quit', 'no reason recorded (the system or another part asked the app to quit)'); if (accessKeys) accessKeys.restoreSync('quit'); if (scanner) scanner.stop(); });
  process.on('exit', (code) => { flog.write(`EXIT code ${code}`); if (accessKeys) accessKeys.restoreSync('exit'); });
  // a crashed GPU or helper process (the game's frame rate dies with the GPU process): one line each
  app.on('child-process-gone', (_e, d) => flog.write(`child process gone: ${d.type}${d.name ? ' ' + d.name : ''} ${d.reason} (exit ${d.exitCode})`));
}
