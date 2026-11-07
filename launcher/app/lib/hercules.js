'use strict';
// HERCULES Anti-Cheat, the launcher's side (main process only). Three jobs, one source of truth for each check:
//
//   HerculesInstaller   install / verify / repair the HERCULES package: its own phase after the game files, real work
//                        with real progress (hash what is there, download only what is missing or wrong, verify again)
//   HerculesIntegrity   inspect(): is the package installed, compatible with the installed game and this launcher, and
//                        is every file intact? Works offline: the release manifest the package came from is kept next to
//                        the game (root/.so-release.json + .sig) and its Ed25519 signature is checked again each time
//   HerculesBootstrap   bootstrap(): initialise the runtime for one launch (the runtime file compiles, declares the
//                        verified version) and mint the one-time launch token the game window confirms back
//
// The chain of trust: the launcher's built-in public key (trust.json) -> the signed release manifest -> the SHA-256 of
// every game/hercules/* file, including hercules.json -> hercules.json's own list (cross-checked). No private key exists
// anywhere in the client. What this is NOT: a native or kernel component. It runs in the launcher's process with the
// player's own rights, checks only the game's and HERCULES' own files, and cannot stop someone who rewrites the launcher
// itself; online, the server stays the authority (server/supabase/migrations/*anticheat*.sql, *_hercules.sql).
//
// Package layout (inside the installation root the player chose):
//   root/game/hercules/hercules.json, hercules-runtime.js, hercules-badge*.png   (the game page loads the runtime)
//   root/.so-release.json, root/.so-release.json.sig    the signed manifest of the release the package came from
//   root/.hercules-install.json                         what the HERCULES phase installed, when (informational)
const EventEmitter = require('events');
const path = require('path');
const fsp = require('fs/promises');
const fs = require('fs');
const zlib = require('zlib');
const vm = require('vm');
const crypto = require('crypto');
const { pipeline } = require('stream/promises');
const { Transform } = require('stream');
const { resolveInsideNoLinks } = require('./paths');
const { exists, writeAtomic, writeJsonAtomic, renameRetry, hashFile, rmrf } = require('./fsutil');
const { downloadFile, withRetry, NetError } = require('./http');
const { verifySignature, validateManifest, cmpSemver, ManifestError } = require('./manifest');

const PROTOCOL = 1;                 // the runtime protocol this launcher speaks (hercules.json "protocol")
const DIR = 'hercules';             // the package's folder inside root/game
const PKG_FILE = 'hercules/hercules.json';
const SIGNED = '.so-release.json';
const STATE = '.hercules-install.json';
const GAME = 'game';
const STAGING = path.join('.so-staging', 'hercules');
const SEMVER = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const HEX64 = /^[0-9a-f]{64}$/;

class HerculesError extends Error {
  // code: MISSING | DAMAGED | VERSION_MISMATCH | INIT_FAILED | NETWORK | NOT_IN_RELEASE | ...
  constructor(code, msg, extra = {}) { super(msg || code); this.code = code; Object.assign(this, extra); }
}

const isHerculesPath = (p) => String(p).toLowerCase() === DIR || String(p).toLowerCase().startsWith(DIR + '/');
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

// The release manifest as two parts: the game's own files (the game phase installs them, as before) and HERCULES'.
function splitManifest(manifest) {
  const files = manifest.files.filter((f) => !isHerculesPath(f.path));
  const hercules = manifest.files.filter((f) => isHerculesPath(f.path));
  return { game: { ...manifest, files, totalSize: sum(files, (f) => f.size) }, hercules };
}

