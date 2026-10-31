#!/usr/bin/env node
// Launcher hardening for the shipped builds (anticheat.md, launcher follow-ups; HERCULES brief): the app as one
// app.asar with per-file SHA-256 integrity, and Electron's fuses set so the shipped exe cannot be turned into a plain
// Node.js or pointed at other code. Node built-ins only (resedit for the Windows resource, from the exe-build tools).
//
//   node harden.mjs asar APP_DIR OUT.asar            pack APP_DIR into OUT.asar; prints the header's SHA-256
//   node harden.mjs check-asar FILE.asar             re-read it: the header, every file's size and SHA-256 (block by block)
//   node harden.mjs list FILE.asar                   the files inside, one per line
//   node harden.mjs cat FILE.asar PATH               one file's bytes
//   node harden.mjs fuses BINARY                     set the fuses (below) in an Electron binary; prints the wire
//   node harden.mjs read-fuses BINARY                print the fuse wire
//   node harden.mjs win-integrity EXE NODE_MODULES HASH   the INTEGRITY/ELECTRONASAR resource (Windows)
//   node harden.mjs mac-integrity Info.plist HASH         ElectronAsarIntegrity in the app's Info.plist (macOS)
//
// The fuses (https://www.electronjs.org/docs/latest/tutorial/fuses; Electron 43's wire, 9 fuses, "0"/"1"/"r"):
//   0 RunAsNode                             OFF  ELECTRON_RUN_AS_NODE no longer turns the exe into Node.js
//   1 EnableCookieEncryption                (left as shipped: off; on macOS it would ask for the keychain)
//   2 EnableNodeOptionsEnvironmentVariable  OFF  NODE_OPTIONS cannot inject code (--require) into the main process
//   3 EnableNodeCliInspectArguments         OFF  --inspect / --inspect-brk cannot attach a debugger to the main process
//   4 EnableEmbeddedAsarIntegrityValidation ON   app.asar must match the hash embedded in the exe / Info.plist (Win/Mac)
//   5 OnlyLoadAppFromAsar                   ON   only resources/app.asar is loaded (no resources/app folder, no default app)
//   6 LoadBrowserProcessSpecificV8Snapshot  (left: off)
//   7 GrantFileProtocolExtraPrivileges      (left: on; the installed game runs from file://)
//   8 WasmTrapHandlers                      (left: on)
// What this does not do: it does not stop someone from replacing the whole exe; it closes the easy doors (run as Node,
// inject with NODE_OPTIONS, attach the inspector, edit the launcher's code in place).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const SENTINEL = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX');
export const FUSES = { 0: '0', 2: '0', 3: '0', 4: '1', 5: '1' }; // index -> wanted
const NAMES = ['RunAsNode', 'EnableCookieEncryption', 'EnableNodeOptionsEnvironmentVariable', 'EnableNodeCliInspectArguments', 'EnableEmbeddedAsarIntegrityValidation', 'OnlyLoadAppFromAsar', 'LoadBrowserProcessSpecificV8Snapshot', 'GrantFileProtocolExtraPrivileges', 'WasmTrapHandlers'];
const BLOCK = 4 * 1024 * 1024;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const die = (m) => { console.error('harden: ' + m); process.exit(1); };

