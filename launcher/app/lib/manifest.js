'use strict';
// The game-content manifest: what a release contains, signed with Ed25519 by the release workflow.
// The launcher fails closed: a manifest that is unsigned, wrongly signed, malformed, for another product/platform,
// from a newer schema, or older than what is installed is never acted on.
const crypto = require('crypto');
const { checkRelPath } = require('./paths');

const SCHEMA = 1;
const PRODUCT = 'serpents-oath';
const MAX_FILES = 500;
const MAX_FILE = 512 * 1024 * 1024; // 512 MB per file
const MAX_TOTAL = 2 * 1024 * 1024 * 1024;
const HEX64 = /^[0-9a-f]{64}$/;
const SEMVER = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/;
const ASSET = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;
const TAG = /^v?[0-9][A-Za-z0-9._-]{0,30}$/;

class ManifestError extends Error {
  constructor(msg, code = 'BAD_MANIFEST') { super(msg); this.code = code; }
}

function cmpSemver(a, b) {
  const pa = SEMVER.exec(a), pb = SEMVER.exec(b);
  if (!pa || !pb) throw new ManifestError('bad version text');
  for (let i = 1; i <= 3; i++) { const d = Number(pa[i]) - Number(pb[i]); if (d) return Math.sign(d); }
  return 0;
}

// Ed25519 over the exact manifest bytes. sigText is the base64 signature (the .sig file).
function verifySignature(bytes, sigText, publicKeyPem) {
  if (!publicKeyPem) throw new ManifestError('no public key configured', 'NO_KEY');
  let key;
  try { key = crypto.createPublicKey(publicKeyPem); } catch { throw new ManifestError('bad public key', 'NO_KEY'); }
  if (key.asymmetricKeyType !== 'ed25519') throw new ManifestError('public key is not Ed25519', 'NO_KEY');
  const sig = Buffer.from(String(sigText || '').trim(), 'base64');
  if (sig.length !== 64) throw new ManifestError('signature has the wrong length', 'BAD_SIGNATURE');
  if (!crypto.verify(null, Buffer.from(bytes), key, sig)) throw new ManifestError('signature does not match', 'BAD_SIGNATURE');
  return true;
}

