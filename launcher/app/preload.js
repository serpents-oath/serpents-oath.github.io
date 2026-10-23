'use strict';
// The launcher page's only door to the system: a fixed set of named actions, checked again in main.js.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('soLauncher', {
  hello: () => ipcRenderer.invoke('launcher:hello'),
  news: () => ipcRenderer.invoke('launcher:news'),
  action: (name, arg) => ipcRenderer.invoke('launcher:action', String(name), arg == null ? null : String(arg)),
  win: (what) => ipcRenderer.send('launcher:win', String(what)),
  setLang: (l) => ipcRenderer.send('launcher:lang', String(l)),
  onModel: (fn) => ipcRenderer.on('model', (_e, m) => fn(m)),
  onWin: (fn) => ipcRenderer.on('win', (_e, s) => fn(s)),
});
