// Test helpers: a local mock of GitHub Releases + the site (Range requests, redirects, injected faults), and a way
// to make real signed releases with the real release tool (tools/release.mjs).
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
export const require = createRequire(import.meta.url);
export const LIB = path.join(here, '..', 'app', 'lib');
export const RELEASE_TOOL = path.join(here, '..', 'tools', 'release.mjs');

export async function tmpdir(name = 'so') { return fsp.mkdtemp(path.join(os.tmpdir(), `${name}-`)); }

// One key pair per test run, written to a temp folder (test-only; never the release key).
let keys = null;
export async function testKeys() {
  if (keys) return keys;
  const dir = await tmpdir('so-keys');
  execFileSync(process.execPath, [RELEASE_TOOL, 'keygen', '--out', dir]);
  keys = { dir, priv: path.join(dir, 'private.pem'), pub: path.join(dir, 'public.pem'), pubPem: fs.readFileSync(path.join(dir, 'public.pem'), 'utf8') };
  return keys;
}

export class MockServer {
  constructor(root) { this.root = root; this.log = []; this.faults = new Map(); this.latestTag = null; this.redirects = new Map(); }
  async start(port = 0) { // (0: any free port)
    this.server = http.createServer((req, res) => this.handle(req, res).catch((e) => { res.statusCode = 500; res.end(String(e)); }));
    await new Promise((r, j) => { this.server.once('error', j); this.server.listen(port, '127.0.0.1', r); });
    this.port = this.server.address().port;
    this.base = `http://127.0.0.1:${this.port}/`;
    return this;
  }
  stop() { return new Promise((r) => { this.server.closeAllConnections?.(); this.server.close(() => r()); }); }
  hits(re) { return this.log.filter((l) => re.test(l.path)); }
  async handle(req, res) {
    const u = new URL(req.url, this.base);
    const p = decodeURIComponent(u.pathname);
    this.log.push({ path: p, range: req.headers.range || null, inm: req.headers['if-none-match'] || null });
    if (this.redirects.has(p)) { res.writeHead(302, { Location: this.redirects.get(p) }); return res.end(); }
    const latest = /^\/releases\/latest\/download\/(.+)$/.exec(p);
    if (latest) {
      if (!this.latestTag) { res.writeHead(404); return res.end('no release'); }
      res.writeHead(302, { Location: `/releases/download/${this.latestTag}/${latest[1]}` }); return res.end();
    }
    const f = this.faults.get(p) || {};
    if (f.delayMs) await new Promise((r) => setTimeout(r, f.delayMs));
    if (f.fail500 > 0) { f.fail500--; res.writeHead(500); return res.end('boom'); }
    if (f.status) { res.writeHead(f.status); return res.end(); }
    const file = path.join(this.root, p);
    if (!file.startsWith(this.root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    let body = await fsp.readFile(file);
    if (f.corrupt) { body = Buffer.from(body); body[Math.floor(body.length / 2)] ^= 0xff; }
    const etag = '"' + crypto.createHash('md5').update(body).digest('hex') + '"';
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ETag: etag }); return res.end(); }
    let start = 0, status = 200;
    const headers = { 'Content-Type': 'application/octet-stream', ETag: etag, 'Accept-Ranges': 'bytes' };
    const m = /^bytes=(\d+)-$/.exec(req.headers.range || '');
    if (m && !f.noRange && Number(m[1]) < body.length) { start = Number(m[1]); status = 206; headers['Content-Range'] = `bytes ${start}-${body.length - 1}/${body.length}`; }
    const slice = body.subarray(start);
    headers['Content-Length'] = slice.length;
    res.writeHead(status, headers);
    if (f.cutAfter != null && f.cutTimes > 0) {
      f.cutTimes--;
      res.write(slice.subarray(0, f.cutAfter));
      setTimeout(() => res.destroy(), 20);
      return;
    }
    if (f.stallAfter != null && f.stallTimes > 0) { f.stallTimes--; res.write(slice.subarray(0, f.stallAfter)); return; /* never ends */ }
    if (f.slowChunk) {
      for (let i = 0; i < slice.length; i += f.slowChunk) {
        if (res.destroyed) return;
        res.write(slice.subarray(i, i + f.slowChunk));
        await new Promise((r) => setTimeout(r, f.slowMs || 20));
      }
      return res.end();
    }
    res.end(slice);
  }
}