// hercules.json: the package's own description (hercules/tools/package.mjs writes it)
function parsePackage(bytes) {
  let p;
  try { p = JSON.parse(Buffer.from(bytes).toString('utf8')); } catch { throw new HerculesError('DAMAGED', 'hercules.json is not JSON'); }
  const ok = p && p.product === 'hercules-anticheat' && p.format === 1 && typeof p.version === 'string' && SEMVER.test(p.version)
    && Number.isInteger(p.protocol) && p.requires && typeof p.requires === 'object' && Array.isArray(p.files) && p.files.length > 0 && p.files.length <= 64
    && typeof p.runtime === 'string' && p.files.every((f) => f && typeof f.path === 'string' && /^[A-Za-z0-9][A-Za-z0-9@._-]{0,80}$/.test(f.path) && Number.isSafeInteger(f.size) && f.size >= 0 && HEX64.test(f.sha256));
  if (!ok) throw new HerculesError('DAMAGED', 'hercules.json is not a valid HERCULES package description');
  if (!p.files.some((f) => f.path === p.runtime)) throw new HerculesError('DAMAGED', 'the runtime is not in the package list');
  return p;
}

class Hercules extends EventEmitter {
  // opts: { publicKey, platform, launcherVersion, cfg, fetch, lock: (root) => Promise<release> }
  constructor(opts) {
    super();
    this.o = opts;
    this.ctx = { cfg: opts.cfg, fetch: opts.fetch };
  }

  // ---------------------------------------------------------------- HerculesIntegrity
  // The signed release manifest kept next to the game, checked again (offline). null when there is none.
  async readSigned(root) {
    let bytes, sig;
    try { bytes = await fsp.readFile(path.join(root, SIGNED)); sig = await fsp.readFile(path.join(root, SIGNED + '.sig'), 'utf8'); } catch { return null; }
    try { verifySignature(bytes, sig, this.o.publicKey); }
    catch (e) { throw new HerculesError(e.code === 'NO_KEY' ? 'NO_KEY' : 'DAMAGED', 'the kept release manifest failed its signature check', { problems: [{ path: SIGNED, problem: 'signature' }] }); }
    let m;
    // only its hashes are used here (nothing is downloaded from it), so its URLs are not tied to today's download location:
    // a launcher started against another release location (or offline) still checks the files it installed
    try { m = validateManifest(JSON.parse(bytes.toString('utf8')), { assetPrefix: null, platform: this.o.platform }); }
    catch (e) { throw new HerculesError('DAMAGED', 'the kept release manifest is not valid: ' + e.message, { problems: [{ path: SIGNED, problem: 'invalid' }] }); }
    return m;
  }

