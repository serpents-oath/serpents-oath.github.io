// HERCULES Anti-Cheat in the real launcher (Electron) against the local mock GitHub/site and a fake Supabase (fake-auth.mjs):
// the install's second phase (real progress), the mandatory completion notice and its verification, the launch gate for
// CAMPAIGN and ONLINE (IDLE -> ... -> GAME_READY, the mode handed to the game, the one-time token), the 5 s logo-only
// splash, the in-game badge (10 s, once, never in the way of input), a missing, a damaged and a version-mismatched
// package each blocking the launch with a working repair, the server told (hercules_attest, ac_client_report), and no
// duplicate launch. A small fake game that loads the real HERCULES runtime (hercules/hercules-runtime.js).
//   ELECTRON=... PLAYWRIGHT=... [SHOTS=<dir>] [SO_TEST_PORT=<p>] xvfb-run -a -s "-screen 0 1920x1080x24" node e2e-hercules.mjs
// SO_TEST_PORT: the mock release server on p, the fake Supabase on p+1, the sign-in return path on p+2..p+4.
// Each check prints PASS/FAIL; exit code = failures.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startWorld, publish, launch as launch0, waitFor as waitFor0, APP, addHercules, passHerculesNotice } from './e2e-harness.mjs';
import { tmpdir, testKeys } from './helpers.mjs';
import { FakeAuth } from './fake-auth.mjs';

const SHOTS = process.env.SHOTS || null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = (fn, o = {}) => waitFor0(fn, { ...o, timeout: Math.max(o.timeout || 0, 120000) });
const step = (s) => console.log(`---- ${new Date().toISOString().slice(11, 19)} ${s}`);
const shot = async (pg, name, o = {}) => { if (!SHOTS) return; try { await pg.screenshot({ path: path.join(SHOTS, name + '.png'), timeout: 60000, ...o }); } catch (e) { console.log('(shot ' + name + ' failed: ' + e.message.split('\n')[0] + ')'); } };
const setLang = async (page, l) => { await page.click('#lang'); await page.click(`#lang-menu [data-l=${l}]`); await sleep(350); };

// ---------- the world: a fake Supabase with one account, a release v40 with a small game and the HERCULES package ----------
const P0 = +(process.env.SO_TEST_PORT || 0);
const fa = await new FakeAuth().start(P0 ? P0 + 1 : 0);
fa.addUser({ username: 'Selene', email: 'selene@example.com', password: 'selene-pass-7', birth_date: '1994-03-02', gender: 'female', terms_version: fa.termsVersion });
const keys = await testKeys();
const TRUST = path.join(APP, 'trust.json'), trustBefore = fs.existsSync(TRUST) ? fs.readFileSync(TRUST) : null;
fs.writeFileSync(TRUST, JSON.stringify({ manifestPublicKey: keys.pubPem, note: 'TEST KEY - development only' }, null, 1) + '\n');
process.on('exit', () => { if (trustBefore) fs.writeFileSync(TRUST, trustBefore); else fs.rmSync(TRUST, { force: true }); });

// the fake game: a full-window "play area" button (counts clicks), a HUD-like dock, and the game's side of HERCULES: it
// says its UI is ready a moment after load (twice: the second call must be ignored) and logs the badge coming and going
const mkContent = (round) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'so-herc-content-'));
  fs.writeFileSync(path.join(d, 'index.html'), `<!doctype html><meta charset="utf-8"><title>game</title>
<style>html,body{margin:0;height:100%;background:#1d2a3c;font:16px system-ui;color:#cfe}#hit{position:fixed;inset:0;width:100%;height:100%;border:0;background:radial-gradient(circle at 40% 40%,#35506e,#152033);color:#9bd;font-size:22px}
#hud .hud-bottom{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);width:520px;height:64px;border-radius:12px;background:rgba(0,0,0,.45);pointer-events:none}</style>
<button id="hit">round ${round}</button><div id="hud"><div class="hud-bottom"></div></div>
<script src="game.js"></script>`);
  fs.writeFileSync(path.join(d, 'game.js'), `window.ROUND=${round}; window.__clicks = 0; window.__badgeLog = [];
document.getElementById('hit').addEventListener('click', () => { window.__clicks++; });
new MutationObserver(() => { const b = !!document.getElementById('hercules-badge'); const l = window.__badgeLog; if (!l.length || l[l.length - 1].on !== b) l.push({ on: b, t: Date.now() }); }).observe(document.body, { childList: true });
setTimeout(() => {
  window.__uiReadyAt = Date.now();
  const place = (s) => { const r = document.querySelector('#hud .hud-bottom').getBoundingClientRect(); const free = innerWidth - r.right - 26; return { right: 14, bottom: 14, layout: s.row.w > free ? 'stack' : 'row', scale: 1 }; };
  window.__first = HERCULES.gameUiReady({ round: ${round}, mode: window.soShell && soShell.mode, place });
  window.__second = HERCULES.gameUiReady({ round: ${round}, mode: window.soShell && soShell.mode });
}, 1500);`);
  fs.writeFileSync(path.join(d, 'style.css'), `/* round ${round} */`);
  addHercules(d, { tag: true });
  return d;
};
const server = await startWorld({ withClips: false, port: P0 });
let serial = 7000;
const rel40 = await publish(server, { content: mkContent(40), tag: 'v40', round: 40, key: keys.priv, serial: serial++, launcherLatest: '1.3.0' });
const hercFiles = (rel) => JSON.parse(fs.readFileSync(path.join(rel, 'game-manifest.json'), 'utf8')).files.filter((f) => f.path.startsWith('hercules/'));
const slowHercules = (tag, on, slowMs = 200) => { for (const f of hercFiles(path.join(server.root, 'releases', 'download', tag))) { const p = `/releases/download/${tag}/content-${f.path.replace(/\//g, '__')}.gz`; if (on) server.faults.set(p, { slowChunk: 1024, slowMs }); else server.faults.delete(p); } };

