'use strict';
// The launcher updates itself (launcher 1.4.0+). Roy: "If I choose to install the new launcher, it should install
// through UPDATE and then restart the existing launcher by itself, and the new one comes up."
//
// The signed release manifest carries the launcher packages of launcher.latest with their size and SHA-256
// (manifest.js launcher.assets). One click on "Update launcher":
//   1. pick the package for this platform and this kind of installation (detectInstall):
//        win-setup     installed by SerpentsOath-Setup.exe (Uninstall.exe next to the exe)  -> SerpentsOath-Setup.exe
//        win-portable  running from the unpacked portable ZIP                                 -> SerpentsOath-Launcher.zip
//        mac-app       "The Serpent's Oath.app" in a folder the player can write to           -> SerpentsOath-Launcher-Mac(-Intel).zip
//   2. download it into the launcher's state folder (resumable, progress), check size + SHA-256 against the manifest;
//   3. get it ready while the old launcher still runs (a ZIP is unpacked next to the old files and checked);
//   4. hand over to something that outlives the launcher, then the launcher quits:
//        win-setup     the setup itself, silent: /S /RELAUNCH /D=<this folder> (it waits for the launcher's exe to be
//                      free, upgrades in place, keeps the shortcuts the player has, starts the new launcher)
//        win-portable  a small PowerShell script: waits for the exit, moves each top-level item of the new launcher in
//                      (the old one to a backup first), rolls everything back if any move fails, starts the launcher
//        mac-app       a small sh script: the same with the .app bundle, then `open`
// Nothing of the old launcher is touched before step 4, and the scripts restore it if the new one cannot be put in
// place, so the player is never left without a working launcher. Anything this cannot do (no package for this platform,
// a read-only location such as the DMG or App Translocation, a development run) says why and the page offers the
// website's download instead.
const EventEmitter = require('events');
const path = require('path');
const fs = require('fs');
const fsp = require('fs/promises');
const { downloadFile, withRetry } = require('./http');
const { exists, rmrf, renameRetry, freeBytes, probeWritable } = require('./fsutil');
const { extractZip } = require('./unzip');

class SelfUpdateError extends Error {
  constructor(msg, code, extra = {}) { super(msg); this.code = code; Object.assign(this, extra); }
}

const UPDATE_DIR = 'update';          // under the launcher's state folder (userData/launcher/update)
const RESULT = 'self-update-result.txt'; // what the hand-over did: ok | rolled-back | busy (scripts); ok | busy | failed (setup, its watch)
const NEW_DIR = '.so-update-new';     // win-portable: the new launcher, unpacked inside the launcher folder
const OLD_DIR = '.so-update-old';     // win-portable: the old launcher's items while they are being replaced
const MAC_STAGE = '.so-launcher-update'; // mac-app: next to the .app bundle (same volume, so the swap is a rename)
const SETUP_LOG = 'setup-update.log';   // win-setup: what the silent setup did (written by launcher-setup.nsi)

// Which kind of launcher installation is running? Pure (fs is passed in) so the tests can ask for every platform.
// Returns { kind: 'win-setup' | 'win-portable' | 'mac-app' | 'unsupported', assetKind, appDir, bundle, reason }.
function detectInstall({ platform, execPath, isPackaged = true, existsSync = fs.existsSync }) {
  const os = String(platform).split('-')[0];
  if (!isPackaged) return { kind: 'unsupported', reason: 'DEV' };
  if (os === 'win32') {
    const appDir = path.win32.dirname(execPath);
    // the setup writes Uninstall.exe into its install folder (installer/launcher-setup.nsi); the portable ZIP has none
    if (existsSync(path.win32.join(appDir, 'Uninstall.exe'))) return { kind: 'win-setup', assetKind: 'setup', appDir, exe: execPath };
    return { kind: 'win-portable', assetKind: 'zip', appDir, exe: execPath };
  }
  if (os === 'darwin') {
    const m = /^(.*\.app)\/Contents\/MacOS\/[^/]+$/.exec(execPath);
    if (!m) return { kind: 'unsupported', reason: 'NOT_A_BUNDLE' };
    const bundle = m[1];
    // opened straight from the DMG / a mounted volume, or moved there by App Translocation (a read-only random path):
    // there is nothing to replace in place
    if (bundle.includes('/AppTranslocation/') || bundle.startsWith('/Volumes/')) return { kind: 'unsupported', reason: 'READONLY', bundle };
    return { kind: 'mac-app', assetKind: 'zip', bundle, appDir: path.posix.dirname(bundle) };
  }
  return { kind: 'unsupported', reason: 'PLATFORM' };
}

