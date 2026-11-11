// HERCULES' third-party program check (lib/scan.js), without Electron: the real signed signature list from the repo
// (hercules/hercules-signatures.json) against mocked snapshots of a computer. Renamed tools found by their window title,
// version info, injected DLL or driver; everyday programs (browsers, Discord, OBS, editors) never matched, even when a
// window title talks about a cheat tool; the launcher's own debug state; the collectors' parsing; the cost of a match.
//   node --test launcher/test/scan.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { require, LIB, HERCULES_PKG, tmpdir } from './helpers.mjs';

const S = require(path.join(LIB, 'scan.js'));
const { LaunchCoordinator } = require(path.join(LIB, 'launch.js'));
const SIG_BYTES = fs.readFileSync(path.join(HERCULES_PKG, 'hercules-signatures.json'));
const L = S.parseSignatures(SIG_BYTES);

// an ordinary Windows gaming PC: what is running, its windows and the launcher's own processes (pids 9000-9003)
const OWN = [9000, 9001, 9002, 9003];
const p = (pid, name, o = {}) => ({ pid, name, path: o.path || `C:\\Program Files\\${name.replace(/\.exe$/, '')}\\${name}`, company: o.company || null, product: o.product || null, desc: o.desc || null });
const NORMAL = {
  procs: [
    p(4, 'System', { path: null }), p(600, 'svchost.exe', { path: 'C:\\Windows\\System32\\svchost.exe', company: 'Microsoft Corporation', product: 'Microsoft® Windows® Operating System' }),
    p(700, 'explorer.exe', { path: 'C:\\Windows\\explorer.exe', company: 'Microsoft Corporation', product: 'Microsoft® Windows® Operating System' }),
    p(800, 'MsMpEng.exe', { company: 'Microsoft Corporation', product: 'Microsoft® Windows® Operating System' }),
    p(1000, 'chrome.exe', { company: 'Google LLC', product: 'Google Chrome' }), p(1001, 'chrome.exe', { company: 'Google LLC', product: 'Google Chrome' }),
    p(1100, 'msedge.exe', { company: 'Microsoft Corporation', product: 'Microsoft Edge' }),
    p(1200, 'Discord.exe', { company: 'Discord Inc.', product: 'Discord' }), p(1300, 'obs64.exe', { company: 'OBS Project', product: 'OBS Studio' }),
    p(1400, 'steam.exe', { company: 'Valve Corporation', product: 'Steam' }), p(1401, 'steamwebhelper.exe', { company: 'Valve Corporation', product: 'Steam' }),
    p(1500, 'Spotify.exe', { company: 'Spotify Ltd', product: 'Spotify' }), p(1600, 'Code.exe', { company: 'Microsoft Corporation', product: 'Visual Studio Code' }),
    p(1700, 'nvcontainer.exe', { company: 'NVIDIA Corporation', product: 'NVIDIA Container' }), p(1800, 'RuntimeBroker.exe', { path: 'C:\\Windows\\System32\\RuntimeBroker.exe' }),
    p(1900, 'Taskmgr.exe', { path: 'C:\\Windows\\System32\\Taskmgr.exe', product: 'Microsoft® Windows® Operating System' }),
    p(2000, 'idman.exe', { company: 'Tonec Inc.', product: 'Internet Download Manager' }), p(2100, 'wpengine-sync.exe'), p(2200, 'firefox.exe', { company: 'Mozilla Corporation', product: 'Firefox' }),
    p(9000, "The Serpent's Oath.exe"), p(9001, "The Serpent's Oath.exe"), p(9002, "The Serpent's Oath.exe"), p(9003, "The Serpent's Oath.exe"),
  ],
  wins: [
    { pid: 700, cls: 'Shell_TrayWnd', title: 'Taskbar' },
    // a browser tab, a chat channel, a stream scene and an editor that talk about cheat tools are not the tools
    { pid: 1000, cls: 'Chrome_WidgetWin_1', title: 'Cheat Engine 7.5 - YouTube - Google Chrome' },
    { pid: 1001, cls: 'Chrome_WidgetWin_1', title: 'Cheat Engine 7.5' },
    { pid: 2200, cls: 'MozillaWindowClass', title: 'x64dbg - Mozilla Firefox' },
    { pid: 1200, cls: 'Chrome_WidgetWin_1', title: 'ArtMoney SE - #cheaters - Discord' },
    { pid: 1300, cls: 'Qt5152QWindowIcon', title: 'Process Hacker' },
    { pid: 1600, cls: 'Chrome_WidgetWin_1', title: 'System Informer notes.md - Visual Studio Code' },
    { pid: 1500, cls: 'Chrome_WidgetWin_0', title: 'Spotify Premium' },
    { pid: 9002, cls: 'Chrome_WidgetWin_1', title: 'Cheat Engine 7.5' }, // (the launcher's own window: never matched)
  ],
  mods: ['ntdll.dll', 'KERNEL32.DLL', 'd3d11.dll', 'nvldumdx.dll', 'gameoverlayrenderer64.dll', 'graphics-hook64.dll', 'DiscordHook64.dll'],
  drv: ['ACPI', 'disk', 'nvlddmkm', 'WdFilter', 'tcpip', 'vgk'],
  dbg: [],
};
const plus = (o) => ({ procs: [...NORMAL.procs, ...(o.procs || [])], wins: [...NORMAL.wins, ...(o.wins || [])], mods: [...NORMAL.mods, ...(o.mods || [])], drv: [...NORMAL.drv, ...(o.drv || [])], dbg: [] });
const match = (snap, platform = 'win32') => S.matchSnapshot(L, snap, { platform, selfPids: OWN });
const ids = (hits) => hits.map((h) => `${h.id}:${h.level}:${h.how}`).sort();

