'use strict';
// AccessKeys: while the game window is open on Windows, the Sticky Keys / Filter Keys / Toggle Keys *hotkeys* are off,
// so sprinting (Shift held and tapped: five Shift presses open the "Turn on Sticky Keys?" prompt; Right-Shift held 8 s
// opens Filter Keys; Num Lock held 5 s turns Toggle Keys on) cannot throw the player out of the game into a system
// dialog. Owner 31.10: "Disable STICKY KEYS with SHIFT so it doesn't pop up if you press it too much."
//
// Rules (the same as the long-standing advice for games, e.g. Microsoft's "Disabling Shortcut Keys in Games"):
//   - Only the hotkey flags change: SKF/FKF/TKF_HOTKEYACTIVE (0x4) and _CONFIRMHOTKEY (0x8). A feature the player has
//     switched ON (SKF_STICKYKEYSON / FKF_FILTERKEYSON / TKF_TOGGLEKEYSON, 0x1) is never touched at all: they use it.
//   - Never persisted: SystemParametersInfo(SPI_SET..., fWinIni = 0), so the change dies with the Windows session at the
//     latest, and the Settings app / registry are never written.
//   - The exact original flags come back when the game window closes, when the launcher quits (synchronously in
//     'will-quit' / 'exit'), and, if the launcher died before it could, on the next launcher start (the originals and
//     what was applied are kept in the launcher's state.json under `accessKeys`).
//   - A restore only puts a flag word back if it is still exactly what we applied; if it changed meanwhile (the player
//     changed the setting in Settings, or Windows was restarted), the current value wins and nothing is written.
//   - No native module: one hidden PowerShell process with a small Add-Type P/Invoke (user32!SystemParametersInfoW).
//     If PowerShell is missing / blocked / in Constrained Language mode it fails silently (logged only); the game is
//     never held up by it (it runs beside the game window loading).
//   - macOS / Linux: nothing (no such hotkeys).
// The browser game (no launcher) cannot reach any of this; it does not use Shift taps for anything (sprint is "hold").
const path = require('path');
const childProcess = require('child_process');

const HOTKEYACTIVE = 0x4, CONFIRMHOTKEY = 0x8, FEATURE_ON = 0x1;
const CLEAR_MASK = HOTKEYACTIVE | CONFIRMHOTKEY;
// name -> SPI_GET*, SPI_SET*, struct size in DWORDs (STICKYKEYS / TOGGLEKEYS: cbSize + dwFlags; FILTERKEYS: + 4 timings)
const FEATURES = {
  sticky: { get: 0x003A, set: 0x003B, words: 2 },
  filter: { get: 0x0032, set: 0x0033, words: 6 },
  toggle: { get: 0x0034, set: 0x0035, words: 2 },
};
const NAMES = Object.keys(FEATURES);

// the flag word we want while the game runs, or null when it must stay as it is (feature in use, or hotkey already off)
function hotkeyOffFlags(flags) {
  if (!Number.isInteger(flags) || flags < 0) return null;
  if (flags & FEATURE_ON) return null;
  if (!(flags & CLEAR_MASK)) return null;
  return (flags & ~CLEAR_MASK) >>> 0;
}

// The C# helper. Both operations re-read the struct and write back the whole struct with only dwFlags changed
// (FILTERKEYS' timings stay as they are). fWinIni is always 0: never SPIF_UPDATEINIFILE / SPIF_SENDCHANGE.
const CSHARP = `
using System; using System.Runtime.InteropServices;
public static class SOAccessKeys {
  [DllImport("user32.dll", EntryPoint = "SystemParametersInfoW", SetLastError = true)]
  static extern bool SPI(uint action, uint param, [In, Out] uint[] data, uint winIni);
  static uint[] Read(uint get, int words) { uint[] b = new uint[words]; b[0] = (uint)(words * 4); return SPI(get, (uint)(words * 4), b, 0) ? b : null; }
  // the hotkey off (only when the feature itself is off): "orig,applied" (applied = orig: nothing written), or "err"
  public static string Off(uint get, uint set, int words) {
    uint[] b = Read(get, words); if (b == null) return "err";
    uint orig = b[1];
    if ((orig & ${FEATURE_ON}u) != 0 || (orig & ${CLEAR_MASK}u) == 0) return orig + "," + orig;
    b[1] = orig & ~${CLEAR_MASK}u;
    return SPI(set, (uint)(words * 4), b, 0) ? orig + "," + b[1] : "err";
  }
  // the original back, only if the flags are still exactly what we applied: "restored" | "changed,<now>" | "err"
  public static string Back(uint get, uint set, int words, uint applied, uint orig) {
    uint[] b = Read(get, words); if (b == null) return "err";
    if (b[1] != applied) return "changed," + b[1];
    b[1] = orig;
    return SPI(set, (uint)(words * 4), b, 0) ? "restored" : "err";
  }
}`;

