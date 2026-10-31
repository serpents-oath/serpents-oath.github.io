'use strict';
// Install, verify, repair and update the game content, all inside the launcher process.
//
// Folder layout (root = the folder the player chose):
//   root/.serpents-oath-install.json   marker: what is installed here (version, serial, every file's size + SHA-256)
//   root/game/...                      the update-managed game files (index.html is the entry point)
//   root/.so-staging/                  downloads in progress (.part, resumable) and verified files waiting to go live
//   root/.so-backup/ + .so-journal.json  only while an update is being applied (crash-safe rollback)
//   root/.so-update.lock               held while an install/update runs
// Saves are NOT here: they live in the launcher's user-data folder (%APPDATA%\SerpentsOath), which this module never
// writes to apart from its own small state.json. Nothing outside root/game is ever replaced or deleted, and inside it
// only files a manifest names.
const EventEmitter = require('events');
const path = require('path');
const fsp = require('fs/promises');
const fs = require('fs');
const zlib = require('zlib');
const crypto = require('crypto');
const { pipeline } = require('stream/promises');
const { Transform } = require('stream');
const { resolveInside, resolveInsideNoLinks, assertNotLink } = require('./paths');
const { exists, readJson, writeJsonAtomic, renameRetry, hashFile, freeBytes, probeWritable, rmrf, isEmptyDir } = require('./fsutil');
const { fetchBytes, downloadFile, withRetry, NetError } = require('./http');
const { openManifest, ManifestError } = require('./manifest');

const MARKER = '.serpents-oath-install.json';
const GAME = 'game';
const STAGING = '.so-staging';
const BACKUP = '.so-backup';
const JOURNAL = '.so-journal.json';
const LOCK = '.so-update.lock';
const SUBFOLDER = "The Serpent's Oath";
const PRODUCT = 'serpents-oath';

class InstallError extends Error {
  constructor(msg, code, extra = {}) { super(msg); this.code = code; Object.assign(this, extra); }
}

const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

class GameManager extends EventEmitter {
  // opts: { cfg, fetch, stateDir, publicKey, platform, launcherVersion, defaultDir, protectedDirs: [userData, ...] }
  constructor(opts) {
    super();
    this.o = opts;
    this.ctx = { cfg: opts.cfg, fetch: opts.fetch };
    this.statePath = path.join(opts.stateDir, 'state.json');
  }

  // ---------- persistent launcher state (per user, outside the game folder) ----------
  async readState() { return (await readJson(this.statePath)) || {}; }
  async writeState(patch) { const s = { ...(await this.readState()), ...patch }; await writeJsonAtomic(this.statePath, s); return s; }

  async readMarker(root) {
    const m = await readJson(path.join(root, MARKER)).catch(() => null);
    if (!m || m.product !== PRODUCT || m.format !== 1) return null;
    if (m.complete && !Array.isArray(m.files)) return null;
    return m;
  }

  // ---------- what is installed, and is it intact? ----------
  // Returns { status: 'ready' | 'damaged' | 'partial' | 'missing', marker, problems }
  async inspect(root, { onProgress } = {}) {
    if (!(await exists(root))) return { status: 'missing', marker: null, problems: [] };
    await this.recover(root);
    const marker = await this.readMarker(root);
    if (!marker) return { status: 'missing', marker: null, problems: [] };
    if (!marker.complete) return { status: 'partial', marker, problems: [] };
    const gameDir = path.join(root, GAME);
    const total = sum(marker.files, (f) => f.size);
    let done = 0;
    const problems = [];
    for (const f of marker.files) {
      let p;
      try { p = await resolveInsideNoLinks(gameDir, f.path); } catch { problems.push({ path: f.path, problem: 'unsafe' }); continue; }
      let st;
      try { st = await fsp.stat(p); } catch { problems.push({ path: f.path, problem: 'missing' }); done += f.size; continue; }
      if (!st.isFile() || st.size !== f.size) { problems.push({ path: f.path, problem: 'size' }); done += f.size; continue; }
      const h = await hashFile(p, (n) => { done += n; if (onProgress) onProgress(done, total); });
      if (h !== f.sha256) problems.push({ path: f.path, problem: 'hash' });
    }
    if (!marker.files.some((f) => f.path === marker.entry)) problems.push({ path: marker.entry, problem: 'missing' });
    return { status: problems.length ? 'damaged' : 'ready', marker, problems };
  }