test('the signed list: valid, every pattern compiles, ids unique, and it ships as part of the signed HERCULES package', () => {
  assert.ok(L.sigs.length >= 15);
  assert.equal(new Set(L.sigs.map((s) => s.id)).size, L.sigs.length);
  assert.deepEqual(L.policy, { intervalS: 45, graceS: 60, closeOnline: true });
  for (const want of ['cheat-engine', 'artmoney', 'x64dbg', 'ollydbg', 'ida', 'process-hacker', 'system-informer', 'speed-gear', 'wpe-pro', 'extreme-injector', 'xenos', 'gh-injector', 'reclass', 'squalr']) {
    assert.equal(L.sigs.find((s) => s.id === want)?.level, 'block', want);
  }
  for (const want of ['fiddler', 'charles', 'autohotkey', 'wemod']) assert.equal(L.sigs.find((s) => s.id === want)?.level, 'warn', want);
  const pkg = JSON.parse(fs.readFileSync(path.join(HERCULES_PKG, 'hercules.json'), 'utf8'));
  const e = pkg.files.find((f) => f.path === 'hercules-signatures.json');
  assert.ok(e, 'listed in hercules.json (so the release manifest signs it)');
  assert.equal(e.sha256, crypto.createHash('sha256').update(SIG_BYTES).digest('hex'));
  assert.equal(e.size, SIG_BYTES.length);
});

test('false-positive guards: an ordinary PC (Chrome, Edge, Firefox, Discord, OBS, Steam, Spotify, VS Code...) matches nothing, even with cheat-tool titles in their windows', () => {
  assert.deepEqual(match(NORMAL), []);
  assert.deepEqual(match({ ...NORMAL, procs: NORMAL.procs.map((x) => ({ ...x, path: null, company: null, product: null })) }), [], 'names only (no version info readable)');
});

test('Cheat Engine: by name, renamed (window title, version info), its injected DLL and its driver', () => {
  assert.deepEqual(ids(match(plus({ procs: [p(3000, 'cheatengine-x86_64-SSE4-AVX2.exe')] }))), ['cheat-engine:block:process']);
  assert.deepEqual(ids(match(plus({ procs: [p(3000, 'Cheat Engine.exe')] }))), ['cheat-engine:block:process']);
  // renamed exe, version info stripped, but the main window still says what it is
  assert.deepEqual(ids(match(plus({ procs: [p(3000, 'notepad3.exe', { path: 'C:\\Users\\me\\Desktop\\x\\notepad3.exe' })], wins: [{ pid: 3000, cls: 'Window', title: 'Cheat Engine 7.5' }] }))), ['cheat-engine:block:title']);
  // renamed exe and title, the version info still Cheat Engine's
  assert.deepEqual(ids(match(plus({ procs: [p(3000, 'svch0st.exe', { company: 'Cheat Engine', product: 'Cheat Engine' })], wins: [{ pid: 3000, cls: 'Window', title: 'Calculator' }] }))), ['cheat-engine:block:product']);
  // everything renamed, but its speed hack is inside the game process
  assert.deepEqual(ids(match(plus({ mods: ['speedhack-x86_64.dll'] }))), ['cheat-engine:block:module']);
  assert.deepEqual(ids(match(plus({ mods: ['C:\\Program Files\\Cheat Engine 7.5\\vehdebug-x86_64.dll'] }))), ['cheat-engine:block:module']);
  assert.deepEqual(ids(match(plus({ drv: ['DBK64'] }))), ['cheat-engine:block:driver']);
});