// The package for this platform and installation kind from the manifest's launcher block, or null.
function selectAsset(launcher, platform, assetKind) {
  const a = launcher && launcher.assets && launcher.assets[platform];
  return (a && assetKind && a[assetKind]) || null;
}

// ---------- the hand-over scripts ----------
const shq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
// PowerShell single-quoted literal (it also treats the typographic single quotes as quote marks)
const psq = (s) => `'${String(s).replace(/['\u2018\u2019\u201A\u201B]/g, (c) => c + c)}'`;

// spec: { pid, pairs: [{ src, dst, bak }], backupRoot, lockFile?, relaunch: [cmd, ...args], cleanup: [dirs], log, result,
//         waitSeconds?, after?: [[cmd, ...args]] (run on the new files when the swap worked) }
function posixSwapScript(spec) {
  const L = [];
  const tries = Math.round((spec.waitSeconds || 120) * 2);
  L.push('#!/bin/sh', "# The Serpent's Oath: launcher self-update hand-over (written by the launcher, lib/selfupdate.js)");
  L.push(`LOG=${shq(spec.log)}`, `RESULT=${shq(spec.result)}`);
  L.push(`log() { printf '%s %s\\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$*" >> "$LOG" 2>/dev/null; }`);
  L.push(`mvr() { n=0; while [ $n -lt ${Number(spec.moveTries) || 20} ]; do mv -- "$1" "$2" 2>>"$LOG" && return 0; n=$((n+1)); sleep 0.5; done; return 1; }`);
  L.push(`log "waiting for the launcher (pid ${spec.pid}) to quit"`);
  L.push(`i=0; while kill -0 ${Number(spec.pid)} 2>/dev/null; do i=$((i+1)); if [ $i -ge ${tries} ]; then log "the launcher did not quit; nothing changed"; echo busy > "$RESULT"; exit 1; fi; sleep 0.5; done`);
  L.push('ST=ok', `mkdir -p ${shq(spec.backupRoot)} || ST=fail`);
  spec.pairs.forEach((p, i) => {
    L.push(`if [ "$ST" = ok ] && { [ -e ${shq(p.dst)} ] || [ -L ${shq(p.dst)} ]; }; then if mvr ${shq(p.dst)} ${shq(p.bak)}; then M${i}=1; else ST=fail; fi; fi`);
    L.push(`if [ "$ST" = ok ]; then if [ -e ${shq(p.dst)} ]; then ST=fail; elif mvr ${shq(p.src)} ${shq(p.dst)}; then P${i}=1; else ST=fail; fi; fi`);
  });
  L.push('if [ "$ST" != ok ]; then', '  log "the new launcher could not be put in place: restoring the old one"');
  [...spec.pairs.keys()].reverse().forEach((i) => {
    const p = spec.pairs[i];
    L.push(`  if [ "$P${i}" = 1 ]; then mvr ${shq(p.dst)} ${shq(p.src)}; fi`);
    L.push(`  if [ "$M${i}" = 1 ]; then mvr ${shq(p.bak)} ${shq(p.dst)}; fi`);
  });
  L.push('  echo rolled-back > "$RESULT"', 'else');
  for (const a of spec.after || []) L.push(`  ${a.map(shq).join(' ')} >>"$LOG" 2>&1 || true`);
  L.push('  echo ok > "$RESULT"', '  log "new launcher in place"', 'fi');
  L.push(`${spec.relaunch.map(shq).join(' ')} >>"$LOG" 2>&1 &`);
  L.push('if [ "$ST" = ok ]; then');
  for (const d of spec.cleanup || []) L.push(`  rm -rf -- ${shq(d)}`);
  L.push('fi', 'exit 0', '');
  return L.join('\n');
}

