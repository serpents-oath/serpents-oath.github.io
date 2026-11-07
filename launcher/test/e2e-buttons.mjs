// The main button's three states, against the local mock GitHub/site (Roy 28.10: "Only the launcher installs, and then
// instead of CAMPAIGN, if the game isn't there, there's DOWNLOAD, and if there's an update, there's UPDATE").
//   ELECTRON=... PLAYWRIGHT=... [SHOTS=<dir>] xvfb-run -a -s "-screen 0 1920x1080x24" node e2e-buttons.mjs
// A small fake game (the button states do not need the real one). Each check prints PASS/FAIL; exit code = failures.
import fs from 'node:fs';
import path from 'node:path';
import { startWorld, publish, launch as launch0, waitFor as waitFor0, ui, APP, addHercules, passHerculesNotice } from './e2e-harness.mjs';
// generous timeouts: the shared test box can be very busy
const launch = async (o) => { const r = await launch0(o); r.page.setDefaultTimeout(120000); return r; };
const waitFor = (fn, o = {}) => waitFor0(fn, { ...o, timeout: Math.max(o.timeout || 0, 180000) });
import { tmpdir, testKeys } from './helpers.mjs';

const SHOTS = process.env.SHOTS || null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lang = async (page, l) => { await page.click('#lang'); await page.click(`#lang-menu [data-l=${l}]`); await sleep(250); };

const keys = await testKeys();
// the development launcher trusts app/trust.json (gitignored; the release build writes the real one): this run's test key
const TRUST = path.join(APP, 'trust.json'), trustBefore = fs.existsSync(TRUST) ? fs.readFileSync(TRUST) : null;
fs.writeFileSync(TRUST, JSON.stringify({ manifestPublicKey: keys.pubPem, note: 'TEST KEY - development only' }, null, 1) + '\n');
process.on('exit', () => { if (trustBefore) fs.writeFileSync(TRUST, trustBefore); else fs.rmSync(TRUST, { force: true }); });
const content = await tmpdir('so-btn-content');
const mk = (round) => {
  const d = path.join(content, 'r' + round); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'index.html'), `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="style.css"><script src="game.js"></script><p>round ${round}</p>`);
  fs.writeFileSync(path.join(d, 'game.js'), `window.ROUND=${round};` + 'x'.repeat(400000));
  fs.writeFileSync(path.join(d, 'style.css'), `/* round ${round} */ body{background:#000}`);
  fs.writeFileSync(path.join(d, 'fonts.css'), '/* fonts */');
  addHercules(d, { edit: (p) => { p.requires.gameRound = 30; } }); // every release carries HERCULES Anti-Cheat (these rounds are older than 33)
  return d;
};
const server = await startWorld();
let serial = 2000;
await publish(server, { content: mk(30), tag: 'v30', round: 30, key: keys.priv, serial: serial++, launcherLatest: '1.2.0' });
const games = await tmpdir('so-btn-games');
const ud = await tmpdir('so-btn-ud');
const defaultDir = path.join(games, 'AppData', 'Local', 'Programs', "The Serpent's Oath");
const marker = () => { try { return JSON.parse(fs.readFileSync(path.join(defaultDir, '.serpents-oath-install.json'), 'utf8')); } catch { return null; } };
const contentHits = () => server.hits(/content-/).length;
const settled = (page) => waitFor(async () => { const s = await ui(page); return s.kind !== 'busy' && !/Checking|Verifying|Starting/.test(s.status) ? s : null; }, { what: 'settled' });

// ---------- 1. fresh: only the launcher is there; DOWNLOAD, and nothing downloads before it is pressed ----------
server.log.length = 0;
let { app, page } = await launch({ server, userData: ud, defaultDir });
let u = await settled(page);
check('fresh launcher, no game: the main button reads DOWNLOAD (not CAMPAIGN / INSTALL)', u.kind === 'install' && u.primary === 'DOWNLOAD' && !u.disabled && /30/.test(u.sub), `${u.primary} / ${u.sub} / ${u.status}`);
await sleep(4000); // the manifest check is done; give any wrongly automatic download time to start
check('no download happens before DOWNLOAD is pressed (no game file requested, no game folder made)', contentHits() === 0 && !fs.existsSync(defaultDir), `${contentHits()} content requests; folder ${fs.existsSync(defaultDir) ? 'exists' : 'absent'}`);
check('the manifest was checked (so the version and size can be shown)', server.hits(/game-manifest\.json$/).length >= 1);
const auto0 = await page.evaluate(() => document.querySelector('#auto-upd').checked);
check('"Update automatically" is off by default', auto0 === false);
check('BETA ONLINE by default, with its arrow menu (ONLINE / BETA ONLINE)', (await page.textContent('#online-t')) === 'BETA ONLINE' && !!(await page.$('#online-more')) && (await page.$$('#online-menu .lopt')).length === 2);
await shot(page, 'launcher-1-download-en');
await lang(page, 'he');
u = await ui(page);
check('Hebrew: the button reads הורדה', u.primary === 'הורדה', u.primary);
await shot(page, 'launcher-1-download-he');
await lang(page, 'en');
await page.click('#primary');
await waitFor(async () => (await ui(page)).panel, { what: 'location panel' });
check('DOWNLOAD asks for the location as before (panel, default folder), still nothing downloaded', (await page.textContent('#ip-path')) === defaultDir && contentHits() === 0 && (await page.textContent('#ip-go')) === 'DOWNLOAD');
await page.click('#ip-go');
await waitFor(async () => (await ui(page)).kind === 'campaign', { timeout: 90000, what: 'downloaded' });
u = await ui(page);
check('after the download: CAMPAIGN, progress was inside the launcher, the game folder holds round 30 (4 game files + the 4 HERCULES files)', u.primary === 'CAMPAIGN' && marker()?.round === 30 && contentHits() === 8, `${u.primary} / ${u.status} / ${contentHits()}`);
check('after the download: no HERCULES completion notice (Roy 07.11: verified inside the job), status says verified', !(await page.isVisible('#hnotice')) && /verified/i.test(u.status), u.status);
await app.close();