  // Is HERCULES installed, compatible and intact? Never throws for a bad install: returns
  //   { ok, status: 'ready' | 'missing' | 'damaged' | 'incompatible', code, version, problems: [{path, problem}], pkg, release }
  // gameMarker: the installed game's marker (install.js), for the compatibility checks. onProgress(done, total) in bytes.
  async inspect(root, { gameMarker, onProgress } = {}) {
    const res = (status, code, extra = {}) => ({ ok: status === 'ready', status, code, problems: [], version: null, ...extra });
    if (!root) return res('missing', 'MISSING');
    let release;
    try { release = await this.readSigned(root); }
    catch (e) { return res(e.code === 'NO_KEY' ? 'damaged' : 'damaged', e.code, { problems: e.problems || [], detail: e.message }); }
    if (!release) {
      // never installed here (or by an older launcher): is the package there at all?
      const there = await exists(path.join(root, GAME, PKG_FILE));
      return res(there ? 'damaged' : 'missing', there ? 'DAMAGED' : 'MISSING', { problems: [{ path: SIGNED, problem: 'missing' }] });
    }
    const files = release.files.filter((f) => isHerculesPath(f.path));
    if (!files.length || !files.some((f) => f.path === PKG_FILE)) return res('missing', 'MISSING', { detail: 'the release has no HERCULES package', release: brief(release) });
    // every file against the signed hashes (size first, then SHA-256), with real progress
    const total = sum(files, (f) => f.size);
    let done = 0;
    const problems = [];
    let missing = 0;
    for (const f of files) {
      let p;
      try { p = await resolveInsideNoLinks(path.join(root, GAME), f.path); } catch { problems.push({ path: f.path, problem: 'unsafe' }); done += f.size; continue; }
      let st;
      try { st = await fsp.stat(p); } catch { problems.push({ path: f.path, problem: 'missing' }); missing++; done += f.size; if (onProgress) onProgress(done, total); continue; }
      if (!st.isFile() || st.size !== f.size) { problems.push({ path: f.path, problem: 'size' }); done += f.size; if (onProgress) onProgress(done, total); continue; }
      const h = await hashFile(p, (n) => { done += n; if (onProgress) onProgress(done, total); });
      if (h !== f.sha256) problems.push({ path: f.path, problem: 'hash' });
    }
    if (problems.length) return res(missing === files.length ? 'missing' : 'damaged', missing === files.length ? 'MISSING' : 'DAMAGED', { problems, release: brief(release) });
    // the package's own list must say exactly what the signed manifest says
    let pkg;
    try { pkg = parsePackage(await fsp.readFile(path.join(root, GAME, PKG_FILE))); }
    catch (e) { return res('damaged', 'DAMAGED', { problems: [{ path: PKG_FILE, problem: 'invalid' }], detail: e.message, release: brief(release) }); }
    const signedBy = new Map(files.map((f) => [f.path, f]));
    for (const f of pkg.files) {
      const s = signedBy.get(DIR + '/' + f.path);
      if (!s || s.sha256 !== f.sha256 || s.size !== f.size) problems.push({ path: DIR + '/' + f.path, problem: 'list' });
    }
    if (problems.length) return res('damaged', 'DAMAGED', { problems, version: pkg.version, release: brief(release) });
    // compatibility: this launcher's protocol and version, the installed game's round and release
    const v = { version: pkg.version, release: brief(release), pkg };
    if (pkg.protocol !== PROTOCOL) return res('incompatible', 'VERSION_MISMATCH', { ...v, detail: `runtime protocol ${pkg.protocol}, launcher speaks ${PROTOCOL}` });
    if (pkg.requires.launcher && SEMVER.test(pkg.requires.launcher) && this.o.launcherVersion && cmpSemver(this.o.launcherVersion, pkg.requires.launcher) < 0) {
      return res('incompatible', 'VERSION_MISMATCH', { ...v, detail: `needs launcher ${pkg.requires.launcher}` });
    }
    if (gameMarker) {
      if (Number.isInteger(pkg.requires.gameRound) && (gameMarker.round || 0) < pkg.requires.gameRound) {
        return res('incompatible', 'VERSION_MISMATCH', { ...v, detail: `needs game round ${pkg.requires.gameRound}, installed ${gameMarker.round}` });
      }
      if (gameMarker.serial && release.serial !== gameMarker.serial) {
        return res('incompatible', 'VERSION_MISMATCH', { ...v, detail: `HERCULES is from release ${release.serial}, the game from ${gameMarker.serial}` });
      }
    }
    return res('ready', null, v);
  }

