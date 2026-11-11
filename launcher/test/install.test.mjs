// Updater tests against a local mock of GitHub Releases: real downloads over HTTP, real files on disk,
// real signed manifests made by tools/release.mjs. Each test gets its own server, folders and keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { MockServer, makeRelease, newManager, tmpdir, snapshot, sha, require, LIB } from './helpers.mjs';

const { MARKER, SUBFOLDER } = require(path.join(LIB, 'install.js'));

const big = (n, seed) => crypto.createHash('sha256').update(seed).digest().toString('hex').repeat(Math.ceil(n / 64)).slice(0, n);
const RNG = (n, seed) => { const parts = []; for (let i = 0; i * 32 < n; i++) parts.push(crypto.createHash('sha256').update(`${seed}:${i}`).digest()); return Buffer.concat(parts).subarray(0, n); };
const V30 = () => ({
  'index.html': '<!doctype html><title>The Serpent\'s Oath</title><script src="game.js"></script>',
  'game.js': RNG(300_000, 1), // incompressible: the download is really ~300 KB, so progress has many steps
  'style.css': big(20_000, 'css'),
  'fonts.css': big(10_000, 'fonts'),
});

async function setup(t) {
  const srvRoot = await tmpdir('so-srv');
  const server = await new MockServer(srvRoot).start();
  t.after(() => server.stop());
  const work = await tmpdir('so-work');
  return { server, work, root: path.join(work, 'Games', "The Serpent's Oath ünï") };
}

async function install(mgr, root) {
  const manifest = await mgr.fetchManifest();
  const loc = await mgr.checkLocation(root, manifest);
  assert.equal(loc.ok, true, JSON.stringify(loc));
  return mgr.run({ root: loc.root, manifest, mode: 'install' });
}

test('fresh install: INSTALL path downloads, verifies and marks the game ready (path with spaces/apostrophe/non-ASCII)', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30(), serial: 1000 });
  const mgr = await newManager(server, work);
  assert.equal((await mgr.detect()).status, 'not-installed');
  const progress = [], phases = [];
  mgr.on('progress', (p) => progress.push(p));
  mgr.on('phase', (p) => phases.push(p.phase));
  const r = await install(mgr, root);
  assert.equal(r.downloaded.length, 4);
  const d = await mgr.detect();
  assert.equal(d.status, 'ready');
  assert.equal(d.installDir, root);
  assert.equal(d.marker.round, 30);
  assert.equal(fs.readFileSync(path.join(root, 'game', 'game.js')).length, 300_000);
  // progress is byte-based, never goes backwards, and ends at exactly the total
  const dl = progress.filter((p) => p.phase === 'downloading');
  assert.ok(dl.length > 3, 'several progress events');
  for (let i = 1; i < dl.length; i++) assert.ok(dl[i].done >= dl[i - 1].done);
  const m = JSON.parse(fs.readFileSync(path.join(server.root, 'releases/download/v30/game-manifest.json')));
  const total = m.files.reduce((s, f) => s + f.dlSize, 0);
  assert.equal(dl.at(-1).done, total);
  assert.equal(dl.at(-1).total, total);
  assert.deepEqual(phases.filter((p, i) => p !== phases[i - 1]), ['planning', 'downloading', 'installing', 'verifying-update', 'done']);
  // no temp/staging files left for the player to see
  assert.deepEqual(fs.readdirSync(root).sort(), ['.serpents-oath-install.json', 'game']);
});

test('no update available: nothing is downloaded on the next start', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30(), serial: 1000 });
  const mgr = await newManager(server, work);
  await install(mgr, root);
  server.log.length = 0;
  const manifest = await mgr.fetchManifest();
  const d = await mgr.detect();
  assert.equal(d.marker.serial, manifest.serial);
  const plan = await mgr.plan(root, manifest, d.marker);
  assert.equal(plan.download.length, 0);
  assert.equal(server.hits(/content-/).length, 0);
});

