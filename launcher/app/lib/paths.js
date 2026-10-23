'use strict';
// Path safety for everything the updater writes. A manifest path is untrusted text: it must be a plain relative path
// of simple names, and its resolved destination must stay inside the update-managed folder with no symlink/junction on
// the way (a link inside the folder could otherwise point a write at the player's saves or anywhere else).
const path = require('path');
const fsp = require('fs/promises');

const SEG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/; // one path segment: no leading dot, no spaces, no ':' or '\'
const WIN_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
const MAX_DEPTH = 8;

class PathError extends Error {
  constructor(msg, code = 'BAD_PATH') { super(msg); this.code = code; }
}

// Validate a manifest-relative path ("index.html", "data/x.bin"). Throws PathError, returns the normalized form.
function checkRelPath(p) {
  if (typeof p !== 'string' || !p.length || p.length > 240) throw new PathError('path must be a short string');
  if (p.includes('\0')) throw new PathError('NUL in path');
  if (p.includes('\\')) throw new PathError('backslash in path');
  if (p.startsWith('/') || /^[A-Za-z]:/.test(p) || p.startsWith('//')) throw new PathError('absolute path');
  const segs = p.split('/');
  if (segs.length > MAX_DEPTH) throw new PathError('path too deep');
  for (const s of segs) {
    if (s === '' || s === '.' || s === '..') throw new PathError('empty, "." or ".." segment');
    if (!SEG.test(s)) throw new PathError('unexpected characters in path segment');
    if (WIN_RESERVED.test(s)) throw new PathError('reserved Windows name');
    if (/[. ]$/.test(s)) throw new PathError('segment ends with a dot or space');
  }
  return segs.join('/');
}

// Resolve rel inside root, refusing anything that escapes it. Pure string check (no disk access).
function resolveInside(root, rel) {
  const clean = checkRelPath(rel);
  const absRoot = path.resolve(root);
  const dest = path.resolve(absRoot, ...clean.split('/'));
  const relBack = path.relative(absRoot, dest);
  if (!relBack || relBack.startsWith('..') || path.isAbsolute(relBack)) throw new PathError('path escapes the game folder', 'ESCAPE');
  return dest;
}

// Same, plus a disk check: no existing component between root and dest (and not root itself) may be a symlink or a
// Windows junction (Node reports junctions as symbolic links).
async function resolveInsideNoLinks(root, rel) {
  const dest = resolveInside(root, rel);
  const absRoot = path.resolve(root);
  await assertNotLink(absRoot);
  const parts = path.relative(absRoot, dest).split(path.sep);
  let cur = absRoot;
  for (const part of parts) {
    cur = path.join(cur, part);
    await assertNotLink(cur);
  }
  return dest;
}

async function assertNotLink(p) {
  let st;
  try { st = await fsp.lstat(p); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
  if (st.isSymbolicLink()) throw new PathError('a link inside the game folder', 'LINK');
}

// A sensible per-user install location that never needs administrator rights.
function defaultInstallDir({ platform = process.platform, env = process.env, home } = {}) {
  const NAME = "The Serpent's Oath";
  if (platform === 'win32') {
    const local = env.LOCALAPPDATA || (home && path.win32.join(home, 'AppData', 'Local'));
    return path.win32.join(local, 'Programs', NAME);
  }
  if (platform === 'darwin') return path.posix.join(home, 'Library', 'Application Support', 'SerpentsOath', 'Game');
  const data = env.XDG_DATA_HOME || path.posix.join(home, '.local', 'share');
  return path.posix.join(data, 'serpents-oath', 'game');
}

module.exports = { checkRelPath, resolveInside, resolveInsideNoLinks, assertNotLink, defaultInstallDir, PathError };