  // Detect the installation: the saved location first, then the default location (adopted only if it holds our marker).
  async detect({ onProgress } = {}) {
    const st = await this.readState();
    if (st.installDir) {
      const r = await this.inspect(st.installDir, { onProgress });
      return { ...r, installDir: st.installDir };
    }
    const def = this.o.defaultDir;
    if (def && (await this.readMarker(def))) {
      const r = await this.inspect(def, { onProgress });
      if (r.status !== 'missing') { await this.writeState({ installDir: def }); return { ...r, installDir: def, adopted: true }; }
    }
    return { status: 'not-installed', installDir: null, marker: null, problems: [] };
  }

  entryPath(root, marker) { return resolveInside(path.join(root, GAME), marker.entry); }

  // ---------- the release manifest ----------
  async fetchManifest({ signal } = {}) {
    const cfg = this.o.cfg;
    const [m, s] = await Promise.all([
      withRetry(() => fetchBytes(this.ctx, cfg.manifestUrl, { maxBytes: 1 << 20, timeoutMs: 12000, signal, accept404: true }), { tries: 2, signal, delays: [1500] }),
      withRetry(() => fetchBytes(this.ctx, cfg.manifestUrl + '.sig', { maxBytes: 4096, timeoutMs: 12000, signal, accept404: true }), { tries: 2, signal, delays: [1500] }),
    ]);
    if (m.status === 404 || s.status === 404) throw new ManifestError('the latest release has no launcher manifest yet', 'NO_RELEASE');
    const manifest = openManifest(m.bytes, s.bytes.toString('utf8'), this.o.publicKey, {
      assetPrefix: cfg.assetPrefix, platform: this.o.platform, launcherVersion: this.o.launcherVersion,
    });
    // the exact signed bytes, kept by the HERCULES phase next to the game (lib/hercules.js re-checks them offline)
    Object.defineProperty(manifest, 'signed', { value: { bytes: m.bytes, sig: s.bytes.toString('utf8') }, enumerable: false });
    await this.writeState({ lastCheck: { at: new Date().toISOString(), serial: manifest.serial, round: manifest.game.round, tag: manifest.game.tag } }).catch(() => {});
    return manifest;
  }

  // ---------- choosing where to install ----------
  // Returns { ok, root, adopt, reason, free, need }. Never writes anything except a probe file that is removed again.
  async checkLocation(dir, manifest) {
    if (typeof dir !== 'string' || !path.isAbsolute(dir)) return { ok: false, reason: 'NOT_ABSOLUTE' };
    dir = path.resolve(dir);
    for (const p of this.o.protectedDirs || []) {
      const rel = path.relative(path.resolve(p), dir), back = path.relative(dir, path.resolve(p));
      if (!rel || (!rel.startsWith('..') && !path.isAbsolute(rel)) || (!back.startsWith('..') && !path.isAbsolute(back))) return { ok: false, reason: 'PROTECTED' };
    }
    try { await assertNotLink(dir); } catch { return { ok: false, reason: 'LINK' }; }
    if (await this.readMarker(dir)) return { ok: true, root: dir, adopt: true };
    const sub = path.join(dir, SUBFOLDER);
    if (await this.readMarker(sub)) return { ok: true, root: sub, adopt: true };
    let root = dir;
    try {
      if (await exists(dir)) {
        const st = await fsp.stat(dir);
        if (!st.isDirectory()) return { ok: false, reason: 'NOT_A_FOLDER' };
        if (!(await isEmptyDir(dir))) {
          root = sub; // a folder that already holds other things: install into our own subfolder, never beside them
          if (await exists(sub) && !(await isEmptyDir(sub))) return { ok: false, root: sub, reason: 'NOT_EMPTY' };
        }
      }
    } catch (e) { return { ok: false, reason: e.code === 'EACCES' || e.code === 'EPERM' ? 'NO_PERMISSION' : 'UNREADABLE' }; }
    const w = await probeWritable(root);
    if (!w.ok) return { ok: false, root, reason: w.code === 'ENOENT' ? 'NO_DRIVE' : 'NO_PERMISSION' };
    const free = await freeBytes(root);
    const need = manifest ? needBytes(manifest) : null;
    if (free != null && need != null && free < need) return { ok: false, root, reason: 'NO_SPACE', free, need };
    return { ok: true, root, adopt: false, free, need };
  }