const u32 = (n) => {
  if (!Number.isInteger(n) || n < 0 || n > 0xFFFFFFFF) throw new Error('bad flag value ' + n);
  return String(n);
};

// The PowerShell text for one operation. op 'off': every feature; op 'back': { sticky: {orig, applied}, ... }.
// Prints one line per feature: "<name>=<result>".
function buildScript(op, saved = null) {
  const lines = ["$ErrorActionPreference = 'Stop'", 'Add-Type -TypeDefinition @"' + CSHARP + '\n"@'];
  for (const name of NAMES) {
    const f = FEATURES[name];
    if (op === 'off') lines.push(`'${name}=' + [SOAccessKeys]::Off(${f.get}, ${f.set}, ${f.words})`);
    else if (op === 'back') {
      const s = saved && saved[name];
      if (!s || s.orig === s.applied) continue;
      lines.push(`'${name}=' + [SOAccessKeys]::Back(${f.get}, ${f.set}, ${f.words}, ${u32(s.applied)}, ${u32(s.orig)})`);
    } else throw new Error('bad op ' + op);
  }
  return lines.join('\n');
}

function powershellPath(env = process.env) {
  const root = env.SystemRoot || env.windir || 'C:\\Windows';
  return path.win32.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
}

// file + args + options for child_process.execFile / execFileSync (no shell, no window, no profile, a time limit)
function buildCommand(op, saved, env = process.env) {
  const script = buildScript(op, saved);
  return {
    file: powershellPath(env),
    args: ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden',
      '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    options: { windowsHide: true, timeout: 15000, encoding: 'utf8', maxBuffer: 64 * 1024 },
    script,
  };
}

// "sticky=510,506\nfilter=126,126\n..." -> { sticky: { orig: 510, applied: 506 }, ... } (features that failed are left out)
function parseOff(stdout) {
  const out = {};
  for (const line of String(stdout || '').split(/\r?\n/)) {
    const m = /^(sticky|filter|toggle)=(\d+),(\d+)\s*$/.exec(line.trim());
    if (m) out[m[1]] = { orig: +m[2], applied: +m[3] };
  }
  return out;
}
function parseBack(stdout) {
  const out = {};
  for (const line of String(stdout || '').split(/\r?\n/)) {
    const m = /^(sticky|filter|toggle)=(restored|changed,\d+|err)\s*$/.exec(line.trim());
    if (m) out[m[1]] = m[2].split(',')[0];
  }
  return out;
}
const changedAny = (saved) => !!saved && NAMES.some((n) => saved[n] && saved[n].orig !== saved[n].applied);

const defaultExec = (file, args, options) => new Promise((resolve, reject) => {
  childProcess.execFile(file, args, options, (err, stdout, stderr) => (err ? reject(Object.assign(err, { stderr })) : resolve({ stdout, stderr })));
});
const defaultExecSync = (file, args, options) => ({ stdout: childProcess.execFileSync(file, args, { ...options, stdio: ['ignore', 'pipe', 'ignore'] }) });