test('one changed file: only that file is downloaded, unchanged files are skipped; a dropped file is removed', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: { ...V30(), 'old.js': 'gone next time' }, serial: 1000 });
  const mgr = await newManager(server, work);
  await install(mgr, root);
  const v31 = V30(); v31['style.css'] = big(20_000, 'css v31');
  await makeRelease(server, { tag: 'v31', round: 31, files: v31, serial: 2000 });
  server.log.length = 0;
  const manifest = await mgr.fetchManifest();
  const r = await mgr.run({ root, manifest, mode: 'update' });
  assert.deepEqual(r.downloaded, ['style.css']);
  assert.deepEqual(r.skipped.sort(), ['fonts.css', 'game.js', 'index.html']);
  assert.deepEqual(r.removed, ['old.js']);
  assert.deepEqual(server.hits(/content-/).map((h) => path.basename(h.path)), ['content-style.css.gz']);
  assert.equal(fs.readFileSync(path.join(root, 'game', 'style.css'), 'utf8'), v31['style.css']);
  assert.ok(!fs.existsSync(path.join(root, 'game', 'old.js')));
  assert.equal((await mgr.detect()).marker.round, 31);
});

test('missing file and corrupted file: detected as damaged; REPAIR re-downloads only those', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30(), serial: 1000 });
  const mgr = await newManager(server, work);
  await install(mgr, root);
  fs.rmSync(path.join(root, 'game', 'fonts.css'));
  const buf = fs.readFileSync(path.join(root, 'game', 'game.js')); buf[5] ^= 0xff; fs.writeFileSync(path.join(root, 'game', 'game.js'), buf);
  const d = await mgr.detect();
  assert.equal(d.status, 'damaged');
  assert.deepEqual(d.problems.map((p) => p.path + ':' + p.problem).sort(), ['fonts.css:missing', 'game.js:hash']);
  server.log.length = 0;
  const r = await mgr.run({ root, manifest: await mgr.fetchManifest(), mode: 'repair' });
  assert.deepEqual(r.downloaded.sort(), ['fonts.css', 'game.js']);
  assert.equal((await mgr.detect()).status, 'ready');
});

test('corrupted download (SHA-256 mismatch): refused after retries, the installed game stays intact and launchable', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30(), serial: 1000 });
  const mgr = await newManager(server, work);
  await install(mgr, root);
  const before = await snapshot(path.join(root, 'game'));
  const v31 = V30(); v31['game.js'] = RNG(300_000, 7);
  await makeRelease(server, { tag: 'v31', round: 31, files: v31, serial: 2000 });
  server.faults.set('/releases/download/v31/content-game.js.gz', { corrupt: true });
  const retries = [];
  mgr.on('retry', (r) => retries.push(r));
  await assert.rejects(mgr.run({ root, manifest: await mgr.fetchManifest(), mode: 'update' }), (e) => e.code === 'HASH_MISMATCH');
  assert.ok(retries.length >= 1);
  assert.deepEqual(await snapshot(path.join(root, 'game')), before);
  const d = await mgr.detect();
  assert.equal(d.status, 'ready');
  assert.equal(d.marker.round, 30);
});

test('invalid manifest, bad signature, wrong platform, unsupported schema, launcher too old: all refused', async (t) => {
  const { server, work } = await setup(t);
  const mgr = await newManager(server, work);
  const expect = async (code) => assert.rejects(mgr.fetchManifest(), (e) => e.code === code || assert.fail(`${e.code} != ${code}`));
  await expect('NO_RELEASE'); // a "latest" release without a launcher manifest (today's v35)
  await makeRelease(server, { tag: 'v30', files: V30(), platforms: 'win32-x64' + (process.platform === 'win32' ? '-other' : '') });
  await expect('WRONG_PLATFORM');
  await makeRelease(server, { tag: 'v31', files: V30(), editManifest: (m) => { m.schema = 2; } });
  await expect('UNSUPPORTED');
  await makeRelease(server, { tag: 'v32', files: V30(), launcherMin: '9.0.0', launcherLatest: '9.0.0' });
  await expect('LAUNCHER_TOO_OLD');
  const out = await makeRelease(server, { tag: 'v33', files: V30() });
  fs.appendFileSync(path.join(out, 'game-manifest.json'), ' ');
  await expect('BAD_SIGNATURE');
  await makeRelease(server, { tag: 'v34', files: V30(), editManifest: (m) => { m.files[0].size = 'big'; } });
  await expect('BAD_MANIFEST');
  fs.writeFileSync(path.join(out, 'game-manifest.json'), '{not json');
  server.latestTag = 'v33';
  await expect('BAD_SIGNATURE');
});