function powershellSwapScript(spec) {
  const L = [];
  L.push("# The Serpent's Oath: launcher self-update hand-over (written by the launcher, lib/selfupdate.js)");
  L.push(`$Log = ${psq(spec.log)}`, `$Result = ${psq(spec.result)}`);
  L.push("function Log([string]$m) { try { Add-Content -LiteralPath $Log -Value ((Get-Date).ToString('o') + ' ' + $m) -Encoding UTF8 } catch {} }");
  L.push('function MoveRetry([string]$a, [string]$b) {',
    `  for ($n = 0; $n -lt ${Number(spec.moveTries) || 40}; $n++) { try { [System.IO.Directory]::Move($a, $b); return $true } catch { Log ("move failed: " + $a + ": " + $_.Exception.Message); Start-Sleep -Milliseconds 500 } }`,
    '  return $false', '}');
  L.push(`$LauncherPid = ${Number(spec.pid)}`);
  L.push(`Log "waiting for the launcher (pid $LauncherPid) to quit"`);
  L.push('$p = Get-Process -Id $LauncherPid -ErrorAction SilentlyContinue');
  L.push(`if ($p -and -not $p.WaitForExit(${(spec.waitSeconds || 120) * 1000})) { Log 'the launcher did not quit; nothing changed'; Set-Content -LiteralPath $Result -Value 'busy'; exit 1 }`);
  if (spec.lockFile) {
    // the launcher's helper processes run from the same exe: wait until nothing holds it
    L.push(`$Lock = ${psq(spec.lockFile)}`);
    L.push('for ($n = 0; $n -lt 120; $n++) { try { $f = [System.IO.File]::Open($Lock, "Open", "ReadWrite", "None"); $f.Close(); break } catch { Start-Sleep -Milliseconds 500 } }');
  }
  L.push('$ok = $true');
  L.push(`try { New-Item -ItemType Directory -Force -Path ${psq(spec.backupRoot)} -ErrorAction Stop | Out-Null } catch { $ok = $false }`);
  L.push('$pairs = @(');
  L.push(spec.pairs.map((p) => `  @{ src = ${psq(p.src)}; dst = ${psq(p.dst)}; bak = ${psq(p.bak)}; moved = $false; placed = $false }`).join(',\n'));
  L.push(')');
  L.push('foreach ($x in $pairs) {', '  if (-not $ok) { break }',
    '  if (Test-Path -LiteralPath $x.dst) { if (MoveRetry $x.dst $x.bak) { $x.moved = $true } else { $ok = $false; break } }',
    '  if (Test-Path -LiteralPath $x.dst) { $ok = $false; break }',
    '  if (MoveRetry $x.src $x.dst) { $x.placed = $true } else { $ok = $false; break }', '}');
  L.push('if (-not $ok) {', "  Log 'the new launcher could not be put in place: restoring the old one'",
    '  for ($k = $pairs.Count - 1; $k -ge 0; $k--) { $x = $pairs[$k]',
    '    if ($x.placed) { MoveRetry $x.dst $x.src | Out-Null }',
    '    if ($x.moved) { MoveRetry $x.bak $x.dst | Out-Null } }',
    "  Set-Content -LiteralPath $Result -Value 'rolled-back'",
    '} else {', "  Set-Content -LiteralPath $Result -Value 'ok'", "  Log 'new launcher in place'", '}');
  const [cmd, ...args] = spec.relaunch;
  L.push(`try { Start-Process -FilePath ${psq(cmd)}${args.length ? ` -ArgumentList ${args.map(psq).join(',')}` : ''} -WorkingDirectory ${psq(path.win32.dirname(cmd))} } catch { Log ("could not start the launcher: " + $_.Exception.Message) }`);
  L.push('if ($ok) {');
  for (const d of spec.cleanup || []) L.push(`  Remove-Item -LiteralPath ${psq(d)} -Recurse -Force -ErrorAction SilentlyContinue`);
  L.push('}', 'exit 0', '');
  return L.join('\r\n');
}

