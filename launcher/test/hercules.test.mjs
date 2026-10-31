// HERCULES Anti-Cheat, the launcher's side (lib/hercules.js) and the LaunchCoordinator (lib/launch.js), without Electron:
// real signed releases (tools/release.mjs) on the local mock GitHub, real downloads, real files.
//   node --test launcher/test/hercules.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MockServer, makeRelease, newManager, tmpdir, testKeys, require, LIB } from './helpers.mjs';

const { Hercules, splitManifest, SIGNED } = require(path.join(LIB, 'hercules.js'));
const { LaunchCoordinator } = require(path.join(LIB, 'launch.js'));
const { makeConfig } = require(path.join(LIB, 'config.js'));
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HPKG = path.join(REPO, 'hercules');

// a release: a tiny game + the real HERCULES package from the repo (hercules/, exactly as build-content.mjs ships it)
export function herculesFiles(edit = {}) {
  const pkg = JSON.parse(fs.readFileSync(path.join(HPKG, 'hercules.json'), 'utf8'));
  const out = { 'hercules/hercules.json': fs.readFileSync(path.join(HPKG, 'hercules.json')) };
  for (const f of pkg.files) out['hercules/' + f.path] = fs.readFileSync(path.join(HPKG, f.path));
  return { ...out, ...edit };
}
const GAME = (round) => ({ 'index.html': `<!doctype html><script src="hercules/hercules-runtime.js"></script><script src="game.js"></script>`, 'game.js': `window.R=${round};` + 'x'.repeat(50_000), 'style.css': 'body{}', 'fonts.css': '' });

async function setup(t, { round = 33, files } = {}) {
  const server = await new MockServer(await tmpdir('so-hsrv')).start();
  t.after(() => server.stop());
  const root = path.join(await tmpdir('so-hwork'), 'Game');
  await makeRelease(server, { tag: 'v' + round, round, serial: 100, files: files || { ...GAME(round), ...herculesFiles() } });
  const mgr = await newManager(server, root, { launcherVersion: '1.3.0' });
  const k = await testKeys();
  const herc = new Hercules({ cfg: makeConfig({ testBase: server.base }), fetch: globalThis.fetch, publicKey: k.pubPem, platform: `${process.platform}-${process.arch}`, launcherVersion: '1.3.0', lock: (r) => mgr.lock(r, false) });
  return { server, root, mgr, herc };
}
// the launcher's job: phase 1 (the game, without HERCULES' files) then phase 2 (HERCULES)
async function installBoth({ mgr, herc, root }, events = []) {
  const manifest = await mgr.fetchManifest();
  await mgr.run({ root, manifest: splitManifest(manifest).game, mode: 'install' });
  const on = (e) => events.push(e);
  herc.on('phase', on); herc.on('progress', on);
  try { return await herc.install(root, manifest, { gameMarker: await mgr.readMarker(root) }); } finally { herc.off('phase', on); herc.off('progress', on); }
}

test('fresh install: the game phase leaves HERCULES out, the HERCULES phase installs and verifies it with real progress', async (t) => {
  const s = await setup(t);
  const ev = [];
  const r = await installBoth(s, ev);
  assert.equal(r.upToDate, false);
  assert.deepEqual(r.downloaded.sort(), ['hercules/hercules-badge-2x.png', 'hercules/hercules-badge.png', 'hercules/hercules-runtime.js', 'hercules/hercules.json']);
  const marker = await s.mgr.readMarker(s.root);
  assert.ok(marker.files.every((f) => !f.path.startsWith('hercules/')), 'the game marker does not list HERCULES files');
  const phases = ev.filter((e) => e.phase && e.total !== undefined && e.done === undefined).map((e) => e.phase);
  assert.deepEqual(phases, ['hercules-verify', 'hercules-download', 'hercules-install', 'hercules-check', 'hercules-done']);
  const dl = ev.filter((e) => e.phase === 'hercules-download' && e.done !== undefined);
  assert.ok(dl.length >= 4 && dl.at(-1).done === dl.at(-1).total && dl.every((e, i) => i === 0 || e.done >= dl[i - 1].done), 'download progress is real and monotonic');
  assert.ok(ev.filter((e) => e.done !== undefined).every((e) => e.total > 0 && e.done >= 0 && e.done <= e.total), 'done never above total, in every HERCULES phase');
  const h = await s.herc.inspect(s.root, { gameMarker: marker });
  assert.equal(h.status, 'ready'); assert.equal(h.version, '1.0.0');
  assert.ok(fs.existsSync(path.join(s.root, SIGNED)) && fs.existsSync(path.join(s.root, SIGNED + '.sig')));
  // the install folder: only the markers, the kept release and the game (no staging leftovers)
  assert.deepEqual(fs.readdirSync(s.root).sort(), ['.hercules-install.json', '.serpents-oath-install.json', SIGNED, SIGNED + '.sig', 'game']);
  // offline, or against another release location: the kept manifest is only read for its hashes, so it still checks out
  const k = await testKeys();
  const away = new Hercules({ cfg: makeConfig({ testBase: 'http://127.0.0.1:9/' }), fetch: null, publicKey: k.pubPem, platform: `${process.platform}-${process.arch}`, launcherVersion: '1.3.0' });
  assert.equal((await away.inspect(s.root, { gameMarker: marker })).status, 'ready');
});