test('malicious ../ and absolute paths in a validly signed manifest: refused before anything is written', async (t) => {
  const { server, work, root } = await setup(t);
  const outside = path.join(work, 'outside.txt');
  for (const [i, evil] of ['../../outside.txt', outside, '..\\..\\outside.txt'].entries()) {
    await makeRelease(server, { tag: 'v4' + i, files: V30(), editManifest: (m) => { m.files[1].path = evil; } });
    const mgr = await newManager(server, work);
    await assert.rejects(mgr.fetchManifest(), (e) => e.code === 'UNSAFE_PATH');
  }
  await makeRelease(server, { tag: 'v50', files: V30(), editManifest: (m) => { m.delete = ['../../../important.txt']; } });
  await assert.rejects((await newManager(server, work)).fetchManifest(), (e) => e.code === 'UNSAFE_PATH');
  assert.ok(!fs.existsSync(outside));
  assert.ok(!fs.existsSync(root));
});

test('failed download (HTTP 500 twice) is retried and succeeds', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30() });
  server.faults.set('/releases/download/v30/content-game.js.gz', { fail500: 2 });
  const mgr = await newManager(server, work);
  const retries = [];
  mgr.on('retry', (r) => retries.push(r));
  await install(mgr, root);
  assert.equal(retries.length, 2);
  assert.equal((await mgr.detect()).status, 'ready');
});

test('interrupted download resumes with an HTTP Range request (no re-download of what arrived)', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30() });
  server.faults.set('/releases/download/v30/content-game.js.gz', { cutAfter: 120_000, cutTimes: 1 });
  const mgr = await newManager(server, work);
  await install(mgr, root);
  const hits = server.hits(/content-game\.js\.gz/);
  assert.equal(hits.length, 2);
  assert.equal(hits[0].range, null);
  assert.match(hits[1].range, /^bytes=\d+-$/);
  assert.ok(Number(hits[1].range.match(/\d+/)[0]) >= 100_000);
  assert.equal((await mgr.detect()).status, 'ready');
});

test('cancelled install (launcher closed mid-download) leaves a resumable partial install; RESUME finishes it', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30() });
  server.faults.set('/releases/download/v30/content-game.js.gz', { slowChunk: 16_384, slowMs: 30 });
  const mgr = await newManager(server, work);
  const manifest = await mgr.fetchManifest();
  const ac = new AbortController();
  mgr.on('progress', (p) => { if (p.phase === 'downloading' && p.file === 'game.js' && p.done > 150_000) ac.abort(); });
  await assert.rejects(mgr.run({ root, manifest, mode: 'install', signal: ac.signal }), (e) => e.code === 'ABORTED');
  const mgr2 = await newManager(server, work, { stateDir: mgr.o.stateDir });
  const d = await mgr2.detect();
  assert.equal(d.status, 'partial');
  assert.ok(!fs.existsSync(path.join(root, 'game', 'game.js')), 'nothing half-written goes live');
  server.faults.delete('/releases/download/v30/content-game.js.gz');
  server.log.length = 0;
  await mgr2.run({ root, manifest, mode: 'install' });
  const hit = server.hits(/content-game\.js\.gz/);
  assert.equal(hit.length, 1);
  assert.match(hit[0].range, /^bytes=\d+-$/);
  assert.equal((await mgr2.detect()).status, 'ready');
});

test('failure while installing files rolls back: the previous version is restored exactly', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30(), serial: 1 });
  const mgr = await newManager(server, work);
  await install(mgr, root);
  const before = await snapshot(path.join(root, 'game'));
  const markerBefore = fs.readFileSync(path.join(root, MARKER), 'utf8');
  const v31 = V30(); v31['game.js'] = RNG(300_000, 9); v31['style.css'] = 'new'; v31['new.js'] = 'added';
  await makeRelease(server, { tag: 'v31', round: 31, files: v31, serial: 2 });
  const mgr2 = await newManager(server, work, { stateDir: mgr.o.stateDir, faultAfterMove: (p) => p === 'new.js' });
  await assert.rejects(mgr2.run({ root, manifest: await mgr2.fetchManifest(), mode: 'update' }), (e) => e.code === 'TEST_FAULT');
  assert.deepEqual(await snapshot(path.join(root, 'game')), before);
  assert.equal(fs.readFileSync(path.join(root, MARKER), 'utf8'), markerBefore);
  assert.ok(!fs.existsSync(path.join(root, '.so-journal.json')));
  assert.equal((await mgr2.detect()).status, 'ready');
});