// win-setup (launcher 1.7.6): the watch script that supervises the silent setup. Run hidden, detached, with
// -SetupPid <pid>. It waits for the setup to end (15 minutes at most), records 'failed' when the setup left no result
// (killed, crashed, never got going), and then makes sure a launcher comes up: the setup starts one itself (the new one,
// or the old one when it failed), so it waits 20 s for a process running the launcher's exe and starts it only if none.
// spec: { exe, log, result, setupLog, waitSeconds? }
function setupWatchScript(spec) {
  const L = [];
  L.push('param([int]$SetupPid = 0)');
  L.push("# The Serpent's Oath: watch over the launcher's silent setup (written by the launcher, lib/selfupdate.js)");
  L.push(`$Log = ${psq(spec.log)}`, `$Result = ${psq(spec.result)}`, `$Exe = ${psq(spec.exe)}`);
  L.push("function Log([string]$m) { try { Add-Content -LiteralPath $Log -Value ((Get-Date).ToString('o') + ' watch: ' + $m) -Encoding UTF8 } catch {} }");
  L.push("function LauncherRunning { try { return [bool](Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -and ($_.Path -eq $Exe) }) } catch { return $false } }");
  L.push('Log "watching the setup (pid $SetupPid)"');
  L.push('$code = $null');
  L.push('$p = $null; if ($SetupPid -gt 0) { $p = Get-Process -Id $SetupPid -ErrorAction SilentlyContinue }');
  L.push(`if ($p) { if (-not $p.WaitForExit(${(spec.waitSeconds || 900) * 1000})) { Log 'the setup is still running after the wait; leaving it to finish'; exit 0 }; try { $code = $p.ExitCode } catch {} }`);
  L.push("$r = ''; try { $r = ([string](Get-Content -LiteralPath $Result -Raw -ErrorAction Stop)).Trim() } catch {}");
  L.push('Log "the setup ended (exit code $code, result \'$r\')"');
  L.push("if (-not $r) { try { Set-Content -LiteralPath $Result -Value 'failed' } catch {}; Log 'the setup left no result: counted as failed' }");
  L.push('for ($n = 0; $n -lt 40; $n++) { if (LauncherRunning) { Log \'a launcher is running\'; exit 0 }; Start-Sleep -Milliseconds 500 }');
  L.push("if (Test-Path -LiteralPath $Exe) { try { Start-Process -FilePath $Exe -WorkingDirectory (Split-Path -LiteralPath $Exe); Log 'no launcher came up: started it' } catch { Log ('could not start the launcher: ' + $_.Exception.Message) } } else { Log 'no launcher exe in the install folder' }");
  L.push('exit 0', '');
  return L.join('\r\n');
}

// The silent setup's command line. NSIS reads /D= raw: it must be last and unquoted, even with spaces, so the line is
// passed verbatim with the setup's own path quoted as argv[0].
function setupSpawnSpec(setupPath, appDir) {
  return {
    file: setupPath,
    args: ['/S', '/RELAUNCH', `/D=${appDir}`],
    options: { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true, argv0: `"${setupPath}"` },
  };
}

// ---------- the updater ----------
class SelfUpdater extends EventEmitter {
  // opts: { cfg, fetch, stateDir, platform, version, execPath, isPackaged, pid, spawn, log, install (override), protect: () => [dirs] }
  constructor(opts) {
    super();
    this.o = opts;
    this.ctx = { cfg: opts.cfg, fetch: opts.fetch };
    this.dir = path.join(opts.stateDir, UPDATE_DIR);
  }

  install() { return this.o.install || detectInstall({ platform: this.o.platform, execPath: this.o.execPath, isPackaged: this.o.isPackaged }); }

  // Can this launcher update itself from this manifest's launcher block? { ok, code, asset, install }
  async check(launcher) {
    const install = this.install();
    if (install.kind === 'unsupported') return { ok: false, code: install.reason === 'READONLY' ? 'SU_READONLY' : 'SU_UNSUPPORTED', install };
    const asset = selectAsset(launcher, this.o.platform, install.assetKind);
    if (!asset) return { ok: false, code: 'SU_NO_PACKAGE', install };
    if (install.kind === 'win-portable' || install.kind === 'mac-app') {
      // the new files are put next to the old ones, so that folder must be writable
      const w = await probeWritable(install.appDir);
      // (moving a folder to another parent also needs write access to the folder itself: the .app bundle)
      const own = install.bundle ? await fsp.access(install.bundle, fs.constants.W_OK).then(() => true, () => false) : true;
      if (!w.ok || !own) return { ok: false, code: 'SU_READONLY', install, asset };
    }
    return { ok: true, install, asset };
  }