test('the other tools: debuggers, memory editors, injectors, packet editors (block); proxies, macros, trainers (warn)', () => {
  const cases = [
    [p(3000, 'x64dbg.exe'), 'x64dbg:block:process'], [p(3000, 'x32dbg.exe'), 'x64dbg:block:process'], [p(3000, 'OLLYDBG.EXE'), 'ollydbg:block:process'],
    [p(3000, 'ida64.exe', { company: 'Hex-Rays SA' }), 'ida:block:process'], [p(3000, 'r.exe', { company: 'Hex-Rays SA' }), 'ida:block:company'],
    [p(3000, 'ArtMoney.exe'), 'artmoney:block:process'], [p(3000, 'ProcessHacker.exe'), 'process-hacker:block:process'],
    [p(3000, 'SystemInformer.exe'), 'system-informer:block:process'], [p(3000, 'SpeedGear.exe'), 'speed-gear:block:process'],
    [p(3000, 'WPE PRO.exe'), 'wpe-pro:block:process'], [p(3000, 'Extreme Injector v3.exe'), 'extreme-injector:block:process'],
    [p(3000, 'Xenos64.exe'), 'xenos:block:process'], [p(3000, 'GH Injector - x64.exe'), 'gh-injector:block:process'],
    [p(3000, 'ReClass.NET.exe'), 'reclass:block:process'], [p(3000, 'Squalr.exe'), 'squalr:block:process'],
    [p(3000, 'Fiddler.exe', { product: 'Progress Telerik Fiddler Classic' }), 'fiddler:warn:process'], [p(3000, 'Charles.exe'), 'charles:warn:process'],
    [p(3000, 'AutoHotkey64.exe'), 'autohotkey:warn:process'], [p(3000, 'macro.exe', { product: 'AutoHotkey' }), 'autohotkey:warn:product'],
    [p(3000, 'WeMod.exe'), 'wemod:warn:process'],
  ];
  for (const [proc, want] of cases) assert.deepEqual(ids(match(plus({ procs: [proc] }))), [want], proc.name);
  // renamed, found by window title (the process is not a known everyday program)
  assert.deepEqual(ids(match(plus({ procs: [p(3000, 'a.exe')], wins: [{ pid: 3000, cls: 'Qt5QWindowIcon', title: 'x64dbg' }] }))), ['x64dbg:block:title']);
  assert.deepEqual(ids(match(plus({ procs: [p(3000, 'a.exe')], wins: [{ pid: 3000, cls: 'X', title: 'Process Hacker [DESKTOP-1\\me]+ (Administrator)' }] }))), ['process-hacker:block:title']);
  assert.deepEqual(ids(match(plus({ drv: ['KProcessHacker3'] }))), ['process-hacker:block:driver']);
});

test('per platform: the Linux and macOS memory editors only there; the launcher\'s own processes are never matched by name or window', () => {
  const lin = { procs: [{ pid: 5, name: 'scanmem', path: '/usr/bin/scanmem' }], wins: [], mods: [], drv: [] };
  assert.deepEqual(ids(match(lin, 'linux')), ['scanmem:block:process']);
  assert.deepEqual(match(lin, 'win32'), []);
  assert.deepEqual(ids(match({ procs: [{ pid: 5, name: 'Bit Slicer', path: '/Applications/Bit Slicer.app/Contents/MacOS/Bit Slicer' }] }, 'darwin')), ['bit-slicer:block:process']);
  assert.deepEqual(match({ procs: [p(9001, 'cheatengine.exe')], wins: [{ pid: 9001, cls: 'X', title: 'Cheat Engine 7.5' }] }), []);
});