test('power cut in the middle of applying: the journal rolls it back on the next start', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30(), serial: 1 });
  const mgr = await newManager(server, work);
  await install(mgr, root);
  const before = await snapshot(path.join(root, 'game'));
  // simulate: journal written, game.js moved to backup, new game.js half in place, then the process died
  fs.mkdirSync(path.join(root, '.so-backup'), { recursive: true });
  fs.renameSync(path.join(root, 'game', 'game.js'), path.join(root, '.so-backup', 'game.js'));
  fs.writeFileSync(path.join(root, 'game', 'game.js'), 'half of a new file');
  fs.writeFileSync(path.join(root, 'game', 'brand-new.js'), 'new');
  const oldMarker = JSON.parse(fs.readFileSync(path.join(root, MARKER), 'utf8'));
  fs.writeFileSync(path.join(root, '.so-journal.json'), JSON.stringify({ v: 1, phase: 'apply', serial: 2, oldMarker, moves: [{ path: 'game.js', hadLive: true }, { path: 'brand-new.js', hadLive: false }] }));
  fs.writeFileSync(path.join(root, MARKER), JSON.stringify({ ...oldMarker, serial: 2, round: 31 }));
  const d = await (await newManager(server, work, { stateDir: mgr.o.stateDir })).detect();
  assert.equal(d.status, 'ready');
  assert.equal(d.marker.serial, oldMarker.serial);
  assert.deepEqual(await snapshot(path.join(root, 'game')), before);
});

test('offline / GitHub unreachable: the check fails clearly, the installed game is still ready to play', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30() });
  const mgr = await newManager(server, work);
  await install(mgr, root);
  await server.stop();
  await assert.rejects(mgr.fetchManifest(), (e) => e.code === 'OFFLINE');
  const d = await mgr.detect();
  assert.equal(d.status, 'ready');
  assert.ok(fs.existsSync(mgr.entryPath(d.installDir, d.marker)));
});

test('saves, preferences and unrelated files are never touched by install, update, removal or repair', async (t) => {
  const { server, work, root } = await setup(t);
  const userData = path.join(work, 'AppData', 'Roaming', 'SerpentsOath'); // where the launcher keeps saves (Local Storage)
  fs.mkdirSync(path.join(userData, 'Local Storage', 'leveldb'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'Local Storage', 'leveldb', '000003.log'), 'serpents-oath-save: {"lang":"he","chapter":5}');
  fs.writeFileSync(path.join(userData, 'Preferences'), '{"so_display":"window"}');
  await makeRelease(server, { tag: 'v30', files: { ...V30(), 'old.js': 'x' } });
  const mgr = await newManager(server, work, { protectedDirs: [userData] });
  await install(mgr, root);
  fs.writeFileSync(path.join(root, 'my notes.txt'), 'mine');
  fs.writeFileSync(path.join(root, 'game', 'screenshot-1.png'), 'mine too');
  const saves = await snapshot(userData);
  const v31 = V30(); v31['index.html'] += '<!-- 31 -->';
  await makeRelease(server, { tag: 'v31', round: 31, files: v31, serial: Math.floor(Date.now() / 1000) + 10, del: ['screenshot-2.png'] });
  await mgr.run({ root, manifest: await mgr.fetchManifest(), mode: 'update' });
  fs.rmSync(path.join(root, 'game', 'fonts.css'));
  await mgr.run({ root, manifest: await mgr.fetchManifest(), mode: 'repair' });
  assert.deepEqual(await snapshot(userData), saves);
  assert.equal(fs.readFileSync(path.join(root, 'my notes.txt'), 'utf8'), 'mine');
  assert.equal(fs.readFileSync(path.join(root, 'game', 'screenshot-1.png'), 'utf8'), 'mine too');
  // the saves folder can never be chosen as (or inside) the install location
  assert.equal((await mgr.checkLocation(path.join(userData, 'Game'))).reason, 'PROTECTED');
  assert.equal((await mgr.checkLocation(path.dirname(userData))).reason, 'PROTECTED');
});