// Make a signed release <tag> on the mock server from a {path: content} map, with the real release tool.
// launcherPackages: { 'SerpentsOath-Setup.exe': bytes, ... } put next to the content before finalize, so the signed
// manifest's launcher.assets names them (the launcher's own update, lib/selfupdate.js).
export async function makeRelease(server, { tag, round = 30, files, serial, platforms = `${process.platform}-${process.arch}`, launcherMin = '1.0.0', launcherLatest = '1.0.0', del, setLatest = true, editManifest, launcherPackages }) {
  const k = await testKeys();
  const content = await tmpdir('so-content');
  for (const [rel, data] of Object.entries(files)) { await fsp.mkdir(path.dirname(path.join(content, rel)), { recursive: true }); await fsp.writeFile(path.join(content, rel), data); }
  const out = path.join(server.root, 'releases', 'download', tag);
  await fsp.mkdir(out, { recursive: true });
  const base = server.base + 'releases/download/';
  const a = ['pack', '--content', content, '--out', out, '--tag', tag, '--round', String(round), '--asset-base', base, '--platforms', platforms, '--launcher-min', launcherMin, '--launcher-latest', launcherLatest];
  if (del) a.push('--delete', del.join(','));
  execFileSync(process.execPath, [RELEASE_TOOL, ...a]);
  for (const [n, bytes] of Object.entries(launcherPackages || {})) await fsp.writeFile(path.join(out, n), bytes);
  const f = ['finalize', '--dir', out, '--key', k.priv, '--asset-base', base];
  if (serial) f.push('--serial', String(serial));
  execFileSync(process.execPath, [RELEASE_TOOL, ...f]);
  if (editManifest) {
    // re-sign a hand-edited manifest (tests that a *validly signed* but bad manifest is still refused)
    const mp = path.join(out, 'game-manifest.json');
    const m = JSON.parse(await fsp.readFile(mp, 'utf8'));
    editManifest(m);
    const bytes = Buffer.from(JSON.stringify(m));
    await fsp.writeFile(mp, bytes);
    const key = crypto.createPrivateKey(await fsp.readFile(k.priv, 'utf8'));
    await fsp.writeFile(mp + '.sig', crypto.sign(null, bytes, key).toString('base64'));
  }
  if (setLatest) server.latestTag = tag;
  return out;
}

export async function newManager(server, root, extra = {}) {
  const { makeConfig } = require(path.join(LIB, 'config.js'));
  const { GameManager } = require(path.join(LIB, 'install.js'));
  const k = await testKeys();
  const stateDir = extra.stateDir || (await tmpdir('so-state'));
  return new GameManager({
    cfg: makeConfig({ testBase: server.base }), fetch: globalThis.fetch, stateDir, publicKey: k.pubPem,
    platform: `${process.platform}-${process.arch}`, launcherVersion: extra.launcherVersion || '1.0.0',
    defaultDir: extra.defaultDir || path.join(root, 'default-location'), protectedDirs: extra.protectedDirs || [stateDir], ...extra,
  });
}

export const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
export async function snapshot(dir) {
  const out = {};
  const walk = async (d) => {
    for (const e of await fsp.readdir(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) await walk(p); else out[path.relative(dir, p)] = sha(await fsp.readFile(p));
    }
  };
  await walk(dir);
  return out;
}

// The HERCULES Anti-Cheat package (the repo's hercules/: hercules.json and the files it lists) as release content, exactly
// as launcher/build/build-content.mjs ships it. edit: { 'hercules/<file>': bytes } overrides.
export const HERCULES_PKG = path.join(here, '..', '..', 'hercules');
export function herculesFiles(edit = {}) {
  const pkg = JSON.parse(fs.readFileSync(path.join(HERCULES_PKG, 'hercules.json'), 'utf8'));
  const out = { 'hercules/hercules.json': fs.readFileSync(path.join(HERCULES_PKG, 'hercules.json')) };
  for (const f of pkg.files) out['hercules/' + f.path] = fs.readFileSync(path.join(HERCULES_PKG, f.path));
  return { ...out, ...edit };
}

// The one update flow (lib/updateflow.js) wired like main.js does it: the GameManager and Hercules for this machine's
// platform, a SelfUpdater acting as a Windows setup installation (launcher packages exist for win32-x64) whose hand-over
// is recorded in `spawned` instead of started. launcherVersion is the running launcher's.
export async function newFlow(server, root, { launcherVersion = '1.3.0', stateDir, install, platform = 'win32-x64' } = {}) {
  const { makeConfig } = require(path.join(LIB, 'config.js'));
  const { Hercules } = require(path.join(LIB, 'hercules.js'));
  const { SelfUpdater } = require(path.join(LIB, 'selfupdate.js'));
  const { UpdateFlow } = require(path.join(LIB, 'updateflow.js'));
  const k = await testKeys();
  const mgr = await newManager(server, root, { launcherVersion, ...(stateDir ? { stateDir } : {}) });
  const cfg = makeConfig({ testBase: server.base });
  const herc = new Hercules({ cfg, fetch: globalThis.fetch, publicKey: k.pubPem, platform: `${process.platform}-${process.arch}`, launcherVersion, lock: (r) => mgr.lock(r, false) });
  const spawned = [], watched = [];
  const appDir = 'C:\\Users\\Ana\\AppData\\Local\\Programs\\The Serpent\'s Oath Launcher';
  const selfUpdater = new SelfUpdater({
    cfg, fetch: globalThis.fetch, stateDir: mgr.o.stateDir, platform, version: launcherVersion, pid: 999999,
    install: install || { kind: 'win-setup', assetKind: 'setup', appDir, exe: appDir + '\\The Serpent\'s Oath.exe' },
    // (1.7.6) the setup's watch script (started right after the setup, -SetupPid) is recorded apart: spawned stays the hand-over
    spawn: (file, args, options) => { (args.includes('-SetupPid') ? watched : spawned).push({ file, args, options }); return { unref() {}, on() {} }; },
  });
  const flow = new UpdateFlow({ mgr, herc, selfUpdater, launcherVersion });
  return { mgr, herc, selfUpdater, flow, spawned, watched, appDir };
}
