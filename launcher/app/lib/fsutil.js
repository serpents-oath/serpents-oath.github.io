'use strict';
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const exists = async (p) => { try { await fsp.lstat(p); return true; } catch { return false; } };

async function readJson(p) {
  try { return JSON.parse(await fsp.readFile(p, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; if (e instanceof SyntaxError) return null; throw e; }
}

// Write a file so a crash leaves either the old or the new content: temp file, flush, rename over.
async function writeAtomic(p, data) {
  await fsp.mkdir(path.dirname(p), { recursive: true });
  const tmp = `${p}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const fh = await fsp.open(tmp, 'w');
  try { await fh.writeFile(data); await fh.sync(); } finally { await fh.close(); }
  await renameRetry(tmp, p);
}
const writeJsonAtomic = (p, obj) => writeAtomic(p, JSON.stringify(obj, null, 1) + '\n');

// Windows can briefly refuse a rename (antivirus/indexer holding the file): retry a few times before giving up.
async function renameRetry(a, b, tries = 6) {
  for (let k = 0; ; k++) {
    try { return await fsp.rename(a, b); } catch (e) {
      if (k >= tries || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e;
      await new Promise((r) => setTimeout(r, 60 * (k + 1)));
    }
  }
}

// SHA-256 of a file, streamed. onBytes(n) reports hashing progress.
function hashFile(p, onBytes) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    const s = fs.createReadStream(p, { highWaterMark: 1 << 20 });
    s.on('data', (b) => { h.update(b); if (onBytes) onBytes(b.length); });
    s.on('error', reject);
    s.on('end', () => resolve(h.digest('hex')));
  });
}

// Free bytes on the volume holding p (or its nearest existing parent). null if the platform can't tell.
async function freeBytes(p) {
  let cur = path.resolve(p);
  for (;;) {
    if (await exists(cur)) break;
    const up = path.dirname(cur);
    if (up === cur) return null;
    cur = up;
  }
  try { const s = await fsp.statfs(cur); return Number(s.bavail) * Number(s.bsize); } catch { return null; }
}

// Can we create files at dir? Creates dir (and parents) only if asked; probes with a temp file that is removed again.
async function probeWritable(dir, { create = false } = {}) {
  let target = path.resolve(dir);
  if (!create) {
    while (!(await exists(target))) { const up = path.dirname(target); if (up === target) return { ok: false, code: 'ENOENT' }; target = up; }
  } else {
    try { await fsp.mkdir(target, { recursive: true }); } catch (e) { return { ok: false, code: e.code || 'EIO' }; }
  }
  const probe = path.join(target, `.so-write-test-${process.pid}-${crypto.randomBytes(3).toString('hex')}`);
  try { await fsp.writeFile(probe, 'ok'); await fsp.unlink(probe); return { ok: true }; } catch (e) { return { ok: false, code: e.code || 'EIO' }; }
}

async function rmrf(p) { await fsp.rm(p, { recursive: true, force: true, maxRetries: 3 }); }

// Is a directory empty (or missing)? Ignores the OS's own junk files (.DS_Store, Thumbs.db, desktop.ini).
async function isEmptyDir(p) {
  let names;
  try { names = await fsp.readdir(p); } catch (e) { if (e.code === 'ENOENT') return true; throw e; }
  return names.filter((n) => !['.DS_Store', 'Thumbs.db', 'desktop.ini'].includes(n)).length === 0;
}

module.exports = { exists, readJson, writeAtomic, writeJsonAtomic, renameRetry, hashFile, freeBytes, probeWritable, rmrf, isEmptyDir };