test('install location: empty folder, non-empty folder (own subfolder), conflicts, no space, no permission, adopt existing', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30() });
  const mgr = await newManager(server, work);
  const manifest = await mgr.fetchManifest();
  const empty = path.join(work, 'empty'); fs.mkdirSync(empty);
  assert.deepEqual(await mgr.checkLocation(empty, manifest).then((r) => [r.ok, r.root]), [true, empty]);
  const busy = path.join(work, 'Documents'); fs.mkdirSync(busy); fs.writeFileSync(path.join(busy, 'cv.docx'), 'x');
  assert.deepEqual(await mgr.checkLocation(busy, manifest).then((r) => [r.ok, r.root]), [true, path.join(busy, SUBFOLDER)]);
  fs.mkdirSync(path.join(busy, SUBFOLDER)); fs.writeFileSync(path.join(busy, SUBFOLDER, 'other.txt'), 'x');
  assert.equal((await mgr.checkLocation(busy, manifest)).reason, 'NOT_EMPTY');
  assert.equal((await mgr.checkLocation('relative/path', manifest)).reason, 'NOT_ABSOLUTE');
  const file = path.join(work, 'afile'); fs.writeFileSync(file, 'x');
  assert.equal((await mgr.checkLocation(file, manifest)).reason, 'NOT_A_FOLDER');
  const huge = { ...manifest, files: manifest.files.map((f) => ({ ...f, size: 1e15 })) };
  assert.equal((await mgr.checkLocation(empty, huge)).reason, 'NO_SPACE');
  // the INSTALL button never overwrites: running an install into a non-empty folder is refused
  await assert.rejects(mgr.run({ root: busy, manifest, mode: 'install' }), (e) => e.code === 'NOT_EMPTY');
  assert.equal(fs.readFileSync(path.join(busy, 'cv.docx'), 'utf8'), 'x');
  // adopt: pointing at an existing installation (or its parent) finds it instead of downloading a second copy
  await install(mgr, root);
  const mgr2 = await newManager(server, work);
  assert.deepEqual(await mgr2.checkLocation(root, manifest).then((r) => [r.adopt, r.root]), [true, root]);
  assert.deepEqual(await mgr2.checkLocation(path.dirname(root), manifest).then((r) => r.adopt), false);
  if (process.getuid && process.getuid() === 0) {
    // root ignores permissions: check write access as an unprivileged user instead
    const ro = path.join('/tmp', 'so-ro-' + process.pid); fs.mkdirSync(ro, { mode: 0o755 });
    t.after(() => fs.rmSync(ro, { recursive: true, force: true }));
    const out = execFileSync('setpriv', ['--reuid=nobody', '--regid=nogroup', '--clear-groups', process.execPath, '-e',
      `require(${JSON.stringify(path.join(LIB, 'fsutil.js'))}).probeWritable(${JSON.stringify(ro)}).then((r) => console.log(JSON.stringify(r)))`], { encoding: 'utf8' });
    assert.deepEqual(JSON.parse(out), { ok: false, code: 'EACCES' });
  } else {
    const ro = path.join(work, 'readonly'); fs.mkdirSync(ro, { mode: 0o555 });
    assert.equal((await mgr.checkLocation(ro, manifest)).reason, 'NO_PERMISSION');
  }
});

test('game running: the update downloads but is applied only after the game closes', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30(), serial: 1 });
  const mgr = await newManager(server, work);
  await install(mgr, root);
  const v31 = V30(); v31['game.js'] = RNG(300_000, 3);
  await makeRelease(server, { tag: 'v31', round: 31, files: v31, serial: 2 });
  let gameOpen = true, release;
  const phases = [];
  mgr.on('phase', (p) => phases.push(p.phase));
  const job = mgr.run({ root, manifest: await mgr.fetchManifest(), mode: 'update', mayApply: () => !gameOpen, waitApply: () => new Promise((r) => { release = r; }) });
  while (!release) await new Promise((r) => setTimeout(r, 20));
  assert.ok(phases.includes('waiting-for-game'));
  assert.equal(sha(fs.readFileSync(path.join(root, 'game', 'game.js'))), sha(V30()['game.js']), 'the running game\'s files are untouched');
  gameOpen = false; release();
  await job;
  assert.equal(sha(fs.readFileSync(path.join(root, 'game', 'game.js'))), sha(v31['game.js']));
});

