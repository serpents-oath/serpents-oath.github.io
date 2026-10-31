// The Sticky / Filter / Toggle Keys hotkeys while the game runs (lib/stickykeys.js), without Windows: the flag logic,
// the PowerShell command it builds, and the off / back / recover / quit life cycle against a fake Windows that reads
// the operations out of the generated script (so the script and the logic are checked together).
//   node --test launcher/test/stickykeys.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { require, LIB } from './helpers.mjs';

const K = require(path.join(LIB, 'stickykeys.js'));
const { createAccessKeys, hotkeyOffFlags, buildCommand, buildScript, parseOff, parseBack, FEATURES } = K;

// Windows' defaults: STICKYKEYS 510 (0x1FE), FILTERKEYS 126 (0x7E), TOGGLEKEYS 58 (0x3A); hotkey bits 0x4 | 0x8
const DEFAULTS = { sticky: 510, filter: 126, toggle: 58 };
const decode = (args) => Buffer.from(args[args.indexOf('-EncodedCommand') + 1], 'base64').toString('utf16le');

// a fake user32 behind a fake powershell.exe: runs the [SOAccessKeys]::Off / ::Back lines of the decoded script with the
// same semantics as the C# helper (which the tests below check line by line)
function fakeWindows(flags = { ...DEFAULTS }, { fail = null } = {}) {
  const byGet = Object.fromEntries(Object.entries(FEATURES).map(([n, f]) => [f.get, n]));
  const w = { flags, calls: [], sets: [] };
  const runScript = (file, args, options) => {
    w.calls.push({ file, args, options });
    if (fail) { const e = new Error(fail); e.code = fail; throw e; }
    const script = decode(args); const out = [];
    for (const m of script.matchAll(/'(\w+)=' \+ \[SOAccessKeys\]::(Off|Back)\(([^)]*)\)/g)) {
      const [name, op, a] = [m[1], m[2], m[3].split(',').map((x) => +x.trim())];
      const n = byGet[a[0]]; assert.equal(n, name); assert.equal(FEATURES[n].set, a[1]); assert.equal(FEATURES[n].words, a[2]);
      const cur = w.flags[n];
      if (op === 'Off') {
        const next = hotkeyOffFlags(cur);
        if (next == null) out.push(`${name}=${cur},${cur}`); else { w.flags[n] = next; w.sets.push([n, next]); out.push(`${name}=${cur},${next}`); }
      } else if (cur !== a[3]) out.push(`${name}=changed,${cur}`);
      else { w.flags[n] = a[4]; w.sets.push([n, a[4]]); out.push(`${name}=restored`); }
    }
    return { stdout: out.join('\r\n') + '\r\n' };
  };
  w.exec = async (...a) => runScript(...a);
  w.execSync = (...a) => runScript(...a);
  return w;
}
const memStore = (v = null) => { const s = { v, writes: 0, read: async () => s.v, write: async (x) => { s.writes++; s.v = x; } }; return s; };

test('flags: only the hotkey bits go, and only when the feature itself is off', () => {
  assert.equal(hotkeyOffFlags(510), 510 & ~0xC);        // Windows default Sticky Keys: hotkey + confirm cleared
  assert.equal(hotkeyOffFlags(126), 126 & ~0xC);
  assert.equal(hotkeyOffFlags(58), 58 & ~0xC);
  assert.equal(hotkeyOffFlags(511), null);              // Sticky Keys ON: the player uses it, never touched
  assert.equal(hotkeyOffFlags(0x1 | 0x4), null);
  assert.equal(hotkeyOffFlags(0x1F2), null);            // hotkey already off: nothing to do
  assert.equal(hotkeyOffFlags(0x4), 0);
  assert.equal(hotkeyOffFlags(0x8), 0);                 // a stray confirm bit alone is cleared too
  assert.equal(hotkeyOffFlags(0xFFFFFFFE), 0xFFFFFFF2);  // high bits kept (unsigned)
  assert.equal(hotkeyOffFlags(-1), null); assert.equal(hotkeyOffFlags(1.5), null); assert.equal(hotkeyOffFlags(undefined), null);
});