  // Download + verify + prepare. Returns the hand-over ({ type: 'setup' | 'script', ... }); runs nothing.
  async prepare(launcher, { signal } = {}) {
    const c = await this.check(launcher);
    if (!c.ok) throw new SelfUpdateError('this launcher cannot update itself here', c.code);
    const { install, asset } = c;
    await fsp.mkdir(this.dir, { recursive: true });
    const free = await freeBytes(this.dir);
    if (free != null && free < asset.size * (install.assetKind === 'zip' ? 4 : 2) + 16 * 1024 * 1024) throw new SelfUpdateError('not enough free disk space', 'NO_SPACE');
    // 1. download (resumable), size + SHA-256 checked against the signed manifest
    const part = path.join(this.dir, asset.sha256 + '.part');
    const file = path.join(this.dir, asset.name);
    this.emit('phase', { phase: 'downloading', total: asset.size });
    const t0 = Date.now(), samples = [];
    let done = 0, last = 0;
    const report = (force) => {
      const now = Date.now();
      samples.push([now, done]); while (samples.length > 2 && now - samples[0][0] > 3000) samples.shift();
      if (!force && now - last < 100) return;
      last = now;
      const [t1, d1] = samples[0];
      this.emit('progress', { phase: 'downloading', done, total: asset.size, speed: now - t1 > 300 ? ((done - d1) * 1000) / (now - t1) : null, elapsed: now - t0, file: asset.name });
    };
    await rmrf(file);
    await withRetry(async () => {
      done = 0;
      await downloadFile(this.ctx, asset.url, part, { size: asset.size, sha256: asset.sha256, signal, onBytes: (n) => { done += n; report(false); } });
    }, { tries: 3, signal, onRetry: (e, k) => this.emit('retry', { attempt: k, code: e.code }) });
    report(true);
    await renameRetry(part, file);
    this.o.log && this.o.log('self-update: downloaded and verified', asset.name, asset.sha256);
    // 2. get it ready
    if (install.kind === 'win-setup') return this.setupHandover(install, asset, file);
    this.emit('phase', { phase: 'preparing', total: asset.size });
    if (install.kind === 'win-portable') return this.preparePortable(install, asset, file, signal);
    return this.prepareMac(install, asset, file, signal);
  }

  async preparePortable(install, asset, file, signal) {
    const stage = path.join(install.appDir, NEW_DIR), bakRoot = path.join(install.appDir, OLD_DIR);
    await rmrf(stage); await rmrf(bakRoot);
    let done = 0;
    const r = await extractZip(file, stage, { signal, onBytes: (n) => { done += n; this.emit('progress', { phase: 'preparing', done, total: null }); } });
    // the portable ZIP holds one folder ("The Serpent's Oath") with the launcher's exe and resources/app.asar
    if (r.top.length !== 1) throw new SelfUpdateError('the launcher package does not look right', 'SU_BAD_PACKAGE');
    const newRoot = path.join(stage, r.top[0]);
    const exeName = path.win32.basename(install.exe);
    if (!(await exists(path.join(newRoot, exeName))) || !(await exists(path.join(newRoot, 'resources', 'app.asar')))) throw new SelfUpdateError('the launcher package does not look right', 'SU_BAD_PACKAGE');
    const names = (await fsp.readdir(newRoot)).filter((n) => n !== NEW_DIR && n !== OLD_DIR);
    const pairs = names.map((n) => ({ src: path.join(newRoot, n), dst: path.join(install.appDir, n), bak: path.join(bakRoot, n) }));
    this.guard(pairs);
    return this.scriptHandover('win', install, asset, {
      pairs, backupRoot: bakRoot, lockFile: install.exe, relaunch: [install.exe], cleanup: [bakRoot, stage],
    });
  }