function signBytes(bytes, privateKeyPem) {
  const key = crypto.createPrivateKey(privateKeyPem);
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('private key is not Ed25519');
  return crypto.sign(null, Buffer.from(bytes), key).toString('base64');
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const need = (c, msg) => { if (!c) throw new ManifestError(msg); };
const int = (v) => Number.isSafeInteger(v) && v >= 0;

// Validate a parsed manifest. ctx: { assetPrefix, platform ("win32-x64"), launcherVersion ("1.0.0") }.
// assetPrefix null: the file URLs are not checked against a download location (a kept, already signed manifest that is
// only read for its hashes, never downloaded from: HERCULES' offline check).
// Returns a normalized copy. Throws ManifestError (code UNSUPPORTED / WRONG_PLATFORM / LAUNCHER_TOO_OLD / BAD_MANIFEST).
function validateManifest(m, ctx) {
  need(isObj(m), 'manifest is not an object');
  if (m.schema !== SCHEMA) throw new ManifestError(`manifest schema ${m.schema} is not supported`, 'UNSUPPORTED');
  need(m.product === PRODUCT, 'manifest is for another product');
  need(m.channel === 'stable', 'manifest is not the stable channel');
  need(int(m.serial) && m.serial > 0, 'bad serial');
  need(isObj(m.game), 'missing game block');
  need(int(m.game.round) && m.game.round > 0 && m.game.round < 100000, 'bad round');
  need(typeof m.game.tag === 'string' && TAG.test(m.game.tag), 'bad tag');
  need(typeof m.game.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.game.date), 'bad date');
  need(isObj(m.launcher), 'missing launcher block');
  need(typeof m.launcher.latest === 'string' && SEMVER.test(m.launcher.latest), 'bad launcher.latest');
  need(typeof m.launcher.minimum === 'string' && SEMVER.test(m.launcher.minimum), 'bad launcher.minimum');
  need(cmpSemver(m.launcher.minimum, m.launcher.latest) <= 0, 'launcher.minimum is above launcher.latest');
  const launcher = { latest: m.launcher.latest, minimum: m.launcher.minimum, assets: launcherAssets(m.launcher.assets, ctx.assetPrefix == null ? null : ctx.assetPrefix + m.game.tag + '/') };
  need(Array.isArray(m.platforms) && m.platforms.length && m.platforms.every((p) => typeof p === 'string' && /^[a-z0-9]+-[a-z0-9]+$/.test(p)), 'bad platforms');
  if (ctx.platform && !m.platforms.includes(ctx.platform)) throw new ManifestError(`this release has no build for ${ctx.platform}`, 'WRONG_PLATFORM');
  if (ctx.launcherVersion && cmpSemver(ctx.launcherVersion, m.launcher.minimum) < 0) {
    // (the signed launcher block goes with the error: a launcher this old can still update itself from it)
    throw Object.assign(new ManifestError(`this release needs launcher ${m.launcher.minimum} or newer`, 'LAUNCHER_TOO_OLD'), { launcher });
  }
  need(Array.isArray(m.files) && m.files.length > 0 && m.files.length <= MAX_FILES, 'bad file list');
  const seen = new Set();
  const prefix = ctx.assetPrefix == null ? null : ctx.assetPrefix + m.game.tag + '/'; // (TAG allows only URL-safe characters)
  let total = 0;
  const files = m.files.map((f) => {
    need(isObj(f), 'file entry is not an object');
    let p;
    try { p = checkRelPath(f.path); } catch (e) { throw new ManifestError(`unsafe path in manifest: ${e.message}`, 'UNSAFE_PATH'); }
    const key = p.toLowerCase(); // Windows and macOS folders are case-insensitive
    need(!seen.has(key), 'duplicate path');
    seen.add(key);
    need(int(f.size) && f.size <= MAX_FILE, 'bad size');
    need(typeof f.sha256 === 'string' && HEX64.test(f.sha256), 'bad sha256');
    const enc = f.encoding || 'identity';
    need(enc === 'identity' || enc === 'gzip', 'bad encoding');
    need(int(f.dlSize) && f.dlSize <= MAX_FILE, 'bad dlSize');
    need(typeof f.dlSha256 === 'string' && HEX64.test(f.dlSha256), 'bad dlSha256');
    if (enc === 'identity') need(f.dlSize === f.size && f.dlSha256 === f.sha256, 'identity file with different download hash');
    need(typeof f.url === 'string' && (prefix ? f.url.startsWith(prefix) : /^https?:\/\/[^/]+\//.test(f.url)), 'file URL is not in this release');
    const asset = prefix ? f.url.slice(prefix.length) : f.url.slice(f.url.lastIndexOf('/') + 1);
    need(ASSET.test(asset), 'bad asset name');
    total += f.size;
    return { path: p, size: f.size, sha256: f.sha256, encoding: enc, dlSize: f.dlSize, dlSha256: f.dlSha256, url: f.url };
  });
  need(total <= MAX_TOTAL, 'release too large');
  const entry = typeof m.entry === 'string' ? checkRelPath(m.entry) : 'index.html';
  need(files.some((f) => f.path === entry), 'entry file is not in the file list');
  const del = m.delete == null ? [] : m.delete;
  need(Array.isArray(del) && del.length <= MAX_FILES, 'bad delete list');
  const deletes = del.map((p) => {
    let c;
    try { c = checkRelPath(p); } catch (e) { throw new ManifestError(`unsafe delete path: ${e.message}`, 'UNSAFE_PATH'); }
    need(!seen.has(c.toLowerCase()), 'a file is both shipped and deleted');
    return c;
  });
  return {
    schema: SCHEMA, product: PRODUCT, channel: 'stable', serial: m.serial,
    game: { round: m.game.round, tag: m.game.tag, date: m.game.date, version: String(m.game.version || m.game.round) },
    launcher,
    platforms: m.platforms.slice(), entry, files, delete: deletes,
    totalSize: total,
  };
}

// launcher.assets (launcher 1.4.0+; optional, and ignored by older launchers, which read only latest/minimum): the
// launcher packages of launcher.latest in this release, per platform and kind, with their size and SHA-256, so a launcher
// can download its own update and check it against this signed manifest before running anything.
//   { "win32-x64": { "setup": { name, size, sha256, url }, "zip": {...} }, "darwin-arm64": { "zip": {...} }, ... }
// Kinds this launcher does not know are skipped (a later release may add some); a malformed known entry fails closed.
const LAUNCHER_KINDS = ['setup', 'zip'];
function launcherAssets(a, prefix) {
  if (a == null) return {};
  need(isObj(a), 'bad launcher.assets');
  const out = {};
  for (const [plat, kinds] of Object.entries(a)) {
    need(/^[a-z0-9]+-[a-z0-9]+$/.test(plat) && isObj(kinds), 'bad launcher.assets platform');
    for (const kind of LAUNCHER_KINDS) {
      const e = kinds[kind];
      if (e == null) continue;
      need(isObj(e), 'bad launcher asset');
      need(typeof e.name === 'string' && ASSET.test(e.name), 'bad launcher asset name');
      need(int(e.size) && e.size > 0 && e.size <= MAX_FILE, 'bad launcher asset size');
      need(typeof e.sha256 === 'string' && HEX64.test(e.sha256), 'bad launcher asset sha256');
      need(typeof e.url === 'string' && (prefix ? e.url === prefix + e.name : /^https?:\/\/[^/]+\//.test(e.url) && e.url.endsWith('/' + e.name)), 'launcher asset URL is not in this release');
      (out[plat] = out[plat] || {})[kind] = { name: e.name, size: e.size, sha256: e.sha256, url: e.url };
    }
  }
  return out;
}

// Parse + verify + validate the raw manifest bytes and signature text in one go.
function openManifest(bytes, sigText, publicKeyPem, ctx) {
  verifySignature(bytes, sigText, publicKeyPem);
  let obj;
  try { obj = JSON.parse(Buffer.from(bytes).toString('utf8')); } catch { throw new ManifestError('manifest is not JSON'); }
  return validateManifest(obj, ctx);
}

module.exports = { validateManifest, verifySignature, signBytes, openManifest, cmpSemver, ManifestError, SCHEMA, PRODUCT };
