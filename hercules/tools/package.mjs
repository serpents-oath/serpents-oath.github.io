#!/usr/bin/env node
// HERCULES package manifest: hercules/hercules.json lists every file of the package with its size and SHA-256, plus the
// package version, the runtime protocol and what it needs (the game round, the launcher version). This tool rewrites the
// file list from the files on disk; --check only compares (exit 1 when hercules.json is out of date). Node built-ins only.
//
//   node hercules/tools/package.mjs           rewrite hercules/hercules.json's "files"
//   node hercules/tools/package.mjs --check   fail if it does not match the files (the release build runs this)
//
// The version lives in two places that must agree: hercules.json "version" and HERCULES_RUNTIME_VERSION in
// hercules-runtime.js (checked here too). hercules.json itself is not in its own list: its hash is in the release's
// signed game-manifest.json (it ships as game/hercules/hercules.json), which is what makes the whole chain trusted.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// the files that ship (the source artwork in brand/ and these tools do not); hercules-signatures.json is the launcher's
// third-party program list (launcher/app/lib/scan.js), signed like every other file so it cannot be edited on disk
export const FILES = ['hercules-runtime.js', 'hercules-badge.png', 'hercules-badge-2x.png', 'hercules-signatures.json'];

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
export function describe(dir = PKG) {
  return FILES.map((p) => { const b = fs.readFileSync(path.join(dir, p)); return { path: p, size: b.length, sha256: sha(b) }; });
}
export function problems(dir = PKG) {
  const out = [];
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'hercules.json'), 'utf8'));
  const want = describe(dir);
  if (JSON.stringify(pkg.files) !== JSON.stringify(want)) out.push('hercules.json "files" does not match the files (run node hercules/tools/package.mjs)');
  const rt = /HERCULES_RUNTIME_VERSION\s*=\s*'([0-9.]+)'/.exec(fs.readFileSync(path.join(dir, 'hercules-runtime.js'), 'utf8'));
  if (!rt || rt[1] !== pkg.version) out.push(`hercules-runtime.js says ${rt && rt[1]}, hercules.json says ${pkg.version}`);
  if (pkg.product !== 'hercules-anticheat' || pkg.format !== 1 || !/^\d+\.\d+\.\d+$/.test(pkg.version) || !Number.isInteger(pkg.protocol)) out.push('hercules.json header is not valid');
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = path.join(PKG, 'hercules.json');
  if (process.argv.includes('--check')) {
    const p = problems();
    if (p.length) { for (const x of p) console.error('HERCULES: ' + x); process.exit(1); }
    console.log('HERCULES package OK: ' + JSON.parse(fs.readFileSync(file, 'utf8')).version);
  } else {
    const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
    pkg.files = describe();
    fs.writeFileSync(file, JSON.stringify(pkg, null, 1) + '\n');
    const p = problems();
    if (p.length) { for (const x of p) console.error('HERCULES: ' + x); process.exit(1); }
    console.log(`wrote ${path.relative(process.cwd(), file)}: ${pkg.files.length} files, version ${pkg.version}`);
  }
}