  // ---------- plan: which files actually need downloading ----------
  async plan(root, manifest, marker) {
    const gameDir = path.join(root, GAME);
    const download = [], keep = [];
    for (const f of manifest.files) {
      const p = await resolveInsideNoLinks(gameDir, f.path);
      let ok = false;
      try {
        const st = await fsp.stat(p);
        ok = st.isFile() && st.size === f.size && (await hashFile(p)) === f.sha256;
      } catch { ok = false; }
      (ok ? keep : download).push(f);
    }
    const shipped = new Set(manifest.files.map((f) => f.path.toLowerCase()));
    const candidates = new Set([...(marker?.files || []).map((f) => f.path), ...manifest.delete]);
    const remove = [];
    for (const p of candidates) {
      if (shipped.has(String(p).toLowerCase())) continue;
      let abs;
      try { abs = await resolveInsideNoLinks(gameDir, p); } catch { continue; }
      try { if ((await fsp.lstat(abs)).isFile()) remove.push(p); } catch { /* already gone */ }
    }
    return { download, keep, remove, dlBytes: sum(download, (f) => f.dlSize), size: sum(download, (f) => f.size) };
  }

  // ---------- the whole job: install / update / repair ----------
  // opts: { root, manifest, mode: 'install'|'update'|'repair', signal, mayApply: () => bool, waitApply: () => Promise }
  async run({ root, manifest, mode, signal, mayApply, waitApply }) {
    root = path.resolve(root);
    const release = await this.lock(root, mode === 'install');
    try {
      await this.recover(root);
      let marker = await this.readMarker(root);
      if (mode === 'install' && !marker) {
        const names = (await fsp.readdir(root)).filter((n) => ![LOCK, STAGING, GAME, '.DS_Store', 'Thumbs.db', 'desktop.ini'].includes(n));
        if (names.length) throw new InstallError('the folder is not empty', 'NOT_EMPTY');
        if (await exists(path.join(root, GAME)) && !(await isEmptyDir(path.join(root, GAME)))) throw new InstallError('the folder is not empty', 'NOT_EMPTY');
        marker = { product: PRODUCT, format: 1, complete: false, installId: crypto.randomUUID(), createdAt: new Date().toISOString(), round: manifest.game.round, serial: 0, files: [] };
        await writeJsonAtomic(path.join(root, MARKER), marker);
      }
      if (!marker) throw new InstallError('no installation here', 'NOT_INSTALLED');
      await this.writeState({ installDir: root });
      if (marker.complete && marker.serial > manifest.serial) throw new InstallError('the installed version is newer than the release', 'DOWNGRADE');
      await fsp.mkdir(path.join(root, GAME), { recursive: true });
      await assertNotLink(path.join(root, GAME));
      this.emit('phase', { phase: 'planning' });
      const plan = await this.plan(root, manifest, marker.complete ? marker : null);
      const free = await freeBytes(root);
      const need = plan.dlBytes + plan.size * 2 + 8 * 1024 * 1024;
      if (free != null && free < need) throw new InstallError('not enough free disk space', 'NO_SPACE', { free, need });
      await this.prepare(root, plan, signal);
      if (mayApply && !mayApply()) { this.emit('phase', { phase: 'waiting-for-game' }); await waitApply(); }
      if (signal && signal.aborted) throw new NetError('cancelled', 'ABORTED');
      const result = await this.apply(root, manifest, plan, marker);
      return { ...result, downloaded: plan.download.map((f) => f.path), skipped: plan.keep.map((f) => f.path), removed: plan.remove };
    } finally {
      await release();
    }
  }