test('two updaters at once on the same installation: the second is refused (BUSY)', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30() });
  server.faults.set('/releases/download/v30/content-game.js.gz', { slowChunk: 30_000, slowMs: 40 });
  const mgr = await newManager(server, work);
  const manifest = await mgr.fetchManifest();
  const first = mgr.run({ root, manifest, mode: 'install' });
  await new Promise((r) => setTimeout(r, 150));
  // a different process holds the lock: fake its pid as our parent's (alive, not us)
  const lock = path.join(root, '.so-update.lock');
  const mine = fs.readFileSync(lock, 'utf8');
  fs.writeFileSync(lock, JSON.stringify({ pid: process.ppid, at: Date.now() }));
  await assert.rejects((await newManager(server, work)).run({ root, manifest, mode: 'install' }), (e) => e.code === 'BUSY');
  fs.writeFileSync(lock, mine);
  await first;
});

test('downgrade / replayed old manifest: an older release never replaces a newer install', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v31', round: 31, files: V30(), serial: 5000 });
  const mgr = await newManager(server, work);
  await install(mgr, root);
  await makeRelease(server, { tag: 'v30', round: 30, files: V30(), serial: 4000 });
  await assert.rejects(mgr.run({ root, manifest: await mgr.fetchManifest(), mode: 'update' }), (e) => e.code === 'DOWNGRADE');
});

test('redirect to a host that is not allowed: refused', async (t) => {
  const { server, work } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30() });
  server.latestTag = null;
  server.redirects.set('/releases/latest/download/game-manifest.json', 'http://localhost:9/evil.json');
  const mgr = await newManager(server, work);
  await assert.rejects(mgr.fetchManifest(), (e) => ['URL_NOT_ALLOWED', 'OFFLINE'].includes(e.code));
});

test('a symlink planted in the game folder is not written through', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: { ...V30(), 'sub/a.js': 'a' }, serial: 1 });
  const mgr = await newManager(server, work);
  await install(mgr, root);
  const outside = path.join(work, 'elsewhere'); fs.mkdirSync(outside);
  fs.rmSync(path.join(root, 'game', 'sub'), { recursive: true });
  fs.symlinkSync(outside, path.join(root, 'game', 'sub'), 'dir');
  await makeRelease(server, { tag: 'v31', files: { ...V30(), 'sub/a.js': 'b' }, serial: 2 });
  await assert.rejects(mgr.run({ root, manifest: await mgr.fetchManifest(), mode: 'update' }), (e) => e.code === 'LINK');
  assert.deepEqual(fs.readdirSync(outside), []);
});

test('detect: an install in the default location is found without the launcher state; a moved/deleted one is "missing"', async (t) => {
  const { server, work } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30() });
  const def = path.join(work, 'default-location');
  const mgr = await newManager(server, work, { defaultDir: def });
  await install(mgr, def);
  const fresh = await newManager(server, work, { defaultDir: def }); // e.g. launcher state lost
  const d = await fresh.detect();
  assert.equal(d.status, 'ready');
  assert.equal(d.adopted, true);
  fs.renameSync(def, def + '-moved');
  assert.equal((await fresh.detect()).status, 'missing');
  const loc = await fresh.checkLocation(def + '-moved');
  assert.equal(loc.adopt, true);
});

test('partial install can be cleaned up safely (only the launcher\'s own files)', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v30', files: V30() });
  server.faults.set('/releases/download/v30/content-game.js.gz', { status: 404 });
  const mgr = await newManager(server, work);
  await assert.rejects(install(mgr, root), (e) => e.code === 'HTTP');
  assert.equal((await mgr.detect()).status, 'partial');
  await mgr.cleanupPartial(root);
  assert.ok(!fs.existsSync(root));
  assert.equal((await mgr.detect()).status, 'not-installed');
});

// ---------- the one update job (lib/updateflow.js, Roy 07.11): the game, HERCULES and the launcher itself in one run ----------
import { newFlow, herculesFiles } from './helpers.mjs';
const GAME = (round) => ({ 'index.html': `<!doctype html><script src="hercules/hercules-runtime.js"></script><script src="game.js"></script>`, 'game.js': `window.R=${round};` + 'x'.repeat(50_000), 'style.css': 'body{}', 'fonts.css': '' });
const SETUP = () => crypto.randomBytes(200 * 1024);
const PKG = { 'SerpentsOath-Setup.exe': SETUP() };
const byStep = (ev) => ev.map((e) => e.step);
const firstIdx = (ev, s) => ev.findIndex((e) => e.step === s), lastIdx = (ev, s) => ev.length - 1 - [...ev].reverse().findIndex((e) => e.step === s);
function record(flow) {
  const ev = [];
  for (const n of ['steps', 'step', 'phase', 'progress', 'retry']) flow.on(n, (p) => ev.push(n === 'steps' ? { kind: n, steps: p } : { kind: n, ...p }));
  return ev;
}

