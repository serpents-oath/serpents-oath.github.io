'use strict';
// The launcher's own log file (launcher 1.7.6): %APPDATA%\SerpentsOath\launcher\launcher.log on Windows,
// ~/Library/Application Support/SerpentsOath/launcher/launcher.log on macOS. Roy 13.11: after an update the launcher
// "just quits by itself"; this file says why, the next time it happens: every way the launcher exits writes one line
//   <ISO time> QUIT <where>: <why>
// (where = which exit: self-update, window-all-closed, single-instance, vsync-restart, ...), and the start writes the
// version, the exe, the displays (refresh rate) and the GPU, for the low-FPS reports.
//
// Writes are synchronous (appendFileSync): a QUIT line must be on disk before the process goes. Never throws: a log
// that cannot be written (read-only profile, full disk) costs nothing else. One file, at most maxBytes; at the start
// a bigger one becomes launcher.old.log (one generation kept). Never write tokens, e-mail addresses or passwords here.
const fs = require('fs');
const path = require('path');

const FILE = 'launcher.log';
const OLD = 'launcher.old.log';

// one value as log text: strings as they are, errors as their code + message, the rest as compact JSON
function fmt(v) {
  if (typeof v === 'string') return v;
  if (v instanceof Error) return `${v.code ? v.code + ' ' : ''}${v.message}`;
  if (v === undefined) return 'undefined';
  try { return JSON.stringify(v); } catch { return String(v); }
}
// one line: no line breaks inside (a value with a newline cannot fake a QUIT line)
const oneLine = (s) => String(s).replace(/[\r\n]+/g, ' ').slice(0, 4000);

function createLogFile({ dir, maxBytes = 1024 * 1024, now = () => new Date(), fsImpl = fs } = {}) {
  const file = path.join(dir, FILE);
  let ok = true, quitLogged = null;
  try {
    fsImpl.mkdirSync(dir, { recursive: true });
    const st = fsImpl.statSync(file, { throwIfNoEntry: false });
    if (st && st.size > maxBytes) { try { fsImpl.rmSync(path.join(dir, OLD), { force: true }); } catch {} fsImpl.renameSync(file, path.join(dir, OLD)); }
  } catch { /* still try to write below */ }

  function write(...parts) {
    if (!ok) return false;
    const line = `${now().toISOString()} ${oneLine(parts.map(fmt).join(' '))}\n`;
    try { fsImpl.appendFileSync(file, line, 'utf8'); return true; } catch { ok = false; return false; }
  }
  // the one line every exit writes; the first reason wins (a later generic one, such as will-quit, adds nothing)
  function quit(where, why) {
    if (quitLogged) return false;
    quitLogged = { where, why };
    return write(`QUIT ${where}: ${fmt(why)}`);
  }
  return { file, write, quit, quitReason: () => quitLogged };
}

// The displays as one line each: size, scale and refresh rate (Electron's screen.getAllDisplays()).
function displayLines(displays, primaryId) {
  return (displays || []).map((d) => {
    const s = d.size || d.bounds || {};
    const hz = d.displayFrequency ? `${Math.round(d.displayFrequency * 100) / 100}Hz` : '?Hz';
    return `DISPLAY ${d.id}${d.id === primaryId ? ' (primary)' : ''}: ${s.width}x${s.height} @${d.scaleFactor}x ${hz}${d.internal ? ' internal' : ''}${d.colorDepth ? ` ${d.colorDepth}bit` : ''}`;
  });
}

// app.getGPUInfo('basic') as short lines: every adapter (vendor/device ids, which is active, driver) and the
// machine model. Vendor 0x10de NVIDIA, 0x1002 AMD, 0x8086 Intel.
const VENDORS = { 0x10de: 'NVIDIA', 0x1002: 'AMD', 0x1022: 'AMD', 0x8086: 'Intel', 0x1414: 'Microsoft (software)', 0x106b: 'Apple' };
const hex = (n) => (typeof n === 'number' ? '0x' + n.toString(16).padStart(4, '0') : String(n));
function gpuLines(info) {
  if (!info || typeof info !== 'object') return ['GPU info: none'];
  const out = [];
  const devs = (info.gpuDevice || []);
  devs.forEach((g, i) => {
    out.push(`GPU ${i}${g.active ? ' (active)' : ''}: ${VENDORS[g.vendorId] || 'vendor'} ${hex(g.vendorId)} device ${hex(g.deviceId)}${g.driverVendor ? ` driver ${g.driverVendor}` : ''}${g.driverVersion ? ` ${g.driverVersion}` : ''}${g.deviceString ? ` "${g.deviceString}"` : ''}`);
  });
  if (!devs.length) out.push('GPU: no adapters listed');
  const aux = info.auxAttributes || {};
  const pick = ['glRenderer', 'glVendor', 'glVersion', 'passthroughCmdDecoder', 'canSupportThreadedTextureMailbox', 'sandboxed', 'inProcessGpu', 'optimus', 'amdSwitchable'];
  const a = pick.filter((k) => aux[k] !== undefined && aux[k] !== '').map((k) => `${k}=${aux[k]}`);
  if (a.length) out.push('GPU attributes: ' + a.join(' '));
  if (info.machineModelName) out.push(`machine: ${info.machineModelName} ${info.machineModelVersion || ''}`.trim());
  return out;
}

module.exports = { createLogFile, displayLines, gpuLines, FILE, OLD };
