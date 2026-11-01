'use strict';
// HerculesSplash: the HERCULES logo alone, centred, for 5 s, right before the game window opens (and only after the
// launch gate reported HERCULES ready). A separate frameless, transparent, non-resizable window with nothing in it but
// the logo (ui/splash.html): no title bar, no text, no buttons, no progress.
//   - The 5 s start when the logo is visibly on screen: the page decodes and paints the image first (it then sets its
//     title to "ready"), only then is the window shown, and the clock starts at the window's 'show'.
//   - Sized proportionally (3:2, the artwork's own shape) to the screen the launcher is on, never stretched.
//   - Transparent on Windows and macOS. Where a transparent window cannot be shown reliably (Linux, where a desktop
//     without a compositor paints it black), the same logo sits on a quiet dark backing instead; the logo keeps its alpha.
//   - Never more than one: a second call while one is up returns the same promise.
const path = require('path');

const SHOW_MS = 5000;
const LOGO_SCALE = 0.7; // the splash window (and so the logo in it) at 70% of its round-34 size, same 3:2, same centre
const READY_TIMEOUT_MS = 15000; // the logo not up by then: go on to the game without a splash (it is branding, not a check)

function splashBounds(screen, near) {
  const d = near ? screen.getDisplayMatching(near) : screen.getPrimaryDisplay();
  const wa = d.workArea;
  // about 42% of the shorter fit, at most 512 px high, then x0.7 (owner 31.10: "make the anti-cheat logo 30% smaller"):
  // about 29% of the shorter fit, at most 537 x 358 (the 768 x 512 rendition drawn smaller: crisp on 1x and 2x screens)
  let h = Math.round(LOGO_SCALE * Math.min(wa.height * 0.42, (wa.width * 0.42) / 1.5, 512));
  h = Math.max(112, h - (h % 2)); const w = Math.round(h * 1.5);
  return { x: Math.round(wa.x + (wa.width - w) / 2), y: Math.round(wa.y + (wa.height - h) / 2), width: w, height: h };
}

function createSplash({ BrowserWindow, screen, uiDir, platform = process.platform, opaque = null, showMs = SHOW_MS, log = () => {} }) {
  let current = null;
  const info = { shown: 0, last: null, current: null }; // for the tests and the log: { visibleAt, closedAt, shownMs, transparent, bounds }

  function show({ near } = {}) {
    if (current) return current;
    const solid = opaque != null ? !!opaque : platform === 'linux';
    const b = splashBounds(screen, near);
    const rec = { createdAt: Date.now(), visibleAt: null, closedAt: null, shownMs: null, transparent: !solid, bounds: b, skipped: null };
    info.current = rec;
    current = new Promise((resolve) => {
      const win = new BrowserWindow({
        ...b, show: false, frame: false, transparent: !solid, backgroundColor: solid ? '#0d0907' : '#00000000', hasShadow: false,
        resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, closable: true,
        skipTaskbar: true, alwaysOnTop: true, focusable: false, roundedCorners: false, thickFrame: false, title: 'HERCULES Anti-Cheat',
        webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: false, spellcheck: false, backgroundThrottling: false },
      });
      win.setMenuBarVisibility(false);
      win.setIgnoreMouseEvents(true); // a picture, not a window to click on
      const wc = win.webContents;
      wc.on('will-navigate', (e) => e.preventDefault());
      wc.setWindowOpenHandler(() => ({ action: 'deny' }));
      let done = false, timer = null;
      const finish = (why) => {
        if (done) return; done = true;
        clearTimeout(timer);
        rec.closedAt = Date.now(); rec.shownMs = rec.visibleAt ? rec.closedAt - rec.visibleAt : 0; if (why) rec.skipped = why;
        info.shown++; info.last = rec; info.current = null; current = null;
        if (!win.isDestroyed()) win.destroy();
        log('splash', why || 'done', rec.shownMs + 'ms');
        resolve(rec);
      };
      // 'decoded' -> show the window; 'visible' (a frame with the logo drawn on screen) -> the 5 s start
      const start = () => { if (rec.visibleAt || done) return; rec.visibleAt = Date.now(); timer = setTimeout(() => finish(null), showMs); };
      wc.on('page-title-updated', (e, title) => {
        e.preventDefault();
        if (title === 'failed') return finish('LOGO_FAILED');
        if (title === 'visible') return start();
        if (title !== 'decoded' || win.isVisible()) return;
        win.once('show', () => setTimeout(start, 1500)); // (a page that never reports its frame: count from the show)
        win.showInactive();
      });
      wc.on('render-process-gone', () => finish('CRASHED'));
      win.on('closed', () => finish(rec.visibleAt ? null : 'CLOSED'));
      setTimeout(() => { if (!rec.visibleAt) finish('TIMEOUT'); }, READY_TIMEOUT_MS);
      win.loadFile(path.join(uiDir, 'splash.html'), { query: solid ? { backing: 'dark' } : {} }).catch((e) => { log('splash load', e.message); finish('LOAD_FAILED'); });
    });
    return current;
  }
  return { show, info, get open() { return !!current; } };
}

module.exports = { createSplash, splashBounds, SHOW_MS, LOGO_SCALE };