test('one job: the game files, then HERCULES, then the launcher itself; one event stream in that order; the restart is handed over by itself', async (t) => {
  const { server, work, root } = await setup(t);
  // round 33: the game and HERCULES, the launcher this one already is (1.3.0): the job has two steps and no restart
  await makeRelease(server, { tag: 'v33', round: 33, serial: 1000, files: { ...GAME(33), ...herculesFiles() }, launcherLatest: '1.3.0' });
  const f = await newFlow(server, work);
  const r0 = await f.flow.run({ kind: 'install', root, manifest: await f.mgr.fetchManifest(), launcherInfo: (await f.mgr.fetchManifest()).launcher });
  assert.deepEqual(r0.steps, ['game', 'hercules']);
  assert.equal(r0.restarting, false); assert.equal(f.spawned.length, 0);
  assert.equal(r0.hercules.version, '1.1.0'); assert.equal(r0.hercules.upToDate, false);
  assert.equal((await f.mgr.detect()).status, 'ready');
  assert.equal((await f.herc.inspect(root, { gameMarker: await f.mgr.readMarker(root) })).status, 'ready');
  // round 34: a changed game file, the same HERCULES, and launcher 1.5.0 with its setup in the release
  const v34 = GAME(34);
  await makeRelease(server, { tag: 'v34', round: 34, serial: 2000, files: { ...v34, ...herculesFiles() }, launcherLatest: '1.5.0', launcherPackages: PKG });
  server.log.length = 0;
  const manifest = await f.mgr.fetchManifest();
  const ev = record(f.flow);
  const before = [];
  const r = await f.flow.run({ kind: 'update', root, manifest, launcherInfo: manifest.launcher, beforeHandover: async (h) => before.push({ h, spawnedThen: f.spawned.length }) });
  assert.deepEqual(r.steps, ['game', 'hercules', 'launcher']);
  assert.deepEqual(ev[0], { kind: 'steps', steps: ['game', 'hercules', 'launcher'] });
  // never interleaved: every game event before every HERCULES event before every launcher event
  const named = ev.filter((e) => e.step);
  assert.ok(lastIdx(named, 'game') < firstIdx(named, 'hercules') && lastIdx(named, 'hercules') < firstIdx(named, 'launcher'), byStep(named).join(','));
  assert.deepEqual([...new Set(named.filter((e) => e.kind === 'phase' && e.step === 'game').map((e) => e.phase))], ['planning', 'downloading', 'installing', 'verifying-update', 'done']);
  assert.deepEqual([...new Set(named.filter((e) => e.kind === 'phase' && e.step === 'hercules').map((e) => e.phase))], ['hercules-verify', 'hercules-check', 'hercules-done'], 'HERCULES unchanged: verified, nothing downloaded');
  assert.deepEqual([...new Set(named.filter((e) => e.kind === 'phase' && e.step === 'launcher').map((e) => e.phase))], ['downloading', 'restarting']);
  const dl = named.filter((e) => e.kind === 'progress' && e.step === 'launcher');
  assert.ok(dl.length >= 1 && dl.at(-1).done === PKG['SerpentsOath-Setup.exe'].length && dl.every((e, i) => i === 0 || e.done >= dl[i - 1].done), 'the launcher download has real, rising progress');
  // the game is at 34, HERCULES still ready for it, the record was written before the hand-over, the setup handed over silently
  assert.equal(fs.readFileSync(path.join(root, 'game', 'game.js'), 'utf8'), v34['game.js']);
  assert.equal((await f.mgr.detect()).marker.round, 34);
  assert.equal((await f.herc.inspect(root, { gameMarker: await f.mgr.readMarker(root) })).status, 'ready');
  assert.equal(server.hits(/content-hercules/).length, 0, 'HERCULES up to date: not fetched again');
  assert.equal(before.length, 1); assert.equal(before[0].spawnedThen, 0, 'beforeHandover runs before the spawn');
  assert.equal(before[0].h.install.kind, 'win-setup');
  assert.equal(f.spawned.length, 1);
  assert.deepEqual(f.spawned[0].args, ['/S', '/RELAUNCH', '/D=' + f.appDir]);
  assert.equal(sha(fs.readFileSync(f.spawned[0].file)), sha(PKG['SerpentsOath-Setup.exe']), 'the handed-over file is the release\'s setup, verified');
  assert.deepEqual(r.launcher, { to: '1.5.0', kind: 'win-setup', type: 'setup' });
  assert.equal(r.restarting, true);
});