  async prepare(root, plan, signal) {
    const objDir = path.join(root, STAGING, 'obj'), dlDir = path.join(root, STAGING, 'dl');
    await fsp.mkdir(objDir, { recursive: true }); await fsp.mkdir(dlDir, { recursive: true });
    const total = plan.dlBytes;
    let base = 0;
    const t0 = Date.now();
    const samples = [];
    let lastEmit = 0;
    const report = (fileDone, f, force) => {
      const now = Date.now();
      const done = Math.min(total, base + fileDone);
      samples.push([now, done]); while (samples.length > 2 && now - samples[0][0] > 3000) samples.shift();
      if (!force && now - lastEmit < 100) return;
      lastEmit = now;
      const [t1, d1] = samples[0];
      const speed = now - t1 > 300 ? ((done - d1) * 1000) / (now - t1) : null;
      this.emit('progress', { phase: 'downloading', done, total, file: f && f.path, speed, elapsed: now - t0 });
    };
    this.emit('phase', { phase: 'downloading', total, files: plan.download.length });
    report(0, null, true);
    for (const f of plan.download) {
      const obj = path.join(objDir, f.sha256);
      if (await exists(obj)) {
        if ((await hashFile(obj)) === f.sha256) { base += f.dlSize; report(0, f, true); continue; }
        await fsp.rm(obj, { force: true });
      }
      const part = path.join(dlDir, f.dlSha256 + '.part');
      let fileDone = 0;
      await withRetry(async () => {
        fileDone = 0;
        await downloadFile(this.ctx, f.url, part, { size: f.dlSize, sha256: f.dlSha256, signal, onBytes: (n) => { fileDone += n; report(fileDone, f); } });
      }, { tries: 4, signal, onRetry: (e, k) => this.emit('retry', { file: f.path, attempt: k, code: e.code }) });
      // unpack (if compressed) to a temp name, check size + SHA-256 of the real file, then make it the staged object
      const tmp = obj + '.tmp';
      if (f.encoding === 'gzip') {
        let n = 0;
        const limit = new Transform({ transform(c, _e, cb) { n += c.length; if (n > f.size) cb(new InstallError('unpacked file is larger than expected', 'HASH_MISMATCH')); else cb(null, c); } });
        try {
          await pipeline(fs.createReadStream(part), zlib.createGunzip(), limit, fs.createWriteStream(tmp));
        } catch (e) { await fsp.rm(tmp, { force: true }); await fsp.rm(part, { force: true }); throw new InstallError('a downloaded file could not be unpacked', 'HASH_MISMATCH', { cause: e }); }
      } else {
        await renameRetry(part, tmp);
      }
      const st = await fsp.stat(tmp);
      if (st.size !== f.size || (await hashFile(tmp)) !== f.sha256) {
        await fsp.rm(tmp, { force: true }); await fsp.rm(part, { force: true });
        throw new InstallError(`${f.path} failed its checksum`, 'HASH_MISMATCH');
      }
      await renameRetry(tmp, obj);
      await fsp.rm(part, { force: true });
      base += f.dlSize;
      report(0, f, true);
    }
  }

  // Move staged files into place under a journal, verify everything, then commit (or roll back).
  async apply(root, manifest, plan, oldMarker) {
    const gameDir = path.join(root, GAME), bakDir = path.join(root, BACKUP), objDir = path.join(root, STAGING, 'obj');
    const jPath = path.join(root, JOURNAL);
    this.emit('phase', { phase: 'installing', total: plan.download.length + plan.remove.length });
    await rmrf(bakDir);
    const journal = { v: 1, phase: 'apply', serial: manifest.serial, oldMarker: oldMarker || null, moves: [] };
    await writeJsonAtomic(jPath, journal);
    const uses = new Map();
    for (const f of plan.download) uses.set(f.sha256, (uses.get(f.sha256) || 0) + 1);
    try {
      let step = 0;
      for (const f of plan.download) {
        const live = await resolveInsideNoLinks(gameDir, f.path), bak = resolveInside(bakDir, f.path);
        const hadLive = await exists(live);
        journal.moves.push({ path: f.path, hadLive });
        await writeJsonAtomic(jPath, journal);
        if (hadLive) { await fsp.mkdir(path.dirname(bak), { recursive: true }); await renameRetry(live, bak); }
        await fsp.mkdir(path.dirname(live), { recursive: true });
        const obj = path.join(objDir, f.sha256), left = uses.get(f.sha256) - 1;
        uses.set(f.sha256, left);
        if (left > 0) await fsp.copyFile(obj, live); else await renameRetry(obj, live);
        if (this.o.faultAfterMove && this.o.faultAfterMove(f.path)) throw new InstallError('injected fault', 'TEST_FAULT');
        this.emit('progress', { phase: 'installing', done: ++step, total: plan.download.length + plan.remove.length, file: f.path });
      }
      for (const p of plan.remove) {
        const live = await resolveInsideNoLinks(gameDir, p), bak = resolveInside(bakDir, p);
        journal.moves.push({ path: p, hadLive: true, removed: true });
        await writeJsonAtomic(jPath, journal);
        await fsp.mkdir(path.dirname(bak), { recursive: true });
        await renameRetry(live, bak);
        this.emit('progress', { phase: 'installing', done: ++step, total: plan.download.length + plan.remove.length, file: p });
      }
      // verify the whole result, not just what changed
      this.emit('phase', { phase: 'verifying-update' });
      const total = manifest.totalSize;
      let done = 0;
      for (const f of manifest.files) {
        const p = await resolveInsideNoLinks(gameDir, f.path);
        const h = await hashFile(p, (n) => { done += n; this.emit('progress', { phase: 'verifying-update', done, total }); }).catch(() => null);
        if (h !== f.sha256) throw new InstallError(`${f.path} did not verify after installing`, 'VERIFY_FAILED');
      }
      const marker = {
        product: PRODUCT, format: 1, complete: true,
        installId: oldMarker?.installId || crypto.randomUUID(), createdAt: oldMarker?.createdAt || new Date().toISOString(),
        installedAt: new Date().toISOString(),
        round: manifest.game.round, version: manifest.game.version, tag: manifest.game.tag, date: manifest.game.date, serial: manifest.serial,
        entry: manifest.entry, files: manifest.files.map((f) => ({ path: f.path, size: f.size, sha256: f.sha256 })),
      };
      await writeJsonAtomic(path.join(root, MARKER), marker);
      journal.phase = 'commit';
      await writeJsonAtomic(jPath, journal);
    } catch (e) {
      this.emit('phase', { phase: 'rolling-back' });
      await this.rollback(root, journal);
      throw e instanceof InstallError || e instanceof NetError ? e : new InstallError('installing the files failed', 'APPLY_FAILED', { cause: e });
    }
    await this.finishCommit(root);
    await this.writeState({ installDir: root });
    this.emit('phase', { phase: 'done' });
    return { marker: await this.readMarker(root) };
  }