test('the launcher\'s own debug state: inspector, remote debugging, ELECTRON_RUN_AS_NODE, NODE_OPTIONS, devtools, an attached debugger', () => {
  assert.deepEqual(S.debugChecks({ argv: ['launcher.exe'], execArgv: [], env: { NODE_OPTIONS: '--max-old-space-size=4096' }, strict: true }), []);
  const lv = (d) => S.debugChecks(d).map((h) => h.id + ':' + h.level).sort();
  assert.deepEqual(lv({ argv: ['x', '--remote-debugging-port=9222'], strict: true }), ['debug-remote:block']);
  assert.deepEqual(lv({ switches: ['remote-debugging-port'], strict: true }), ['debug-remote:block']);
  assert.deepEqual(lv({ execArgv: ['--inspect=9229'], strict: true }), ['debug-inspector:block']);
  assert.deepEqual(lv({ inspectorUrl: 'ws://127.0.0.1:9229/x', strict: true }), ['debug-inspector:block']);
  assert.deepEqual(lv({ env: { ELECTRON_RUN_AS_NODE: '1' }, strict: true }), ['debug-run-as-node:block']);
  assert.deepEqual(lv({ env: { NODE_OPTIONS: '--require ./hook.js' }, strict: true }), ['debug-node-options:block']);
  assert.deepEqual(lv({ devtools: true, attached: true, strict: true }), ['debug-attached:block', 'debug-devtools:block']);
  assert.deepEqual(lv({ env: { LD_PRELOAD: '/x/gameoverlayrenderer.so' }, strict: true }), ['debug-preload:warn'], 'an overlay can be legitimate: never blocking');
  assert.deepEqual(lv({ argv: ['x', '--remote-debugging-port=0'], strict: false }), ['debug-remote:warn'], 'a development run (and its e2e tests) only records it');
});

test('HerculesScan: one result from the snapshot and the debug state, one entry per signature, a collector failure is not a hit', async () => {
  let asked = null;
  const sc = new S.HerculesScan({ platform: 'win32', lists: L, collector: { async collect(pids) { asked = pids; return { ...plus({ procs: [p(3000, 'x64dbg.exe')], wins: [{ pid: 3000, cls: 'X', title: 'x64dbg' }] }), dbg: [9002] }; }, stop() {} } });
  const r = await sc.scan({ pids: OWN, debug: { argv: [], env: {}, strict: true } });
  assert.deepEqual(asked, OWN);
  assert.equal(r.ok, true);
  assert.deepEqual(ids(r.hits), ['debug-attached:block:debugger', 'x64dbg:block:process']);
  assert.equal(r.block.length, 2); assert.equal(r.warn.length, 0);
  const bad = new S.HerculesScan({ platform: 'win32', lists: L, collector: { async collect() { throw new S.ScanError('TIMEOUT'); }, stop() {} } });
  const r2 = await bad.scan({ pids: OWN, debug: { execArgv: ['--inspect'], strict: true } });
  assert.equal(r2.ok, false); assert.equal(r2.error, 'TIMEOUT');
  assert.deepEqual(ids(r2.hits), ['debug-inspector:block:switch'], 'the launcher\'s own checks still run');
  // one scan at a time: a second call while one runs gets the same answer
  let n = 0;
  const slow = new S.HerculesScan({ platform: 'win32', lists: L, collector: { async collect() { n++; await new Promise((ok) => setTimeout(ok, 30)); return NORMAL; }, stop() {} } });
  const [a, b] = await Promise.all([slow.scan({ pids: OWN }), slow.scan({ pids: OWN })]);
  assert.equal(n, 1); assert.equal(a, b);
});

test('program file hashes (only when the list has some; each file hashed once)', async () => {
  const dir = await tmpdir('so-scan');
  const exe = path.join(dir, 'totally-legit.exe');
  await fsp.writeFile(exe, 'MZ pretend cheat tool');
  const sha = crypto.createHash('sha256').update('MZ pretend cheat tool').digest('hex');
  const j = JSON.parse(SIG_BYTES); j.signatures.find((s) => s.id === 'cheat-engine').sha256 = [sha];
  const lists = S.parseSignatures(JSON.stringify(j));
  let hashed = 0;
  const sc = new S.HerculesScan({ platform: 'win32', lists, hashFile: async (f) => { hashed++; return crypto.createHash('sha256').update(await fsp.readFile(f)).digest('hex'); },
    collector: { async collect() { return { procs: [{ pid: 3000, name: 'totally-legit.exe', path: exe }], wins: [], mods: [], drv: [] }; }, stop() {} } });
  assert.deepEqual(ids((await sc.scan({ pids: OWN })).hits), ['cheat-engine:block:hash']);
  await sc.scan({ pids: OWN });
  assert.equal(hashed, 1, 'cached by path, size and time');
  const none = new S.HerculesScan({ platform: 'win32', lists: L, hashFile: async () => { throw new Error('must not hash'); }, collector: { async collect() { return { procs: [{ pid: 3000, name: 'a.exe', path: exe }] }; }, stop() {} } });
  assert.deepEqual((await none.scan({ pids: OWN })).hits, []);
  await fsp.rm(dir, { recursive: true, force: true });
});

