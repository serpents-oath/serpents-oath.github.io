'use strict';
// The game window's shell API (window.soShell), the one js/display.js already looks for: the shell owns fullscreen
// and remembers the player's choice. `launcher: true` tells the game that the launcher keeps it up to date (so the
// game's own "a new version is out, download it" notice is not needed).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('soShell', {
  launcher: true,
  setFullScreen: (on) => ipcRenderer.invoke('game:setFullScreen', !!on),
  isFullScreen: () => ipcRenderer.invoke('game:isFullScreen'),
  onFullScreen: (fn) => ipcRenderer.on('game:fullscreen', (_e, v) => fn(!!v)),
});

// Start in the display mode the player chose last time (js/display.js keeps it in localStorage 'so_display';
// fullscreen unless they picked a window), as the game does in a browser.
try { ipcRenderer.send('game:initialDisplay', localStorage.getItem('so_display') !== 'window'); } catch { /* storage blocked: windowed */ }
