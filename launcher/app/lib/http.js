'use strict';
// HTTP for the launcher: only HTTPS to the allowed hosts (see config.urlAllowed), timeouts on everything,
// size limits, and resumable file downloads (HTTP Range) that are hash-checked before anything uses them.
// fetchImpl is the WHATWG fetch: Electron's net.fetch in the app (system proxy and certificates), Node's in tests.
const fs = require('fs');
const fsp = require('fs/promises');
const crypto = require('crypto');
const { urlAllowed } = require('./config');

class NetError extends Error {
  constructor(msg, code, extra = {}) { super(msg); this.code = code; Object.assign(this, extra); }
}

function checkUrl(cfg, url) {
  if (!urlAllowed(cfg, url)) throw new NetError('address not allowed', 'URL_NOT_ALLOWED');
}

// Start a request with a connect/response timeout; returns the Response after checking where redirects ended up.
async function open(ctx, url, { headers = {}, signal, timeoutMs = 15000 } = {}) {
  checkUrl(ctx.cfg, url);
  const ac = new AbortController();
  const onAbort = () => ac.abort();
  if (signal) { if (signal.aborted) throw new NetError('cancelled', 'ABORTED'); signal.addEventListener('abort', onAbort, { once: true }); }
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  let res;
  try {
    res = await ctx.fetch(url, { headers, signal: ac.signal, redirect: 'follow', cache: 'no-store' });
  } catch (e) {
    if (signal && signal.aborted) throw new NetError('cancelled', 'ABORTED');
    throw new NetError(ac.signal.aborted ? 'the server did not answer in time' : 'could not connect', 'OFFLINE', { cause: e });
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
  if (res.url && !urlAllowed(ctx.cfg, res.url)) { try { await res.body?.cancel(); } catch {} throw new NetError('redirected to an address that is not allowed', 'URL_NOT_ALLOWED'); }
  return res;
}

// Read a body with a byte limit and an idle timeout (no data for idleMs = stalled connection).
async function* chunks(res, { signal, idleMs = 30000 }) {
  if (!res.body) return;
  const reader = res.body.getReader();
  let onAbort = null;
  const ab = signal ? new Promise((_, rej) => {
    onAbort = () => rej(new NetError('cancelled', 'ABORTED'));
    if (signal.aborted) onAbort(); else signal.addEventListener('abort', onAbort, { once: true });
  }) : null;
  if (ab) ab.catch(() => {}); // (raced below; never an unhandled rejection)
  try {
    for (;;) {
      let timer;
      const idle = new Promise((_, rej) => { timer = setTimeout(() => rej(new NetError('the download stalled', 'STALLED')), idleMs); });
      let r;
      try { r = await Promise.race([reader.read(), idle, ...(ab ? [ab] : [])]); }
      catch (e) { if (e instanceof NetError) throw e; throw new NetError('the connection dropped', 'INCOMPLETE', { retry: true, cause: e }); }
      finally { clearTimeout(timer); }
      if (r.done) return;
      yield Buffer.from(r.value.buffer, r.value.byteOffset, r.value.byteLength);
    }
  } finally {
    if (signal && onAbort) signal.removeEventListener('abort', onAbort);
    try { await reader.cancel(); } catch {}
  }
}

// GET a small resource into memory. Supports conditional requests (etag / lastModified -> 304).
async function fetchBytes(ctx, url, { maxBytes = 1 << 20, timeoutMs = 10000, etag, lastModified, signal, accept404 = false } = {}) {
  const headers = {};
  if (etag) headers['If-None-Match'] = etag;
  if (lastModified) headers['If-Modified-Since'] = lastModified;
  const res = await open(ctx, url, { headers, signal, timeoutMs });
  if (res.status === 304) return { status: 304, notModified: true };
  if (res.status === 404 && accept404) return { status: 404 };
  if (!res.ok) throw new NetError(`server answered ${res.status}`, res.status >= 500 ? 'SERVER' : 'HTTP', { status: res.status });
  const len = Number(res.headers.get('content-length'));
  if (len && len > maxBytes) throw new NetError('response too large', 'TOO_LARGE');
  const parts = []; let n = 0;
  for await (const b of chunks(res, { signal, idleMs: timeoutMs })) { n += b.length; if (n > maxBytes) throw new NetError('response too large', 'TOO_LARGE'); parts.push(b); }
  return { status: res.status, bytes: Buffer.concat(parts), etag: res.headers.get('etag'), lastModified: res.headers.get('last-modified') };
}

// Download url into partPath, resuming from what is already there. Verifies size and SHA-256 of the whole file.
// onBytes(n) is called for every n bytes that arrive (and once with the resumed amount, if any).
async function downloadFile(ctx, url, partPath, { size, sha256, signal, onBytes = () => {}, idleMs = 30000 }) {
  let have = 0;
  try { have = (await fsp.stat(partPath)).size; } catch {}
  if (have > size) { await fsp.rm(partPath, { force: true }); have = 0; }
  if (have === size) {
    if ((await hashOf(partPath)) === sha256) { onBytes(have); return partPath; }
    await fsp.rm(partPath, { force: true }); have = 0;
  }
  const headers = have > 0 ? { Range: `bytes=${have}-` } : {};
  const res = await open(ctx, url, { headers, signal, timeoutMs: 20000 });
  let append = false;
  if (res.status === 206 && have > 0) {
    const cr = res.headers.get('content-range') || '';
    const m = /^bytes (\d+)-(\d+)\/(\d+|\*)$/.exec(cr);
    if (m && Number(m[1]) === have && (m[3] === '*' || Number(m[3]) === size)) append = true;
    else { try { await res.body?.cancel(); } catch {} await fsp.rm(partPath, { force: true }); throw new NetError('the server sent an unexpected range', 'BAD_RANGE', { retry: true }); }
  } else if (res.status === 200) {
    have = 0;
  } else {
    try { await res.body?.cancel(); } catch {}
    throw new NetError(`server answered ${res.status}`, res.status >= 500 || res.status === 429 ? 'SERVER' : 'HTTP', { status: res.status });
  }
  if (append) onBytes(have);
  const out = fs.createWriteStream(partPath, { flags: append ? 'a' : 'w' });
  const outDone = new Promise((resolve, reject) => { out.on('finish', resolve); out.on('error', reject); });
  let n = have;
  try {
    for await (const b of chunks(res, { signal, idleMs })) {
      n += b.length;
      if (n > size) throw new NetError('the file is larger than expected', 'TOO_LARGE');
      if (!out.write(b)) await new Promise((r) => out.once('drain', r));
      onBytes(b.length);
    }
  } catch (e) {
    out.end(); await outDone.catch(() => {});
    throw e;
  }
  out.end(); await outDone;
  if (n !== size) throw new NetError('the download ended early', 'INCOMPLETE', { retry: true });
  const got = await hashOf(partPath);
  if (got !== sha256) { await fsp.rm(partPath, { force: true }); throw new NetError('downloaded file failed its checksum', 'HASH_MISMATCH', { retry: true }); }
  return partPath;
}

function hashOf(p) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(p).on('data', (b) => h.update(b)).on('error', reject).on('end', () => resolve(h.digest('hex')));
  });
}

// Retry transient failures (offline, 5xx, stalls, a bad checksum once) with a short backoff. Never retries a cancel.
async function withRetry(fn, { tries = 3, signal, onRetry = () => {}, delays = [1000, 3000, 6000] } = {}) {
  let last;
  for (let k = 0; k < tries; k++) {
    try { return await fn(k); } catch (e) {
      last = e;
      if (e.code === 'ABORTED' || (signal && signal.aborted)) throw new NetError('cancelled', 'ABORTED');
      const transient = ['OFFLINE', 'SERVER', 'STALLED', 'INCOMPLETE', 'HASH_MISMATCH', 'BAD_RANGE'].includes(e.code) || e.retry;
      if (!transient || k === tries - 1) throw e;
      onRetry(e, k + 1);
      await new Promise((r) => setTimeout(r, delays[Math.min(k, delays.length - 1)]));
    }
  }
  throw last;
}

module.exports = { fetchBytes, downloadFile, withRetry, NetError, checkUrl };
