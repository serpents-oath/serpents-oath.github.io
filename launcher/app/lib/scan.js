'use strict';
// HERCULES Anti-Cheat: the third-party program check (Roy 11.11: "within our possibilities, the game as protected as
// possible, both logically and physically (third-party program checks)"). Main process only, user mode only: no driver,
// no native module. ONLINE only: CAMPAIGN is never scanned.
//
// What it looks at, and nothing else:
//   - the names of running programs (Windows: Win32_Process; macOS: ps; Linux: /proc), and on Windows the version info
//     (product / company) of each program file, read once per path and cached;
//   - the titles and class names of visible top-level windows (Windows), never for known everyday programs (browsers,
//     chat, streaming, editors: a tab called "Cheat Engine tutorial" is not Cheat Engine);
//   - the DLLs loaded into the launcher's own processes (the game page, the GPU process...), the running kernel drivers
//     (Windows), and whether a debugger is attached to the launcher's own processes;
//   - the launcher's own switches and environment (Node inspector, --remote-debugging-port, ELECTRON_RUN_AS_NODE,
//     NODE_OPTIONS) and whether developer tools are open on its windows.
// Everything is matched here, on the player's computer, against the signed signature list (game/hercules/
// hercules-signatures.json: listed with its SHA-256 in hercules.json and in the release's Ed25519-signed manifest, so it
// cannot be edited on disk). Nothing about the computer leaves it: only a matched signature's id goes to the server
// (main.js reportScan -> public.hercules_scan_report). The server records it for the GMs and never bans for it.
//
// Levels: 'block' = ONLINE does not start until the program is closed (and an online session that keeps running it is
// closed after policy.graceS); 'warn' = recorded only. Debug signals are 'block' in a shipped launcher and 'warn' in a
// development run (unless strict), because development and the e2e tests run with an inspector.
//
// What it cannot do (honestly): a renamed tool whose window title and version info were also changed, a tool started
// after the last check and closed before the next, a tool running as another user or elevated (its path and version info
// are not readable then; its name still is), a kernel-mode cheat, or a modified launcher. It raises the effort; the
// server's checks (server/supabase/migrations/*anticheat*.sql) stay what counts online.
const path = require('path');
const fs = require('fs');
const fsp = require('fs/promises');
const crypto = require('crypto');

const LEVELS = ['block', 'warn'];
const FIELDS = ['process', 'title', 'class', 'product', 'company', 'module', 'driver'];
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const OSES = ['win32', 'darwin', 'linux'];
const HASH_MAX = 64 * 1024 * 1024; // program files larger than this are never hashed

class ScanError extends Error { constructor(code, msg) { super(msg || code); this.code = code; } }

const re = (s, where) => {
  if (typeof s !== 'string' || !s || s.length > 600) throw new ScanError('INVALID', 'bad pattern in ' + where);
  try { return new RegExp(s, 'i'); } catch { throw new ScanError('INVALID', 'bad pattern in ' + where); }
};
const clampN = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