  async prepareMac(install, asset, file, signal) {
    const stage = path.join(install.appDir, MAC_STAGE), unpack = path.join(stage, 'new');
    await rmrf(stage);
    await fsp.mkdir(unpack, { recursive: true });
    // ditto (macOS's own tool) keeps the bundle exactly as zipped: symlinks in the frameworks, modes, the signature
    const ditto = this.o.ditto === undefined ? '/usr/bin/ditto' : this.o.ditto;
    if (ditto && fs.existsSync(ditto)) await this.run(ditto, ['-x', '-k', file, unpack]);
    else await extractZip(file, unpack, { signal, allowLinks: true });
    const apps = (await fsp.readdir(unpack)).filter((n) => n.endsWith('.app'));
    if (apps.length !== 1) throw new SelfUpdateError('the launcher package does not look right', 'SU_BAD_PACKAGE');
    const newApp = path.join(unpack, apps[0]);
    if (!(await exists(path.join(newApp, 'Contents', 'Info.plist'))) || !(await exists(path.join(newApp, 'Contents', 'MacOS')))) throw new SelfUpdateError('the launcher package does not look right', 'SU_BAD_PACKAGE');
    const pairs = [{ src: newApp, dst: install.bundle, bak: path.join(stage, 'old', path.basename(install.bundle)) }];
    this.guard(pairs);
    // the build is ad-hoc signed and not notarized: a quarantine flag would bring Gatekeeper's "cannot verify" back
    // (the launcher's own download normally carries none; it is cleared on the new bundle either way)
    const xattr = ['/usr/bin/xattr', '-dr', 'com.apple.quarantine', install.bundle];
    return this.scriptHandover('mac', install, asset, {
      pairs, backupRoot: path.join(stage, 'old'), relaunch: this.o.relaunch || ['/usr/bin/open', install.bundle], cleanup: [stage], after: [xattr],
    });
  }