const ud = await tmpdir('so-herc-ud');
const games = await tmpdir('so-herc-games');
const root = path.join(games, "The Serpent's Oath");
const HDIR = path.join(root, 'game', 'hercules');
const ENV = { SO_LAUNCHER_TEST_AUTH: fa.url, SO_LAUNCHER_FAKE_BROWSER: '1', SO_LAUNCHER_GAME_NOMAX: '1', SO_LAUNCHER_KEEP_LAUNCHER: '1', SO_LAUNCHER_TEST_WATCH_MS: '3000', ...(P0 ? { SO_LAUNCHER_TEST_LOOPBACK_PORTS: [P0 + 2, P0 + 3, P0 + 4].join() } : {}) };
async function launch(env = {}) {
  const r = await launch0({ server, userData: ud, defaultDir: root, env: { ...ENV, ...env }, account: true });
  r.page.setDefaultTimeout(120000);
  if (process.env.LAUNCHER_LOG) { const f = (d) => fs.appendFileSync(process.env.LAUNCHER_LOG, d); r.app.process().stdout.on('data', f); r.app.process().stderr.on('data', f); }
  await r.app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setBounds({ x: 40, y: 40, width: 1180, height: 760 }); });
  await r.page.evaluate(() => { window.__rec = []; window.soLauncher.onModel((m) => { window.__m = m; if (m.job && m.job.kind !== 'verify') window.__rec.push({ t: Date.now(), kind: m.job.kind, step: m.job.step, phase: m.job.phase, done: m.job.done, total: m.job.total }); }); });
  return r;
}
// the main process' view (launcher/app/main.js __soTest, a development run against the mock server only)
const M = (app) => Promise.race([new Promise((_, j) => setTimeout(() => j(new Error('the main process did not answer in 60 s')), 60000)), M0(app)]);
const M0 = (app) => app.evaluate(() => {
  const T = globalThis.__soTest, m = T.model(), r = T.launchRec();
  return JSON.parse(JSON.stringify({ launch: m.launch, hercules: m.hercules, install: m.install, job: m.job, notice: m.notice, hn: m.herculesNotice, history: T.coordinator.history, state: T.coordinator.state, splash: T.splash.info, rec: r && { confirmed: r.confirmed, badge: r.badge, mode: r.att && r.att.mode } }));
});
const gameWin = (app) => app.windows().find((w) => w.url().includes('/game/index.html'));
const splashWin = (app) => app.windows().find((w) => w.url().includes('/splash.html'));
const buttons = (page) => page.evaluate(() => ({ campaign: document.querySelector('#primary').disabled, online: document.querySelector('#online').disabled, kind: document.querySelector('#primary').dataset.kind }));
const herr = (page) => page.evaluate(() => { const b = document.querySelector('#hmodal'); return { open: !b.hidden, code: b.dataset.code || '', h: document.querySelector('#hm-h').textContent, p: document.querySelector('#hm-p').textContent, acts: [...document.querySelectorAll('#hm-acts button')].map((x) => x.dataset.a || 'details'), list: [...document.querySelectorAll('#hm-list li')].map((li) => li.textContent) }; });
// the status line's figures while HERCULES downloads, as the player reads them: the percentage, "done / total" (parsed back
// to bytes), and where each figure sits on screen (done must be left of total, in Hebrew too: a ratio reads left to right)
const metaNums = (page) => page.evaluate(() => {
  const spans = [...document.querySelectorAll('#st-meta span')];
  const pctS = spans.find((x) => /^\d+%$/.test(x.textContent.trim())), bS = spans.find((x) => /B \/ [\d.]/.test(x.textContent.replace(/[\u2066-\u2069]/g, '')));
  if (!pctS || !bS) return null;
  const U = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 }, tn = bS.firstChild, txt = tn.textContent;
  const m = /([\d.]+) (B|KB|MB|GB) \/ ([\d.]+) (B|KB|MB|GB)/.exec(txt.replace(/[\u2066-\u2069]/g, ''));
  if (!m) return { text: txt };
  const at = (needle, from) => { const i = from ? txt.lastIndexOf(needle) : txt.indexOf(needle); const g = document.createRange(); g.setStart(tn, i); g.setEnd(tn, i + needle.length); return g.getBoundingClientRect().left; };
  return { text: txt.replace(/[\u2066-\u2069]/g, ''), pct: parseInt(pctS.textContent, 10), done: +m[1] * U[m[2]], total: +m[3] * U[m[4]], doneX: at(m[1] + ' ' + m[2], false), totalX: at(m[3] + ' ' + m[4], true), dir: document.documentElement.dir };
});
// done never above total; the percentage agrees with the figures (they are rounded to 3 digits); done left of total
const metaOk = (n) => !!n && n.done <= n.total && Math.abs(n.pct - (n.done / n.total) * 100) <= 2 && n.doneX < n.totalX;
const closeGame = async (app, page) => {
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('/game/index.html')); if (w) w.destroy(); });
  let last = null;
  await waitFor(async () => { last = { win: !!gameWin(app), wins: app.windows().map((w) => w.url().split('/').pop()), state: (await M(app)).state }; return !last.win && last.state === 'AUTHENTICATED'; }, { what: 'game closed' }).catch((e) => { throw new Error(e.message + ' ' + JSON.stringify(last)); });
  await sleep(300);
};
const LAUNCH_ORDER = ['MODE_SELECTED', 'HERCULES_CHECKING', 'HERCULES_READY', 'SPLASH_VISIBLE', 'GAME_STARTING', 'GAME_READY'];
const flip = (file) => { const b = fs.readFileSync(file); b[b.length >> 1] ^= 0x5a; fs.writeFileSync(file, b); };