test('command: hidden powershell.exe from System32 by full path, no profile, encoded script, time limit', () => {
  const c = buildCommand('off', null, { SystemRoot: 'D:\\Win' });
  assert.equal(c.file, 'D:\\Win\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');
  assert.equal(buildCommand('off', null, {}).file, 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');
  for (const a of ['-NoProfile', '-NonInteractive', '-NoLogo', '-EncodedCommand']) assert.ok(c.args.includes(a), a);
  assert.deepEqual(c.args.slice(c.args.indexOf('-WindowStyle'), c.args.indexOf('-WindowStyle') + 2), ['-WindowStyle', 'Hidden']);
  assert.equal(c.options.windowsHide, true);
  assert.ok(c.options.timeout > 0 && c.options.timeout <= 30000);
  assert.equal(decode(c.args), c.script);
  assert.ok(!c.args.some((a) => /[;&|]/.test(a) && a !== c.args[c.args.length - 1]), 'nothing for a shell to interpret');
});

test('script: SystemParametersInfoW with the right SPI codes / struct sizes, fWinIni always 0, never persisted', () => {
  const s = buildScript('off');
  assert.match(s, /DllImport\("user32\.dll", EntryPoint = "SystemParametersInfoW"/);
  // every call passes 0 as the last argument (fWinIni): no SPIF_UPDATEINIFILE (1) / SPIF_SENDCHANGE (2)
  const calls = [...s.matchAll(/SPI\(([^;]*?)\)\s*\?/g)].map((m) => m[1]);
  assert.equal(calls.length, 3);
  for (const c of calls) assert.match(c, /, 0$/, c);
  assert.ok(!/SPIF|UPDATEINIFILE|SENDCHANGE|Registry|HKCU|Set-ItemProperty/i.test(s));
  // STICKYKEYS 0x3A/0x3B (8 bytes), FILTERKEYS 0x32/0x33 (24 bytes), TOGGLEKEYS 0x34/0x35 (8 bytes)
  assert.match(s, /'sticky=' \+ \[SOAccessKeys\]::Off\(58, 59, 2\)/);
  assert.match(s, /'filter=' \+ \[SOAccessKeys\]::Off\(50, 51, 6\)/);
  assert.match(s, /'toggle=' \+ \[SOAccessKeys\]::Off\(52, 53, 2\)/);
  // the C# keeps the feature-on rule and the mask the JS mirror uses
  assert.match(s, /\(orig & 1u\) != 0 \|\| \(orig & 12u\) == 0/);
  assert.match(s, /b\[1\] = orig & ~12u/);
  // restore: only when still as applied
  const b = buildScript('back', { sticky: { orig: 510, applied: 498 }, filter: { orig: 126, applied: 126 } });
  assert.match(b, /'sticky=' \+ \[SOAccessKeys\]::Back\(58, 59, 2, 498, 510\)/);
  assert.ok(!/'filter='/.test(b.split('"@')[1]), 'an unchanged feature is not written back');
  assert.match(b, /if \(b\[1\] != applied\) return "changed,"/);
  assert.throws(() => buildScript('back', { sticky: { orig: '1; Remove-Item', applied: 2 } }), /bad flag/);
  assert.throws(() => buildScript('nope'), /bad op/);
});

test('parse: off and back results; junk and failed features left out', () => {
  assert.deepEqual(parseOff('sticky=510,498\r\nfilter=err\r\ntoggle=58,50\r\nwarning: x\r\n'), { sticky: { orig: 510, applied: 498 }, toggle: { orig: 58, applied: 50 } });
  assert.deepEqual(parseOff(''), {});
  assert.deepEqual(parseBack('sticky=restored\ntoggle=changed,62\nfilter=err\n'), { sticky: 'restored', toggle: 'changed', filter: 'err' });
});

test('life cycle: off while the game is open, exact originals back on close, state kept then cleared', async () => {
  const w = fakeWindows(); const store = memStore(); const logs = [];
  const ak = createAccessKeys({ platform: 'win32', env: {}, exec: w.exec, execSync: w.execSync, store, log: (...a) => logs.push(a.join(' ')) });
  assert.equal(ak.supported, true);
  const r = await ak.disable();
  assert.equal(r.ok, true);
  assert.deepEqual(w.flags, { sticky: 498, filter: 114, toggle: 50 });
  assert.equal(ak.active, true);
  assert.deepEqual(store.v, { sticky: { orig: 510, applied: 498 }, filter: { orig: 126, applied: 114 }, toggle: { orig: 58, applied: 50 } });
  await ak.disable(); // a second open (focus etc.) does nothing more
  assert.equal(w.calls.length, 1);
  await ak.restore();
  assert.deepEqual(w.flags, DEFAULTS);
  assert.equal(store.v, null);
  assert.equal(ak.active, false);
  assert.equal(w.calls.length, 2);
  assert.ok(w.calls.every((c) => c.options.windowsHide));
});

test('Sticky Keys ON (the player uses it): left alone; the others still lose only their hotkeys', async () => {
  const w = fakeWindows({ sticky: 511, filter: 126, toggle: 59 }); const store = memStore();
  const ak = createAccessKeys({ platform: 'win32', env: {}, exec: w.exec, execSync: w.execSync, store });
  await ak.disable();
  assert.deepEqual(w.flags, { sticky: 511, filter: 114, toggle: 59 });
  assert.deepEqual(w.sets, [['filter', 114]]);
  await ak.restore();
  assert.deepEqual(w.flags, { sticky: 511, filter: 126, toggle: 59 });
});

test('nothing to change (hotkeys already off): no state written, nothing restored', async () => {
  const w = fakeWindows({ sticky: 498, filter: 114, toggle: 50 }); const store = memStore();
  const ak = createAccessKeys({ platform: 'win32', env: {}, exec: w.exec, execSync: w.execSync, store });
  await ak.disable(); await ak.restore();
  assert.equal(store.writes, 0); assert.equal(w.calls.length, 1); assert.deepEqual(w.sets, []);
});

test('changed meanwhile (player turned Sticky Keys on in Settings during the game): their setting wins', async () => {
  const w = fakeWindows(); const store = memStore();
  const ak = createAccessKeys({ platform: 'win32', env: {}, exec: w.exec, execSync: w.execSync, store });
  await ak.disable();
  w.flags.sticky = 511;
  await ak.restore();
  assert.equal(w.flags.sticky, 511);
  assert.equal(w.flags.filter, 126); assert.equal(w.flags.toggle, 58);
});

test('quit: synchronous restore; process exit after that does nothing more', async () => {
  const w = fakeWindows(); const store = memStore();
  const ak = createAccessKeys({ platform: 'win32', env: {}, exec: w.exec, execSync: w.execSync, store });
  await ak.disable();
  const r = ak.restoreSync('quit');
  assert.equal(r.ok, true);
  assert.deepEqual(w.flags, DEFAULTS);
  assert.deepEqual(ak.restoreSync('exit'), { ok: true, nothing: true });
  assert.equal(w.calls.length, 2);
});

test('recover: a crashed run is undone at the next start, only where still as it left it', async () => {
  const w = fakeWindows({ sticky: 498, filter: 120, toggle: 50 }); // filter changed by the player since
  const store = memStore({ sticky: { orig: 510, applied: 498 }, filter: { orig: 126, applied: 114 }, toggle: { orig: 58, applied: 50 } });
  const ak = createAccessKeys({ platform: 'win32', env: {}, exec: w.exec, execSync: w.execSync, store });
  const r = await ak.recover();
  assert.equal(r.ok, true);
  assert.deepEqual(w.flags, { sticky: 510, filter: 120, toggle: 58 });
  assert.equal(store.v, null);
  // after a Windows restart the flags are already the originals: nothing is written, the record is cleared
  const w2 = fakeWindows(); const store2 = memStore({ sticky: { orig: 510, applied: 498 } });
  await createAccessKeys({ platform: 'win32', env: {}, exec: w2.exec, store: store2 }).recover();
  assert.deepEqual(w2.sets, []); assert.equal(store2.v, null);
  // nothing stored: no PowerShell at all
  const w3 = fakeWindows();
  await createAccessKeys({ platform: 'win32', env: {}, exec: w3.exec, store: memStore() }).recover();
  assert.equal(w3.calls.length, 0);
});

test('window closed while the off was still running: put back straight away', async () => {
  const w = fakeWindows(); const store = memStore();
  let release; const gate = new Promise((r) => { release = r; });
  const exec = async (...a) => { await gate; return w.exec(...a); };
  const ak = createAccessKeys({ platform: 'win32', env: {}, exec, execSync: w.execSync, store });
  const p1 = ak.disable(); const p2 = ak.restore();
  release(); await p1; await p2;
  assert.deepEqual(w.flags, DEFAULTS);
  assert.equal(ak.active, false); assert.equal(store.v, null);
});

test('PowerShell missing / blocked: silent (logged), never throws, the game is not affected', async () => {
  const w = fakeWindows(DEFAULTS, { fail: 'ENOENT' }); const logs = [];
  const ak = createAccessKeys({ platform: 'win32', env: {}, exec: w.exec, execSync: w.execSync, store: memStore(), log: (...a) => logs.push(a.join(' ')) });
  const r = await ak.disable();
  assert.equal(r.ok, false); assert.equal(r.error, 'ENOENT');
  assert.ok(logs.some((l) => /accesskeys off failed/.test(l)));
  assert.equal(ak.active, false);
  assert.deepEqual(await ak.restore(), { ok: true, nothing: true });
  assert.deepEqual(ak.restoreSync(), { ok: true, nothing: true });
  // a restore that fails at game close keeps the record in state, so the next start puts it right
  const w2 = fakeWindows(); const store = memStore(); let broken = false;
  const exec2 = async (...a) => { if (broken) throw Object.assign(new Error('ETIMEDOUT'), { code: 'ETIMEDOUT' }); return w2.exec(...a); };
  const ak2 = createAccessKeys({ platform: 'win32', env: {}, exec: exec2, store });
  await ak2.disable(); broken = true;
  const rr = await ak2.restore();
  assert.equal(rr.ok, false); assert.notEqual(store.v, null);
  broken = false;
  await createAccessKeys({ platform: 'win32', env: {}, exec: exec2, store }).recover();
  assert.deepEqual(w2.flags, DEFAULTS); assert.equal(store.v, null);
});

test('macOS / Linux: no-op, nothing run', async () => {
  for (const platform of ['darwin', 'linux']) {
    const w = fakeWindows(); const store = memStore({ sticky: { orig: 510, applied: 498 } });
    const ak = createAccessKeys({ platform, exec: w.exec, execSync: w.execSync, store });
    assert.equal(ak.supported, false);
    for (const r of [await ak.recover(), await ak.disable(), await ak.restore(), ak.restoreSync()]) assert.equal(r.ok, true);
    assert.equal(w.calls.length, 0); assert.equal(store.writes, 0);
  }
});