// hercules-signatures.json -> { list, policy, benign: [RegExp], sigs: [...], hashes: Map(sha256 -> sig) }. Throws ScanError.
function parseSignatures(bytes) {
  let j;
  try { j = JSON.parse(Buffer.isBuffer(bytes) ? bytes.toString('utf8') : String(bytes)); } catch { throw new ScanError('INVALID', 'not JSON'); }
  if (!j || j.product !== 'hercules-signatures' || j.format !== 1 || !Array.isArray(j.signatures) || j.signatures.length > 500) throw new ScanError('INVALID', 'not a signature list');
  const p = j.policy && typeof j.policy === 'object' ? j.policy : {};
  const policy = { intervalS: clampN(p.intervalS, 20, 600, 45), graceS: clampN(p.graceS, 0, 600, 60), closeOnline: p.closeOnline !== false };
  const benign = (Array.isArray(j.benign) ? j.benign : []).map((s, i) => re(s, 'benign ' + i));
  const hashes = new Map();
  const seen = new Set();
  const sigs = j.signatures.map((s, i) => {
    if (!s || !ID.test(s.id) || seen.has(s.id) || typeof s.name !== 'string' || !s.name || s.name.length > 60 || !LEVELS.includes(s.level)) throw new ScanError('INVALID', 'bad signature ' + i);
    seen.add(s.id);
    const out = { id: s.id, name: s.name, level: s.level, kind: typeof s.kind === 'string' ? s.kind.slice(0, 24) : 'tool', os: null, re: {} };
    if (s.os != null) { if (!Array.isArray(s.os) || !s.os.every((o) => OSES.includes(o))) throw new ScanError('INVALID', 'bad os in ' + s.id); out.os = s.os; }
    for (const f of FIELDS) {
      if (s[f] == null) continue;
      if (!Array.isArray(s[f]) || s[f].length > 32) throw new ScanError('INVALID', `bad ${f} in ${s.id}`);
      out.re[f] = s[f].map((x) => re(x, `${s.id}.${f}`));
    }
    if (s.sha256 != null) {
      if (!Array.isArray(s.sha256) || !s.sha256.every((h) => HEX64.test(h))) throw new ScanError('INVALID', 'bad sha256 in ' + s.id);
      for (const h of s.sha256) hashes.set(h, out);
    }
    return out;
  });
  return { list: typeof j.list === 'string' ? j.list.slice(0, 20) : null, policy, benign, sigs, hashes };
}
const EMPTY = () => ({ list: null, policy: { intervalS: 45, graceS: 60, closeOnline: true }, benign: [], sigs: [], hashes: new Map() });

const base = (p) => String(p || '').split(/[\\/]/).pop();
const any = (list, s) => !!(list && s && list.some((r) => r.test(s)));

// The signature match itself, a pure function of one snapshot:
//   snap = { procs: [{ pid, name, path, company, product, desc }], wins: [{ pid, cls, title }], mods: [name], drv: [name] }
// selfPids: the launcher's own processes (their names and windows are never matched; their DLLs are).
// Returns [{ id, name, level, kind, how }] with one entry per signature (the first way it matched).
function matchSnapshot(lists, snap, { platform = process.platform, selfPids = [] } = {}) {
  const own = new Set((selfPids || []).map(Number));
  const byPid = new Map();
  for (const p of (snap && snap.procs) || []) if (p && p.pid != null) byPid.set(Number(p.pid), p);
  const benign = (p) => !!p && any(lists.benign, base(p.name || p.path));
  const hits = [];
  for (const s of lists.sigs) {
    if (s.os && !s.os.includes(platform)) continue;
    let how = null;
    for (const p of (snap && snap.procs) || []) {
      if (!p || own.has(Number(p.pid))) continue;
      const n = base(p.name || p.path), n2 = base(p.path);
      if (any(s.re.process, n) || (n2 && n2 !== n && any(s.re.process, n2))) { how = 'process'; break; }
      if (any(s.re.product, p.product) || any(s.re.product, p.desc)) { how = 'product'; break; }
      if (any(s.re.company, p.company)) { how = 'company'; break; }
    }
    if (!how && (s.re.title || s.re.class)) {
      for (const w of (snap && snap.wins) || []) {
        if (!w || own.has(Number(w.pid)) || benign(byPid.get(Number(w.pid)))) continue;
        const t = String(w.title || '').trim();
        if (any(s.re.title, t)) { how = 'title'; break; }
        if (any(s.re.class, w.cls)) { how = 'class'; break; }
      }
    }
    if (!how && s.re.module && ((snap && snap.mods) || []).some((m) => any(s.re.module, base(m)))) how = 'module';
    if (!how && s.re.driver && ((snap && snap.drv) || []).some((d) => any(s.re.driver, d))) how = 'driver';
    if (how) hits.push({ id: s.id, name: s.name, level: s.level, kind: s.kind, how });
  }
  return hits;
}