test('second run: HERCULES already valid is verified, not downloaded again (idempotent, no duplicates)', async (t) => {
  const s = await setup(t);
  await installBoth(s);
  const before = s.server.hits(/content-hercules/).length;
  const r = await s.herc.install(s.root, await s.mgr.fetchManifest(), { gameMarker: await s.mgr.readMarker(s.root) });
  assert.equal(r.upToDate, true); assert.equal(r.downloaded.length, 0);
  assert.equal(s.server.hits(/content-hercules/).length, before, 'nothing fetched');
  assert.deepEqual(fs.readdirSync(path.join(s.root, 'game', 'hercules')).sort(), ['hercules-badge-2x.png', 'hercules-badge.png', 'hercules-runtime.js', 'hercules.json']);
});

test('missing, damaged and incompatible packages are told apart; repair downloads only what is wrong', async (t) => {
  const s = await setup(t);
  await installBoth(s);
  const marker = await s.mgr.readMarker(s.root);
  const rt = path.join(s.root, 'game', 'hercules', 'hercules-runtime.js');
  // damaged: one byte of the runtime
  const good = fs.readFileSync(rt); fs.writeFileSync(rt, Buffer.concat([good.subarray(0, 100), Buffer.from('X'), good.subarray(101)]));
  let h = await s.herc.inspect(s.root, { gameMarker: marker });
  assert.equal(h.status, 'damaged'); assert.equal(h.code, 'DAMAGED'); assert.deepEqual(h.problems, [{ path: 'hercules/hercules-runtime.js', problem: 'hash' }]);
  const before = s.server.hits(/content-hercules/).length;
  const r = await s.herc.install(s.root, await s.mgr.fetchManifest(), { gameMarker: marker });
  assert.deepEqual(r.downloaded, ['hercules/hercules-runtime.js'], 'repair fetched only the damaged file');
  assert.equal(s.server.hits(/content-hercules/).length, before + 1);
  assert.equal((await s.herc.inspect(s.root, { gameMarker: marker })).status, 'ready');
  // missing: the whole folder
  await fsp.rm(path.join(s.root, 'game', 'hercules'), { recursive: true });
  h = await s.herc.inspect(s.root, { gameMarker: marker });
  assert.equal(h.status, 'missing'); assert.equal(h.code, 'MISSING');
  // never installed here (no kept release manifest): missing
  await installBoth(s);
  await fsp.rm(path.join(s.root, SIGNED));
  assert.equal((await s.herc.inspect(s.root, { gameMarker: marker })).status, 'damaged'); // package there, its signed list gone
  await fsp.rm(path.join(s.root, 'game', 'hercules'), { recursive: true });
  assert.equal((await s.herc.inspect(s.root, { gameMarker: marker })).code, 'MISSING');
  // a forged kept manifest (the signature no longer matches): damaged, never trusted
  await installBoth(s);
  const sp = path.join(s.root, SIGNED); fs.writeFileSync(sp, fs.readFileSync(sp, 'utf8').replace('"serial": 100', '"serial": 101'));
  h = await s.herc.inspect(s.root, { gameMarker: marker });
  assert.equal(h.code, 'DAMAGED'); assert.equal(h.problems[0].problem, 'signature');
  // incompatible: the installed game is older than the package needs
  await installBoth(s);
  h = await s.herc.inspect(s.root, { gameMarker: { ...marker, round: 31 } });
  assert.equal(h.status, 'incompatible'); assert.equal(h.code, 'VERSION_MISMATCH');
  // incompatible: the package belongs to another release than the installed game
  h = await s.herc.inspect(s.root, { gameMarker: { ...marker, serial: 99 } });
  assert.equal(h.code, 'VERSION_MISMATCH');
});

