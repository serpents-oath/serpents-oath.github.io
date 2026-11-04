#!/usr/bin/env node
'use strict';
/*
 * Studio Dashboard server. Node built-ins only.
 *  - Listens on 127.0.0.1 ONLY (never 0.0.0.0 / public interfaces).
 *  - Read-only: GET/HEAD for 3 static UI files (loaded into memory at start), /state, /events (SSE), /health.
 *    No file, exec, or write endpoints; request paths are matched exactly, never joined to a filesystem path.
 *  - Single instance per state dir: refuses to start if a healthy instance is recorded or holds the port.
 *  - Exits by itself when no session is live and no browser tab has been connected for IDLE_EXIT_MIN minutes.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { STATE_DIR, STATE_FILE, readState, writeAtomic } = require('./update-state.js');
const { running, health, SERVER_FILE, APP, readJson } = require('./launcher.js');

const BASE_PORT = Number(process.env.STUDIO_DASHBOARD_PORT) || 47821;
const HOST = '127.0.0.1';
const IDLE_EXIT_MIN = Number(process.env.STUDIO_DASHBOARD_IDLE_EXIT_MIN) || 30;
const STALE_SESSION_H = 12;
const INSTANCE = crypto.randomBytes(8).toString('hex');

const STATIC = {};
for (const [route, file, type] of [
  ['/', 'dashboard.html', 'text/html; charset=utf-8'],
  ['/dashboard.css', 'dashboard.css', 'text/css; charset=utf-8'],
  ['/dashboard.js', 'dashboard.js', 'text/javascript; charset=utf-8'],
]) STATIC[route] = { body: fs.readFileSync(path.join(__dirname, file)), type };
STATIC['/favicon.svg'] = { type: 'image/svg+xml', body: Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#141a33"/>' +
  '<path d="M22 9c-4-3-11-1-11 4s10 3 10 8-7 6-11 3" fill="none" stroke="#d8b25a" stroke-width="3" stroke-linecap="round"/></svg>') };

const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cache-Control': 'no-store',
};

let port = 0;
const clients = new Set();
let lastClientAt = Date.now();
let current = null; // { json, updatedAt }

function loadState() {
  const s = readState();
  const json = JSON.stringify({ ...s, serverNow: Date.now() });
  const changed = !current || current.updatedAt !== s.updatedAt;
  current = { json, updatedAt: s.updatedAt, state: s };
  return changed;
}

function broadcast() {
  const payload = `event: state\ndata: ${current.json}\n\n`;
  for (const res of clients) { try { res.write(payload); } catch { /* dropped */ } }
}

let pending = null;
function onFsChange() {
  if (pending) return;
  pending = setTimeout(() => { pending = null; if (loadState()) broadcast(); }, 60);
}

function send(res, status, type, body, extra = {}) {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type, 'Content-Length': Buffer.byteLength(body), ...extra });
  res.end(res.req.method === 'HEAD' ? undefined : body);
}

function handler(req, res) {
  const host = String(req.headers.host || '').toLowerCase();
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return send(res, 421, 'text/plain', 'Misdirected request'); // DNS-rebinding guard
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'text/plain', 'Method not allowed', { Allow: 'GET, HEAD' });
  const route = String(req.url || '').split('?')[0];
  if (STATIC[route]) return send(res, 200, STATIC[route].type, STATIC[route].body);
  if (route === '/state') { loadState(); return send(res, 200, 'application/json; charset=utf-8', JSON.stringify({ ...current.state, serverNow: Date.now() })); }
  if (route === '/health') return send(res, 200, 'application/json', JSON.stringify({ app: APP, instance: INSTANCE, clients: clients.size }));
  if (route === '/events') {
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive' });
    if (req.method === 'HEAD') return res.end();
    res.write('retry: 2000\n\n');
    loadState();
    res.write(`event: state\ndata: ${current.json}\n\n`);
    clients.add(res); lastClientAt = Date.now();
    req.on('close', () => { clients.delete(res); lastClientAt = Date.now(); });
    return undefined;
  }
  return send(res, 404, 'text/plain', 'Not found');
}

function writeServerFile() {
  writeAtomic(SERVER_FILE, JSON.stringify({ app: APP, pid: process.pid, port, instance: INSTANCE, url: `http://127.0.0.1:${port}/`, startedAt: Date.now() }));
}
function cleanup() {
  const info = readJson(SERVER_FILE);
  if (info && info.instance === INSTANCE) { try { fs.unlinkSync(SERVER_FILE); } catch { /* ignore */ } }
}
function shutdown() {
  cleanup();
  for (const res of clients) { try { res.end(); } catch { /* ignore */ } }
  process.exit(0);
}

function listen(server, p) {
  return new Promise((resolve, reject) => {
    const onErr = (e) => { server.removeListener('listening', onOk); reject(e); };
    const onOk = () => { server.removeListener('error', onErr); resolve(); };
    server.once('error', onErr); server.once('listening', onOk);
    server.listen(p, HOST);
  });
}

async function main() {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  if (await running()) process.exit(0); // a healthy instance already serves this project
  const server = http.createServer(handler);
  server.keepAliveTimeout = 5000;
  for (let p = BASE_PORT; p < BASE_PORT + 10; p++) {
    try { port = p; await listen(server, p); break; } catch (e) {
      port = 0;
      if (e.code !== 'EADDRINUSE') throw e;
      const h = await health(p);
      if (h && (await running())) process.exit(0); // our own instance won the race
    }
  }
  if (!port) process.exit(0);
  writeServerFile();
  loadState();

  try { fs.watch(STATE_DIR, { persistent: true }, (_e, f) => { if (!f || String(f).startsWith('state.json')) onFsChange(); }); } catch { /* fall back to polling only */ }
  fs.watchFile(STATE_FILE, { interval: 500 }, onFsChange);

  setInterval(() => { for (const res of clients) { try { res.write(': ping\n\n'); } catch { /* ignore */ } } }, 20e3).unref();
  setInterval(() => {
    const info = readJson(SERVER_FILE);
    if (!info || info.instance !== INSTANCE) { try { writeServerFile(); } catch { /* ignore */ } } // file removed by hand: restore
    if (clients.size) { lastClientAt = Date.now(); return; }
    const s = readState();
    const live = Object.values(s.sessions).some((x) => x.status !== 'ended' && Date.now() - (x.lastEventAt || 0) < STALE_SESSION_H * 3600e3);
    if (!live && Date.now() - lastClientAt > IDLE_EXIT_MIN * 60e3) shutdown();
  }, 60e3).unref();

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('SIGHUP', shutdown);
  process.on('exit', cleanup);
}

main().catch(() => { cleanup(); process.exit(0); });