// The launcher's own debug state (no list needed): strict -> 'block', else 'warn' (a development run).
//   { argv, execArgv, env, inspectorUrl, switches: [names the command line has], devtools: bool, attached: bool }
const DEBUG = {
  'debug-inspector': 'Node.js inspector',
  'debug-remote': 'Remote debugging (--remote-debugging-port)',
  'debug-run-as-node': 'ELECTRON_RUN_AS_NODE',
  'debug-node-options': 'NODE_OPTIONS',
  'debug-devtools': 'Developer tools',
  'debug-attached': 'A debugger attached to the game',
  'debug-preload': 'An injected library (LD_PRELOAD / DYLD_INSERT_LIBRARIES)',
};
function debugChecks(d = {}) {
  const lvl = d.strict ? 'block' : 'warn';
  const args = [...(d.argv || []), ...(d.execArgv || [])].map(String);
  const env = d.env || {};
  const sw = new Set(d.switches || []);
  const out = [];
  const hit = (id, how, level = lvl) => out.push({ id, name: DEBUG[id], level, kind: 'debug', how });
  if (d.inspectorUrl || args.some((a) => /^--inspect(-brk|-port)?(=|$)|^--debug(-brk)?(=|$)/.test(a)) || sw.has('inspect') || sw.has('inspect-brk')) hit('debug-inspector', 'switch');
  if (args.some((a) => /^--remote-debugging-(port|pipe|address)(=|$)/.test(a)) || sw.has('remote-debugging-port') || sw.has('remote-debugging-pipe')) hit('debug-remote', 'switch');
  if (env.ELECTRON_RUN_AS_NODE) hit('debug-run-as-node', 'env');
  if (env.NODE_OPTIONS && /--inspect|--debug|(^|\s)(-r|--require|--import|--loader|--experimental-loader)\b/.test(env.NODE_OPTIONS)) hit('debug-node-options', 'env');
  if (d.devtools) hit('debug-devtools', 'devtools');
  if (d.attached) hit('debug-attached', 'debugger');
  // (some overlays use these legitimately, e.g. Steam's on Linux: recorded, never blocking)
  if (env.LD_PRELOAD || env.DYLD_INSERT_LIBRARIES) hit('debug-preload', 'env', 'warn');
  return out;
}