test('a package the launcher is too old for, and a release without HERCULES', async (t) => {
  const pkg = JSON.parse(fs.readFileSync(path.join(HPKG, 'hercules.json'), 'utf8'));
  pkg.requires.launcher = '9.0.0';
  const s = await setup(t, { files: { ...GAME(33), ...herculesFiles({ 'hercules/hercules.json': JSON.stringify(pkg) }) } });
  await assert.rejects(installBoth(s), (e) => e.code === 'VERSION_MISMATCH');
  const s2 = await setup(t, { files: GAME(33) });
  await assert.rejects(installBoth(s2), (e) => e.code === 'NOT_IN_RELEASE');
});

test('a download that fails its checksum is never installed (and the network error is reported as such)', async (t) => {
  const s = await setup(t);
  const manifest = await s.mgr.fetchManifest();
  await s.mgr.run({ root: s.root, manifest: splitManifest(manifest).game, mode: 'install' });
  const asset = '/releases/download/v33/content-hercules__hercules-runtime.js.gz';
  s.server.faults.set(asset, { corrupt: true });
  await assert.rejects(s.herc.install(s.root, manifest, { gameMarker: await s.mgr.readMarker(s.root) }), (e) => ['DAMAGED', 'NETWORK'].includes(e.code));
  assert.ok(!fs.existsSync(path.join(s.root, 'game', 'hercules', 'hercules-runtime.js')), 'nothing half-installed');
  s.server.faults.set(asset, { status: 404 });
  await assert.rejects(s.herc.install(s.root, manifest, { gameMarker: await s.mgr.readMarker(s.root) }), (e) => e.code === 'NETWORK');
  s.server.faults.delete(asset);
  const r = await s.herc.install(s.root, manifest, { gameMarker: await s.mgr.readMarker(s.root) });
  assert.equal(r.version, '1.0.0');
});

test('bootstrap: initialises the verified runtime and mints a one-time token; a runtime that does not compile fails', async (t) => {
  const s = await setup(t);
  await installBoth(s);
  const marker = await s.mgr.readMarker(s.root);
  const h = await s.herc.inspect(s.root, { gameMarker: marker });
  const a = await s.herc.bootstrap(s.root, h, { mode: 'online' });
  const b = await s.herc.bootstrap(s.root, h, { mode: 'campaign' });
  assert.equal(a.ok, true); assert.equal(a.mode, 'online'); assert.equal(a.version, '1.0.0'); assert.equal(a.gameRound, 33);
  assert.ok(a.token.length >= 32 && a.token !== b.token, 'a fresh token per launch');
  // a release whose runtime is broken (validly signed, so only initialisation can catch it)
  const bad = fs.readFileSync(path.join(HPKG, 'hercules-runtime.js'), 'utf8').replace("'use strict';", "'use strict'; if (;");
  const pkg = JSON.parse(fs.readFileSync(path.join(HPKG, 'hercules.json'), 'utf8'));
  const crypto = await import('node:crypto');
  pkg.files = pkg.files.map((f) => (f.path === 'hercules-runtime.js' ? { ...f, size: Buffer.byteLength(bad), sha256: crypto.createHash('sha256').update(bad).digest('hex') } : f));
  const s2 = await setup(t, { files: { ...GAME(33), ...herculesFiles({ 'hercules/hercules-runtime.js': bad, 'hercules/hercules.json': JSON.stringify(pkg) }) } });
  await installBoth(s2);
  const h2 = await s2.herc.inspect(s2.root, { gameMarker: await s2.mgr.readMarker(s2.root) });
  assert.equal(h2.status, 'ready', 'the files themselves are intact');
  await assert.rejects(s2.herc.bootstrap(s2.root, h2, { mode: 'campaign' }), (e) => e.code === 'INIT_FAILED');
});