// store: { read() -> saved | null, write(saved | null) } (async; main.js: state.json `accessKeys`)
function createAccessKeys({ platform = process.platform, env = process.env, exec = defaultExec, execSync = defaultExecSync, store, log = () => {} } = {}) {
  const on = platform === 'win32';
  let saved = null;      // what this run applied and has not put back yet
  let pending = null;    // the running off / back operation (they never overlap)
  let wantOff = false;   // the game window is open
  const info = { offRuns: 0, backRuns: 0, last: null, error: null };

  const run = async (op, s) => {
    const c = buildCommand(op, s, env);
    const r = await exec(c.file, c.args, c.options);
    return r && r.stdout;
  };
  const serial = (fn) => { const p = (pending || Promise.resolve()).then(fn, fn); pending = p.catch(() => {}); return p; };

  async function putBack(s, why) {
    if (!changedAny(s)) return { ok: true, nothing: true };
    info.backRuns++;
    try {
      const res = parseBack(await run('back', s));
      info.last = { op: 'back', why, res };
      log('accesskeys back', why, JSON.stringify(res));
      return { ok: true, res };
    } catch (e) {
      info.error = (e && (e.code || e.message)) || 'ERROR';
      log('accesskeys back failed', why, info.error);
      return { ok: false, error: info.error };
    }
  }

  // the launcher started: a previous run that died with the hotkeys off is put right (only where still as we left it)
  function recover() {
    if (!on || !store) return Promise.resolve({ ok: true, skipped: true });
    return serial(async () => {
      let s = null;
      try { s = await store.read(); } catch (e) { log('accesskeys state', e && e.message); }
      if (!changedAny(s)) { if (s) await store.write(null).catch(() => {}); return { ok: true, nothing: true }; }
      const r = await putBack(s, 'recover');
      if (r.ok) await store.write(null).catch(() => {});
      return r;
    });
  }

  // the game window opened
  function disable() {
    if (!on) return Promise.resolve({ ok: true, skipped: true });
    wantOff = true;
    return serial(async () => {
      if (!wantOff || saved) return { ok: true, nothing: true };
      info.offRuns++;
      let s;
      try { s = parseOff(await run('off')); } catch (e) {
        info.error = (e && (e.code || e.message)) || 'ERROR';
        log('accesskeys off failed (PowerShell unavailable or blocked?)', info.error);
        return { ok: false, error: info.error };
      }
      info.last = { op: 'off', res: s };
      log('accesskeys off', JSON.stringify(s));
      if (!changedAny(s)) return { ok: true, nothing: true, res: s };
      saved = s;
      if (store) await store.write(s).catch((e) => log('accesskeys state write', e && e.message));
      if (!wantOff) return restoreNow('closed-meanwhile'); // the window closed while we were at it
      return { ok: true, res: s };
    });
  }

  async function restoreNow(why) {
    const s = saved; if (!s) return { ok: true, nothing: true };
    const r = await putBack(s, why);
    saved = null; // tried once; a failure is retried at the next start from state.json
    if (r.ok && store) await store.write(null).catch(() => {});
    return r;
  }
  // the game window closed
  function restore(why = 'game-closed') {
    if (!on) return Promise.resolve({ ok: true, skipped: true });
    wantOff = false;
    return serial(() => restoreNow(why));
  }
  // the launcher is quitting (or the process exiting): no time for promises
  function restoreSync(why = 'quit') {
    wantOff = false;
    if (!on || !saved) return { ok: true, nothing: true };
    const s = saved; saved = null;
    info.backRuns++;
    try {
      const c = buildCommand('back', s, env);
      const res = parseBack(execSync(c.file, c.args, c.options).stdout);
      info.last = { op: 'back', why, res };
      log('accesskeys back', why, JSON.stringify(res));
      // (state.json keeps the record: the next start finds the flags no longer as applied and only clears it)
      return { ok: true, res };
    } catch (e) {
      info.error = (e && (e.code || e.message)) || 'ERROR';
      log('accesskeys back failed', why, info.error);
      return { ok: false, error: info.error };
    }
  }
  return { recover, disable, restore, restoreSync, info, get active() { return !!saved; }, get supported() { return on; } };
}

module.exports = { createAccessKeys, hotkeyOffFlags, buildScript, buildCommand, parseOff, parseBack, powershellPath, FEATURES, HOTKEYACTIVE, CONFIRMHOTKEY, FEATURE_ON };