test('parseSignatures refuses a broken list (bad pattern, duplicate id, unknown level, not the product)', () => {
  const j = () => JSON.parse(SIG_BYTES);
  const bad = (f) => { const x = j(); f(x); assert.throws(() => S.parseSignatures(JSON.stringify(x)), (e) => e.code === 'INVALID'); };
  bad((x) => { x.signatures[0].title = ['(']; });
  bad((x) => { x.signatures[1].id = x.signatures[0].id; });
  bad((x) => { x.signatures[0].level = 'ban'; });
  bad((x) => { x.product = 'other'; });
  bad((x) => { x.signatures[0].os = ['amiga']; });
  assert.throws(() => S.parseSignatures('nope'), (e) => e.code === 'INVALID');
  const x = j(); x.policy = { intervalS: 1, graceS: 9999 };
  assert.deepEqual(S.parseSignatures(JSON.stringify(x)).policy, { intervalS: 20, graceS: 600, closeOnline: true }, 'the policy is clamped');
});

test('Windows: the PowerShell answer (also its one-item lists, which PowerShell prints without brackets) and the helper process', async () => {
  const one = S.parseWinSnapshot(JSON.stringify({ procs: [[3000, 'a.exe', 'C:\\a.exe', null, 'Cheat Engine', null]], wins: '3000\tWindow\tCheat Engine 7.5', mods: 'speedhack-x86_64.dll', drv: [], dbg: 9002, soh: true }));
  assert.deepEqual(one.wins, [{ pid: 3000, cls: 'Window', title: 'Cheat Engine 7.5' }]);
  assert.deepEqual(one.mods, ['speedhack-x86_64.dll']); assert.deepEqual(one.dbg, [9002]);
  assert.equal(one.procs[0].product, 'Cheat Engine');
  assert.throws(() => S.parseWinSnapshot('{oops'), (e) => e.code === 'COLLECT');
  // the long-lived helper: one request line (the launcher's pids), the answer may arrive in pieces
  const spawned = [];
  const spawn = (exe, args, o) => {
    const c = new EventEmitter(); c.pid = 4242; c.stdin = new PassThrough(); c.stdout = new PassThrough(); c.kill = () => {};
    spawned.push({ exe, args, o, c });
    c.stdin.on('data', (d) => {
      const line = String(d);
      if (line.startsWith('quit')) return;
      const body = JSON.stringify({ procs: [[3000, 'x64dbg.exe', null, null, null, null]], wins: [], mods: [], drv: [], dbg: [] });
      c.stdout.write(body.slice(0, 10)); setTimeout(() => { c.stdout.write(body.slice(10) + '\r\n##SOH-END##\r\n'); }, 5);
      c.lastLine = line;
    });
    return c;
  };
  const col = S.winCollector({ spawn, setPriority: () => {} });
  const snap = await col.collect([9000, 9001]);
  assert.equal(snap.procs[0].name, 'x64dbg.exe');
  assert.equal(spawned[0].c.lastLine, '9000,9001\n');
  assert.ok(spawned[0].args.includes('-EncodedCommand') && spawned[0].o.windowsHide === true);
  await col.collect([9000]);
  assert.equal(spawned.length, 1, 'one helper for the session');
  col.stop();
  // a helper that never answers: TIMEOUT, and the next scan starts a new one
  const mute = S.winCollector({ spawn: () => { const c = new EventEmitter(); c.stdin = new PassThrough(); c.stdout = new PassThrough(); c.kill = () => {}; return c; }, setPriority: () => {}, firstTimeoutMs: 50 });
  await assert.rejects(mute.collect([1]), (e) => e.code === 'TIMEOUT');
  // the script itself: what it reads and that it never writes anything
  assert.match(S.PS_SCRIPT, /Win32_Process/); assert.match(S.PS_SCRIPT, /CheckRemoteDebuggerPresent/); assert.match(S.PS_SCRIPT, /GetDevices/);
  assert.doesNotMatch(S.PS_SCRIPT, /Set-|Remove-|New-Item|Invoke-WebRequest|Out-File/);
});

