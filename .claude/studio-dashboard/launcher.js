'use strict';
/*
 * Start the dashboard server once (detached) and open the browser once.
 *  - A healthy server recorded in server.json is reused, never duplicated.
 *  - A start lock (directory) serialises two sessions starting at the same moment.
 *  - The browser is opened only when no dashboard tab is connected, and at most once per 60 s.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { STATE_DIR, writeAtomic, sleepMs } = require('./update-state.js');

const SERVER_FILE = path.join(STATE_DIR, 'server.json');
const START_LOCK = path.join(STATE_DIR, 'server-start.lock');
const OPEN_FILE = path.join(STATE_DIR, 'browser-open.json');
const APP = 'serpents-oath-studio-dashboard';

function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }

function health(port, timeoutMs = 600) {
  return new Promise((resolve) => {
    if (!port) return resolve(null);
    const req = http.get({ host: '127.0.0.1', port, path: '/health', timeout: timeoutMs, headers: { Host: `127.0.0.1:${port}` } }, (res) => {
      let b = ''; res.setEncoding('utf8');
      res.on('data', (c) => { b += c; if (b.length > 4096) req.destroy(); });
      res.on('end', () => { try { const j = JSON.parse(b); resolve(j && j.app === APP ? j : null); } catch { resolve(null); } });
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(null));
  });
}

/** Returns {url, port, instance, clients} of the running dashboard for THIS state dir, or null. */
async function running() {
  const info = readJson(SERVER_FILE);
  if (!info || !info.port) return null;
  const h = await health(info.port);
  if (!h || h.instance !== info.instance) return null;
  return { ...info, clients: h.clients };
}

function openBrowser(url) {
  if (process.env.STUDIO_DASHBOARD_NO_OPEN === '1') return false;
  const opts = { detached: true, stdio: 'ignore', windowsHide: true };
  let child;
  try {
    if (process.env.STUDIO_DASHBOARD_TEST_OPENER) child = spawn(process.execPath, [process.env.STUDIO_DASHBOARD_TEST_OPENER, url], opts);
    else if (process.platform === 'win32') child = spawn('cmd.exe', ['/d', '/s', '/c', `start "" "${url}"`], { ...opts, windowsVerbatimArguments: true });
    else if (process.platform === 'darwin') child = spawn('open', [url], opts);
    else child = spawn('xdg-open', [url], opts);
    child.on('error', () => {});
    child.unref();
    return true;
  } catch { return false; }
}

function maybeOpen(url, clients, force) {
  if (process.env.STUDIO_DASHBOARD_NO_OPEN === '1') return false;
  if (!force && clients > 0) return false; // a dashboard tab is already connected: no duplicate tab
  const last = readJson(OPEN_FILE);
  if (!force && last && Date.now() - last.at < 60e3) return false; // another session just opened it
  try { writeAtomic(OPEN_FILE, JSON.stringify({ at: Date.now(), url })); } catch { /* ignore */ }
  return openBrowser(url);
}

function lock() {
  const deadline = Date.now() + 4000;
  for (;;) {
    try { fs.mkdirSync(START_LOCK); return true; } catch (e) {
      if (e.code === 'ENOENT') { fs.mkdirSync(STATE_DIR, { recursive: true }); continue; }
      if (e.code !== 'EEXIST') return false;
      try { if (Date.now() - fs.statSync(START_LOCK).mtimeMs > 10e3) { fs.rmdirSync(START_LOCK); continue; } } catch { /* ignore */ }
      if (Date.now() > deadline) return false;
      sleepMs(50);
    }
  }
}
function unlock() { try { fs.rmdirSync(START_LOCK); } catch { /* ignore */ } }

async function ensureServer({ open = true, force = false, quiet = false } = {}) {
  const log = quiet ? () => {} : (m) => console.log(m);
  let r = await running();
  if (r) {
    const opened = open && maybeOpen(r.url, r.clients, force);
    log(`Studio Dashboard already running: ${r.url}${opened ? ' (opened in browser)' : r.clients ? ' (already open in a browser tab)' : ''}`);
    return { ...r, started: false, opened };
  }
  if (!lock()) { log('Studio Dashboard: another session is starting it; try again in a moment.'); return null; }
  try {
    r = await running(); // re-check under the lock
    let started = false;
    if (!r) {
      const child = spawn(process.execPath, [path.join(__dirname, 'dashboard-server.js')], {
        detached: true, stdio: 'ignore', windowsHide: true, env: process.env, cwd: __dirname,
      });
      child.on('error', () => {});
      child.unref();
      started = true;
      for (let i = 0; i < 40 && !r; i++) { await new Promise((ok) => setTimeout(ok, 75)); r = await running(); }
    }
    if (!r) { log('Studio Dashboard: server did not come up (see README troubleshooting).'); return null; }
    const opened = open && maybeOpen(r.url, r.clients, force);
    log(`Studio Dashboard ${started ? 'started' : 'already running'}: ${r.url}${opened ? ' (opened in browser)' : ''}`);
    return { ...r, started, opened };
  } finally { unlock(); }
}

module.exports = { ensureServer, running, health, SERVER_FILE, APP, readJson };
