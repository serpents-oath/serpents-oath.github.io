// The launcher packed as app.asar, exactly as build-launcher-win.sh / build-launcher-mac.sh pack it (build/harden.mjs),
// run from the archive: the account page's videos (ui/assets/city-loop.*, val-cinematic.*) and their posters load and
// play from inside app.asar, with no Content-Security-Policy refusal or media error.
//   ELECTRON=... PLAYWRIGHT=... xvfb-run -a -s "-screen 0 1920x1080x24" node e2e-asar.mjs
// (an unfused Electron: Playwright needs --inspect, which the shipped exe's fuses turn off; the archive is the same)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { tmpdir } from './helpers.mjs';
import { APP, ELECTRON } from './e2e-harness.mjs';
import { packAsar, checkAsar, readAsar, asarFiles } from '../build/harden.mjs';

const { _electron } = await import(process.env.PLAYWRIGHT);
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. stage the app as the builds do (main, preloads, package.json, icon, lib/, ui/, a trust.json) and pack it
const work = await tmpdir('so-asar'), stage = path.join(work, 'app'), asar = path.join(work, 'app.asar'), ud = path.join(work, 'ud');
fs.mkdirSync(stage); fs.mkdirSync(ud);
for (const f of ['main.js', 'preload.js', 'game-preload.js', 'package.json', 'icon.png']) fs.copyFileSync(path.join(APP, f), path.join(stage, f));
for (const d of ['lib', 'ui']) fs.cpSync(path.join(APP, d), path.join(stage, d), { recursive: true });
const { publicKey } = crypto.generateKeyPairSync('ed25519');
fs.writeFileSync(path.join(stage, 'trust.json'), JSON.stringify({ manifestPublicKey: publicKey.export({ type: 'spki', format: 'pem' }), keySource: 'TEST' }));
packAsar(stage, asar);
const ca = checkAsar(asar);
check('app.asar reads back whole (every file\'s size and SHA-256)', ca.problems.length === 0, `${ca.files} files`);
const inside = asarFiles(readAsar(asar)).map((f) => f.path);
const videos = fs.readdirSync(path.join(APP, 'ui', 'assets')).filter((f) => /^(city-loop|val-cinematic)\.(jpg|webm|mp4)$/.test(f));
check('the account page\'s posters and clips are inside app.asar', videos.length >= 2 && videos.every((f) => inside.includes('ui/assets/' + f)), videos.join(', '));

// 2. run it from the archive (offline: no release server, no auth server), English
const app = await _electron.launch({ executablePath: ELECTRON, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', asar],
  env: { ...process.env, SO_LAUNCHER_USERDATA: ud, SO_LAUNCHER_TEST_BASE: 'http://127.0.0.1:9/', SO_LAUNCHER_TEST_AUTH: 'http://127.0.0.1:9/' }, timeout: 60000 });
try {
  const page = await app.firstWindow({ timeout: 60000 });
  const msgs = []; page.on('console', (m) => msgs.push(m.text())); page.on('pageerror', (e) => msgs.push('pageerror: ' + e.message));
  await page.waitForSelector('#gate', { state: 'attached', timeout: 30000 });
  if (await page.isVisible('#lmodal').catch(() => false)) await page.click('#lmodal [data-l=en]');
  check('the launcher runs from app.asar', (await app.evaluate(({ app }) => app.getAppPath())) === asar);
  let r;
  for (let i = 0; i < 60; i++) {
    r = await page.evaluate(() => ({ gate: !document.querySelector('#gate').hidden, v: ['#g-bg-v', '#g-cine-v'].map((q) => { const v = document.querySelector(q); return v && { q, src: v.currentSrc.replace(/^.*\/app\.asar\//, ''), ready: v.readyState, err: v.error && v.error.code, t: +v.currentTime.toFixed(2), w: v.videoWidth }; }) }));
    if (r.v.every((x) => x && x.ready >= 3 && x.t > 0.3)) break;
    await sleep(1000);
  }
  for (const x of r.v) check(`${x.q}: plays from app.asar (${x.src})`, r.gate && x.ready >= 3 && x.t > 0.3 && !x.err && x.w > 0 && /^ui\/assets\/(city-loop|val-cinematic)\.(webm|mp4)$/.test(x.src), JSON.stringify(x));
  const posters = await page.evaluate(async () => { const out = {}; for (const f of ['assets/city-loop.jpg', 'assets/val-cinematic.jpg']) out[f] = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth); i.onerror = () => ok(0); i.src = f; }); return out; });
  check('the posters load from app.asar', Object.values(posters).every((w) => w > 0), JSON.stringify(posters));
  const csp = msgs.filter((m) => /Content Security Policy|Refused to load|MEDIA_ERR|pageerror/i.test(m));
  check('no Content-Security-Policy refusal, media error or page error', csp.length === 0, csp.slice(0, 3).join(' | '));
} finally { await app.close().catch(() => {}); fs.rmSync(work, { recursive: true, force: true }); }
const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed);
