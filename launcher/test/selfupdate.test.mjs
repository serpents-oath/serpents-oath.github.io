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