// ---------------------------------------------------------------- collectors (one snapshot of the computer)
// Windows: one PowerShell process for the whole online session (started on the first scan, closed when the game
// closes): the C# helper (windows, debugger) compiles once, program version info is cached per path. Each scan is one
// request line (the launcher's own pids) and one JSON line back.
const PS_SCRIPT = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch {}
$soh = $false
try {
Add-Type -TypeDefinition @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class SoHercules {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint a, bool i, int pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll")] static extern bool CheckRemoteDebuggerPresent(IntPtr h, ref bool d);
  public static List<string> Windows() {
    var r = new List<string>();
    EnumProc f = delegate (IntPtr h, IntPtr l) {
      if (!IsWindowVisible(h)) return true;
      var t = new StringBuilder(256); GetWindowText(h, t, 256);
      if (t.Length == 0) return true;
      var c = new StringBuilder(128); GetClassName(h, c, 128);
      uint p; GetWindowThreadProcessId(h, out p);
      r.Add(p + "\t" + c.ToString() + "\t" + t.ToString());
      return true;
    };
    EnumWindows(f, IntPtr.Zero); GC.KeepAlive(f);
    return r;
  }
  public static bool Debugged(int pid) {
    IntPtr h = OpenProcess(0x1000, false, pid);
    if (h == IntPtr.Zero) return false;
    bool d = false; CheckRemoteDebuggerPresent(h, ref d); CloseHandle(h); return d;
  }
}
"@
$soh = $true
} catch {}
try { Add-Type -AssemblyName System.ServiceProcess } catch {}
$vi = @{}
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null -or $line -eq 'quit') { break }
  $own = @($line -split ',' | Where-Object { $_ -match '^\d+$' } | ForEach-Object { [int]$_ })
  $procs = New-Object System.Collections.ArrayList
  $list = $null
  try { $list = @(Get-CimInstance Win32_Process -Property ProcessId,Name,ExecutablePath | ForEach-Object { ,@($_.ProcessId, $_.Name, $_.ExecutablePath) }) } catch {}
  if (-not $list) { $list = @(Get-Process | ForEach-Object { ,@($_.Id, ($_.ProcessName + '.exe'), $null) }) }
  foreach ($p in $list) {
    $x = $p[2]; $v = @($null, $null, $null)
    if ($x) {
      if (-not $vi.ContainsKey($x)) { try { $f = [Diagnostics.FileVersionInfo]::GetVersionInfo($x); $vi[$x] = @($f.CompanyName, $f.ProductName, $f.FileDescription) } catch { $vi[$x] = @($null, $null, $null) } }
      $v = $vi[$x]
    }
    [void]$procs.Add(@($p[0], $p[1], $x, $v[0], $v[1], $v[2]))
  }
  $wins = New-Object System.Collections.ArrayList
  $dbg = New-Object System.Collections.ArrayList
  if ($soh) {
    try { foreach ($w in [SoHercules]::Windows()) { [void]$wins.Add($w) } } catch {}
    foreach ($i in $own) { try { if ([SoHercules]::Debugged($i)) { [void]$dbg.Add($i) } } catch {} }
  }
  $mods = New-Object System.Collections.ArrayList
  foreach ($i in $own) { try { foreach ($m in (Get-Process -Id $i).Modules) { [void]$mods.Add($m.ModuleName) } } catch {} }
  $drv = New-Object System.Collections.ArrayList
  try { foreach ($d in [System.ServiceProcess.ServiceController]::GetDevices()) { if ($d.Status -eq 'Running') { [void]$drv.Add($d.ServiceName) } } } catch {}
  $o = @{ procs = $procs; wins = $wins; mods = $mods; drv = $drv; dbg = $dbg; soh = $soh }
  [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 4))
  [Console]::Out.WriteLine('##SOH-END##')
  [Console]::Out.Flush()
}
`;
// the JSON PowerShell printed -> a snapshot
function parseWinSnapshot(text) {
  let j;
  try { j = JSON.parse(text); } catch { throw new ScanError('COLLECT', 'unreadable answer'); }
  const arr = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
  const procs = arr(j.procs).filter(Array.isArray).map((p) => ({ pid: Number(p[0]), name: p[1] || '', path: p[2] || null, company: p[3] || null, product: p[4] || null, desc: p[5] || null }));
  const wins = arr(j.wins).map((w) => String(w).split('\t')).map(([pid, cls, ...t]) => ({ pid: Number(pid), cls: cls || '', title: t.join('\t') }));
  return { procs, wins, mods: arr(j.mods).map(String), drv: arr(j.drv).map(String), dbg: arr(j.dbg).map(Number), helper: j.soh !== false };
}

function winCollector({ spawn = require('child_process').spawn, log = () => {}, timeoutMs = 15000, firstTimeoutMs = 40000, setPriority } = {}) {
  let child = null, buf = '', waiting = null, served = 0;
  const encoded = Buffer.from(PS_SCRIPT, 'utf16le').toString('base64');
  const exe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  function start() {
    child = spawn(exe, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    served = 0; buf = '';
    try { (setPriority || require('os').setPriority)(child.pid, 10); } catch { /* best effort: below normal */ }
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      buf += d;
      if (buf.length > 8 * 1024 * 1024) { stop(); return; }
      const k = buf.indexOf('##SOH-END##');
      if (k >= 0 && waiting) { const text = buf.slice(0, k); buf = buf.slice(k + 11).replace(/^\r?\n/, ''); const w = waiting; waiting = null; w.ok(text); }
    });
    const gone = (why) => { log('scan helper', why); child = null; if (waiting) { const w = waiting; waiting = null; w.fail(new ScanError('COLLECT', 'the helper stopped')); } };
    child.on('exit', () => gone('exit'));
    child.on('error', (e) => gone('error ' + e.code));
    child.stdin.on('error', () => {});
  }
  function stop() { if (child) { try { child.stdin.end('quit\n'); } catch { /* gone */ } const c = child; child = null; setTimeout(() => { try { c.kill(); } catch { /* gone */ } }, 2000).unref?.(); } }
  async function collect(pids) {
    if (waiting) throw new ScanError('BUSY', 'a scan is running');
    if (!child) start();
    const first = served === 0;
    const text = await new Promise((ok, fail) => {
      const t = setTimeout(() => { waiting = null; stop(); fail(new ScanError('TIMEOUT', 'the helper did not answer')); }, first ? firstTimeoutMs : timeoutMs);
      waiting = { ok: (v) => { clearTimeout(t); ok(v); }, fail: (e) => { clearTimeout(t); fail(e); } };
      try { child.stdin.write((pids || []).filter((p) => Number.isInteger(p) && p > 0).join(',') + '\n'); } catch (e) { clearTimeout(t); waiting = null; fail(new ScanError('COLLECT', e.message)); }
    });
    served++;
    return parseWinSnapshot(text);
  }
  return { collect, stop, script: PS_SCRIPT };
}

// macOS: `ps` (the full program path in comm); a traced own process (P_TRACED 0x800 in ps' flags). No window titles:
// reading other apps' windows needs the Screen Recording permission, which the launcher does not ask for.
function macCollector({ execFile = require('child_process').execFile } = {}) {
  const run = (args) => new Promise((ok, fail) => execFile('/bin/ps', args, { timeout: 10000, maxBuffer: 8 * 1024 * 1024 }, (e, out) => (e ? fail(new ScanError('COLLECT', e.message)) : ok(String(out)))));
  async function collect(pids) {
    const out = await run(['-axo', 'pid=,comm=']);
    const procs = out.split('\n').map((l) => /^\s*(\d+)\s+(.+?)\s*$/.exec(l)).filter(Boolean).map((m) => ({ pid: +m[1], name: base(m[2]), path: m[2] }));
    const dbg = [];
    const own = (pids || []).filter((p) => Number.isInteger(p) && p > 0);
    if (own.length) {
      try {
        for (const l of (await run(['-o', 'pid=,flags=', '-p', own.join(',')])).split('\n')) {
          const m = /^\s*(\d+)\s+([0-9a-f]+)/i.exec(l);
          if (m && (parseInt(m[2], 16) & 0x800)) dbg.push(+m[1]);
        }
      } catch { /* one of them is gone */ }
    }
    return { procs, wins: [], mods: [], drv: [], dbg };
  }
  return { collect, stop() {} };
}

// Linux: /proc (names, program paths, the libraries mapped into our own processes, TracerPid)
function linuxCollector({ proc = '/proc' } = {}) {
  async function collect(pids) {
    const procs = [];
    for (const d of await fsp.readdir(proc).catch(() => [])) {
      if (!/^\d+$/.test(d)) continue;
      let name = null, exe = null;
      try { name = (await fsp.readFile(path.join(proc, d, 'comm'), 'utf8')).trim(); } catch { continue; }
      try { exe = await fsp.readlink(path.join(proc, d, 'exe')); } catch { /* another user's */ }
      procs.push({ pid: +d, name, path: exe });
    }
    const mods = new Set(), dbg = [];
    for (const p of pids || []) {
      try {
        const st = await fsp.readFile(path.join(proc, String(p), 'status'), 'utf8');
        const t = /TracerPid:\s*(\d+)/.exec(st);
        if (t && +t[1] !== 0) dbg.push(p);
      } catch { /* gone */ }
      try { for (const l of (await fsp.readFile(path.join(proc, String(p), 'maps'), 'utf8')).split('\n')) { const m = /\s(\/\S+\.so[^\s/]*)$/.exec(l); if (m) mods.add(base(m[1])); } } catch { /* gone */ }
    }
    return { procs, wins: [], mods: [...mods], drv: [], dbg };
  }
  return { collect, stop() {} };
}

function collectorFor(platform, o = {}) {
  if (platform === 'win32') return winCollector(o);
  if (platform === 'darwin') return macCollector(o);
  if (platform === 'linux') return linuxCollector(o);
  return { async collect() { throw new ScanError('UNSUPPORTED', platform); }, stop() {} };
}

// ---------------------------------------------------------------- the scanner
class HerculesScan {
  // opts: { platform, collector, lists (parseSignatures), log, hashFile(path) -> hex }
  constructor(o = {}) {
    this.platform = o.platform || process.platform;
    this.collector = o.collector || collectorFor(this.platform, { log: o.log });
    this.lists = o.lists || EMPTY();
    this.log = o.log || (() => {});
    this.hashFile = o.hashFile || hashFile;
    this.hashCache = new Map(); // path -> { size, mtimeMs, sha }
    this.busy = null;
    this.stats = { scans: 0, lastMs: 0, maxMs: 0 };
  }
  setLists(lists) { this.lists = lists || EMPTY(); }
  // one check: { ok, error, hits, block, warn, ms }. debug: debugChecks()' input. A collector failure is not a hit: the
  // debug checks still run, and the caller decides (main.js reports it as 'scan-unavailable').
  scan(o = {}) {
    if (this.busy) return this.busy;
    this.busy = this.scanNow(o).finally(() => { this.busy = null; });
    return this.busy;
  }
  async scanNow({ pids = [], debug = null } = {}) {
    const t0 = Date.now();
    let snap = null, error = null;
    try { snap = await this.collector.collect(pids); } catch (e) { error = e.code || 'COLLECT'; this.log('scan collect', e.code, e.message); }
    const hits = debug ? debugChecks({ ...debug, attached: debug.attached || !!(snap && snap.dbg && snap.dbg.length) }) : [];
    if (snap) {
      hits.push(...matchSnapshot(this.lists, snap, { platform: this.platform, selfPids: pids }));
      if (this.lists.hashes.size) hits.push(...await this.hashHits(snap, pids));
    }
    const seen = new Map();
    for (const h of hits) { const k = seen.get(h.id); if (!k || (k.level === 'warn' && h.level === 'block')) seen.set(h.id, h); }
    const all = [...seen.values()];
    const ms = Date.now() - t0;
    this.stats.scans++; this.stats.lastMs = ms; this.stats.maxMs = Math.max(this.stats.maxMs, ms);
    return { ok: !error, error, hits: all, block: all.filter((h) => h.level === 'block'), warn: all.filter((h) => h.level === 'warn'), ms, helper: snap ? snap.helper !== false : null };
  }
  // program files hashed only when the list has hashes; each path once (again only when its size or time changed)
  async hashHits(snap, pids) {
    const own = new Set(pids), out = [], done = new Set();
    for (const p of snap.procs) {
      if (!p.path || own.has(p.pid) || done.has(p.path)) continue;
      done.add(p.path);
      if (/^[a-z]:\\windows\\/i.test(p.path)) continue;
      try {
        const st = await fsp.stat(p.path);
        if (!st.isFile() || st.size > HASH_MAX) continue;
        let c = this.hashCache.get(p.path);
        if (!c || c.size !== st.size || c.mtimeMs !== st.mtimeMs) { c = { size: st.size, mtimeMs: st.mtimeMs, sha: await this.hashFile(p.path) }; this.hashCache.set(p.path, c); }
        const s = this.lists.hashes.get(c.sha);
        if (s && (!s.os || s.os.includes(this.platform)) && !out.some((h) => h.id === s.id)) out.push({ id: s.id, name: s.name, level: s.level, kind: s.kind, how: 'hash' });
      } catch { /* not readable */ }
    }
    return out;
  }
  stop() { try { this.collector.stop(); } catch { /* gone */ } }
}

function hashFile(p) {
  return new Promise((ok, fail) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(p).on('error', fail).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex')));
  });
}

// the warning shown over the game window when a blocked program is found during ONLINE play (he / en / es)
const TEXT = {
  en: { title: 'HERCULES Anti-Cheat', msg: 'A program that is not allowed while playing online is running: {names}.', detail: 'Close it now. If it is still running in {s} seconds, the online game will close. HERCULES checks only for the names of known cheat tools; nothing but the name of a matched tool is sent.', ok: 'OK' },
  he: { title: 'HERCULES Anti-Cheat', msg: 'פועלת תוכנה שאסורה בזמן משחק אונליין: {names}.', detail: 'סגרו אותה עכשיו. אם היא עדיין תפעל בעוד {s} שניות, משחק האונליין ייסגר. HERCULES בודק רק שמות של כלי רמאות מוכרים; שום דבר לא נשלח מלבד שם הכלי שזוהה.', ok: 'אישור' },
  es: { title: 'HERCULES Anti-Cheat', msg: 'Se está ejecutando un programa que no está permitido mientras juegas online: {names}.', detail: 'Ciérralo ahora. Si sigue abierto dentro de {s} segundos, el juego online se cerrará. HERCULES solo busca los nombres de herramientas de trampas conocidas; no se envía nada salvo el nombre de la herramienta detectada.', ok: 'Aceptar' },
};
function warnText(lang, names, s) {
  const t = TEXT[lang] || TEXT.en;
  const f = (x) => x.replace('{names}', names).replace('{s}', String(s));
  return { title: t.title, message: f(t.msg), detail: f(t.detail), ok: t.ok };
}

module.exports = { HerculesScan, parseSignatures, matchSnapshot, debugChecks, parseWinSnapshot, collectorFor, winCollector, linuxCollector, macCollector, warnText, ScanError, EMPTY, DEBUG, PS_SCRIPT };
