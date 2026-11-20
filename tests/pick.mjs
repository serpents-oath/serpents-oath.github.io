// Roy 20.11 (faster tests): from a git range to the smallest set of tests worth running, and (--run) running them one after
// another, ONE browser at a time (the container ran out of memory twice with two).
//   node tests/pick.mjs                    what changed against master (committed and not), the tests for it: printed only
//   node tests/pick.mjs master..HEAD       any range `git diff --name-only` takes
//   node tests/pick.mjs --files js/ui.js,js/shops.js     these files instead of a range
//   node tests/pick.mjs ... --run          run them: a free port each, a static server for the tests that need one, pictures off,
//                                          and before every browser test a wait until no other Chromium runs in the container
//   --draw     run the draw-free tests (tests/testmap.mjs NODRAW_OK) with the 3D draw too, as written
//   --only a,b these tests only (with --run: a quick way to run named tests under the same rules)
// Where the set comes from: tests/testmap.mjs (rows by path) + a changed test itself + tests named after the changed file + for a
// migration the *_sql tests its file name names. Files that nothing maps are listed, so a gap is seen and not silently skipped.
// The output: one line per test (name, PASS / FAIL counts, seconds) and each failing test's first FAIL line; exit 1 on a failure.
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAP, NODRAW_OK } from './testmap.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..');
const argv = process.argv.slice(2), flag = (f) => argv.includes(f), val = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const RUN = flag('--run'), DRAW = flag('--draw'), only = (val('--only') || '').split(',').filter(Boolean), given = (val('--files') || '').split(',').filter(Boolean);
const range = argv.find((a, i) => !a.startsWith('--') && !['--only', '--files'].includes(argv[i - 1]));
const git = (...a) => execFileSync('git', ['-C', ROOT, ...a], { encoding: 'utf8' }).split('\n').filter(Boolean);

