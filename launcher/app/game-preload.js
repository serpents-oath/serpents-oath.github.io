'use strict';
// The game window's shell API (window.soShell), the one js/display.js already looks for: the shell owns fullscreen
// and remembers the player's choice. `launcher: true` tells the game that the launcher keeps it up to date (so the
// game's own "a new version is out, download it" notice is not needed).
const { contextBridge, ipcRenderer } = require('electron');

// `lang` is the language chosen in the launcher (v31b: the game has no language choice of its own; js/i18n.js).
let lang = null;
try { lang = ipcRenderer.sendSync('game:lang'); } catch { /* the launcher's page stored it too ('so-launcher-lang') */ }
// `mode` is which game the launcher started: 'online' from BETA ONLINE, else 'campaign' (the game reads it in js/mode.js).
let mode = 'campaign';
try { mode = ipcRenderer.sendSync('game:mode') === 'online' ? 'online' : 'campaign'; } catch { /* campaign */ }
// `hercules`: this launch's HERCULES Anti-Cheat attestation (lib/hercules.js bootstrap), given by main.js only to the game
// window a passed launch gate opened; null otherwise (then the runtime, hercules/hercules-runtime.js, is 'unprotected' and
// shows no badge). The runtime confirms it back with herculesReady(token), once per page.
let hercules = null;
try {
  const h = ipcRenderer.sendSync('game:hercules');
  if (h && h.ok === true && typeof h.token === 'string') {
    hercules = Object.freeze({ ok: true, protocol: Number(h.protocol) || 0, version: String(h.version || ''), mode: h.mode === 'online' ? 'online' : 'campaign', token: h.token,
      gameRound: Number(h.gameRound) || null, checks: Object.freeze((Array.isArray(h.checks) ? h.checks : []).map(String)), server: h.server ? String(h.server) : null });
  }
} catch { /* an older launcher */ }
// `session` (BETA ONLINE only): the account the player signed in with in the launcher (Roy 30.10), so the game skips its
// own sign-in and goes straight to the character select (js/online/client.js reads it; storeSession sends renewed tokens
// back, null when the game signs out). Null when the launcher has none: the game shows its own sign-in then.
// (HERCULES 11.11) only with this launch's attestation: a page the launch gate did not open, or whose integrity chain broke
// (main.js `trusted`), gets no session; main.js refuses it too.
let session = null;
if (mode === 'online' && hercules) {
  try {
    const s = ipcRenderer.sendSync('game:session');
    if (s && typeof s.access_token === 'string' && typeof s.refresh_token === 'string' && s.user && typeof s.user.id === 'string') {
      session = { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: Number(s.expires_at) || 0, user: { id: s.user.id, username: typeof s.user.username === 'string' ? s.user.username : null, isAdmin: !!s.user.isAdmin } };
    }
  } catch { /* an older launcher */ }
}
// `version` is the launcher's own version (the game's "Report a bug" sends it along; js/bugreport.js).
let version = null;
try { const v = ipcRenderer.sendSync('game:version'); version = typeof v === 'string' ? v.slice(0, 40) : null; } catch { /* an older launcher */ }
// V-Sync: this run's and the chosen one (the launcher's "Unlimited (no V-Sync)", js/vsync.js)
let vsync = null;
try { const v = ipcRenderer.sendSync('game:vsync'); if (v && typeof v.on === 'boolean') vsync = { on: v.on, want: v.want !== false }; } catch { /* an older launcher */ }
// `fpsCtl` (1.7.7, vsync169): Chromium runs without its V-Sync and frame rate limit, and the game decides its frame rate
// itself (js/vsync.js: V-Sync is the game's own cap at the screen's rate). vsyncWas: the V-Sync choice the launcher kept
// before 1.7.7 (gpu.json), the game's default until the player chooses there. Null: an older launcher (then `vsync` says
// how Chromium runs, and a choice applies after a restart).
let fpsCtl = null;
try { const f = ipcRenderer.sendSync('game:fpsctl'); if (f && f.v >= 1) fpsCtl = Object.freeze({ v: Number(f.v) || 1, vsyncWas: f.vsyncWas !== false }); } catch { /* an older launcher */ }
contextBridge.exposeInMainWorld('soShell', {
  hercules,
  // no attestation (no gate, or the integrity chain failed): refused here without asking the launcher
  herculesReady: (token) => (hercules ? ipcRenderer.invoke('game:hercules-ready', String(token)) : Promise.resolve({ ok: false, code: 'NO_LAUNCH' })),
  herculesBadge: (what) => ipcRenderer.send('game:hercules-badge', what === 'shown' ? 'shown' : 'done'),
  launcher: true,
  lang: lang === 'he' || lang === 'en' || lang === 'es' ? lang : null,
  mode,
  version,
  session,
  storeSession: (s) => {
    if (!hercules) return;
    if (s === null) { ipcRenderer.send('game:session-update', null); return; }
    if (!s || typeof s.access_token !== 'string' || typeof s.refresh_token !== 'string' || !s.user) return;
    ipcRenderer.send('game:session-update', { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: Number(s.expires_at) || 0, user: { id: String(s.user.id || '') } });
  },
  setFullScreen: (on) => ipcRenderer.invoke('game:setFullScreen', !!on),
  isFullScreen: () => ipcRenderer.invoke('game:isFullScreen'),
  displayHz: () => ipcRenderer.invoke('game:displayHz'), // the screen's refresh rate (js/perfhud.js, F3)
  vsync, // { on: this run's V-Sync, want: the choice for the next start } (js/vsync.js; null: an older launcher; 1.7.7: always off, for a game build from before it)
  setVsync: (on) => ipcRenderer.invoke('game:setVsync', !!on), // -> { on, want } (1.7.7: nothing is kept; the game has fpsCtl)
  fpsCtl, // 1.7.7: { v, vsyncWas } (above)
  onFullScreen: (fn) => ipcRenderer.on('game:fullscreen', (_e, v) => fn(!!v)),
});

// Start in the display mode the player chose last time (js/display.js keeps it in localStorage 'so_display';
// fullscreen unless they picked a window), as the game does in a browser.
try { ipcRenderer.send('game:initialDisplay', localStorage.getItem('so_display') !== 'window'); } catch { /* storage blocked: windowed */ }