  async rollback(root, journal) {
    const gameDir = path.join(root, GAME), bakDir = path.join(root, BACKUP);
    for (const mv of [...journal.moves].reverse()) {
      let live, bak;
      try { live = resolveInside(gameDir, mv.path); bak = resolveInside(bakDir, mv.path); } catch { continue; }
      if (mv.hadLive) {
        if (await exists(bak)) { await fsp.rm(live, { force: true }); await fsp.mkdir(path.dirname(live), { recursive: true }); await renameRetry(bak, live); }
      } else {
        await fsp.rm(live, { force: true });
      }
    }
    if (journal.oldMarker) await writeJsonAtomic(path.join(root, MARKER), journal.oldMarker);
    await rmrf(bakDir);
    await fsp.rm(path.join(root, JOURNAL), { force: true });
  }

  async finishCommit(root) {
    await rmrf(path.join(root, BACKUP));
    await fsp.rm(path.join(root, JOURNAL), { force: true });
    await rmrf(path.join(root, STAGING));
  }

  // After a crash or power cut: an unfinished apply is rolled back, a finished one is cleaned up.
  async recover(root) {
    const j = await readJson(path.join(root, JOURNAL)).catch(() => null);
    if (!j || j.v !== 1 || !Array.isArray(j.moves)) return null;
    if (j.phase === 'commit') { await this.finishCommit(root); return 'committed'; }
    await this.rollback(root, j);
    return 'rolled-back';
  }

  // One updater per installation, even across launcher copies.
  async lock(root, create) {
    if (create) await fsp.mkdir(root, { recursive: true });
    const p = path.join(root, LOCK);
    const mine = JSON.stringify({ pid: process.pid, at: Date.now() });
    for (let k = 0; k < 2; k++) {
      try {
        await fsp.writeFile(p, mine, { flag: 'wx' });
        return async () => { await fsp.rm(p, { force: true }).catch(() => {}); };
      } catch (e) {
        if (e.code !== 'EEXIST') throw new InstallError('cannot write to the game folder', 'NO_PERMISSION', { cause: e });
        const other = await readJson(p).catch(() => null);
        if (other && other.pid !== process.pid && alive(other.pid) && Date.now() - other.at < 2 * 3600 * 1000) throw new InstallError('another launcher is updating this game', 'BUSY');
        await fsp.rm(p, { force: true });
      }
    }
    throw new InstallError('another launcher is updating this game', 'BUSY');
  }

  // Remove an abandoned partial installation the launcher made (only our own marker/staging/game folders).
  async cleanupPartial(root) {
    const marker = await this.readMarker(root);
    if (!marker || marker.complete) throw new InstallError('not a partial installation', 'NOT_PARTIAL');
    await rmrf(path.join(root, STAGING));
    await rmrf(path.join(root, GAME));
    await fsp.rm(path.join(root, MARKER), { force: true });
    await fsp.rm(path.join(root, LOCK), { force: true });
    if (await isEmptyDir(root)) await fsp.rmdir(root).catch(() => {});
    const st = await this.readState();
    if (st.installDir && path.resolve(st.installDir) === path.resolve(root)) await this.writeState({ installDir: null });
  }
}

function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

function needBytes(manifest) { return sum(manifest.files, (f) => f.dlSize + f.size * 2) + 8 * 1024 * 1024; }

module.exports = { GameManager, InstallError, MARKER, GAME, STAGING, JOURNAL, LOCK, SUBFOLDER, needBytes };