let app, page;
try {
  // ======================================================== 1. install: the game, then HERCULES (its own phase, real progress)
  step('1. install');
  ({ app, page } = await launch());
  await page.waitForSelector('#g-form input[name=identifier]', { state: 'visible' });
  await page.fill('#g-form input[name=identifier]', 'Selene'); await page.fill('#g-form input[name=password]', 'selene-pass-7');
  await page.click('#g-form .g-go');
  await waitFor(async () => (await page.evaluate(() => document.querySelector('#gate').hidden && document.querySelector('#primary').dataset.kind)) === 'install', { what: 'signed in, DOWNLOAD' });
  let m = await M(app);
  check('signed in: the launch coordinator is AUTHENTICATED (not before)', m.state === 'AUTHENTICATED' && m.history[0] === 'AUTHENTICATED' && !m.history.includes('MODE_SELECTED'), m.history.join('>'));
  slowHercules('v40', true);
  await page.click('#primary'); await page.waitForSelector('#ip-go', { state: 'visible' }); await page.click('#ip-go');
  await waitFor(async () => { const r = await page.evaluate(() => window.__rec.filter((x) => x.phase === 'hercules-download' && x.done > 0).length); return r >= 3; }, { what: 'HERCULES downloading' });
  const ph = await page.evaluate(() => ({ game: document.querySelector('#ph-game').dataset.st, herc: document.querySelector('#ph-herc').dataset.st, status: document.querySelector('#status-text').textContent, meta: document.querySelector('#st-meta').textContent, bar: document.querySelector('#pbar-fill').style.width }));
  check('install, phase 2: "Game installation" done, "HERCULES Anti-Cheat" active, its own status line', ph.game === 'done' && ph.herc === 'active' && /HERCULES/.test(ph.status), JSON.stringify(ph));
  const mn = await metaNums(page);
  check('the download figures (en): done ≤ total, the percentage matches them, done reads first', metaOk(mn), JSON.stringify(mn));
  await shot(page, 'h1-installer-hercules-phase-en');
  await waitFor(async () => page.isVisible('#hnotice'), { what: 'completion notice' });
  slowHercules('v40', false);
  const rec = await page.evaluate(() => window.__rec);
  const hrec = rec.filter((x) => x.step === 'hercules');
  const phases = [...new Set(hrec.map((x) => x.phase))];
  const dl = hrec.filter((x) => x.phase === 'hercules-download');
  const dlTotal = hercFiles(rel40).reduce((s, f) => s + f.dlSize, 0);
  const mono = dl.every((x, i) => i === 0 || x.done >= dl[i - 1].done);
  check('install: the game files first, then HERCULES (never interleaved)', rec.findIndex((x) => x.step === 'hercules') > rec.findIndex((x) => x.step === 'game') && !rec.slice(rec.findIndex((x) => x.step === 'hercules')).some((x) => x.step === 'game'));
  check('HERCULES phase: verify, download, install, check, in that order', JSON.stringify(phases) === JSON.stringify(['hercules-verify', 'hercules-download', 'hercules-install', 'hercules-check', 'hercules-done']) || JSON.stringify(phases.filter((p) => p !== 'hercules-done')) === JSON.stringify(['hercules-verify', 'hercules-download', 'hercules-install', 'hercules-check']), phases.join(','));
  check('HERCULES download progress is real: bytes of the package, rising, to the exact total', mono && dl.length >= 3 && dl.every((x) => x.total === dlTotal) && Math.max(...dl.map((x) => x.done)) === dlTotal, `${dl.length} updates, total ${dl[0] && dl[0].total} (package ${dlTotal} bytes gz)`);
  const listing = fs.readdirSync(HDIR).sort();
  check('HERCULES is installed in the game folder: hercules.json, the runtime, the badge', JSON.stringify(listing) === JSON.stringify(['hercules-badge-2x.png', 'hercules-badge.png', 'hercules-runtime.js', 'hercules.json']), listing.join(','));
  // ---- the completion notice
  const nt = await page.evaluate(() => ({ h: document.querySelector('#hn-h').textContent, p: document.querySelector('#hn-p').textContent, acts: [...document.querySelectorAll('#hn-acts button')].map((b) => b.dataset.a), focus: document.activeElement && document.activeElement.dataset.a, role: document.querySelector('#hnotice').getAttribute('role') }));
  check('completion notice: says HERCULES is required before play, offers "Continue to HERCULES verification", has the focus', /HERCULES/.test(nt.h + nt.p) && /must be installed and verified/.test(nt.p) && nt.acts.join() === 'hercules-verify' && nt.focus === 'hercules-verify', JSON.stringify(nt));
  await page.keyboard.press('Escape'); await sleep(300);
  check('completion notice: Esc does not dismiss it (mandatory until verified)', await page.isVisible('#hnotice'));
  await shot(page, 'h2-completion-notice-en');
  await setLang(page, 'he');
  const nthe = await page.evaluate(() => document.querySelector('#hn-h').textContent + ' | ' + document.querySelector('#hn-p').textContent);
  check('completion notice in Hebrew (the brief\'s copy)', /ההתקנה הושלמה/.test(nthe) && /הרקולס|HERCULES/.test(nthe), nthe);
  await shot(page, 'h2-completion-notice-he');
  await page.click('#hn-acts [data-a=hercules-verify]');
  await page.waitForSelector('#hnotice[data-stage=verified]');
  await shot(page, 'h2b-hercules-verified-he');
  await page.click('#hn-acts [data-a=hercules-notice-close]');
  await page.waitForSelector('#hnotice', { state: 'hidden' });
  await setLang(page, 'en');
  check('after verification: CAMPAIGN and ONLINE are ready; the footer shows HERCULES and its version', await page.evaluate(() => document.querySelector('#primary').dataset.kind === 'campaign' && !document.querySelector('#online').disabled && /HERCULES/.test(document.querySelector('#b-herc-t').textContent) && /1\.0\.0/.test(document.querySelector('#b-herc-t').textContent)));
  const marker0 = JSON.parse(fs.readFileSync(path.join(root, '.hercules-install.json'), 'utf8'));
  check('HERCULES state kept beside the game (version, release serial)', marker0.version === '1.0.0' && marker0.serial === 7000, JSON.stringify(marker0).slice(0, 160));

  // ======================================================== 2. CAMPAIGN through the gate: splash 5 s, then the game, badge 10 s once
  step('2. campaign');
  const shownBefore = (await M(app)).splash.shown;
  const hist0 = (await M(app)).history.length;
  await page.dblclick('#primary'); // a double click
  await page.evaluate(() => { window.soLauncher.action('campaign'); window.soLauncher.action('online'); window.soLauncher.action('primary'); }); // and more, while it is going
  const busy = await buttons(page);
  check('during the launch both CAMPAIGN and ONLINE are disabled', busy.campaign && busy.online, JSON.stringify(busy));
  const sp = await waitFor(() => splashWin(app), { what: 'splash window' });
  await waitFor(async () => (await M(app)).splash.current?.visibleAt, { what: 'splash visible' });
  const spPage = await sp.evaluate(() => { const img = document.querySelector('img'); return { imgs: document.images.length, text: document.body.innerText.trim(), tags: [...document.body.querySelectorAll('*')].map((e) => e.tagName.toLowerCase()).filter((t) => t !== 'script'), complete: img && img.complete && img.naturalWidth, src: img && img.currentSrc.split('/').pop(), alt: img && img.alt, ratio: img && img.getBoundingClientRect().width / img.getBoundingClientRect().height, w: img && img.getBoundingClientRect().width, h: img && img.getBoundingClientRect().height }; });
  const spWin = await app.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('/splash.html')); return w && { wa: screen.getDisplayMatching(w.getBounds()).workArea, resizable: w.isResizable(), top: w.isAlwaysOnTop(), focusable: w.isFocusable(), b: w.getBounds(), menu: w.isMenuBarVisible(), title: w.getTitle() }; });
  check('splash: the logo alone (one image, no text, no buttons, no progress), fully decoded, not stretched (3:2)', spPage.imgs === 1 && spPage.text === '' && spPage.tags.join() === 'img' && spPage.complete > 0 && Math.abs(spPage.ratio - 1.5) < 0.02, JSON.stringify(spPage));
  check('splash window: frameless picture, not resizable, on top, not focusable, 3:2, centred on the launcher\'s screen', spWin && !spWin.resizable && spWin.top && !spWin.focusable && Math.abs(spWin.b.width / spWin.b.height - 1.5) < 0.01 && !spWin.menu && Math.abs(spWin.b.x + spWin.b.width / 2 - (spWin.wa.x + spWin.wa.width / 2)) <= 1 && Math.abs(spWin.b.y + spWin.b.height / 2 - (spWin.wa.y + spWin.wa.height / 2)) <= 1, JSON.stringify(spWin));
  // owner 31.10: the logo 30% smaller: the window (the logo fills it) is 0.7 x round 34's (about 42% of the shorter fit, at most 768x512)
  { const wa = spWin.wa; let h0 = Math.round(Math.min(wa.height * 0.42, (wa.width * 0.42) / 1.5, 512)); h0 = Math.max(160, h0 - (h0 % 2));
    check(`splash: 70% of its first size (${spWin.b.width}x${spWin.b.height}, was ${Math.round(h0 * 1.5)}x${h0}), the logo filling it`, Math.abs(spWin.b.height / h0 - 0.7) < 0.01 && Math.abs(spWin.b.width / (h0 * 1.5) - 0.7) < 0.01 && Math.abs(spPage.w - spWin.b.width) <= 1 && Math.abs(spPage.h - spWin.b.height) <= 1, JSON.stringify({ b: spWin.b, wa, img: [spPage.w, spPage.h] })); }
  await shot(sp, 'h4-splash-linux-dark-backing');
  const g = await waitFor(() => gameWin(app), { what: 'game window' });
  const gameAt = Date.now();
  m = await M(app);
  const sl = m.splash.last;
  check('splash shown ~5 s from the moment the logo was visible, then closed, before the game window opened', sl && sl.visibleAt && sl.shownMs >= 4950 && sl.shownMs <= 6500 && sl.closedAt <= gameAt && !sl.skipped, sl && `${sl.shownMs} ms, transparent ${sl.transparent}`);
  check('splash: Linux gets the dark backing (no reliable transparency); Windows/macOS transparent', sl && sl.transparent === false);
  await waitFor(async () => (await M(app)).state === 'GAME_READY', { what: 'GAME_READY' });
  m = await M(app);
  const seq = m.history.slice(hist0);
  check('launch states in order: MODE_SELECTED > HERCULES_CHECKING > HERCULES_READY > SPLASH_VISIBLE > GAME_STARTING > GAME_READY', JSON.stringify(seq) === JSON.stringify(LAUNCH_ORDER), seq.join('>'));
  check('no duplicate launch: one splash, one game window, one launch, whatever was clicked', m.splash.shown === shownBefore + 1 && app.windows().filter((w) => w.url().includes('/game/index.html')).length === 1 && seq.filter((s) => s === 'MODE_SELECTED').length === 1, `splashes ${m.splash.shown - shownBefore}, game windows ${app.windows().filter((w) => w.url().includes('/game/index.html')).length}`);
  const hs = await waitFor(() => g.evaluate(() => window.HERCULES && window.HERCULES.whenSettled()).catch(() => null), { what: 'HERCULES settled' });
  const gm = await g.evaluate(() => ({ mode: window.soShell.mode, att: window.soShell.hercules && { mode: window.soShell.hercules.mode, version: window.soShell.hercules.version, token: typeof window.soShell.hercules.token } }));
  check('the mode reaches the game: soShell.mode, the attestation and the runtime all say campaign', gm.mode === 'campaign' && gm.att.mode === 'campaign' && hs.mode === 'campaign', JSON.stringify(gm));
  check('the runtime is ready: attestation, protocol, version, mode, handshake all checked', hs.state === 'ready' && ['attestation', 'protocol', 'version', 'mode', 'handshake'].every((n) => hs.checks.some((c) => c.name === n && c.ok)), JSON.stringify(hs.checks.map((c) => c.name + ':' + c.ok)));
  check('the launcher saw the handshake (the one-time token confirmed)', m.rec && m.rec.confirmed === true && m.launch.handshake === true);
  const tok = await g.evaluate(() => window.soShell.hercules.token);
  const replay = await g.evaluate((t) => window.soShell.herculesReady(t), tok).catch((e) => ({ err: String(e) }));
  check('the token is one-time: confirming it again is refused', replay && replay.ok === false && replay.code === 'BAD_TOKEN', JSON.stringify(replay));
  // ---- the badge
  await waitFor(() => g.evaluate(() => !!document.getElementById('hercules-badge')).catch(() => false), { what: 'badge' });
  await sleep(700);
  const bd = await g.evaluate(() => {
    const b = document.getElementById('hercules-badge'), r = b.getBoundingClientRect(), cs = getComputedStyle(b);
    const x = r.left + r.width / 2, y = r.top + r.height / 2, under = document.elementFromPoint(x, y);
    return { text: b.textContent, pe: cs.pointerEvents, z: cs.zIndex, op: +cs.opacity, x, y, under: under && under.id, r: { l: r.left, t: r.top, w: r.width, h: r.height }, vw: innerWidth, vh: innerHeight, img: b.querySelector('img').naturalWidth, logo: (() => { const q = b.querySelector('img').getBoundingClientRect(); return { w: q.width, h: q.height }; })(), right: innerWidth - r.right, scale: b.style.transform, uiAt: window.__uiReadyAt, first: window.__first, second: window.__second };
  });
  check('badge: the logo and exactly "מוגן על ידי הרקולס ANTICHEAT"', bd.text === 'מוגן על ידי הרקולס ANTICHEAT' && bd.img > 0, JSON.stringify(bd.text));
  check('badge: pointer-events none (what is under it gets the pointer)', bd.pe === 'none' && bd.under === 'hit', `${bd.pe} / under: ${bd.under}`);
  const c0 = await g.evaluate(() => window.__clicks);
  await g.mouse.click(bd.x, bd.y); await sleep(300);
  check('badge: a real click on it reaches the game', (await g.evaluate(() => window.__clicks)) === c0 + 1);
  check('badge: bottom-right, inside the window, clear of the dock', bd.r.l + bd.r.w <= bd.vw && bd.r.t + bd.r.h <= bd.vh && bd.r.l > bd.vw / 2 && bd.r.t > bd.vh / 2, JSON.stringify(bd.r));
  // owner 31.10: the logo 30% smaller: 96x64 -> 67x45 (50x34 on a small window), anchored where it was (bottom-right)
  const small = bd.vh <= 640 || bd.vw <= 900, want = small ? [50, 34] : [67, 45], k = /scale\(([\d.]+)\)/.test(bd.scale) ? +RegExp.$1 : 1;
  check(`badge: the logo 70% of its first size (${want.join('x')}${k !== 1 ? ' x' + k : ''}), the badge still anchored 14 px from the right`, Math.abs(bd.logo.w - want[0] * k) < 0.6 && Math.abs(bd.logo.h - want[1] * k) < 0.6 && Math.abs(bd.right - 14) < 0.6, JSON.stringify({ logo: bd.logo, right: bd.right, scale: bd.scale, vw: bd.vw, vh: bd.vh }));
  check('badge: only after the game said its UI is ready; a second "ready" is ignored', bd.uiAt > 0 && bd.first === true && bd.second === false);
  await shot(g, 'h5-badge-fake-game');
  await waitFor(() => g.evaluate(() => window.HERCULES.status().badge.state === 'done'), { what: 'badge done', timeout: 30000 });
  await sleep(3000);
  const bs = await g.evaluate(() => ({ st: window.HERCULES.status().badge, log: window.__badgeLog, el: !!document.getElementById('hercules-badge'), uiAt: window.__uiReadyAt }));
  check('badge: visible for 10 s (from its first visible frame), then gone', bs.st.visibleMs >= 9950 && bs.st.visibleMs <= 11500 && !bs.el, `${bs.st.visibleMs} ms`);
  check('badge: once per launch (added once, removed once, never again)', bs.st.count === 1 && bs.log.length === 2 && bs.log[0].on && !bs.log[1].on, JSON.stringify(bs.log));
  check('badge: shown after the UI-ready call', bs.st.shownAt >= bs.uiAt);
  m = await M(app);
  check('the launcher noted the badge (shown, done) for this launch', m.rec.badge.shown && m.rec.badge.doneAt > m.rec.badge.shownAt);
  // ---- while the game runs: the files are watched; a change is reported to the server (ac_client_report)
  const nRep = fa.reports.length;
  const back = fs.readFileSync(path.join(HDIR, 'hercules-badge-2x.png'));
  flip(path.join(HDIR, 'hercules-badge-2x.png'));
  await waitFor(() => fa.reports.length > nRep, { what: 'running integrity report', timeout: 60000 });
  const rep = fa.reports.at(-1);
  check('while the game runs a changed HERCULES file is reported (ac_client_report integrity, when running)', rep.kind === 'integrity' && rep.detail.when === 'running' && rep.detail.source === 'hercules' && JSON.stringify(rep.detail.files).includes('hercules-badge-2x.png'), JSON.stringify(rep).slice(0, 200));
  fs.writeFileSync(path.join(HDIR, 'hercules-badge-2x.png'), back);
  check('CAMPAIGN while the game runs brings it forward, no second launch', (await page.evaluate(() => window.soLauncher.action('campaign')))?.code === 'FOCUSED' && app.windows().filter((w) => w.url().includes('/game/index.html')).length === 1);
  await closeGame(app, page);
  // the game page in a window the launch gate did not open (the game's own preload, but no attestation): 'unprotected', no badge
  const nog = await app.evaluate(async ({ BrowserWindow }, [url, preload]) => {
    const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, preload } });
    await w.loadURL(url);
    await new Promise((r) => setTimeout(r, 4500));
    const r = await w.webContents.executeJavaScript('({ st: HERCULES.status().state, badge: HERCULES.status().badge.state, el: !!document.getElementById("hercules-badge") })');
    w.destroy(); return r;
  }, ['file://' + path.join(root, 'game', 'index.html'), path.join(APP, 'game-preload.js')]);
  check('the same game page in a window the gate did not open: HERCULES "unprotected", no badge', nog.st === 'unprotected' && !nog.el && nog.badge === 'waiting', JSON.stringify(nog));
  await app.close();

  // ======================================================== 3. ONLINE through the same gate (the server is told), transparent splash
  step('3. online');
  ({ app, page } = await launch({ SO_SPLASH_OPAQUE: '0' }));
  await waitFor(async () => (await page.evaluate(() => document.querySelector('#gate').hidden && document.querySelector('#primary').dataset.kind)) === 'campaign', { what: 'remembered, CAMPAIGN' });
  const nAtt = fa.attests.length;
  let h0 = (await M(app)).history.length;
  await page.click('#online');
  const sp2 = await waitFor(() => splashWin(app), { what: 'splash window (online)' });
  await waitFor(async () => (await M(app)).splash.current?.visibleAt, { what: 'splash visible' });
  await shot(sp2, 'h4-splash-transparent', { omitBackground: true });
  const g2 = await waitFor(() => gameWin(app), { what: 'online game window' });
  await waitFor(async () => (await M(app)).state === 'GAME_READY', { what: 'GAME_READY (online)' });
  m = await M(app);
  const hs2 = await g2.evaluate(() => window.HERCULES.whenSettled());
  const gm2 = await g2.evaluate(() => ({ mode: window.soShell.mode, session: !!(window.soShell.session && window.soShell.session.access_token), att: window.soShell.hercules.mode }));
  check('ONLINE: the same states in the same order', JSON.stringify(m.history.slice(h0)) === JSON.stringify(LAUNCH_ORDER), m.history.slice(h0).join('>'));
  check('ONLINE: the game gets mode "online" (soShell, attestation, runtime) and the session', gm2.mode === 'online' && gm2.att === 'online' && hs2.mode === 'online' && hs2.state === 'ready' && gm2.session, JSON.stringify(gm2));
  const at = fa.attests.slice(nAtt);
  check('ONLINE: the server was told once (hercules_attest: version, protocol, mode, release)', at.length === 1 && at[0].info.mode === 'online' && at[0].info.version === '1.0.0' && at[0].info.protocol === 1 && at[0].info.serial === 7000 && at[0].info.game_round === 40, JSON.stringify(at.map((a) => a.info)).slice(0, 220));
  check('ONLINE: the splash was transparent where asked (SO_SPLASH_OPAQUE=0) and lasted ~5 s', m.splash.last.transparent === true && m.splash.last.shownMs >= 4950 && m.splash.last.shownMs <= 6500, `${m.splash.last.shownMs} ms`);
  await waitFor(() => g2.evaluate(() => !!document.getElementById('hercules-badge')).catch(() => false), { what: 'online badge' });
  check('ONLINE: the badge shows too', true);
  await closeGame(app, page);
  // the server asks for a newer HERCULES: ONLINE is refused as a version mismatch (CAMPAIGN is not asked)
  fa.hercules = { min_version: '2.0.0' };
  await page.click('#online');
  await waitFor(async () => (await herr(page)).open, { what: 'server mismatch error' });
  let e = await herr(page);
  check('the server needs a newer HERCULES: ONLINE blocked (version mismatch), no splash, no game', e.code === 'VERSION_MISMATCH' && !gameWin(app) && (await M(app)).splash.shown === 1, JSON.stringify(e));
  await page.click('#hm-acts [data-a=launch-dismiss]');
  fa.hercules = 'absent';
  await page.click('#online');
  await waitFor(async () => gameWin(app) && (await M(app)).state === 'GAME_READY', { what: 'online game (server without hercules_attest)', timeout: 90000 });
  check('a server without hercules_attest yet (the migration not applied): ONLINE still starts (noted, not fatal)', true);
  await closeGame(app, page);
  fa.hercules = 'ok';
  await app.close();

  // ======================================================== 4. missing: blocked, "Install HERCULES" repairs it
  step('4. missing');
  fs.rmSync(HDIR, { recursive: true, force: true });
  ({ app, page } = await launch());
  await waitFor(async () => (await page.evaluate(() => document.querySelector('#gate').hidden && document.querySelector('#primary').dataset.kind)) === 'campaign', { what: 'CAMPAIGN' });
  await waitFor(async () => (await M(app)).hercules.status === 'missing', { what: 'missing seen at startup' });
  check('missing HERCULES is seen at startup (footer)', /not installed|missing/i.test(await page.textContent('#b-herc-t')), await page.textContent('#b-herc-t'));
  h0 = (await M(app)).history.length;
  const sh0 = (await M(app)).splash.shown;
  await page.click('#primary');
  await waitFor(async () => (await herr(page)).open, { what: 'missing error' });
  e = await herr(page);
  m = await M(app);
  check('missing: the launch is blocked (no splash, no game window), back to AUTHENTICATED', e.code === 'MISSING' && !gameWin(app) && !splashWin(app) && m.splash.shown === sh0 && m.state === 'AUTHENTICATED' && !m.history.slice(h0).includes('HERCULES_READY'), m.history.slice(h0).join('>'));
  check('missing: the error offers Install HERCULES, Retry, Show details (the missing files), Close, Close the launcher', e.acts.join() === 'hercules-repair,launch-retry,details,launch-dismiss,exit' && /HERCULES/.test(e.p), JSON.stringify(e));
  const bb = await buttons(page);
  check('missing: the buttons are usable again after the failed launch', !bb.campaign && !bb.online, JSON.stringify(bb));
  await shot(page, 'h6-error-missing-en');
  await setLang(page, 'he');
  e = await herr(page);
  check('missing, Hebrew: the brief\'s copy', e.p === 'לא ניתן להפעיל את המשחק: HERCULES Anti-Cheat אינו מותקן.' && e.acts.length === 5, e.h + ' | ' + e.p);
  await shot(page, 'h6-error-missing-he');
  slowHercules('v40', true, 250);
  await page.click('#hm-acts [data-a=hercules-repair]');
  await waitFor(async () => (await page.evaluate(() => window.__rec.filter((x) => x.phase === 'hercules-download' && x.done > 0).length)) >= 2, { what: 'HERCULES re-downloading' });
  const ph2 = await page.evaluate(() => ({ game: document.querySelector('#ph-game').dataset.st, herc: document.querySelector('#ph-herc').dataset.st }));
  check('repair of HERCULES alone: the game phase is skipped, HERCULES active', ph2.game === 'skip' && ph2.herc === 'active', JSON.stringify(ph2));
  const mnh = await metaNums(page);
  check('the download figures (he, right-to-left page): done ≤ total, the percentage matches, still "done / total" left to right', metaOk(mnh) && mnh.dir === 'rtl', JSON.stringify(mnh));
  await shot(page, 'h1-installer-hercules-phase-he');
  await waitFor(async () => { const x = await M(app); return !x.job && x.notice && x.notice.kind === 'ok' && x.hercules.status === 'ready'; }, { what: 'HERCULES reinstalled' });
  slowHercules('v40', false);
  m = await M(app);
  check('Install HERCULES worked: package back, verified', m.notice.code === 'H_REPAIRED' && m.hercules.status === 'ready' && fs.readdirSync(HDIR).length === 4, JSON.stringify(m.notice));
  await setLang(page, 'en');
  await page.click('#primary');
  await waitFor(async () => (await M(app)).state === 'GAME_READY', { what: 'GAME_READY after install' });
  check('after the repair CAMPAIGN goes through the gate to the game', !!(await waitFor(() => gameWin(app), { what: 'game window' })));
  await closeGame(app, page);

  // ======================================================== 5. damaged: blocked, reported, repaired (only the bad file)
  step('5. damaged');
  flip(path.join(HDIR, 'hercules-badge.png'));
  const nRep2 = fa.reports.length;
  await page.click('#primary');
  await waitFor(async () => (await herr(page)).open, { what: 'damaged error' });
  e = await herr(page);
  check('damaged: blocked, with Repair HERCULES, Retry, Details, Close, Close the launcher', e.code === 'DAMAGED' && !gameWin(app) && e.acts.join() === 'hercules-repair,launch-retry,details,launch-dismiss,exit', JSON.stringify(e.acts));
  await page.click('#hm-acts [data-a=details]');
  e = await herr(page);
  check('damaged: Details lists the damaged file', e.list.some((x) => /hercules-badge\.png/.test(x)), e.list.join(' | '));
  const rep2 = fa.reports.slice(nRep2);
  check('damaged: reported to the server before anything started (ac_client_report integrity, pre-launch)', rep2.length === 1 && rep2[0].kind === 'integrity' && rep2[0].detail.when === 'pre-launch' && rep2[0].detail.part === 'hercules' && JSON.stringify(rep2[0].detail.files).includes('hercules-badge.png'), JSON.stringify(rep2).slice(0, 220));
  await shot(page, 'h6-error-damaged-en');
  await setLang(page, 'he'); await shot(page, 'h6-error-damaged-he'); await setLang(page, 'es'); await shot(page, 'h6-error-damaged-es'); await setLang(page, 'en');
  server.log.length = 0;
  await page.click('#hm-acts [data-a=hercules-repair]');
  await waitFor(async () => { const x = await M(app); return !x.job && x.notice && x.notice.kind === 'ok'; }, { what: 'repaired' });
  const got = server.hits(/content-/).map((h) => path.basename(h.path));
  check('Repair HERCULES downloads only the damaged file', JSON.stringify(got) === JSON.stringify(['content-hercules__hercules-badge.png.gz']), got.join(','));
  // the game's own files are hashed again right before every launch too
  const gameJs = path.join(root, 'game', 'game.js');
  const gjs = fs.readFileSync(gameJs);
  fs.writeFileSync(gameJs, Buffer.concat([gjs, Buffer.from('\n;window.cheat=1;')]));
  const nRep3 = fa.reports.length;
  await page.click('#primary');
  await waitFor(async () => (await herr(page)).open, { what: 'game damaged error' });
  e = await herr(page);
  check('a game file changed after the launcher opened: the pre-launch check blocks it (GAME_DAMAGED, Repair game)', e.code === 'GAME_DAMAGED' && e.acts[0] === 'hercules-repair' && !gameWin(app), JSON.stringify(e.acts));
  check('...and reports it (ac_client_report integrity, part game)', fa.reports.slice(nRep3).some((r) => r.detail.part === 'game' && JSON.stringify(r.detail.files).includes('game.js')));
  await shot(page, 'h6-error-game-damaged-en');
  await page.click('#hm-acts [data-a=hercules-repair]');
  await waitFor(async () => { const x = await M(app); return !x.job && x.notice && x.notice.kind === 'ok' && x.install.status === 'ready'; }, { what: 'game repaired' });
  check('Repair game restores the file', fs.readFileSync(gameJs).equals(gjs));
  await app.close();

  // ======================================================== 6. version mismatch: HERCULES from an older release than the game
  step('6. version mismatch');
  const keep = Object.fromEntries(['.so-release.json', '.so-release.json.sig', '.hercules-install.json'].map((f) => [f, fs.readFileSync(path.join(root, f))]));
  await publish(server, { content: mkContent(41), tag: 'v41', round: 41, key: keys.priv, serial: serial++, launcherLatest: '1.3.0' });
  ({ app, page } = await launch());
  await waitFor(async () => (await page.evaluate(() => document.querySelector('#gate').hidden && document.querySelector('#primary').dataset.kind)) === 'update', { what: 'UPDATE' });
  await page.click('#primary');
  await waitFor(async () => { const x = await M(app); return !x.job && x.notice && x.notice.code === 'UPDATED'; }, { what: 'updated' });
  m = await M(app);
  check('an update with an unchanged HERCULES: HERCULES re-verified and kept (no download, no notice)', m.hn === null && m.notice.hercules && m.notice.hercules.upToDate === true);
  for (const [f, b] of Object.entries(keep)) fs.writeFileSync(path.join(root, f), b); // HERCULES' release record from round 40 again
  await page.click('#primary');
  await waitFor(async () => (await herr(page)).open, { what: 'mismatch error' });
  e = await herr(page);
  check('version mismatch: blocked, offers Update HERCULES', e.code === 'VERSION_MISMATCH' && !gameWin(app) && e.acts[0] === 'hercules-repair', JSON.stringify(e));
  await shot(page, 'h6-error-version-mismatch-en');
  await setLang(page, 'he'); await shot(page, 'h6-error-version-mismatch-he'); await setLang(page, 'en');
  await page.click('#hm-acts [data-a=hercules-repair]');
  await waitFor(async () => { const x = await M(app); return !x.job && x.notice && x.notice.kind === 'ok'; }, { what: 'HERCULES updated' });
  check('Update HERCULES worked: its release record is the game\'s again', JSON.parse(fs.readFileSync(path.join(root, '.hercules-install.json'), 'utf8')).serial === 7001);
  await page.click('#primary');
  await waitFor(async () => (await M(app)).state === 'GAME_READY', { what: 'GAME_READY after update' });
  const g41 = await waitFor(() => gameWin(app), { what: 'game window (round 41)' });
  check('after the update CAMPAIGN reaches the game (round 41)', (await waitFor(() => g41.evaluate(() => window.ROUND).catch(() => null), { what: 'ROUND' })) === 41);
  await closeGame(app, page);
  // signed out: no launch at all (IDLE)
  await page.evaluate(() => window.soLauncher.auth('signout'));
  await waitFor(async () => (await M(app)).state === 'IDLE', { what: 'IDLE after sign out' });
  const r6 = await page.evaluate(() => window.soLauncher.action('campaign'));
  check('signed out: the coordinator is IDLE and a launch is refused (nothing opens)', !gameWin(app) && !splashWin(app) && (await M(app)).state === 'IDLE', JSON.stringify(r6));
  await app.close();
} catch (err) {
  check('crashed', false, String(err.stack || err).slice(0, 800));
  try { if (page) await page.screenshot({ path: path.join(SHOTS || '/tmp', 'e2e-hercules-crash.png') }); } catch { /* */ }
  try { await Promise.race([app?.close(), sleep(20000)]); app?.process().kill('SIGKILL'); } catch { /* */ }
}

await server.stop(); await fa.stop();
const fails = results.filter((r) => !r.ok);
console.log(`\n${results.length - fails.length}/${results.length} checks passed`);
if (SHOTS) fs.writeFileSync(path.join(SHOTS, 'e2e-hercules-results.json'), JSON.stringify(results, null, 1));
process.exit(fails.length);