// ---------- 2. up to date: CAMPAIGN (and ONLINE) ----------
({ app, page } = await launch({ server, userData: ud, defaultDir }));
await waitFor(async () => /Up to date/.test((await ui(page)).status), { what: 'up to date' });
check('no HERCULES notice at the next start either (nothing left to verify by hand)', !(await passHerculesNotice(page)) && !(await page.isVisible('#hnotice')));
u = await ui(page);
check('up to date: CAMPAIGN, enabled, ready', u.primary === 'CAMPAIGN' && !u.disabled && u.kind === 'campaign', u.status);
check('up to date: BETA ONLINE is enabled', (await page.textContent('#online-t')) === 'BETA ONLINE' && !(await page.evaluate(() => document.querySelector('#online').disabled)));
await shot(page, 'launcher-3-campaign-en');
await app.close();

// ---------- 3. a newer release: UPDATE, and nothing downloads until it is pressed ----------
await publish(server, { content: mk(31), tag: 'v31', round: 31, key: keys.priv, serial: serial++, launcherLatest: '1.2.0' });
server.log.length = 0;
({ app, page } = await launch({ server, userData: ud, defaultDir }));
u = await settled(page);
check('newer release: the main button reads UPDATE with the new version', u.kind === 'update' && u.primary === 'UPDATE' && !u.disabled && /31/.test(u.sub), `${u.primary} / ${u.sub} / ${u.status}`);
await sleep(4000);
check('no silent update: nothing downloaded and the installed game is still round 30', contentHits() === 0 && marker()?.round === 30, `${contentHits()} content requests, round ${marker()?.round}`);
const play = await page.evaluate(() => [...document.querySelectorAll('#st-acts button')].map((b) => b.textContent));
check('the installed version stays playable from the status line ("Play version 30")', play.includes('Play version 30'), play.join(','));
await shot(page, 'launcher-2-update-en');
await lang(page, 'he');
check('Hebrew: the button reads עדכון', (await ui(page)).primary === 'עדכון');
await shot(page, 'launcher-2-update-he');
await lang(page, 'en');
await page.click('#primary');
await waitFor(async () => /Updated/.test((await ui(page)).status), { timeout: 90000, what: 'updated' });
u = await ui(page);
check('UPDATE downloads only what changed, then CAMPAIGN', u.primary === 'CAMPAIGN' && marker()?.round === 31 && server.hits(/content-/).every((h) => /style|game\.js|index/.test(h.path)) && !server.hits(/content-fonts/).length, server.hits(/content-/).map((h) => path.basename(h.path)).join(','));
// ---------- 4. the opt-in: "Update automatically" ----------
await page.click('#auto-upd'); await sleep(500);
const st = JSON.parse(fs.readFileSync(path.join(ud, 'launcher', 'state.json'), 'utf8'));
check('ticking "Update automatically" is remembered (launcher state)', st.autoUpdate === true && st.installDir === defaultDir, JSON.stringify(st));
await app.close();
await publish(server, { content: mk(32), tag: 'v32', round: 32, key: keys.priv, serial: serial++, launcherLatest: '1.2.0' });
({ app, page } = await launch({ server, userData: ud, defaultDir }));
await waitFor(async () => /Updated/.test((await ui(page)).status), { timeout: 90000, what: 'auto update' });
check('with "Update automatically" on, a newer release installs by itself', marker()?.round === 32 && (await page.evaluate(() => document.querySelector('#auto-upd').checked)));
await page.click('#auto-upd'); await sleep(400);
check('unticking it turns it off again', JSON.parse(fs.readFileSync(path.join(ud, 'launcher', 'state.json'), 'utf8')).autoUpdate === false);
await app.close();

// ---------- 5. a launcher set up again over an older game (Roy's case): it finds the game and offers UPDATE, no download ----------
await publish(server, { content: mk(33), tag: 'v33', round: 33, key: keys.priv, serial: serial++, launcherLatest: '1.2.0' });
const ud2 = await tmpdir('so-btn-ud2'); // a new launcher user-data: only the game folder (with its marker) is there
server.log.length = 0;
({ app, page } = await launch({ server, userData: ud2, defaultDir }));
u = await settled(page);
await sleep(3000);
check('a reinstalled launcher with an older game in the default folder: UPDATE, nothing downloaded on its own', u.primary === 'UPDATE' && contentHits() === 0 && marker()?.round === 32, `${u.primary} / ${contentHits()}`);
await app.close();

await server.stop();
const fails = results.filter((r) => !r.ok);
console.log(`\n${results.length - fails.length}/${results.length} checks passed`);
process.exit(fails.length);
