// The launcher's own update (lib/selfupdate.js, lib/unzip.js, manifest.js launcher.assets, release.mjs): the signed
// manifest's launcher packages, picking the package for this platform and installation, download + verification against
// the manifest, the Windows setup hand-over, the portable / macOS swap scripts (the sh one is really run here).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { require, LIB, RELEASE_TOOL, MockServer, makeRelease, testKeys, tmpdir, sha } from './helpers.mjs';

const { validateManifest, openManifest } = require(path.join(LIB, 'manifest.js'));
const { SelfUpdater, detectInstall, selectAsset, posixSwapScript, powershellSwapScript, setupSpawnSpec, NEW_DIR, OLD_DIR, MAC_STAGE } = require(path.join(LIB, 'selfupdate.js'));
const { extractZip, listZip } = require(path.join(LIB, 'unzip.js'));
const { makeConfig } = require(path.join(LIB, 'config.js'));

const PREFIX = 'https://github.com/serpents-oath/serpents-oath.github.io/releases/download/';
const H = 'a'.repeat(64);
const asset = (name, over = {}) => ({ name, size: 1000, sha256: 'c'.repeat(64), url: PREFIX + 'v34/' + name, ...over });
const good = () => ({
  schema: 1, product: 'serpents-oath', channel: 'stable', serial: 100,
  game: { round: 34, version: '34', tag: 'v34', date: '2026-11-01' },
  launcher: {
    latest: '1.4.0', minimum: '1.0.0',
    assets: {
      'win32-x64': { setup: asset('SerpentsOath-Setup.exe'), zip: asset('SerpentsOath-Launcher.zip') },
      'darwin-arm64': { zip: asset('SerpentsOath-Launcher-Mac.zip') },
      'darwin-x64': { zip: asset('SerpentsOath-Launcher-Mac-Intel.zip') },
    },
  },
  platforms: ['win32-x64', 'darwin-arm64', 'darwin-x64'], entry: 'index.html',
  files: [{ path: 'index.html', size: 10, sha256: H, encoding: 'gzip', dlSize: 8, dlSha256: 'b'.repeat(64), url: PREFIX + 'v34/content-index.html.gz' }],
  delete: [],
});
const ctx = { assetPrefix: PREFIX, platform: 'win32-x64', launcherVersion: '1.3.0' };
const code = (fn) => { try { fn(); } catch (e) { return e.code; } return 'NO_ERROR'; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const zipOf = (cwd, out, ...names) => execFileSync('zip', ['-q', '-r', '-y', '-X', out, ...names], { cwd });

// ---------- manifest: launcher.assets ----------
test('manifest: launcher.assets is validated and kept (per platform and kind)', () => {
  const m = validateManifest(good(), ctx);
  assert.equal(m.launcher.latest, '1.4.0');
  assert.deepEqual(Object.keys(m.launcher.assets).sort(), ['darwin-arm64', 'darwin-x64', 'win32-x64']);
  assert.equal(m.launcher.assets['win32-x64'].setup.name, 'SerpentsOath-Setup.exe');
  assert.equal(m.launcher.assets['darwin-x64'].zip.size, 1000);
  const none = good(); delete none.launcher.assets;
  assert.deepEqual(validateManifest(none, ctx).launcher.assets, {}, 'a manifest without the block (older releases) still validates');
});

test('manifest: unknown launcher package kinds and extra fields are ignored (forward compatible)', () => {
  const m = good();
  m.launcher.assets['win32-x64'].msix = asset('x.msix');
  m.launcher.assets['win32-x64'].setup.signedBy = 'someone';
  m.launcher.channelNote = 'extra';
  const v = validateManifest(m, ctx);
  assert.deepEqual(Object.keys(v.launcher.assets['win32-x64']).sort(), ['setup', 'zip']);
  assert.equal(v.launcher.assets['win32-x64'].setup.signedBy, undefined);
});

test('manifest: malformed launcher packages are refused (fail closed)', () => {
  const bad = [
    (m) => { m.launcher.assets = []; }, (m) => { m.launcher.assets['WIN'] = {}; },
    (m) => { m.launcher.assets['win32-x64'].setup.sha256 = 'nothex'; }, (m) => { m.launcher.assets['win32-x64'].setup.size = 0; },
    (m) => { m.launcher.assets['win32-x64'].setup.size = '5'; }, (m) => { m.launcher.assets['win32-x64'].setup.name = '../x.exe'; },
    (m) => { m.launcher.assets['win32-x64'].setup.url = 'https://evil.example/v34/SerpentsOath-Setup.exe'; },
    (m) => { m.launcher.assets['win32-x64'].setup.url = PREFIX + 'v33/SerpentsOath-Setup.exe'; }, // another release's file
    (m) => { m.launcher.assets['win32-x64'].setup.url = PREFIX + 'v34/Other.exe'; }, // name and URL disagree
    (m) => { m.launcher.assets['win32-x64'].zip = 'x'; },
  ];
  for (const f of bad) { const m = good(); f(m); assert.equal(code(() => validateManifest(m, ctx)), 'BAD_MANIFEST', f.toString()); }
});

test('manifest: a launcher below launcher.minimum gets LAUNCHER_TOO_OLD with the signed launcher block (so it can update)', () => {
  const m = good(); m.launcher.minimum = '1.4.0';
  let err;
  try { validateManifest(m, ctx); } catch (e) { err = e; }
  assert.equal(err.code, 'LAUNCHER_TOO_OLD');
  assert.equal(err.launcher.latest, '1.4.0');
  assert.equal(err.launcher.assets['win32-x64'].setup.name, 'SerpentsOath-Setup.exe');
});

test('backwards compatible: launcher 1.3.0 (master\'s manifest.js) accepts a manifest with launcher.assets', async (t) => {
  let src;
  try { src = execFileSync('git', ['show', 'master:launcher/app/lib/manifest.js'], { cwd: LIB, encoding: 'utf8' }); } catch { t.skip('no git history here'); return; }
  const d = await tmpdir('so-old');
  await fsp.writeFile(path.join(d, 'manifest.js'), src);
  await fsp.copyFile(path.join(LIB, 'paths.js'), path.join(d, 'paths.js'));
  const old = require(path.join(d, 'manifest.js'));
  const k = await testKeys();
  const bytes = Buffer.from(JSON.stringify(good()));
  const sig = crypto.sign(null, bytes, crypto.createPrivateKey(fs.readFileSync(k.priv, 'utf8'))).toString('base64');
  const m = old.openManifest(bytes, sig, k.pubPem, ctx);
  assert.equal(m.launcher.latest, '1.4.0');
  assert.equal(m.serial, 100);
  // and the new launcher reads the same signed bytes with the packages
  assert.equal(openManifest(bytes, sig, k.pubPem, ctx).launcher.assets['win32-x64'].zip.name, 'SerpentsOath-Launcher.zip');
});

// ---------- release tool: the launcher packages in the signed manifest ----------
test('release.mjs finalize puts the launcher packages found in the release folder (size + SHA-256) into the manifest; verify checks them', async () => {
  const server = await new MockServer(await tmpdir('so-world')).start();
  try {
    const k = await testKeys();
    const content = await tmpdir('so-c'); await fsp.writeFile(path.join(content, 'index.html'), '<p>x');
    const out = path.join(server.root, 'releases', 'download', 'v34');
    const base = server.base + 'releases/download/';
    execFileSync(process.execPath, [RELEASE_TOOL, 'pack', '--content', content, '--out', out, '--tag', 'v34', '--round', '34', '--asset-base', base, '--launcher-latest', '1.4.0']);
    const setup = crypto.randomBytes(3000), mac = crypto.randomBytes(2000);
    await fsp.writeFile(path.join(out, 'SerpentsOath-Setup.exe'), setup);
    await fsp.writeFile(path.join(out, 'SerpentsOath-Launcher-Mac.zip'), mac);
    await fsp.writeFile(path.join(out, 'SerpentsOath-Launcher-Other.zip'), 'not ours');
    execFileSync(process.execPath, [RELEASE_TOOL, 'finalize', '--dir', out, '--key', k.priv, '--asset-base', base]);
    const m = JSON.parse(await fsp.readFile(path.join(out, 'game-manifest.json'), 'utf8'));
    assert.deepEqual(m.launcher.assets, {
      'win32-x64': { setup: { name: 'SerpentsOath-Setup.exe', size: 3000, sha256: sha(setup), url: base + 'v34/SerpentsOath-Setup.exe' } },
      'darwin-arm64': { zip: { name: 'SerpentsOath-Launcher-Mac.zip', size: 2000, sha256: sha(mac), url: base + 'v34/SerpentsOath-Launcher-Mac.zip' } },
    });
    const v = execFileSync(process.execPath, [RELEASE_TOOL, 'verify', '--dir', out, '--pub', k.pub], { encoding: 'utf8' });
    assert.match(v, /2 launcher packages match/);
    // the launcher accepts it (signature + the packages' URLs inside this release)
    const cfg = makeConfig({ testBase: server.base });
    const lm = openManifest(await fsp.readFile(path.join(out, 'game-manifest.json')), await fsp.readFile(path.join(out, 'game-manifest.json.sig'), 'utf8'), k.pubPem, { assetPrefix: cfg.assetPrefix, platform: 'win32-x64', launcherVersion: '1.4.0' });
    assert.equal(lm.launcher.assets['win32-x64'].setup.sha256, sha(setup));
    // a package changed after signing: verify fails
    await fsp.writeFile(path.join(out, 'SerpentsOath-Setup.exe'), crypto.randomBytes(3000));
    assert.throws(() => execFileSync(process.execPath, [RELEASE_TOOL, 'verify', '--dir', out, '--pub', k.pub], { stdio: 'pipe' }), /launcher package does not match/);
    // --no-launcher-assets: no block
    execFileSync(process.execPath, [RELEASE_TOOL, 'finalize', '--dir', out, '--key', k.priv, '--asset-base', base, '--no-launcher-assets']);
    assert.equal(JSON.parse(await fsp.readFile(path.join(out, 'game-manifest.json'), 'utf8')).launcher.assets, undefined);
  } finally { await server.stop(); }
});

// ---------- which package, which installation ----------
test('platform package selection: Windows setup vs portable ZIP, Apple silicon vs Intel, none for Linux', () => {
  const L = validateManifest(good(), ctx).launcher;
  assert.equal(selectAsset(L, 'win32-x64', 'setup').name, 'SerpentsOath-Setup.exe');
  assert.equal(selectAsset(L, 'win32-x64', 'zip').name, 'SerpentsOath-Launcher.zip');
  assert.equal(selectAsset(L, 'darwin-arm64', 'zip').name, 'SerpentsOath-Launcher-Mac.zip');
  assert.equal(selectAsset(L, 'darwin-x64', 'zip').name, 'SerpentsOath-Launcher-Mac-Intel.zip');
  assert.equal(selectAsset(L, 'darwin-arm64', 'setup'), null);
  assert.equal(selectAsset(L, 'linux-x64', 'zip'), null);
  assert.equal(selectAsset({ latest: '1.4.0', minimum: '1.0.0' }, 'win32-x64', 'setup'), null, 'a release without packages');
});

test('installation detection: Windows setup (Uninstall.exe) vs portable, macOS bundle, DMG / App Translocation, development run', () => {
  const setupDir = 'C:\\Users\\Ana\\AppData\\Local\\Programs\\The Serpent\'s Oath Launcher';
  const has = (set) => (p) => set.includes(p);
  let d = detectInstall({ platform: 'win32-x64', execPath: setupDir + '\\The Serpent\'s Oath.exe', existsSync: has([setupDir + '\\Uninstall.exe']) });
  assert.deepEqual([d.kind, d.assetKind, d.appDir], ['win-setup', 'setup', setupDir]);
  d = detectInstall({ platform: 'win32-x64', execPath: 'D:\\Games\\The Serpent\'s Oath\\The Serpent\'s Oath.exe', existsSync: has([]) });
  assert.deepEqual([d.kind, d.assetKind, d.appDir], ['win-portable', 'zip', 'D:\\Games\\The Serpent\'s Oath']);
  d = detectInstall({ platform: 'darwin-arm64', execPath: '/Applications/The Serpent\'s Oath.app/Contents/MacOS/Electron' });
  assert.deepEqual([d.kind, d.assetKind, d.bundle, d.appDir], ['mac-app', 'zip', '/Applications/The Serpent\'s Oath.app', '/Applications']);
  d = detectInstall({ platform: 'darwin-x64', execPath: '/private/var/folders/x/T/AppTranslocation/1234/d/The Serpent\'s Oath.app/Contents/MacOS/Electron' });
  assert.deepEqual([d.kind, d.reason], ['unsupported', 'READONLY']);
  d = detectInstall({ platform: 'darwin-arm64', execPath: '/Volumes/The Serpent\'s Oath/The Serpent\'s Oath.app/Contents/MacOS/Electron' });
  assert.deepEqual([d.kind, d.reason], ['unsupported', 'READONLY']);
  assert.equal(detectInstall({ platform: 'darwin-arm64', execPath: '/usr/local/bin/electron' }).kind, 'unsupported');
  assert.equal(detectInstall({ platform: 'win32-x64', execPath: 'C:\\x\\electron.exe', isPackaged: false }).reason, 'DEV');
  assert.equal(detectInstall({ platform: 'linux-x64', execPath: '/opt/so/so' }).reason, 'PLATFORM');
});

test('the silent setup command line: /S /RELAUNCH and /D=<this folder> last, unquoted; the setup path quoted as argv[0]', () => {
  const s = setupSpawnSpec('C:\\Users\\Ana Lee\\AppData\\Roaming\\SerpentsOath\\launcher\\update\\SerpentsOath-Setup.exe', 'C:\\Users\\Ana Lee\\AppData\\Local\\Programs\\The Serpent\'s Oath Launcher');
  assert.deepEqual(s.args, ['/S', '/RELAUNCH', '/D=C:\\Users\\Ana Lee\\AppData\\Local\\Programs\\The Serpent\'s Oath Launcher']);
  assert.equal(s.options.windowsVerbatimArguments, true);
  assert.equal(s.options.argv0, '"C:\\Users\\Ana Lee\\AppData\\Roaming\\SerpentsOath\\launcher\\update\\SerpentsOath-Setup.exe"');
  assert.equal(s.options.detached, true);
});

// ---------- download + verification against the signed manifest ----------
async function world(files) {
  const server = await new MockServer(await tmpdir('so-world')).start();
  const out = await makeRelease(server, { tag: 'v34', round: 34, files: { 'index.html': '<p>34' }, launcherLatest: '1.4.0', platforms: 'win32-x64,darwin-arm64' });
  for (const [n, b] of Object.entries(files)) await fsp.writeFile(path.join(out, n), b);
  // re-finalize so the packages are in the signed manifest
  const k = await testKeys();
  execFileSync(process.execPath, [RELEASE_TOOL, 'finalize', '--dir', out, '--key', k.priv, '--asset-base', server.base + 'releases/download/']);
  const cfg = makeConfig({ testBase: server.base });
  const bytes = await fsp.readFile(path.join(out, 'game-manifest.json')), sig = await fsp.readFile(path.join(out, 'game-manifest.json.sig'), 'utf8');
  const launcher = openManifest(bytes, sig, k.pubPem, { assetPrefix: cfg.assetPrefix, platform: 'win32-x64', launcherVersion: '1.3.0' }).launcher;
  return { server, out, cfg, launcher };
}
const updater = async (w, extra = {}) => new SelfUpdater({ cfg: w.cfg, fetch: globalThis.fetch, stateDir: await tmpdir('so-state'), platform: 'win32-x64', version: '1.3.0', pid: 999999, ...extra });

test('Windows setup: the setup is downloaded with progress, verified, and handed over silently (spawn stubbed)', async () => {
  const setup = crypto.randomBytes(200 * 1024);
  const w = await world({ 'SerpentsOath-Setup.exe': setup });
  try {
    const spawned = [];
    const appDir = 'C:\\Users\\Ana\\AppData\\Local\\Programs\\The Serpent\'s Oath Launcher';
    const u = await updater(w, { install: { kind: 'win-setup', assetKind: 'setup', appDir, exe: appDir + '\\The Serpent\'s Oath.exe' }, spawn: (f, a, o) => { spawned.push({ f, a, o }); return { unref() {}, on() {} }; } });
    assert.deepEqual((await u.check(w.launcher)).ok, true);
    const prog = [];
    u.on('progress', (p) => prog.push(p));
    const h = await u.prepare(w.launcher);
    assert.equal(h.type, 'setup');
    assert.equal(sha(await fsp.readFile(h.file)), sha(setup));
    assert.ok(prog.length >= 1 && prog.at(-1).done === setup.length && prog.at(-1).total === setup.length, 'progress up to the full size');
    u.handover(h);
    assert.equal(spawned.length, 1);
    assert.equal(spawned[0].f, h.file);
    assert.deepEqual(spawned[0].a, ['/S', '/RELAUNCH', '/D=' + appDir]);
  } finally { await w.server.stop(); }
});

test('verification failure: a package that does not match the signed SHA-256 is refused, removed, nothing handed over', async () => {
  const w = await world({ 'SerpentsOath-Setup.exe': crypto.randomBytes(50 * 1024) });
  try {
    w.server.faults.set('/releases/download/v34/SerpentsOath-Setup.exe', { corrupt: true });
    let spawned = 0;
    const u = await updater(w, { install: { kind: 'win-setup', assetKind: 'setup', appDir: 'C:\\x', exe: 'C:\\x\\a.exe' }, spawn: () => { spawned++; } });
    await assert.rejects(u.prepare(w.launcher), (e) => e.code === 'HASH_MISMATCH');
    assert.equal(spawned, 0);
    const left = await fsp.readdir(u.dir);
    assert.ok(!left.includes('SerpentsOath-Setup.exe') && !left.some((n) => n.endsWith('.part')), `nothing kept: ${left}`);
    // a 404 / a missing package for this platform
    w.server.faults.set('/releases/download/v34/SerpentsOath-Setup.exe', { status: 404 });
    await assert.rejects(u.prepare(w.launcher), (e) => e.code === 'HTTP');
    const mac = await updater(w, { platform: 'darwin-x64', install: { kind: 'mac-app', assetKind: 'zip', bundle: '/A/x.app', appDir: '/A' } });
    assert.equal((await mac.check(w.launcher)).code, 'SU_NO_PACKAGE');
    const dev = await updater(w, { execPath: '/x/electron', isPackaged: false });
    assert.equal((await dev.check(w.launcher)).code, 'SU_UNSUPPORTED');
  } finally { await w.server.stop(); }
});

// ---------- portable Windows: unpacked next to the old files, swapped by a script after the exit ----------
async function fakeWinZip(dir, exe = "The Serpent's Oath.exe") {
  const top = path.join(dir, "The Serpent's Oath");
  await fsp.mkdir(path.join(top, 'resources', 'app'), { recursive: true });
  await fsp.mkdir(path.join(top, 'locales'), { recursive: true });
  await fsp.writeFile(path.join(top, exe), 'NEW EXE');
  await fsp.writeFile(path.join(top, 'resources', 'app.asar'), crypto.randomBytes(5000));
  await fsp.writeFile(path.join(top, 'resources', 'app', 'trust.json'), '{}');
  await fsp.writeFile(path.join(top, 'locales', 'he.pak'), 'he');
  await fsp.writeFile(path.join(top, 'ffmpeg.dll'), crypto.randomBytes(100000));
  const zip = path.join(dir, 'SerpentsOath-Launcher.zip');
  zipOf(dir, zip, "The Serpent's Oath");
  return fsp.readFile(zip);
}

test('Windows portable: the ZIP is verified and unpacked inside the launcher folder; a PowerShell hand-over swaps item by item', async () => {
  const zip = await fakeWinZip(await tmpdir('so-zip'));
  const w = await world({ 'SerpentsOath-Launcher.zip': zip });
  try {
    const appDir = path.join(await tmpdir('so-portable'), "The Serpent's Oath");
    await fsp.mkdir(path.join(appDir, 'resources'), { recursive: true });
    await fsp.writeFile(path.join(appDir, "The Serpent's Oath.exe"), 'OLD EXE');
    await fsp.writeFile(path.join(appDir, 'my-notes.txt'), 'the player\'s own file');
    const install = { kind: 'win-portable', assetKind: 'zip', appDir, exe: path.join(appDir, "The Serpent's Oath.exe") };
    const u = await updater(w, { install });
    const h = await u.prepare(w.launcher);
    assert.equal(h.type, 'script');
    assert.match(h.spawn.file, /powershell\.exe$/i);
    assert.deepEqual(h.spawn.args.slice(-2), ['-File', h.script]);
    // nothing of the old launcher changed yet; the new one waits in .so-update-new
    assert.equal(await fsp.readFile(install.exe, 'utf8'), 'OLD EXE');
    assert.equal(await fsp.readFile(path.join(appDir, NEW_DIR, "The Serpent's Oath", "The Serpent's Oath.exe"), 'utf8'), 'NEW EXE');
    const names = h.spec.pairs.map((p) => path.basename(p.dst)).sort();
    assert.deepEqual(names, ["The Serpent's Oath.exe", 'ffmpeg.dll', 'locales', 'resources'].sort(), 'only the new launcher\'s own items (the player\'s file stays)');
    for (const p of h.spec.pairs) assert.equal(path.dirname(p.bak), path.join(appDir, OLD_DIR));
    const ps = await fsp.readFile(h.script, 'utf8');
    assert.equal(ps.charCodeAt(0), 0xfeff, 'UTF-8 BOM for Windows PowerShell 5.1');
    assert.ok(ps.includes("The Serpent''s Oath.exe"), 'apostrophes doubled in PowerShell literals');
    assert.ok(ps.includes('$LauncherPid = 999999') && ps.includes('WaitForExit') && ps.includes('[System.IO.File]::Open($Lock'));
    assert.ok(/Start-Process -FilePath '.*The Serpent''s Oath\.exe'/.test(ps), 'restarts the launcher');
    // the game inside the launcher folder: refused (it would be moved)
    const u2 = await updater(w, { install, protect: () => [path.join(appDir, 'resources', 'game')] });
    await assert.rejects(u2.prepare(w.launcher), (e) => e.code === 'SU_GAME_INSIDE');
    // a ZIP that is not a launcher
    const bad = await tmpdir('so-badzip'); await fsp.writeFile(path.join(bad, 'x.txt'), 'x'); zipOf(bad, path.join(bad, 'b.zip'), 'x.txt');
    const w2 = await world({ 'SerpentsOath-Launcher.zip': await fsp.readFile(path.join(bad, 'b.zip')) });
    try { await assert.rejects((await updater(w2, { install })).prepare(w2.launcher), (e) => e.code === 'SU_BAD_PACKAGE'); } finally { await w2.server.stop(); }
  } finally { await w.server.stop(); }
});

// ---------- macOS: the .app swapped by a detached sh script (run for real here) ----------
async function fakeMacZip(dir) {
  const app = path.join(dir, "The Serpent's Oath.app", 'Contents');
  await fsp.mkdir(path.join(app, 'MacOS'), { recursive: true });
  await fsp.mkdir(path.join(app, 'Frameworks', 'X.framework', 'Versions', 'A'), { recursive: true });
  await fsp.writeFile(path.join(app, 'MacOS', 'Electron'), '#!/bin/sh\necho new\n', { mode: 0o755 });
  await fsp.writeFile(path.join(app, 'Info.plist'), '<plist>1.4.0</plist>');
  await fsp.writeFile(path.join(app, 'Frameworks', 'X.framework', 'Versions', 'A', 'X'), 'fw');
  await fsp.symlink('A', path.join(app, 'Frameworks', 'X.framework', 'Versions', 'Current'));
  await fsp.writeFile(path.join(dir, 'README.txt'), 'readme');
  const zip = path.join(dir, 'm.zip');
  zipOf(dir, zip, "The Serpent's Oath.app", 'README.txt');
  return fsp.readFile(zip);
}

async function oldMacApp() {
  const apps = await tmpdir('so-apps');
  const bundle = path.join(apps, "The Serpent's Oath.app");
  await fsp.mkdir(path.join(bundle, 'Contents', 'MacOS'), { recursive: true });
  await fsp.writeFile(path.join(bundle, 'Contents', 'MacOS', 'Electron'), 'OLD');
  await fsp.writeFile(path.join(bundle, 'Contents', 'Info.plist'), '<plist>1.3.0</plist>');
  return { apps, bundle };
}

function runScript(h, pidProc) {
  return new Promise((resolve, reject) => {
    const c = spawn('/bin/sh', [h.script], { stdio: 'ignore' });
    c.on('exit', (code) => resolve(code)); c.on('error', reject);
    if (pidProc) setTimeout(() => pidProc.kill(), 700); // the "launcher" quits a moment after the hand-over starts
  });
}

test('macOS: the Mac ZIP is verified and unpacked next to the .app; the sh hand-over waits for the exit, swaps, relaunches, cleans up', async () => {
  const w = await world({ 'SerpentsOath-Launcher-Mac.zip': await fakeMacZip(await tmpdir('so-mzip')) });
  try {
    const { apps, bundle } = await oldMacApp();
    const marker = path.join(apps, 'relaunched.txt');
    const fakeLauncher = spawn('sleep', ['30']);
    const u = await updater(w, {
      platform: 'darwin-arm64', pid: fakeLauncher.pid, ditto: null,
      install: { kind: 'mac-app', assetKind: 'zip', bundle, appDir: apps },
      relaunch: ['/bin/sh', '-c', `echo "$0" > ${JSON.stringify(marker)}`, bundle],
    });
    const h = await u.prepare(w.launcher);
    assert.equal(h.spawn.file, '/bin/sh');
    assert.equal(await fsp.readFile(path.join(bundle, 'Contents', 'Info.plist'), 'utf8'), '<plist>1.3.0</plist>', 'old app untouched until the exit');
    assert.ok(h.spec.after[0].includes('com.apple.quarantine'), 'the quarantine flag is cleared on the new app');
    assert.deepEqual(h.spec.relaunch.slice(-1), [bundle]);
    const t0 = Date.now();
    assert.equal(await runScript(h, fakeLauncher), 0);
    assert.ok(Date.now() - t0 >= 600, 'it waited for the launcher to quit');
    assert.equal(await fsp.readFile(path.join(bundle, 'Contents', 'Info.plist'), 'utf8'), '<plist>1.4.0</plist>', 'new app in place, same path');
    assert.equal(await fsp.readlink(path.join(bundle, 'Contents', 'Frameworks', 'X.framework', 'Versions', 'Current')), 'A', 'framework symlink kept');
    assert.ok((await fsp.stat(path.join(bundle, 'Contents', 'MacOS', 'Electron'))).mode & 0o100, 'executable bit kept');
    assert.equal(await u.lastResult(), 'ok');
    await sleep(300);
    assert.equal((await fsp.readFile(marker, 'utf8')).trim(), bundle, 'relaunched the app at its own path');
    assert.ok(!fs.existsSync(path.join(apps, MAC_STAGE)), 'staging and backup removed');
  } finally { await w.server.stop(); }
});

test('macOS: when the new app cannot be put in place the old one is restored and still relaunched', async () => {
  const w = await world({ 'SerpentsOath-Launcher-Mac.zip': await fakeMacZip(await tmpdir('so-mzip')) });
  try {
    const { apps, bundle } = await oldMacApp();
    const marker = path.join(apps, 'relaunched.txt');
    const u = await updater(w, { platform: 'darwin-arm64', pid: 2 ** 22 + 12345, ditto: null, install: { kind: 'mac-app', assetKind: 'zip', bundle, appDir: apps }, relaunch: ['/bin/sh', '-c', `echo again > ${JSON.stringify(marker)}`] });
    const h = await u.prepare(w.launcher);
    // the unpacked app disappears before the swap (a cleaner, a disk error): the move in fails
    await fsp.rm(h.spec.pairs[0].src, { recursive: true });
    const script = posixSwapScript({ ...h.spec, moveTries: 2 });
    await fsp.writeFile(h.script, script);
    assert.equal(await runScript(h), 0);
    assert.equal(await fsp.readFile(path.join(bundle, 'Contents', 'Info.plist'), 'utf8'), '<plist>1.3.0</plist>', 'old app back');
    assert.equal(await u.lastResult(), 'rolled-back');
    await sleep(300);
    assert.ok(fs.existsSync(marker), 'the (old) launcher is started again');
  } finally { await w.server.stop(); }
});

test('macOS: opened from the DMG / App Translocation, or a folder it cannot write to: the website instead (no download)', async (t) => {
  const L = validateManifest(good(), { ...ctx, platform: 'darwin-arm64' }).launcher;
  const tr = new SelfUpdater({ cfg: makeConfig(), fetch: globalThis.fetch, stateDir: await tmpdir('so-state'), platform: 'darwin-arm64', execPath: '/private/var/folders/q/T/AppTranslocation/AB12/d/The Serpent\'s Oath.app/Contents/MacOS/Electron' });
  assert.equal((await tr.check(L)).code, 'SU_READONLY');
  if (process.getuid && process.getuid() === 0) { t.diagnostic('the read-only folder half is skipped as root (root can write anywhere)'); return; }
  const { apps, bundle } = await oldMacApp();
  await fsp.chmod(apps, 0o555);
  try {
    const u = new SelfUpdater({ cfg: makeConfig(), fetch: globalThis.fetch, stateDir: await tmpdir('so-state'), platform: 'darwin-arm64', install: { kind: 'mac-app', assetKind: 'zip', bundle, appDir: apps } });
    assert.equal((await u.check(validateManifest(good(), { ...ctx, platform: 'darwin-arm64' }).launcher)).code, 'SU_READONLY');
  } finally { await fsp.chmod(apps, 0o755); }
});

// ---------- the ZIP reader ----------
test('unzip: unpacks Info-ZIP output byte for byte; refuses traversal, absolute names, links (unless allowed) and corrupt data', async () => {
  const src = await tmpdir('so-uz');
  await fakeWinZip(src);
  const dest = await tmpdir('so-uz-out');
  const r = await extractZip(path.join(src, 'SerpentsOath-Launcher.zip'), path.join(dest, 'x'));
  assert.deepEqual(r.top, ["The Serpent's Oath"]);
  for (const f of ["The Serpent's Oath.exe", 'ffmpeg.dll', 'resources/app.asar', 'locales/he.pak']) {
    assert.equal(sha(await fsp.readFile(path.join(dest, 'x', "The Serpent's Oath", f))), sha(await fsp.readFile(path.join(src, "The Serpent's Oath", f))), f);
  }
  const py = (code) => execFileSync('python3', ['-c', code]);
  const evil = path.join(src, 'evil.zip');
  for (const name of ['../escape.txt', '/abs.txt', 'a/../../b.txt', 'C:/x.txt', 'a\\\\..\\\\b']) {
    py(`import zipfile;z=zipfile.ZipFile(${JSON.stringify(evil)},'w');z.writestr(${JSON.stringify(name)},'x');z.close()`);
    await assert.rejects(extractZip(evil, path.join(dest, 'e' + Math.random())), (e) => e.code === 'UNSAFE_PATH', name);
  }
  assert.ok(!fs.existsSync(path.join(dest, 'escape.txt')));
  const mz = path.join(src, 'links.zip');
  const ld = await tmpdir('so-links'); await fsp.mkdir(path.join(ld, 'd')); await fsp.symlink('/etc/passwd', path.join(ld, 'd', 'out')); zipOf(ld, mz, 'd');
  await assert.rejects(extractZip(mz, path.join(dest, 'l1')), (e) => e.code === 'UNSAFE_PATH');
  await assert.rejects(extractZip(mz, path.join(dest, 'l2'), { allowLinks: true }), (e) => e.code === 'UNSAFE_PATH', 'a link out of the folder');
  // flip a byte inside the deflated data of the big file: the CRC (or inflate) catches it
  const zbytes = await fsp.readFile(path.join(src, 'SerpentsOath-Launcher.zip'));
  const e = (await listZip(path.join(src, 'SerpentsOath-Launcher.zip'))).find((x) => x.name.endsWith('ffmpeg.dll'));
  const corrupt = Buffer.from(zbytes); corrupt[e.offset + 30 + e.name.length + 40] ^= 0xff;
  await fsp.writeFile(path.join(src, 'corrupt.zip'), corrupt);
  await assert.rejects(extractZip(path.join(src, 'corrupt.zip'), path.join(dest, 'c')));
});

test('PowerShell script: every path is a literal (apostrophes and typographic quotes doubled), rollback in reverse order', () => {
  const ps = powershellSwapScript({
    pid: 42, log: 'C:\\l.log', result: 'C:\\r.txt', backupRoot: 'C:\\L\\.so-update-old', lockFile: "C:\\L\\The Serpent's Oath.exe",
    pairs: [{ src: 'C:\\L\\.so-update-new\\a', dst: 'C:\\L\\a', bak: 'C:\\L\\.so-update-old\\a' }, { src: 'C:\\L\\n\\Val\u2019s', dst: 'C:\\L\\Val\u2019s', bak: 'C:\\L\\o\\b' }],
    relaunch: ["C:\\L\\The Serpent's Oath.exe"], cleanup: ['C:\\L\\.so-update-old', 'C:\\L\\.so-update-new'],
  });
  assert.ok(ps.includes("'C:\\L\\The Serpent''s Oath.exe'"));
  assert.ok(ps.includes("'C:\\L\\Val\u2019\u2019s'"));
  assert.ok(!/\$\(|`/.test(ps.replace(/\$\(\(Get-Date\)[^)]*\)/g, '')), 'no expandable strings around the paths');
  assert.ok(ps.indexOf('for ($k = $pairs.Count - 1') > ps.indexOf('foreach ($x in $pairs)'));
  assert.ok(ps.includes("Remove-Item -LiteralPath 'C:\\L\\.so-update-old' -Recurse"));
});

// ---------- the one update job (lib/updateflow.js, Roy 07.11): the launcher alone, launcher.minimum, and no question asked ----------
import { newFlow, herculesFiles, MockServer as MS2 } from './helpers.mjs';
import { pathToFileURL } from 'node:url';
import { loadPlaywright, chromiumPath, UI } from './ui-sweep.mjs';
const GAME33 = { 'index.html': '<!doctype html><script src="hercules/hercules-runtime.js"></script>', 'game.js': 'window.R=33;' };

test('launcher.minimum: below it the release is refused (LAUNCHER_TOO_OLD) and the job runs the launcher alone from the signed block that came with the refusal; from the new version on the release opens', async (t) => {
  const server = await new MS2(await tmpdir('so-min')).start();
  t.after(() => server.stop());
  const setup = crypto.randomBytes(64 * 1024);
  await makeRelease(server, { tag: 'v35', round: 35, serial: 500, files: { ...GAME33, ...herculesFiles() }, launcherMin: '1.5.0', launcherLatest: '1.5.0', launcherPackages: { 'SerpentsOath-Setup.exe': setup } });
  const root = path.join(await tmpdir('so-min-game'), 'Game');
  const old = await newFlow(server, root, { launcherVersion: '1.3.0' });
  let refusal;
  try { await old.mgr.fetchManifest(); } catch (e) { refusal = e; }
  assert.equal(refusal.code, 'LAUNCHER_TOO_OLD', 'the game is not installed or updated by a launcher below the minimum');
  assert.equal(refusal.launcher.latest, '1.5.0');
  assert.ok(refusal.launcher.assets['win32-x64'].setup, 'the signed launcher block comes with the refusal');
  // the job: no manifest, no game folder: the launcher step alone, handed over, restart
  const ev = [];
  old.flow.on('phase', (p) => ev.push(p));
  const rec = [];
  const r = await old.flow.run({ kind: 'launcher', root: null, manifest: null, launcherInfo: refusal.launcher, beforeHandover: (h) => rec.push(h.install.kind) });
  assert.deepEqual(r.steps, ['launcher']); assert.equal(r.restarting, true); assert.equal(r.game, null); assert.equal(r.hercules, null);
  assert.deepEqual(ev.map((e) => e.phase), ['downloading', 'restarting']); assert.ok(ev.every((e) => e.step === 'launcher'));
  assert.deepEqual(rec, ['win-setup']);
  assert.equal(old.spawned.length, 1); assert.equal(sha(fs.readFileSync(old.spawned[0].file)), sha(setup));
  assert.ok(!fs.existsSync(root), 'nothing of the game was written');
  // the same kind with a game installed and no manifest: still the launcher alone (the game's update follows after the restart)
  // the new launcher: the release opens, and the job has nothing to do for the launcher
  const fresh = await newFlow(server, root, { launcherVersion: '1.5.0' });
  const m = await fresh.mgr.fetchManifest();
  assert.equal(m.launcher.minimum, '1.5.0');
  assert.deepEqual(await fresh.flow.launcherStep(m.launcher), { need: false, ok: false, code: null, to: '1.5.0', install: null });
  await assert.rejects(fresh.flow.run({ kind: 'launcher', root, manifest: m, launcherInfo: m.launcher }), (e) => e.code === 'SU_UPTODATE' && e.step === 'launcher');
  assert.equal(fresh.spawned.length, 0);
});

test('launcher-only: a release with nothing new for the game but a newer launcher runs the launcher step alone; where it cannot update itself the job says why and nothing is downloaded', async (t) => {
  const server = await new MS2(await tmpdir('so-lo')).start();
  t.after(() => server.stop());
  await makeRelease(server, { tag: 'v33', round: 33, serial: 100, files: { ...GAME33, ...herculesFiles() }, launcherLatest: '1.3.0' });
  const root = path.join(await tmpdir('so-lo-game'), 'Game');
  const f = await newFlow(server, root);
  await f.flow.run({ kind: 'install', root, manifest: await f.mgr.fetchManifest() });
  await makeRelease(server, { tag: 'v33b', round: 33, serial: 100, files: { ...GAME33, ...herculesFiles() }, launcherLatest: '1.5.0', launcherPackages: { 'SerpentsOath-Setup.exe': crypto.randomBytes(30 * 1024) } });
  const m = await f.mgr.fetchManifest();
  assert.equal(m.serial, (await f.mgr.readMarker(root)).serial, 'the game is up to date');
  server.log.length = 0;
  const r = await f.flow.run({ kind: 'launcher', root, manifest: m, launcherInfo: m.launcher });
  assert.deepEqual(r.steps, ['launcher']); assert.equal(r.restarting, true); assert.equal(f.spawned.length, 1);
  assert.deepEqual(server.hits(/content-/), [], 'no game or HERCULES file fetched');
  // cannot here: read-only / no package / a development run
  const ro = await newFlow(server, root, { stateDir: f.mgr.o.stateDir, platform: 'darwin-arm64', install: { kind: 'unsupported', reason: 'READONLY' } });
  await assert.rejects(ro.flow.run({ kind: 'launcher', root, manifest: m, launcherInfo: m.launcher }), (e) => e.code === 'SU_READONLY' && e.step === 'launcher');
  const mac = await newFlow(server, root, { stateDir: f.mgr.o.stateDir, platform: 'darwin-arm64', install: { kind: 'mac-app', assetKind: 'zip', bundle: '/A/x.app', appDir: '/A' } });
  await assert.rejects(mac.flow.run({ kind: 'launcher', root, manifest: m, launcherInfo: m.launcher }), (e) => e.code === 'SU_NO_PACKAGE');
  assert.equal(ro.spawned.length + mac.spawned.length, 0);
  assert.equal(server.hits(/SerpentsOath-Setup/).length, 1, 'only the one real run downloaded the package');
});

// the real launcher page (app/ui) in headless Chromium: no "Update launcher" question anywhere, the launcher's update is
// UPDATE's / the job's; the restart line; no HERCULES notice after a finished job (as test/music.test.mjs loads it)
const pw = await loadPlaywright();
const UISKIP = pw ? false : 'playwright is not installed';
const uiModel = (over = {}) => ({
  phase: 'ready',
  install: { status: 'ready', dir: 'C:\\Games\\SerpentsOath', round: '37', tag: 'v37', serial: 5, problems: 0 },
  remote: { state: 'ok', round: '37', tag: 'v37', serial: 5, dlSize: 412345678, size: 500000000, error: null },
  job: null, game: { running: false, launching: false, error: null, mode: null },
  hercules: { status: 'ready', code: null, version: '1.2.0', problems: [], detail: null },
  launch: { state: 'IDLE', mode: null, error: null, progress: null, busy: false },
  herculesNotice: null,
  launcher: { version: '1.5.0', latest: '1.6.0', updateAvailable: true, tooOld: false, self: { ok: true, code: null, kind: 'win-setup' }, error: null, result: null },
  installPanel: null, settings: { autoUpdate: false, music: false }, notice: null, defaultDir: 'C:\\Games',
  account: { status: 'signed-in', username: 'MedusaSlayer', email: 'a@b.co', storage: 'os', remember: true, terms: { version: '1', minAge: 13 } },
  ...over,
});
const UISTUB = ({ model, lang }) => {
  try { localStorage.setItem('so-launcher-lang', lang); localStorage.setItem('serpents-oath-lang', lang); } catch { /* none */ }
  let cb = null;
  window.__push = (m) => cb && cb(m);
  window.__actions = [];
  window.soLauncher = {
    hello: async () => ({ version: '1.5.0', platform: 'win32-x64', locale: 'en', systemLangs: [], clips: [], mediaBase: '', test: false, model }),
    news: async () => ({ source: 'none', entries: [] }),
    action: async (name, arg) => { window.__actions.push([name, arg]); return { ok: true }; }, win: () => {}, auth: async () => ({ ok: true }), setLang: () => {},
    onModel: (f) => { cb = f; }, onWin: () => {},
  };
};
const seen = (page) => page.evaluate(() => ({
  primary: document.querySelector('#primary-t').textContent, sub: document.querySelector('#primary-s').textContent, kind: document.querySelector('#primary').dataset.kind, disabled: document.querySelector('#primary').disabled,
  status: document.querySelector('#status-text').textContent, acts: [...document.querySelectorAll('#st-acts button')].map((b) => b.dataset.a),
  banner: { hidden: document.querySelector('#banner').hidden, text: document.querySelector('#banner span')?.textContent || '', buttons: [...document.querySelectorAll('#banner button')].map((b) => b.dataset.a || b.textContent), state: document.querySelector('#banner').dataset.state },
  notice: !document.querySelector('#hnotice').hidden, hmodal: !document.querySelector('#hmodal').hidden,
  phases: !document.querySelector('#phases').hidden, ph: ['#ph-game', '#ph-herc', '#ph-launcher'].map((s) => { const li = document.querySelector(s); return li.hidden ? '-' : li.dataset.st; }),
  anyLauncherUpdateButton: !!document.querySelector('button[data-a=launcher-update]'),
}));

test('the page never asks to update the launcher: UPDATE carries it (game update, launcher-only, too old), the banner only informs, the job shows the launcher step and "restarting to finish"; no HERCULES notice after a finished job', { skip: UISKIP, timeout: 120000 }, async () => {
  const chromium = pw.chromium || pw.default.chromium;
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox', '--allow-file-access-from-files'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1, bypassCSP: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(UISTUB, { model: uiModel(), lang: 'en' });
    await page.goto(pathToFileURL(UI).href);
    await page.waitForFunction(() => document.querySelector('#primary-t') && document.querySelector('#primary-t').textContent);
    const show = async (m) => { await page.evaluate((x) => window.__push(x), m); return seen(page); };
    // launcher-only (the game is up to date, the launcher is not): UPDATE for the launcher, an informative banner with no button, play-old chip
    let s = await seen(page);
    assert.equal(s.primary, 'UPDATE'); assert.equal(s.kind, 'update'); assert.equal(s.disabled, false); assert.match(s.sub, /Launcher 1\.6\.0/);
    assert.equal(s.banner.hidden, false); assert.deepEqual(s.banner.buttons, []); assert.match(s.banner.text, /launcher 1\.6\.0/); assert.equal(s.banner.state, 'self');
    assert.match(s.status, /Launcher 1\.6\.0 is out/); assert.deepEqual(s.acts, ['campaign']);
    assert.equal(s.anyLauncherUpdateButton, false); assert.equal(s.notice, false);
    // a game update too: UPDATE says the game's version, the banner still informs, still no button
    s = await show(uiModel({ remote: { state: 'ok', round: '38', tag: 'v38', serial: 6, dlSize: 1e6, size: 2e6, error: null } }));
    assert.equal(s.primary, 'UPDATE'); assert.match(s.sub, /38/); assert.deepEqual(s.banner.buttons, []); assert.equal(s.anyLauncherUpdateButton, false);
    // too old for the release (launcher.minimum): UPDATE for the launcher, the installed version still playable, the banner marked as required with no button
    s = await show(uiModel({ remote: { state: 'error', round: null, tag: null, serial: null, dlSize: null, size: null, error: 'LAUNCHER_TOO_OLD' }, launcher: { version: '1.5.0', latest: '1.6.0', updateAvailable: false, tooOld: true, self: { ok: true }, error: null, result: null } }));
    assert.equal(s.primary, 'UPDATE'); assert.match(s.sub, /1\.6\.0/); assert.deepEqual(s.banner.buttons, []); assert.match(s.banner.text, /needs launcher 1\.6\.0/); assert.deepEqual(s.acts, ['campaign']);
    // too old and no game installed: UPDATE (the launcher first), not a disabled DOWNLOAD
    s = await show(uiModel({ install: { status: 'not-installed', dir: null, round: null, tag: null, serial: 0, problems: 0 }, hercules: { status: 'unknown' }, remote: { state: 'error', error: 'LAUNCHER_TOO_OLD' }, launcher: { version: '1.5.0', latest: '1.6.0', updateAvailable: false, tooOld: true, self: { ok: true }, error: null, result: null } }));
    assert.equal(s.primary, 'UPDATE'); assert.equal(s.disabled, false); assert.deepEqual(s.banner.buttons, []);
    // where it cannot update itself: the website's link, as before (the one button that is not a question)
    s = await show(uiModel({ launcher: { version: '1.5.0', latest: '1.6.0', updateAvailable: true, tooOld: false, self: { ok: false, code: 'SU_NO_PACKAGE' }, error: null, result: null } }));
    assert.equal(s.primary, 'CAMPAIGN'); assert.deepEqual(s.banner.buttons, ['launcher-site']);
    // the job: the launcher step inside an update (three steps in the strip), its download, then the restart line
    s = await show(uiModel({ job: { kind: 'update', step: 'launcher', steps: ['game', 'hercules', 'launcher'], phase: 'downloading', version: '1.6.0', done: 4e6, total: 9e6, speed: 2e6 } }));
    assert.equal(s.primary, 'UPDATING'); assert.equal(s.phases, true); assert.deepEqual(s.ph, ['done', 'done', 'active']);
    assert.match(s.status, /Downloading launcher 1\.6\.0/); assert.equal(s.banner.state, 'busy'); assert.deepEqual(s.banner.buttons, []);
    s = await show(uiModel({ job: { kind: 'update', step: 'launcher', steps: ['game', 'hercules', 'launcher'], phase: 'restarting', version: '1.6.0', done: 0, total: 0 } }));
    assert.equal(s.status, 'Restarting to finish the update…');
    s = await show(uiModel({ job: { kind: 'launcher', step: 'launcher', steps: ['launcher'], phase: 'downloading', version: '1.6.0', done: 1, total: 9 } }));
    assert.deepEqual(s.ph, ['-', '-', 'active'], 'launcher-only: only its own step in the strip');
    s = await show(uiModel({ job: { kind: 'update', step: 'hercules', steps: ['game', 'hercules'], phase: 'hercules-check', done: 1, total: 9 } }));
    assert.deepEqual(s.ph, ['done', 'active', '-'], 'no launcher step when the release carries none');
    // a finished job: "Updated and verified.", no HERCULES notice, nothing to click
    s = await show(uiModel({ launcher: { version: '1.6.0', latest: '1.6.0', updateAvailable: false, tooOld: false, self: null, error: null, result: null }, notice: { kind: 'ok', code: 'UPDATED', hercules: { version: '1.2.0', upToDate: false } } }));
    assert.equal(s.status, 'Updated and verified.'); assert.equal(s.notice, false); assert.equal(s.banner.hidden, true); assert.equal(s.primary, 'CAMPAIGN');
    // a failed HERCULES check still shows the existing repair notice
    s = await show(uiModel({ herculesNotice: { stage: 'failed', code: 'INIT_FAILED', detail: 'x', problems: [] } }));
    assert.equal(s.notice, true);
    // a failed launcher step: the banner's error with Try again (the player's retry) and the website, as before
    s = await show(uiModel({ launcher: { version: '1.5.0', latest: '1.6.0', updateAvailable: true, tooOld: false, self: { ok: true }, error: 'HASH_MISMATCH', result: null } }));
    assert.equal(s.banner.state, 'error'); assert.deepEqual(s.banner.buttons, ['launcher-update', 'launcher-site']);
    // Hebrew and Spanish: the same, in their words
    await page.click('#lang'); await page.click('#lang-menu [data-l=he]');
    s = await show(uiModel());
    assert.equal(s.primary, 'עדכון'); assert.match(s.sub, /1\.6\.0/); assert.deepEqual(s.banner.buttons, []); assert.match(s.banner.text, /המשגר/);
    s = await show(uiModel({ job: { kind: 'update', step: 'launcher', steps: ['game', 'hercules', 'launcher'], phase: 'restarting', version: '1.6.0', done: 0, total: 0 } }));
    assert.equal(s.status, 'מפעיל מחדש כדי להשלים את העדכון…');
    await page.click('#lang'); await page.click('#lang-menu [data-l=es]');
    s = await show(uiModel());
    assert.equal(s.primary, 'ACTUALIZAR'); assert.deepEqual(s.banner.buttons, []);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); }
});
