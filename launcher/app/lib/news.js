'use strict';
// News for the launcher = the official site's update board. The site keeps it as data in updates.js
// (window.UPDATES = [{ v, date, upcoming?, he: { title, items }, en: { title, items } }, ...], newest first).
// We download that file, read the literal without running it (jslit), keep only plain short strings, and cache the
// last good copy so the panel still shows something offline. The UI renders it with textContent only.
const path = require('path');
const { readAssigned } = require('./jslit');
const { fetchBytes } = require('./http');
const { readJson, writeJsonAtomic } = require('./fsutil');

const MAX_ENTRIES = 12, MAX_ITEMS = 12, MAX_TEXT = 300;

const text = (v, max = MAX_TEXT) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim().slice(0, max) : '');

function normalize(list) {
  if (!Array.isArray(list)) throw new Error('UPDATES is not a list');
  const out = [];
  for (const u of list) {
    if (!u || typeof u !== 'object') continue;
    const date = typeof u.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(u.date) ? u.date : null;
    const lang = (x) => (x && typeof x === 'object' ? { title: text(x.title, 140), items: Array.isArray(x.items) ? x.items.map((s) => text(s)).filter(Boolean).slice(0, MAX_ITEMS) : [] } : null);
    const he = lang(u.he), en = lang(u.en);
    if (!date || !(he?.title || en?.title)) continue;
    out.push({ v: u.v == null ? null : text(String(u.v), 16), date, upcoming: u.upcoming === true, he: he || en, en: en || he });
    if (out.length >= MAX_ENTRIES) break;
  }
  if (!out.length) throw new Error('no usable entries');
  return out;
}

function parseUpdatesJs(src) { return normalize(readAssigned(src, 'UPDATES')); }

// Returns { entries, source: 'live' | 'cache', fetchedAt } or { entries: [], source: 'none', error }.
async function loadNews(ctx, cacheFile, { timeoutMs = 8000 } = {}) {
  const cache = await readJson(cacheFile).catch(() => null);
  try {
    const r = await fetchBytes(ctx, ctx.cfg.newsUrl, { maxBytes: 512 * 1024, timeoutMs, etag: cache?.etag, lastModified: cache?.lastModified });
    if (r.notModified && cache?.entries?.length) {
      const next = { ...cache, checkedAt: new Date().toISOString() };
      await writeJsonAtomic(cacheFile, next).catch(() => {});
      return { entries: cache.entries, source: 'live', fetchedAt: next.checkedAt };
    }
    const entries = parseUpdatesJs(r.bytes.toString('utf8'));
    const next = { etag: r.etag || null, lastModified: r.lastModified || null, fetchedAt: new Date().toISOString(), entries };
    next.checkedAt = next.fetchedAt;
    await writeJsonAtomic(cacheFile, next).catch(() => {});
    return { entries, source: 'live', fetchedAt: next.fetchedAt };
  } catch (e) {
    if (cache?.entries?.length) return { entries: cache.entries, source: 'cache', fetchedAt: cache.fetchedAt, error: e.code || 'ERROR' };
    return { entries: [], source: 'none', error: e.code || 'ERROR' };
  }
}

module.exports = { loadNews, parseUpdatesJs, normalize, cachePath: (dir) => path.join(dir, 'news-cache.json') };