  // ---------------------------------------------------------------- HerculesInstaller
  // The HERCULES phase of an install / update / repair: manifest is a freshly fetched, verified release manifest (with
  // .signed = { bytes, sig } from GameManager.fetchManifest). Idempotent: files already right are kept, never fetched again.
  // Emits 'phase' { phase, total } and 'progress' { phase, done, total, file } with real numbers. Returns
  // { upToDate, downloaded: [paths], kept: [paths], version }.
  async install(root, manifest, { signal, gameMarker } = {}) {
    const files = manifest.files.filter((f) => isHerculesPath(f.path));
    if (!files.length || !files.some((f) => f.path === PKG_FILE)) throw new HerculesError('NOT_IN_RELEASE', 'the release has no HERCULES package');
    if (!manifest.signed || !manifest.signed.bytes || !manifest.signed.sig) throw new HerculesError('DAMAGED', 'no signed manifest to keep');
    const release = this.o.lock ? await this.o.lock(root) : async () => {};
    try {
      const gameDir = path.join(root, GAME);
      // 1. what is there already (hashing, real bytes)
      const vTotal = sum(files, (f) => f.size);
      this.emit('phase', { phase: 'hercules-verify', total: vTotal });
      let done = 0;
      const need = [], keep = [];
      for (const f of files) {
        const p = await resolveInsideNoLinks(gameDir, f.path);
        let ok = false;
        try {
          const st = await fsp.stat(p);
          if (st.isFile() && st.size === f.size) ok = (await hashFile(p, (n) => { done += n; this.emit('progress', { phase: 'hercules-verify', done, total: vTotal, file: f.path }); })) === f.sha256;
          else done += f.size;
        } catch { done += f.size; }
        this.emit('progress', { phase: 'hercules-verify', done, total: vTotal, file: f.path });
        (ok ? keep : need).push(f);
      }
      // 2. download what is missing or wrong (gzip from the release, unpacked, size + SHA-256 checked), real bytes
      const stage = path.join(root, STAGING);
      if (need.length) {
        await fsp.mkdir(stage, { recursive: true });
        const dTotal = sum(need, (f) => f.dlSize);
        this.emit('phase', { phase: 'hercules-download', total: dTotal, files: need.length });
        let base = 0;
        for (const f of need) {
          const part = path.join(stage, f.dlSha256 + '.part'), out = path.join(stage, f.sha256);
          let cur = 0;
          try {
            await withRetry(async () => {
              cur = 0;
              await downloadFile(this.ctx, f.url, part, { size: f.dlSize, sha256: f.dlSha256, signal, onBytes: (n) => { cur += n; this.emit('progress', { phase: 'hercules-download', done: Math.min(dTotal, base + cur), total: dTotal, file: f.path }); } });
            }, { tries: 3, signal, onRetry: (e, k) => this.emit('retry', { file: f.path, attempt: k, code: e.code }) });
          } catch (e) {
            if (e.code === 'ABORTED') throw e;
            throw new HerculesError(e.code === 'HASH_MISMATCH' ? 'DAMAGED' : 'NETWORK', `${f.path} could not be downloaded (${e.code || e.message})`, { cause: e, netCode: e.code });
          }
          await unpack(part, out + '.tmp', f);
          await renameRetry(out + '.tmp', out);
          await fsp.rm(part, { force: true });
          base += f.dlSize;
          this.emit('progress', { phase: 'hercules-download', done: base, total: dTotal, file: f.path });
        }
        // 3. put them in place (each one a rename of an already verified file)
        this.emit('phase', { phase: 'hercules-install', total: need.length });
        let k = 0;
        for (const f of need) {
          const live = await resolveInsideNoLinks(gameDir, f.path);
          await fsp.mkdir(path.dirname(live), { recursive: true });
          await fsp.rm(live, { force: true });
          await renameRetry(path.join(stage, f.sha256), live);
          this.emit('progress', { phase: 'hercules-install', done: ++k, total: need.length, file: f.path });
        }
      }
      await rmrf(stage);
      // the game's install removes its own .so-staging; this phase runs after it, so leave no empty parent behind
      await fsp.rmdir(path.dirname(stage)).catch(() => {});
      // files of an older package that this release no longer ships (only inside game/hercules, only regular files)
      await this.prune(gameDir, files);
      // 4. keep the signed manifest the package came from (the launch gate checks its signature again, offline)
      await writeAtomic(path.join(root, SIGNED), Buffer.from(manifest.signed.bytes));
      await writeAtomic(path.join(root, SIGNED + '.sig'), String(manifest.signed.sig).trim() + '\n');
      // 5. verify the result exactly as the launch gate will
      const vt = sum(files, (f) => f.size);
      this.emit('phase', { phase: 'hercules-check', total: vt });
      const r = await this.inspect(root, { gameMarker, onProgress: (d, t) => this.emit('progress', { phase: 'hercules-check', done: d, total: t }) });
      if (!r.ok) throw new HerculesError(r.code || 'DAMAGED', 'HERCULES did not verify after installing' + (r.detail ? ': ' + r.detail : ''), { problems: r.problems, detail: r.detail });
      await writeJsonAtomic(path.join(root, STATE), { product: 'hercules-anticheat', version: r.version, serial: manifest.serial, installedAt: new Date().toISOString(), downloaded: need.map((f) => f.path) });
      this.emit('phase', { phase: 'hercules-done', total: 0 });
      // info: the inspect() result, so the caller can bootstrap the runtime without hashing everything again (lib/updateflow.js)
      return { upToDate: need.length === 0, downloaded: need.map((f) => f.path), kept: keep.map((f) => f.path), version: r.version, info: r };
    } finally {
      await release();
    }
  }