const ALL = readdirSync(HERE).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4));
const src = (t) => readFileSync(path.join(HERE, t + '.mjs'), 'utf8');
// a test is a script that reports; the kits and this file are not
const isTest = (t) => ALL.includes(t) && !/(_kit|testkit)$/.test(t) && !['pick', 'testmap'].includes(t) && (t.endsWith('.test') || /\bok\(|PASS|FAIL|assert/.test(src(t)));

function changed() {
  if (given.length) return given;
  if (range) return git('diff', '--name-only', range);
  return [...new Set([...git('diff', '--name-only', 'master...HEAD'), ...git('diff', '--name-only', 'HEAD'), ...git('ls-files', '--others', '--exclude-standard')])];
}
const GENERIC = ['server', 'data', 'index', 'rules', 'core', 'registry', 'strings', 'style', 'panel', 'play', 'flags', 'content', 'texts', 'main', 'online', 'boss']; // (file names many systems share: the map's rows decide)
function pick(files) {
  const why = new Map(), gaps = [], extra = new Set(), add = (t, f) => { if (!why.has(t)) why.set(t, new Set()); why.get(t).add(f); };
  for (const f of files) {
    let hit = false;
    for (const [re, tests] of MAP) if (re.test(f)) { hit = true; for (const t of tests) add(t, f); }
    const stem = path.basename(f).replace(/\.(m?js|css|sql)$/, '');
    if (/^tests\/(pick|testmap)\.mjs$/.test(f)) continue;
    if (/^tests\/[^/]+\.mjs$/.test(f)) { if (isTest(stem)) { add(stem, f); hit = true; } else if (ALL.includes(stem)) { const users = ALL.filter((t) => isTest(t) && src(t).includes(`./${stem}.mjs`)); gaps.push(`${f}: a shared kit, ${users.length} tests import it (not picked: run the ones your change is for)`); continue; } }
    else if (/^js\/.+\.js$/.test(f) && stem.length > 3 && !GENERIC.includes(stem)) for (const t of ALL) if (isTest(t) && (t === stem || t.startsWith(stem + '_') || new RegExp(`^${stem}\\d+(_|$)`).test(t))) { add(t, f); hit = true; }
    if (/^server\/supabase\/migrations\/.+\.sql$/.test(f)) { extra.add('make-setup --check'); for (const t of ALL) if (t.endsWith('_sql') && stem.includes(t.slice(0, -4).replace(/\d+$/, ''))) add(t, f); }
    if (/^(launcher|hercules)\//.test(f)) { extra.add('launcher unit tests'); hit = true; }
    if (!hit && /^(js|hercules|server)\/|^(index\.html|style\.css)$/.test(f)) gaps.push(`${f}: no row in tests/testmap.mjs and no test named after it`);
  }
  const unknown = [...why.keys()].filter((t) => !ALL.includes(t));
  for (const t of unknown) why.delete(t);
  return { why, gaps, extra, unknown };
}
const kind = (t) => { const s = src(t), browser = /browserUp\(|chromium/.test(s); return { browser, ownServer: /\bserve\(|createServer\(|http\.server/.test(s), sql: /sql\/pg\.mjs/.test(s), nodeTest: t.endsWith('.test') }; };

const files = only.length ? [] : changed(), { why, gaps, extra, unknown } = pick(files);
if (only.length) for (const t of only) why.set(t, new Set(['--only']));
const tests = [...why.keys()].sort((a, b) => kind(a).browser - kind(b).browser || a.localeCompare(b)); // (no browser first: the quick answers)
console.log(`${files.length} changed file(s) -> ${tests.length} test(s)${extra.size ? ' + ' + [...extra].join(' + ') : ''}`);
for (const t of tests) { const k = kind(t); console.log(`  ${t.padEnd(26)} ${k.browser ? (NODRAW_OK.includes(t) && !DRAW ? 'browser, no draw' : 'browser') : k.sql ? 'postgres' : 'node'}${k.browser && !k.ownServer ? ', static server' : ''}   <- ${[...why.get(t)].slice(0, 3).join(', ')}${why.get(t).size > 3 ? ', ...' : ''}`); }
for (const g of gaps) console.log('  (not covered) ' + g);
for (const u of unknown) console.log('  (testmap.mjs names a test that is not in tests/: ' + u + ')');
if (!RUN) { if (tests.length) console.log('run them: node tests/pick.mjs ' + argv.join(' ') + ' --run'); process.exit(0); }

// ---- run ----
const freePort = () => new Promise((r) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browsers = () => { try { return +execFileSync('pgrep', ['-c', '-f', 'chrome'], { encoding: 'utf8' }).trim(); } catch { return 0; } }; // (pgrep exits 1 on none)
// free = no browser for 3 s in a row: another agent's batch starts its next test within a second of the last, and two runners
// waiting on the same browser should not both jump at the first free moment
async function noBrowser() {
  let told = false, free = 0;
  for (let i = 0; free < 6; i++) {
    free = browsers() === 0 ? free + 1 : 0;
    if (!free && !told) { console.log('  (waiting: another browser is running)'); told = true; }
    if (i > 7200) throw new Error('another browser ran for an hour'); await sleep(500);
  }
}
const sandbox = { PW_CORE: '/opt/node-tools/node_modules/playwright-core/index.mjs', CHROMIUM: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' };
const shots = path.join(os.tmpdir(), 'so-test-shots');
function child(cmd, args, env) {
  return new Promise((res) => {
    const p = spawn(cmd, args, { cwd: ROOT, env }); let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    const kill = setTimeout(() => p.kill('SIGKILL'), +(process.env.PICK_TIMEOUT || 1800) * 1000);
    p.on('close', (code) => { clearTimeout(kill); res({ code, out }); });
  });
}
let bad = 0;
const line = (name, r, s) => { const pass = (r.out.match(/^PASS/gm) || []).length, fail = (r.out.match(/^FAIL/gm) || []).length, okk = r.code === 0 && !fail; if (!okk) bad++;
  console.log(`${okk ? 'ok  ' : 'FAIL'} ${name.padEnd(26)} ${String(pass).padStart(3)} pass ${String(fail).padStart(2)} fail ${s.toFixed(0).padStart(4)} s${r.code ? `  (exit ${r.code})` : ''}`);
  if (!okk) console.log('       ' + (r.out.split('\n').find((l) => l.startsWith('FAIL')) || r.out.trim().split('\n').slice(-3).join(' | ')).slice(0, 300)); };
for (const t of tests) {
  const k = kind(t), env = { ...process.env, HSHOTS: '0', QSHOTS: '0', MMSHOTS: '0', PSHOT: '0', SHOTS: process.env.SHOTS || shots, OUT: process.env.OUT || shots };
  for (const [key, v] of Object.entries(sandbox)) if (!env[key] && existsSync(v)) env[key] = v;
  if (!env.PW && env.PW_CORE) env.PW = env.PW_CORE;
  let srv = null;
  if (k.browser) {
    await noBrowser(); env.PORT = String(await freePort());
    if (NODRAW_OK.includes(t) && !DRAW) env.NODRAW = '1';
    if (!k.ownServer) srv = await (await import('./jobs_testkit.mjs')).serve(ROOT, +env.PORT);
  }
  const t0 = Date.now(), r = await child('node', k.nodeTest ? ['--test', `tests/${t}.mjs`] : [`tests/${t}.mjs`], env);
  srv?.close(); line(t, r, (Date.now() - t0) / 1000);
}
if (extra.has('make-setup --check')) { const t0 = Date.now(); line('make-setup --check', await child('node', ['server/supabase/make-setup.mjs', '--check'], process.env), (Date.now() - t0) / 1000); }
if (extra.has('launcher unit tests')) { const t0 = Date.now(), list = readdirSync(path.join(ROOT, 'launcher/test')).filter((f) => f.endsWith('.test.mjs')).map((f) => 'launcher/test/' + f); line('launcher unit tests', await child('node', ['--test', ...list], process.env), (Date.now() - t0) / 1000); }
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);