// ---------------------------------------------------------------- asar (the format @electron/asar writes)
// [Pickle{uint32 headerSize}][Pickle{string headerJson}][file bytes...]; offsets are strings relative to the data start.
export function packAsar(appDir, out) {
  const blobs = [];
  let offset = 0;
  const walk = (dir) => {
    const files = {};
    for (const name of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, name), st = fs.lstatSync(p);
      if (st.isSymbolicLink()) die('a symbolic link in the app: ' + p);
      if (st.isDirectory()) { files[name] = { files: walk(p) }; continue; }
      const b = fs.readFileSync(p);
      const blocks = [];
      for (let i = 0; i < b.length; i += BLOCK) blocks.push(sha(b.subarray(i, i + BLOCK)));
      if (!blocks.length) blocks.push(sha(Buffer.alloc(0)));
      files[name] = { size: b.length, offset: String(offset), integrity: { algorithm: 'SHA256', hash: sha(b), blockSize: BLOCK, blocks } };
      blobs.push(b); offset += b.length;
    }
    return files;
  };
  const header = { files: walk(appDir) };
  const json = Buffer.from(JSON.stringify(header), 'utf8');
  const pad = (4 - (json.length % 4)) % 4;
  const headerBuf = Buffer.alloc(8 + json.length + pad);
  headerBuf.writeUInt32LE(4 + json.length + pad, 0); headerBuf.writeUInt32LE(json.length, 4); json.copy(headerBuf, 8);
  const sizeBuf = Buffer.alloc(8); sizeBuf.writeUInt32LE(4, 0); sizeBuf.writeUInt32LE(headerBuf.length, 4);
  fs.writeFileSync(out, Buffer.concat([sizeBuf, headerBuf, ...blobs]));
  return { hash: sha(json), files: blobs.length, bytes: offset };
}
export function readAsar(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32LE(0) !== 4) throw new Error('not an asar archive');
  const hsize = b.readUInt32LE(4), jlen = b.readUInt32LE(12);
  const json = b.subarray(16, 16 + jlen);
  return { buf: b, header: JSON.parse(json.toString('utf8')), hash: sha(json), dataStart: 8 + hsize };
}
export function asarFiles(a) {
  const out = [];
  const walk = (node, pre) => { for (const [n, e] of Object.entries(node.files)) { if (e.files) walk(e, pre + n + '/'); else out.push({ path: pre + n, ...e }); } };
  walk(a.header, '');
  return out;
}
export function checkAsar(file) {
  const a = readAsar(file), problems = [];
  for (const f of asarFiles(a)) {
    if (f.unpacked) { problems.push(f.path + ': unpacked'); continue; }
    const s = a.dataStart + Number(f.offset), d = a.buf.subarray(s, s + f.size);
    if (d.length !== f.size) { problems.push(f.path + ': short'); continue; }
    if (!f.integrity || f.integrity.algorithm !== 'SHA256' || sha(d) !== f.integrity.hash) { problems.push(f.path + ': hash'); continue; }
    const bl = []; for (let i = 0; i < d.length; i += f.integrity.blockSize) bl.push(sha(d.subarray(i, i + f.integrity.blockSize)));
    if (!bl.length) bl.push(sha(Buffer.alloc(0)));
    if (JSON.stringify(bl) !== JSON.stringify(f.integrity.blocks)) problems.push(f.path + ': blocks');
  }
  return { hash: a.hash, files: asarFiles(a).length, problems };
}

// ---------------------------------------------------------------- fuses
export function readFuses(buf) {
  const out = [];
  let i = -1;
  while ((i = buf.indexOf(SENTINEL, i + 1)) >= 0) {
    const at = i + SENTINEL.length, version = buf[at], len = buf[at + 1];
    out.push({ at: at + 2, version, wire: buf.subarray(at + 2, at + 2 + len).toString('latin1') });
  }
  return out;
}
export function setFuses(file) {
  const buf = fs.readFileSync(file);
  const wires = readFuses(buf);
  if (!wires.length) die('no fuse wire in ' + file);
  for (const w of wires) {
    if (w.version !== 1) die(`fuse wire version ${w.version} in ${file} (this tool knows version 1)`);
    if (w.wire.length < 6) die(`fuse wire too short (${w.wire.length}) in ${file}`);
    for (const [k, v] of Object.entries(FUSES)) {
      const c = w.wire[+k];
      if (c === 'r') die(`fuse ${NAMES[k]} was removed in this Electron`);
      buf[w.at + +k] = v.charCodeAt(0);
    }
  }
  fs.writeFileSync(file, buf);
  const after = readFuses(fs.readFileSync(file));
  for (const w of after) for (const [k, v] of Object.entries(FUSES)) if (w.wire[+k] !== v) die(`fuse ${NAMES[k]} did not stick`);
  return after.map((w) => w.wire);
}
const describe = (wire) => [...wire].map((c, i) => `${NAMES[i] || 'fuse' + i}=${c === '1' ? 'on' : c === '0' ? 'off' : c}`).join(' ');