  async prune(gameDir, files) {
    const keep = new Set(files.map((f) => f.path.toLowerCase()));
    const dir = path.join(gameDir, DIR);
    let names = [];
    try { names = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of names) {
      const rel = DIR + '/' + e.name;
      if (e.isFile() && !keep.has(rel.toLowerCase())) await fsp.rm(path.join(dir, e.name), { force: true });
    }
  }

  // ---------------------------------------------------------------- HerculesBootstrap
  // Initialise the runtime for one launch, after inspect() said ready. Returns the attestation the game window receives
  // (game-preload.js soShell.hercules) or throws HerculesError('INIT_FAILED').
  async bootstrap(root, info, { mode }) {
    if (!info || !info.ok || !info.pkg) throw new HerculesError('INIT_FAILED', 'HERCULES is not verified');
    const rtPath = path.join(root, GAME, DIR, info.pkg.runtime);
    let bytes;
    try { bytes = await fsp.readFile(rtPath); } catch (e) { throw new HerculesError('INIT_FAILED', 'the runtime could not be read', { cause: e }); }
    const want = info.pkg.files.find((f) => f.path === info.pkg.runtime);
    const src = bytes.toString('utf8');
    if (crypto.createHash('sha256').update(bytes).digest('hex') !== want.sha256) throw new HerculesError('DAMAGED', 'the runtime changed after it was verified', { problems: [{ path: DIR + '/' + info.pkg.runtime, problem: 'hash' }] });
    try { new vm.Script(src, { filename: 'hercules-runtime.js' }); } // compiles (it is not run here: it runs in the game page)
    catch (e) { throw new HerculesError('INIT_FAILED', 'the runtime does not compile: ' + e.message); }
    const rv = /HERCULES_RUNTIME_VERSION\s*=\s*'([0-9.]+)'/.exec(src);
    if (!rv || rv[1] !== info.pkg.version) throw new HerculesError('INIT_FAILED', `the runtime says ${rv && rv[1]}, the package ${info.pkg.version}`);
    const rp = /\bPROTOCOL\s*=\s*(\d+)/.exec(src);
    if (!rp || +rp[1] !== PROTOCOL) throw new HerculesError('INIT_FAILED', 'the runtime speaks another protocol');
    return {
      ok: true, protocol: PROTOCOL, version: info.pkg.version, mode,
      token: crypto.randomBytes(24).toString('base64url'),
      gameRound: info.release ? info.release.round : null, serial: info.release ? info.release.serial : null,
      platform: this.o.platform, at: new Date().toISOString(),
      checks: ['account', 'mode', 'installed', 'version', 'integrity', 'runtime'],
    };
  }
}

function brief(m) { return { serial: m.serial, round: m.game.round, tag: m.game.tag }; }

async function unpack(part, tmp, f) {
  try {
    if (f.encoding === 'gzip') {
      let n = 0;
      const limit = new Transform({ transform(c, _e, cb) { n += c.length; if (n > f.size) cb(new Error('too large')); else cb(null, c); } });
      await pipeline(fs.createReadStream(part), zlib.createGunzip(), limit, fs.createWriteStream(tmp));
    } else await fsp.copyFile(part, tmp);
  } catch (e) { await fsp.rm(tmp, { force: true }); await fsp.rm(part, { force: true }); throw new HerculesError('DAMAGED', `${f.path} could not be unpacked`, { cause: e }); }
  const st = await fsp.stat(tmp);
  if (st.size !== f.size || (await hashFile(tmp)) !== f.sha256) {
    await fsp.rm(tmp, { force: true }); await fsp.rm(part, { force: true });
    throw new HerculesError('DAMAGED', `${f.path} failed its checksum`);
  }
}

module.exports = { Hercules, HerculesError, splitManifest, isHerculesPath, parsePackage, PROTOCOL, SIGNED, STATE, PKG_FILE, ManifestError, NetError };