  // never move a folder that holds the installed game (a player may have put it inside the portable launcher folder)
  guard(pairs) {
    for (const prot of (this.o.protect ? this.o.protect() : []).filter(Boolean)) {
      for (const p of pairs) {
        const rel = path.relative(path.resolve(p.dst), path.resolve(prot));
        if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) throw new SelfUpdateError('the game is installed inside the launcher folder', 'SU_GAME_INSIDE');
      }
    }
  }

  // win-setup: the setup's command line, a fresh result file (the setup writes it) and the watch script beside it
  async setupHandover(install, asset, file) {
    const spec = { exe: install.exe, log: path.join(this.dir, 'self-update.log'), result: path.join(this.dir, RESULT), setupLog: path.join(this.dir, SETUP_LOG) };
    await fsp.mkdir(this.dir, { recursive: true });
    await fsp.rm(spec.result, { force: true });
    const script = path.join(this.dir, 'setup-watch.ps1');
    await fsp.writeFile(script, '\ufeff' + setupWatchScript(spec), 'utf8');
    const ps = path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    return {
      type: 'setup', install, asset, file, spawn: setupSpawnSpec(file, install.appDir),
      watch: { script, spec, spawn: { file: ps, args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', script], options: { detached: true, stdio: 'ignore', windowsHide: true } } },
    };
  }

  async scriptHandover(os, install, asset, spec) {
    const full = { pid: this.o.pid || process.pid, log: path.join(this.dir, 'self-update.log'), result: path.join(this.dir, RESULT), ...spec };
    await fsp.rm(full.result, { force: true });
    const script = path.join(this.dir, os === 'win' ? 'self-update.ps1' : 'self-update.sh');
    if (os === 'win') {
      // UTF-8 with a BOM: Windows PowerShell 5.1 reads a script without one in the ANSI code page (non-English paths)
      await fsp.writeFile(script, '\ufeff' + powershellSwapScript(full), 'utf8');
      const ps = path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      return { type: 'script', install, asset, script, spec: full, spawn: { file: ps, args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', script], options: { detached: true, stdio: 'ignore', windowsHide: true } } };
    }
    await fsp.writeFile(script, posixSwapScript(full), { mode: 0o755 });
    return { type: 'script', install, asset, script, spec: full, spawn: { file: '/bin/sh', args: [script], options: { detached: true, stdio: 'ignore' } } };
  }

  run(cmd, args) {
    return new Promise((resolve, reject) => {
      const { execFile } = require('child_process');
      execFile(cmd, args, { timeout: 5 * 60 * 1000 }, (e) => (e ? reject(new SelfUpdateError(`${path.basename(cmd)} failed: ${e.message}`, 'SU_BAD_PACKAGE')) : resolve()));
    });
  }

  // Start the hand-over, detached (it outlives the launcher). Launcher 1.7.6 (Roy 13.11: after an update the launcher
  // "just quits by itself"): it no longer fires and forgets. It resolves only once the process has really started (the
  // child's 'spawn' event) and rejects with SU_SPAWN when it could not (no such file, blocked by the system, ...): the
  // caller then keeps the launcher open and says so. Only after it resolves may the caller quit.
  // win-setup: the setup is started first (it shows the "Updating... NN%" splash and always starts a launcher at the
  // end); then a hidden PowerShell watch script (setupWatchScript) supervises it: when the setup is gone it makes sure
  // the result is recorded and that a launcher is running (starts the one in the install folder if none is). A watch
  // that cannot start is logged and does not stop the update (the setup relaunches by itself).
  async handover(h) {
    const s = h.spawn;
    const child = await this.spawnChecked(s);
    this.o.log && this.o.log('self-update: started', path.basename(s.file), child && child.pid ? `pid ${child.pid}` : '');
    if (h.type === 'setup' && h.watch) {
      const w = h.watch;
      try { await this.spawnChecked({ ...w.spawn, args: [...w.spawn.args, '-SetupPid', String((child && child.pid) || 0)] }); this.o.log && this.o.log('self-update: watch started'); }
      catch (e) { this.o.log && this.o.log('self-update: the watch script did not start (the setup runs on alone)', e.message); }
    }
    return { pid: (child && child.pid) || null };
  }

  // spawn and wait for 'spawn' / 'error' (a test stub that returns no event emitter counts as started)
  spawnChecked(s, timeoutMs = 15000) {
    const spawn = this.o.spawn || require('child_process').spawn;
    return new Promise((resolve, reject) => {
      let child;
      const fail = (e) => reject(new SelfUpdateError('could not start the update: ' + ((e && e.message) || e), 'SU_SPAWN', { cause: e }));
      try { child = spawn(s.file, s.args, s.options); } catch (e) { fail(e); return; }
      if (!child || typeof child.once !== 'function') { resolve(child || null); return; }
      let done = false;
      const t = setTimeout(() => { if (done) return; done = true; if (child.pid) { try { child.unref(); } catch {} resolve(child); } else fail(new Error('no answer from the new process')); }, timeoutMs);
      child.once('spawn', () => { if (done) return; done = true; clearTimeout(t); try { child.unref(); } catch {} resolve(child); });
      child.once('error', (e) => { this.o.log && this.o.log('self-update spawn', e.message); if (done) return; done = true; clearTimeout(t); fail(e); });
    });
  }

  // ---------- after a restart ----------
  // What happened to the last update (written before quitting, read by the next launcher start)?
  async lastResult() {
    const t = await fsp.readFile(path.join(this.dir, RESULT), 'utf8').catch(() => null);
    return t ? t.trim() : null;
  }
  // Remove what an update left behind (the downloaded package, an unpacked copy). Never while one is being handed over.
  async cleanup(install = this.install()) {
    for (const n of await fsp.readdir(this.dir).catch(() => [])) {
      if (n === 'self-update.log' || n === RESULT || n === SETUP_LOG) continue;
      await rmrf(path.join(this.dir, n)).catch(() => {});
    }
    if (install.kind === 'win-portable') { await rmrf(path.join(install.appDir, NEW_DIR)).catch(() => {}); await rmrf(path.join(install.appDir, OLD_DIR)).catch(() => {}); }
    if (install.kind === 'mac-app') await rmrf(path.join(install.appDir, MAC_STAGE)).catch(() => {});
  }
}

module.exports = {
  SelfUpdater, SelfUpdateError, detectInstall, selectAsset, posixSwapScript, powershellSwapScript, setupSpawnSpec, setupWatchScript,
  UPDATE_DIR, RESULT, NEW_DIR, OLD_DIR, MAC_STAGE, SETUP_LOG,
};