// ---------------------------------------------------------------- the coordinator
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
function coordinator(over = {}) {
  const calls = [];
  const c = new LaunchCoordinator({
    steps: {
      signedIn: () => true,
      auth: async (m) => { calls.push('auth:' + m); return { ok: true }; },
      check: async (m, p) => { calls.push('check:' + m); p(5, 10); await tick(); p(10, 10); return { ok: true, attestation: { token: 't', mode: m } }; },
      splash: async () => { calls.push('splash'); await tick(20); },
      open: async (m, a) => { calls.push('open:' + m + ':' + a.mode); },
      ...over,
    },
  });
  const states = []; c.on('change', (v) => states.push(v.state));
  return { c, calls, states };
}
test('coordinator: the states in order, the mode carried to the game, never before HERCULES_READY', async () => {
  const { c, calls, states } = coordinator();
  c.authenticated(true);
  const r = await c.launch('online');
  assert.equal(r.ok, true);
  assert.deepEqual(calls, ['auth:online', 'check:online', 'splash', 'open:online:online']);
  const seq = states.filter((s, i) => s !== states[i - 1]);
  assert.deepEqual(seq, ['AUTHENTICATED', 'MODE_SELECTED', 'HERCULES_CHECKING', 'HERCULES_READY', 'SPLASH_VISIBLE', 'GAME_STARTING']);
  assert.equal(c.gameReady(), true); assert.equal(c.state, 'GAME_READY');
  assert.equal((await c.launch('campaign')).code, 'RUNNING');
  c.gameClosed(); assert.equal(c.state, 'AUTHENTICATED');
});
test('coordinator: a second press during a launch is refused (one splash, one window)', async () => {
  const { c, calls } = coordinator();
  c.authenticated(true);
  const [a, b, d] = await Promise.all([c.launch('campaign'), c.launch('campaign'), c.launch('online')]);
  assert.equal(a.ok, true); assert.equal(b.code, 'BUSY'); assert.equal(d.code, 'BUSY');
  assert.equal(calls.filter((x) => x === 'splash').length, 1);
  assert.equal(calls.filter((x) => x.startsWith('open')).length, 1);
});
test('coordinator: a failed check never shows the splash or opens the game, and returns to the menu with the error', async () => {
  const { c, calls } = coordinator({ check: async () => ({ ok: false, code: 'DAMAGED', details: [{ path: 'hercules/hercules.json', problem: 'hash' }] }) });
  c.authenticated(true);
  const r = await c.launch('campaign');
  assert.equal(r.code, 'DAMAGED');
  assert.ok(!calls.includes('splash') && !calls.some((x) => x.startsWith('open')));
  assert.equal(c.state, 'AUTHENTICATED'); assert.equal(c.error.code, 'DAMAGED'); assert.equal(c.error.mode, 'campaign');
  const bad = await c.launch('arena');
  assert.equal(bad.code, 'MODE_INVALID');
  const { c: c2, calls: k2 } = coordinator({ auth: async () => ({ ok: false, code: 'NOT_AUTHENTICATED', silent: true, signedOut: true }) });
  assert.equal((await c2.launch('online')).code, 'NOT_AUTHENTICATED');
  assert.equal(c2.state, 'IDLE'); assert.equal(c2.error, null); assert.ok(!k2.includes('check:online'));
});

// the pre-launch splash (lib/splash.js splashBounds): owner 31.10 "make the anti-cheat logo 30% smaller" -> x0.7 of the
// round-34 size (about 42% of the shorter fit, at most 768 x 512), same 3:2, centred on the work area
test('splash: the window (the logo fills it) is 70% of its old size, 3:2, centred', () => {
  const { splashBounds, LOGO_SCALE } = require(path.join(LIB, 'splash.js'));
  assert.equal(LOGO_SCALE, 0.7);
  const scr = (wa) => ({ getPrimaryDisplay: () => ({ workArea: wa }), getDisplayMatching: () => ({ workArea: wa }) });
  const old = (wa) => { let h = Math.round(Math.min(wa.height * 0.42, (wa.width * 0.42) / 1.5, 512)); h = Math.max(160, h - (h % 2)); return { w: Math.round(h * 1.5), h }; };
  for (const wa of [{ x: 0, y: 0, width: 1920, height: 1040 }, { x: 0, y: 0, width: 1280, height: 680 }, { x: -1920, y: 0, width: 1920, height: 1050 }, { x: 0, y: 30, width: 3840, height: 2100 }, { x: 0, y: 0, width: 2560, height: 1400 }]) {
    const b = splashBounds(scr(wa)), o = old(wa);
    assert.equal(b.width / b.height, 1.5, JSON.stringify(b));
    assert.ok(Math.abs(b.height / o.h - 0.7) < 0.01 && Math.abs(b.width / o.w - 0.7) < 0.01, `${b.width}x${b.height} vs old ${o.w}x${o.h}`);
    assert.ok(Math.abs(b.x + b.width / 2 - (wa.x + wa.width / 2)) <= 1 && Math.abs(b.y + b.height / 2 - (wa.y + wa.height / 2)) <= 1, 'centred');
  }
  assert.deepEqual(splashBounds(scr({ x: 0, y: 0, width: 1920, height: 1040 })), { x: 731, y: 367, width: 459, height: 306 }); // was 654 x 436
  assert.deepEqual(splashBounds(scr({ x: 0, y: 0, width: 3840, height: 2120 })), { x: 1652, y: 881, width: 537, height: 358 }); // was 768 x 512 (the cap)
  const near = splashBounds({ getPrimaryDisplay: () => { throw new Error('not this one'); }, getDisplayMatching: () => ({ workArea: { x: 1920, y: 0, width: 1920, height: 1040 } }) }, { x: 2000, y: 10, width: 10, height: 10 });
  assert.equal(near.x, 1920 + 731); // on the launcher's screen
});