test('the game window is open: the game files wait for it as before, and so does the launcher step; nothing is handed over until the game closes', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v33', round: 33, serial: 1000, files: { ...GAME(33), ...herculesFiles() }, launcherLatest: '1.3.0' });
  const f = await newFlow(server, work);
  await f.flow.run({ kind: 'install', root, manifest: await f.mgr.fetchManifest() });
  await makeRelease(server, { tag: 'v34', round: 34, serial: 2000, files: { ...GAME(34), ...herculesFiles() }, launcherLatest: '1.5.0', launcherPackages: PKG });
  const manifest = await f.mgr.fetchManifest();
  let gameOpen = true, release = null;
  const waits = [];
  f.flow.on('phase', (p) => { if (p.phase === 'waiting-for-game') waits.push(p.step); });
  const job = f.flow.run({ kind: 'update', root, manifest, launcherInfo: manifest.launcher, mayApply: () => !gameOpen, waitApply: () => new Promise((r) => { release = r; }) });
  while (!release) await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(waits, ['game']);
  assert.equal(fs.readFileSync(path.join(root, 'game', 'game.js'), 'utf8'), GAME(33)['game.js'], 'the running game\'s files are untouched');
  const first = release; release = null; first(); // the game closes... and is opened again while HERCULES runs
  while (!release) await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(waits, ['game', 'launcher']);
  assert.equal(f.spawned.length, 0, 'the launcher package is downloaded and verified, but not handed over while the game runs');
  assert.equal(fs.readFileSync(path.join(root, 'game', 'game.js'), 'utf8'), GAME(34)['game.js'], 'the game files went in when it first closed');
  gameOpen = false; release();
  const r = await job;
  assert.equal(r.restarting, true); assert.equal(f.spawned.length, 1);
});

test('the launcher step fails (a package that fails its SHA-256): the game and HERCULES are in place, the error names the launcher step, nothing is handed over', async (t) => {
  const { server, work, root } = await setup(t);
  await makeRelease(server, { tag: 'v33', round: 33, serial: 1000, files: { ...GAME(33), ...herculesFiles() }, launcherLatest: '1.3.0' });
  const f = await newFlow(server, work);
  await f.flow.run({ kind: 'install', root, manifest: await f.mgr.fetchManifest() });
  await makeRelease(server, { tag: 'v34', round: 34, serial: 2000, files: { ...GAME(34), ...herculesFiles() }, launcherLatest: '1.5.0', launcherPackages: PKG });
  server.faults.set('/releases/download/v34/SerpentsOath-Setup.exe', { corrupt: true });
  const manifest = await f.mgr.fetchManifest();
  let err;
  try { await f.flow.run({ kind: 'update', root, manifest, launcherInfo: manifest.launcher }); } catch (e) { err = e; }
  assert.equal(err.code, 'HASH_MISMATCH'); assert.equal(err.step, 'launcher');
  assert.deepEqual(err.flow.steps, ['game', 'hercules', 'launcher']);
  assert.equal(err.flow.hercules.version, '1.1.0', 'what finished before it is reported');
  assert.equal((await f.mgr.detect()).marker.round, 34);
  assert.equal((await f.herc.inspect(root, { gameMarker: await f.mgr.readMarker(root) })).status, 'ready');
  assert.equal(f.spawned.length, 0);
  // a launcher that cannot update itself here (no package for this installation): the job runs the rest and says so
  const g = await newFlow(server, work, { stateDir: f.mgr.o.stateDir, install: { kind: 'win-portable', assetKind: 'zip', appDir: 'C:\\x', exe: 'C:\\x\\a.exe' } });
  const r = await g.flow.run({ kind: 'repair', root, manifest, launcherInfo: manifest.launcher });
  assert.deepEqual(r.steps, ['game', 'hercules']); assert.equal(r.launcherSkipped, 'SU_NO_PACKAGE'); assert.equal(r.to, '1.5.0');
  assert.equal(r.restarting, false); assert.equal(g.spawned.length, 0);
});
