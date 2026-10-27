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
// `version` is the launcher's own version (the game's "Report a bug" sends it along; js/bugreport.js).
let version = null;
try { const v = ipcRenderer.sendSync('game:version'); version = typeof v === 'string' ? v.slice(0, 40) : null; } catch { /* an older launcher */ }
contextBridge.exposeInMainWorld('soShell', {
  launcher: true,
  lang: lang === 'he' || lang === 'en' ? lang : null,
  mode,
  version,
  setFullScreen: (on) => ipcRenderer.invoke('game:setFullScreen', !!on),
  isFullScreen: () => ipcRenderer.invoke('game:isFullScreen'),
  onFullScreen: (fn) => ipcRenderer.on('game:fullscreen', (_e, v) => fn(!!v)),
});

// Start in the display mode the player chose last time (js/display.js keeps it in localStorage 'so_display';
// fullscreen unless they picked a window), as the game does in a browser.
try { ipcRenderer.send('game:initialDisplay', localStorage.getItem('so_display') !== 'window'); } catch { /* storage blocked: windowed */ }