test('Linux: /proc (names, program paths, libraries mapped into our own processes, a tracer on them)', async () => {
  const root = await tmpdir('so-proc');
  const mk = async (pid, comm, extra = {}) => {
    await fsp.mkdir(path.join(root, String(pid)), { recursive: true });
    await fsp.writeFile(path.join(root, String(pid), 'comm'), comm + '\n');
    if (extra.status) await fsp.writeFile(path.join(root, String(pid), 'status'), extra.status);
    if (extra.maps) await fsp.writeFile(path.join(root, String(pid), 'maps'), extra.maps);
  };
  await mk(10, 'bash'); await mk(11, 'gameconqueror');
  await mk(20, 'serpents-oath', { status: 'Name:\tx\nTracerPid:\t77\n', maps: '7f00-7f01 r-xp 0 00:00 1  /usr/lib/libc.so.6\n7f02-7f03 r-xp 0 00:00 2  /tmp/inject.so\n' });
  await fsp.mkdir(path.join(root, 'self'));
  const snap = await S.linuxCollector({ proc: root }).collect([20]);
  assert.deepEqual(snap.procs.map((x) => x.name).sort(), ['bash', 'gameconqueror', 'serpents-oath']);
  assert.deepEqual(snap.dbg, [20]); assert.deepEqual(snap.mods.sort(), ['inject.so', 'libc.so.6']);
  const sc = new S.HerculesScan({ platform: 'linux', lists: L, collector: S.linuxCollector({ proc: root }) });
  assert.deepEqual(ids((await sc.scan({ pids: [20], debug: { strict: true } })).hits), ['debug-attached:block:debugger', 'scanmem:block:process']);
  await fsp.rm(root, { recursive: true, force: true });
});

test('the warning over the game names the program in he / en / es', () => {
  for (const l of ['he', 'en', 'es']) { const t = S.warnText(l, 'Cheat Engine', 60); assert.match(t.message, /Cheat Engine/); assert.match(t.detail, /60/); }
  assert.equal(S.warnText('xx', 'A', 1).ok, 'OK');
});

test('the coordinator: a game closed by HERCULES comes back with the reason and the programs', async () => {
  const c = new LaunchCoordinator({ steps: { signedIn: () => true, auth: async () => ({ ok: true }), check: async () => ({ ok: true, attestation: {} }), splash: async () => {}, open: async () => {} } });
  c.authenticated(true); await c.launch('online'); c.gameReady();
  c.gameClosed({ code: 'CHEAT_TOOL_RUN', details: [{ path: 'Cheat Engine', problem: 'running' }] });
  assert.equal(c.state, 'AUTHENTICATED');
  assert.deepEqual(c.error, { code: 'CHEAT_TOOL_RUN', mode: 'online', details: [{ path: 'Cheat Engine', problem: 'running' }], detail: null });
  c.gameClosed('CRASHED'); assert.deepEqual(c.error, { code: 'CRASHED' });
  c.gameClosed(null); assert.equal(c.error, null);
});

test('cost: matching a busy PC (400 processes, 150 windows, 300 DLLs, 250 drivers) takes well under 50 ms (it runs every 45 s)', () => {
  const big = { procs: [], wins: [], mods: [], drv: [] };
  for (let i = 0; i < 400; i++) big.procs.push(p(10000 + i, `app${i}.exe`, { company: `Vendor ${i}`, product: `Product ${i}` }));
  for (let i = 0; i < 150; i++) big.wins.push({ pid: 10000 + i, cls: 'Window', title: `Document ${i} - Editor` });
  for (let i = 0; i < 300; i++) big.mods.push(`lib${i}.dll`);
  for (let i = 0; i < 250; i++) big.drv.push(`drv${i}`);
  S.matchSnapshot(L, big, { platform: 'win32', selfPids: OWN });
  const t0 = process.hrtime.bigint();
  for (let k = 0; k < 20; k++) assert.deepEqual(S.matchSnapshot(L, big, { platform: 'win32', selfPids: OWN }), []);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 20;
  console.log(`# matchSnapshot: ${ms.toFixed(2)} ms per scan`);
  assert.ok(ms < 50, ms);
});
