#!/usr/bin/env node
'use strict';
/* Stop the dashboard server — only the process that the dashboard itself recorded in server.json,
 * and only after its /health answer proves that PID is still our dashboard instance. */
const fs = require('fs');
const { running, readJson, SERVER_FILE } = require('./launcher.js');

function alive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }

(async () => {
  const info = readJson(SERVER_FILE);
  if (!info || !Number.isInteger(info.pid)) { console.log('Studio Dashboard is not running (no server.json).'); return; }
  const r = await running();
  if (!r) {
    if (!alive(info.pid)) { try { fs.unlinkSync(SERVER_FILE); } catch { /* ignore */ } console.log('Studio Dashboard was not running; removed its stale server.json.'); }
    else console.log(`Not stopping PID ${info.pid}: it does not answer as this dashboard (the PID may belong to another program now).`);
    return;
  }
  process.kill(info.pid, 'SIGTERM'); // on Windows this terminates that one process; nothing else is touched
  for (let i = 0; i < 40 && alive(info.pid); i++) await new Promise((ok) => setTimeout(ok, 50));
  if (alive(info.pid)) { console.log(`Studio Dashboard (PID ${info.pid}) did not exit yet.`); process.exitCode = 1; return; }
  try { if ((readJson(SERVER_FILE) || {}).instance === info.instance) fs.unlinkSync(SERVER_FILE); } catch { /* ignore */ }
  console.log(`Studio Dashboard stopped (PID ${info.pid}).`);
})().catch((e) => { console.error('Studio Dashboard: ' + e.message); process.exitCode = 1; });