// ---------------------------------------------------------------- the embedded hash
export async function winIntegrity(exe, nodeModules, hash) {
  const R = await import(pathToFileURL(path.join(nodeModules, 'resedit', 'dist', 'index.js')).href);
  const x = R.NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true });
  const res = R.NtExecutableResource.from(x);
  const vi = R.Resource.VersionInfo.fromEntries(res.entries)[0];
  const lang = vi ? vi.getAllLanguagesForStringValues()[0] : { lang: 1033, codepage: 1200 };
  res.entries = res.entries.filter((e) => !(e.type === 'INTEGRITY' && e.id === 'ELECTRONASAR'));
  res.entries.push({ type: 'INTEGRITY', id: 'ELECTRONASAR', lang: lang.lang, codepage: lang.codepage, bin: Buffer.from(JSON.stringify([{ file: 'resources\\app.asar', alg: 'SHA256', value: hash }])) });
  res.outputResource(x);
  fs.writeFileSync(exe, Buffer.from(x.generate()));
  // read back
  const y = R.NtExecutableResource.from(R.NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true }));
  const e = y.entries.find((v) => v.type === 'INTEGRITY' && v.id === 'ELECTRONASAR');
  const got = e && JSON.parse(Buffer.from(e.bin).toString('utf8'));
  if (!got || got[0].value !== hash) die('the INTEGRITY resource did not stick');
}
export function macIntegrity(plist, hash) {
  let s = fs.readFileSync(plist, 'utf8');
  s = s.replace(/\s*<key>ElectronAsarIntegrity<\/key>\s*<dict>[\s\S]*?<\/dict>\s*<\/dict>/, '');
  const add = `\t<key>ElectronAsarIntegrity</key>\n\t<dict>\n\t\t<key>Resources/app.asar</key>\n\t\t<dict>\n\t\t\t<key>algorithm</key>\n\t\t\t<string>SHA256</string>\n\t\t\t<key>hash</key>\n\t\t\t<string>${hash}</string>\n\t\t</dict>\n\t</dict>\n`;
  const end = s.lastIndexOf('</dict>');
  if (end < 0) die('no top-level dict in ' + plist);
  s = s.slice(0, end) + add + s.slice(end);
  fs.writeFileSync(plist, s);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const [cmd, a, b, c] = process.argv.slice(2);
  if (cmd === 'asar') { const r = packAsar(a, b); const k = checkAsar(b); if (k.problems.length || k.hash !== r.hash) die('the archive does not read back: ' + k.problems.join(', ')); console.log(r.hash); console.error(`asar: ${r.files} files, ${r.bytes} bytes, header SHA-256 ${r.hash}`); }
  else if (cmd === 'check-asar') { const k = checkAsar(a); if (k.problems.length) die(k.problems.join(', ')); console.log(`OK ${k.files} files, header ${k.hash}`); }
  else if (cmd === 'list') { for (const f of asarFiles(readAsar(a))) console.log(f.path); }
  else if (cmd === 'cat') { const r = readAsar(a), f = asarFiles(r).find((x) => x.path === b); if (!f) die('not in the archive: ' + b); const s0 = r.dataStart + Number(f.offset); process.stdout.write(r.buf.subarray(s0, s0 + f.size)); }
  else if (cmd === 'fuses') { for (const w of setFuses(a)) console.log(describe(w)); }
  else if (cmd === 'read-fuses') { for (const w of readFuses(fs.readFileSync(a))) console.log(describe(w.wire)); }
  else if (cmd === 'win-integrity') { await winIntegrity(a, b, c); console.log('INTEGRITY/ELECTRONASAR ' + c); }
  else if (cmd === 'mac-integrity') { macIntegrity(a, b); console.log('ElectronAsarIntegrity ' + b); }
  else die('usage: see the header of harden.mjs');
}
