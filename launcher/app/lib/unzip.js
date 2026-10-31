'use strict';
// A small ZIP reader for the launcher's self-update (lib/selfupdate.js): the Windows portable launcher ZIP is unpacked
// with this before the launcher quits. Only what Info-ZIP `zip` (build-launcher-win.sh) writes is needed: stored and
// deflated entries, no encryption, no ZIP64 (the launcher ZIP is ~130 MB). Every entry's name is checked (relative,
// no "..", no drive letter or backslash), its size and CRC-32 are checked after unpacking, and nothing is written
// outside destDir. Symbolic links are refused unless allowLinks is set, and then only links that stay inside destDir.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const { Transform, Readable, Writable } = require('stream');

class ZipError extends Error {
  constructor(msg, code = 'BAD_ZIP') { super(msg); this.code = code; }
}

const MAX_ENTRIES = 20000;
const MAX_TOTAL = 2 * 1024 * 1024 * 1024;

function safeName(name) {
  if (!name || name.length > 400 || name.includes('\0') || name.includes('\\')) throw new ZipError(`unsafe name in zip: ${JSON.stringify(name)}`, 'UNSAFE_PATH');
  if (name.startsWith('/') || /^[A-Za-z]:/.test(name)) throw new ZipError(`absolute name in zip: ${name}`, 'UNSAFE_PATH');
  const segs = name.replace(/\/$/, '').split('/');
  if (segs.some((s) => s === '' || s === '.' || s === '..')) throw new ZipError(`unsafe name in zip: ${name}`, 'UNSAFE_PATH');
  return segs;
}

// List the entries (central directory). Returns [{ name, dir, link, method, crc, csize, size, offset, mode }].
async function listZip(zipPath) {
  const fh = await fsp.open(zipPath, 'r');
  try {
    const { size } = await fh.stat();
    const tail = Math.min(size, 65557);
    const buf = Buffer.alloc(tail);
    await fh.read(buf, 0, tail, size - tail);
    let eocd = -1;
    for (let i = tail - 22; i >= 0; i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new ZipError('not a zip file');
    const count = buf.readUInt16LE(eocd + 10), cdSize = buf.readUInt32LE(eocd + 12), cdOff = buf.readUInt32LE(eocd + 16);
    if (count === 0xffff || cdSize === 0xffffffff || cdOff === 0xffffffff) throw new ZipError('ZIP64 is not supported', 'UNSUPPORTED');
    if (count > MAX_ENTRIES || cdOff + cdSize > size) throw new ZipError('bad central directory');
    const cd = Buffer.alloc(cdSize);
    await fh.read(cd, 0, cdSize, cdOff);
    const out = [];
    let p = 0, total = 0;
    for (let k = 0; k < count; k++) {
      if (p + 46 > cd.length || cd.readUInt32LE(p) !== 0x02014b50) throw new ZipError('bad central directory entry');
      const made = cd.readUInt16LE(p + 4) >> 8, flags = cd.readUInt16LE(p + 8), method = cd.readUInt16LE(p + 10);
      const crc = cd.readUInt32LE(p + 16), csize = cd.readUInt32LE(p + 20), usize = cd.readUInt32LE(p + 24);
      const nlen = cd.readUInt16LE(p + 28), xlen = cd.readUInt16LE(p + 30), clen = cd.readUInt16LE(p + 32);
      const ext = cd.readUInt32LE(p + 38), offset = cd.readUInt32LE(p + 42);
      const name = cd.subarray(p + 46, p + 46 + nlen).toString('utf8');
      p += 46 + nlen + xlen + clen;
      if (flags & 1) throw new ZipError('encrypted zip entries are not supported', 'UNSUPPORTED');
      if (method !== 0 && method !== 8) throw new ZipError(`unsupported compression ${method}`, 'UNSUPPORTED');
      const unixMode = made === 3 ? ext >>> 16 : 0;
      const link = (unixMode & 0o170000) === 0o120000;
      safeName(name);
      total += usize;
      if (total > MAX_TOTAL) throw new ZipError('zip too large');
      out.push({ name, dir: name.endsWith('/'), link, method, crc, csize, size: usize, offset, mode: unixMode & 0o777 });
    }
    return out;
  } finally { await fh.close(); }
}

// Unpack zipPath into destDir (created; must not exist yet or be empty). onBytes(n) reports unpacked bytes.
// Returns { entries, bytes, top: [top-level names] }.
async function extractZip(zipPath, destDir, { onBytes, allowLinks = false, signal } = {}) {
  const entries = await listZip(zipPath);
  const root = path.resolve(destDir);
  await fsp.mkdir(root, { recursive: true });
  const inside = (p) => { const r = path.relative(root, p); return !!r && !r.startsWith('..') && !path.isAbsolute(r); };
  const realRoot = await fsp.realpath(root);
  const fh = await fsp.open(zipPath, 'r');
  let bytes = 0;
  const top = new Set();
  try {
    for (const e of entries) {
      if (signal && signal.aborted) throw new ZipError('cancelled', 'ABORTED');
      const segs = safeName(e.name);
      top.add(segs[0]);
      const dest = path.join(root, ...segs);
      if (!inside(dest)) throw new ZipError(`zip entry escapes the folder: ${e.name}`, 'UNSAFE_PATH');
      if (e.dir) { await fsp.mkdir(dest, { recursive: true }); continue; }
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      // (a parent created as a link by an earlier entry would let a write escape: refuse links on the way)
      const real = await fsp.realpath(path.dirname(dest)), rel = path.relative(realRoot, real);
      if (rel.startsWith('..') || path.isAbsolute(rel)) throw new ZipError(`zip entry goes through a link: ${e.name}`, 'UNSAFE_PATH');
      const lh = Buffer.alloc(30);
      await fh.read(lh, 0, 30, e.offset);
      if (lh.readUInt32LE(0) !== 0x04034b50) throw new ZipError(`bad local header for ${e.name}`);
      const start = e.offset + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28);
      const src = e.csize ? fs.createReadStream(null, { fd: fh.fd, start, end: start + e.csize - 1, autoClose: false }) : Readable.from([]);
      let n = 0, crc = 0;
      const check = new Transform({
        transform(c, _enc, cb) {
          n += c.length;
          if (n > e.size) return cb(new ZipError(`${e.name} is larger than the zip says`));
          crc = zlib.crc32(c, crc);
          if (onBytes) onBytes(c.length);
          cb(null, c);
        },
      });
      if (e.link) {
        if (!allowLinks) throw new ZipError(`symbolic link in zip: ${e.name}`, 'UNSAFE_PATH');
        const parts = [];
        await pipeline(src, ...(e.method === 8 ? [zlib.createInflateRaw()] : []), check, new Writable({ write(c, _e, cb) { parts.push(c); cb(); } }));
        const target = Buffer.concat(parts).toString('utf8');
        if (path.isAbsolute(target) || !inside(path.resolve(path.dirname(dest), target))) throw new ZipError(`link leaves the folder: ${e.name}`, 'UNSAFE_PATH');
        await fsp.symlink(target, dest);
      } else {
        await pipeline(src, ...(e.method === 8 ? [zlib.createInflateRaw()] : []), check, fs.createWriteStream(dest, { mode: e.mode ? e.mode | 0o600 : 0o644 }));
      }
      if (n !== e.size || (crc >>> 0) !== e.crc) throw new ZipError(`${e.name} did not unpack correctly`, 'HASH_MISMATCH');
      bytes += n;
    }
  } finally { await fh.close(); }
  return { entries: entries.length, bytes, top: [...top] };
}

module.exports = { listZip, extractZip, ZipError };
