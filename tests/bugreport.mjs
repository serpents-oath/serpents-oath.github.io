// "Report a bug" (Roy 26.10) in the real game, in headless Chromium, against a local Supabase stand-in
// (server/supabase/test/stack.mjs with every migration, the bug reports' included):
//   1. campaign home: Settings -> Game -> Report a bug; the keys stay in the window (typing W A S D, digits, arrows; Tab
//      goes round inside; Esc closes only it); the text is kept when cancelled; a short text is refused; Ctrl+Enter sends
//      to submit_bug_report anonymously, with the round, language and context
//   2. Hebrew: the window in Hebrew, right to left (and a screenshot)
//   3. the server's rate limit shows as a clear message and the text stays
//   4. offline: the report waits in localStorage and is sent at the next start; a failed request (online, the server
//      unreachable) is queued too and goes when the browser says the line is back
//   5. online home: signed out (anonymous, mode online) and signed in (the account goes with it)
//   6. in the campaign's pause menu mid-game: W / D / M / I / digits typed in the window move nothing and open nothing;
//      no key is left held after it closes; the context has the area, level, position and FPS
//   7. in online play's pause menu: the same button and window
//   node tests/bugreport.mjs     (static server on PORT, default 9017; the docker stack on OB_PORT_BASE, default 54420)
//   SHOTS=<dir> keeps the screenshots there (default: <tmp>/bugreport-shots)
// Prints one line per check and "BUG REPORT: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import os from 'node:os';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStack } from '../server/supabase/test/stack.mjs';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9017);
const GAME = `http://localhost:${PORT}/index.html`;
const DOMAIN = 'players.serpents-oath.invalid';
const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), 'bugreport-shots');
await mkdir(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, r));
const s = await startStack({ base: +(process.env.OB_PORT_BASE || 54420), log: (m) => console.log('[stack]', m) });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const adm = (sql) => s.psql(sql, { user: 'supabase_admin' });
const rows = (where) => JSON.parse(adm(`select coalesce(json_agg(b order by id), '[]') from public.bug_reports b where ${where}`) || '[]');

const configJs = `export const SUPABASE_URL = ${JSON.stringify(s.url)}; export const SUPABASE_KEY = ${JSON.stringify(s.keys.publishable)}; export const EMAIL_DOMAIN = ${JSON.stringify(DOMAIN)};`;
async function newContext() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.route('**/js/online/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: configJs }));
  return ctx;
}
async function openPage(ctx, q) {
  const page = await ctx.newPage();
  const errors = [], rpcs = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  page.on('request', (r) => { if (/\/rest\/v1\/rpc\/submit_bug_report/.test(r.url())) rpcs.push({ url: r.url(), body: r.postDataJSON(), auth: r.headers().authorization || '' }); });
  await page.goto(`${GAME}?${q}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  return { page, errors, rpcs };
}
const homeReady = (page) => page.waitForSelector('#title.home [data-a=settings]', { timeout: 60000 }).then(() => sleep(400));
const waitPlay = (page) => page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 240000 }).then(() => sleep(1500));
// what reaches the game's own key listener (js/input.js listens on the window, bubbling): a probe in the same place
const probe = (page) => page.evaluate(() => { window.__leak = []; for (const t of [window, document]) for (const ty of ['keydown', 'keyup']) t.addEventListener(ty, (e) => window.__leak.push(ty + ':' + e.code)); });
const leaked = (page) => page.evaluate(() => { const l = window.__leak.slice(); window.__leak.length = 0; return l; });
const dlg = (page) => page.evaluate(() => {
  const el = document.querySelector('#bugrep'); const a = document.activeElement;
  return {
    open: !!el, pause: !!document.querySelector('#pause'), inside: !!(el && el.contains(a)), focus: a?.id || a?.dataset?.a || a?.tagName || '',
    text: el?.querySelector('textarea')?.value ?? null, cat: el?.querySelector('select')?.value ?? null,
    msg: el?.querySelector('.bugmsg')?.textContent || '', bad: !!el?.querySelector('.bugmsg.bad'),
    done: el?.querySelector('.bugdone:not([hidden])')?.className || '', doneText: el?.querySelector('.bugdone:not([hidden])')?.textContent || '',
    title: el?.querySelector('h2')?.textContent || '', dir: document.documentElement.dir, ub: el ? getComputedStyle(el.querySelector('h2')).unicodeBidi : '', auto: el?.querySelector('.bugauto')?.textContent || '',
    queue: JSON.parse(localStorage.getItem('so-bug-queue') || '[]').length,
  };
});
// Settings (home) or Esc (in game) -> the Game topic -> Report a bug
async function openFromSettings(page, { home = true } = {}) {
  if (home) { await page.click('#title [data-a=settings]'); } else { await page.keyboard.press('Escape'); }
  await page.waitForSelector('#pause', { timeout: 20000 }); await sleep(250);
  await page.click('#pause .ptab[data-tab=game]'); await sleep(100);
  await page.focus('#pause [data-a=bug]'); await page.keyboard.press('Enter'); // the keyboard's way in
  await page.waitForSelector('#bugrep textarea', { timeout: 10000 }); await sleep(200);
}

try {
  // ============================================================== 1. campaign home
  const ctx = await newContext();
  {
    const { page, errors, rpcs } = await openPage(ctx, 'mode=campaign&lang=en&hour=21&still=1');
    await homeReady(page);
    await page.click('#title [data-a=settings]'); await page.waitForSelector('#pause'); await page.click('#pause .ptab[data-tab=game]');
    ok('campaign home: Settings -> Game has "Report a bug"', (await page.$eval('#pause [data-a=bug]', (b) => b.textContent)) === 'Report a bug');
    await page.screenshot({ path: path.join(SHOTS, 'settings-en.png') });
    await page.focus('#pause [data-a=bug]'); await page.keyboard.press('Enter'); await page.waitForSelector('#bugrep textarea'); await sleep(200);
    let d = await dlg(page);
    ok('campaign home: Enter on it opens the window over the settings, focus in the text box', d.open && d.pause && d.focus === 'bugrep-text' && d.title === 'Report a bug', JSON.stringify(d).slice(0, 160));
    ok('the window says what goes along by itself (round, mode, system, language, place, FPS; no name or password)', /r40/.test(d.auto) && /frame rate/.test(d.auto) && /No name, no password/.test(d.auto) && !/account/.test(d.auto), d.auto);
    const homeFocus = await page.evaluate(() => document.querySelector('#title .focus')?.dataset.a || '');
    await probe(page);
    await page.keyboard.type('wasd WASD 1234 m i k q e r');
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Home'); await page.keyboard.press('End'); await page.keyboard.press('Backspace'); await page.keyboard.press('Space');
    d = await dlg(page);
    ok('keys: W A S D, digits, letters, Backspace and Space work in the text box', d.text === 'wasd WASD 1234 m i k q e  ', JSON.stringify(d.text));
    ok('keys: arrows / Backspace in the text box move nothing on the home screen (the settings stay, focus inside)', d.open && d.pause && d.inside && (await page.evaluate(() => document.querySelector('#title .focus')?.dataset.a || '')) === homeFocus);
    const lk = await leaked(page);
    ok('keys: not one key event got past the window to the game\'s listeners', lk.length === 0, lk.slice(0, 8).join());
    const seen = [];
    for (let i = 0; i < 7; i++) { await page.keyboard.press('Tab'); seen.push((await dlg(page)).focus); }
    ok('keys: Tab goes round inside the window (text, kind, Send, Cancel, back to the text)', seen.slice(0, 5).join() === 'bugrep-cat,send,cancel,bugrep-text,bugrep-cat', seen.join());
    await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift');
    ok('keys: Shift+Tab goes back round', (await dlg(page)).inside);
    await page.keyboard.press('Escape'); await sleep(200);
    d = await dlg(page);
    ok('keys: Esc closes only the report window; the settings stay open, focus back on its button', !d.open && d.pause && d.focus === 'bug');
    await page.keyboard.press('Enter'); await page.waitForSelector('#bugrep textarea'); await sleep(150);
    d = await dlg(page);
    ok('the text typed before is still there when it opens again', /WASD 1234/.test(d.text));
    await page.fill('#bugrep textarea', 'too short');
    await page.click('#bugrep [data-a=send]'); await sleep(300);
    d = await dlg(page);
    ok('a text under 10 characters: a clear message, nothing sent', d.bad && /at least 10 characters/.test(d.msg) && rpcs.length === 0, d.msg);
    await page.fill('#bugrep textarea', 'The waystone in Corinth does not open the map when I press E.');
    await page.focus('#bugrep select'); await page.keyboard.press('ArrowDown'); await sleep(100);
    d = await dlg(page);
    ok('keys: the kind is chosen with the arrow keys', d.cat === 'gameplay', d.cat);
    await page.screenshot({ path: path.join(SHOTS, 'bugreport-en.png') });
    await page.keyboard.down('Control'); await page.keyboard.press('Enter'); await page.keyboard.up('Control');
    await page.waitForSelector('#bugrep .bugdone:not([hidden])', { timeout: 15000 }); await sleep(200);
    d = await dlg(page);
    ok('Ctrl+Enter sends: "Thank you! Report #n was sent", focus on Close', /ok/.test(d.done) && /Report #\d+ was sent/.test(d.doneText) && d.focus === 'close', d.doneText);
    await page.screenshot({ path: path.join(SHOTS, 'bugreport-en-sent.png') });
    const id = +/#(\d+)/.exec(d.doneText)[1];
    const [row] = rows(`id = ${id}`);
    ok('submit hits the RPC: one call to /rest/v1/rpc/submit_bug_report, anonymous (no player token)', rpcs.length === 1 && !/^Bearer ey/.test(rpcs[0].auth) && rpcs[0].body.p_fingerprint?.length >= 16, JSON.stringify(rpcs[0]?.body || {}).slice(0, 160));
    ok('the stored report: text, kind, campaign, round, language, platform, no account', row && row.text.startsWith('The waystone in Corinth') && row.category === 'gameplay' && row.mode === 'campaign' && row.build === 'r40' && row.lang === 'en' && /Linux|Chrome/.test(row.platform) && row.user_id === null && row.status === 'new', JSON.stringify(row).slice(0, 220));
    ok('the stored context: the home screen and the FPS', row?.context?.screen === 'title' && Number.isFinite(row?.context?.fps), JSON.stringify(row?.context));
    await page.keyboard.press('Enter'); await sleep(200);
    d = await dlg(page);
    ok('Close: back on the settings; the next report starts empty', !d.open && d.pause);
    await page.keyboard.press('Enter'); await page.waitForSelector('#bugrep textarea'); await sleep(100);
    ok('... (empty text box)', (await dlg(page)).text === '');
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await sleep(250);
    ok('Esc twice: report window, then the settings, closed; the home screen has the keys again', !(await dlg(page)).pause && (await page.evaluate(() => document.activeElement?.dataset?.a)) === 'settings');
    ok('campaign home: no page errors', !errors.length, errors[0]?.slice(0, 200));

    // ============================================================== 3. the rate limit, as the player sees it
    const fpv = await page.evaluate(() => localStorage.getItem('so-bug-fp'));
    adm(`insert into public.bug_reports (text, mode, fingerprint) select 'earlier report ' || g, 'campaign', '${fpv}' from generate_series(1, 4) g`);
    await openFromSettings(page);
    await page.fill('#bugrep textarea', 'One more report, the sixth in this hour.');
    await page.click('#bugrep [data-a=send]'); await sleep(800);
    d = await dlg(page);
    ok('rate limit: "Too many reports in the last hour", the text stays, no queue', d.bad && /Too many reports/.test(d.msg) && d.text === 'One more report, the sixth in this hour.' && d.queue === 0 && !d.done, d.msg);
    await page.screenshot({ path: path.join(SHOTS, 'bugreport-en-ratelimited.png') });
    await page.keyboard.press('Escape'); await sleep(100);
    adm(`update public.bug_reports set created_at = created_at - interval '2 hours' where fingerprint = '${fpv}'`);
    await page.close();
  }

  // ============================================================== 2. Hebrew
  {
    const { page, errors } = await openPage(ctx, 'mode=campaign&lang=he&hour=21&still=1');
    await homeReady(page);
    await openFromSettings(page);
    await page.fill('#bugrep textarea', 'הדמות נתקעת בתוך הסלע ליד המקדש של אתנה, ואי אפשר לזוז.');
    await page.selectOption('#bugrep select', 'gameplay');
    const d = await dlg(page);
    ok('Hebrew: the window in Hebrew, laid out as in English, its lines read right to left', d.title === 'דיווח על באג' && d.dir === 'ltr' && d.ub === 'plaintext' && /נשלח אוטומטית/.test(d.auto) && /בלי שם, בלי סיסמה/.test(d.auto), d.title);
    ok('Hebrew: the button in the settings is "דיווח על באג"', (await page.$eval('#pause [data-a=bug]', (b) => b.textContent)) === 'דיווח על באג');
    await page.screenshot({ path: path.join(SHOTS, 'bugreport-he.png') });
    await page.click('#bugrep [data-a=send]');
    await page.waitForSelector('#bugrep .bugdone:not([hidden])', { timeout: 15000 }); await sleep(200);
    const d2 = await dlg(page);
    ok('Hebrew: sent, the thank-you in Hebrew', /תודה/.test(d2.doneText) && /הדיווח נשלח/.test(d2.doneText), d2.doneText);
    await page.screenshot({ path: path.join(SHOTS, 'bugreport-he-sent.png') });
    ok('Hebrew: stored with lang he', rows(`text like 'הדמות נתקעת%'`)[0]?.lang === 'he');
    ok('Hebrew: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await page.close();
  }

  // ============================================================== 4. offline: the queue
  {
    const octx = await newContext();
    let { page } = await openPage(octx, 'mode=campaign&lang=en&hour=21&still=1');
    await homeReady(page);
    await octx.setOffline(true);
    await openFromSettings(page);
    await page.fill('#bugrep textarea', 'Written with no internet at all, please keep it.');
    await page.click('#bugrep [data-a=send]');
    await page.waitForSelector('#bugrep .bugdone:not([hidden])', { timeout: 15000 }); await sleep(200);
    let d = await dlg(page);
    ok('offline: "No connection right now... will be sent by itself", kept in localStorage, nothing stored yet', /queued/.test(d.done) && /No connection right now/.test(d.doneText) && d.queue === 1 && rows(`text like 'Written with no internet%'`).length === 0, d.doneText);
    await page.screenshot({ path: path.join(SHOTS, 'bugreport-en-queued.png') });
    await page.keyboard.press('Enter'); await sleep(100);
    await page.keyboard.press('Enter'); await page.waitForSelector('#bugrep textarea'); await sleep(100);
    ok('offline: the window says a report is waiting', /waiting for a connection: 1/.test(await page.$eval('#bugrep', (e) => e.textContent)));
    await page.keyboard.press('Escape');
    await octx.setOffline(false);
    await page.reload({ waitUntil: 'domcontentloaded' }); await homeReady(page);
    // (the row is in before the page has read the answer and emptied its queue: wait for both)
    for (let i = 0; i < 30 && !(rows(`text like 'Written with no internet%'`).length && (await page.evaluate(() => localStorage.getItem('so-bug-queue'))) === null); i++) await sleep(500);
    const got = rows(`text like 'Written with no internet%'`);
    ok('offline: at the next start the waiting report is sent, once, with the time it was written', got.length === 1 && !!got[0].client_at && (await page.evaluate(() => localStorage.getItem('so-bug-queue'))) === null, `${got.length}`);
    // online in name, but the server cannot be reached: queued too, sent when the browser says the line is back
    await page.route('**/rest/v1/rpc/submit_bug_report', (route) => route.abort('connectionrefused'));
    await openFromSettings(page);
    await page.fill('#bugrep textarea', 'The server was down when this was written.');
    await page.click('#bugrep [data-a=send]');
    await page.waitForSelector('#bugrep .bugdone:not([hidden])', { timeout: 15000 }); await sleep(200);
    d = await dlg(page);
    ok('server unreachable: queued, not lost', /queued/.test(d.done) && d.queue === 1);
    await page.unroute('**/rest/v1/rpc/submit_bug_report');
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    for (let i = 0; i < 40 && !(rows(`text like 'The server was down%'`).length && (await dlg(page)).queue === 0); i++) await sleep(500);
    ok('server unreachable: sent when the line is back, the queue empties', rows(`text like 'The server was down%'`).length === 1 && (await dlg(page)).queue === 0, JSON.stringify({ q: await page.evaluate(() => localStorage.getItem('so-bug-queue')), on: await page.evaluate(() => navigator.onLine) }).slice(0, 300));
    await octx.close();
  }

  // ============================================================== 5. online home: signed out and signed in
  {
    await fetch(s.url + '/auth/v1/signup', { method: 'POST', headers: { apikey: s.keys.publishable, 'content-type': 'application/json' }, body: JSON.stringify({ email: `reporter@${DOMAIN}`, password: 'reporter-pass-1', data: { username: 'reporter' } }) });
    const nctx = await newContext();
    const { page, errors, rpcs } = await openPage(nctx, 'mode=online&lang=en&hour=21&still=1');
    await page.waitForSelector('#title.home .rail.online [data-a=settings]', { timeout: 60000 }); await sleep(800);
    await openFromSettings(page);
    let d = await dlg(page);
    ok('online home (signed out): Settings -> Report a bug opens the same window', d.open && d.pause && d.focus === 'bugrep-text' && !/account/.test(d.auto));
    await page.keyboard.type('Signed out on the online home, the form flickers.');
    await page.keyboard.down('Control'); await page.keyboard.press('Enter'); await page.keyboard.up('Control');
    await page.waitForSelector('#bugrep .bugdone:not([hidden])', { timeout: 15000 });
    let r = rows(`text like 'Signed out on the online home%'`)[0];
    ok('online home (signed out): stored as mode online, no account', r?.mode === 'online' && r.user_id === null, JSON.stringify(r).slice(0, 160));
    await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); await sleep(300);
    await page.fill('#title input[name=username]', 'reporter'); await page.fill('#title input[name=password]', 'reporter-pass-1'); await page.keyboard.press('Enter');
    // signed in, the online home is the sanctuary now (its Settings in the bottom bar); the old signed-in rail still counts
    await page.waitForSelector('#title .login.signed, #title.sanct .splace', { timeout: 60000 }); await sleep(800);
    await openFromSettings(page);
    d = await dlg(page);
    ok('online home (signed in): the note says the account goes along', /signed-in account/.test(d.auto), d.auto);
    await page.keyboard.type('Signed in: the hello line overlaps the badge.');
    await page.screenshot({ path: path.join(SHOTS, 'bugreport-online.png') });
    await page.click('#bugrep [data-a=send]');
    await page.waitForSelector('#bugrep .bugdone:not([hidden])', { timeout: 15000 });
    r = rows(`text like 'Signed in: the hello%'`)[0];
    const uid = adm(`select id from public.profiles where username = 'reporter'`);
    ok('online home (signed in): sent with the player\'s session, the account recorded', r?.mode === 'online' && r.user_id === uid && /^Bearer ey/.test(rpcs.at(-1)?.auth || ''), `${r?.user_id} ${uid}`);
    ok('online home: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await nctx.close();
  }

  // ============================================================== 6. in the campaign's pause menu, mid-game
  {
    const { page, errors } = await openPage(ctx, 'play=1&nohow=1&mode=campaign&nosave=1&lang=en');
    await waitPlay(page);
    const st = () => page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z, paused: !!__g.paused, map: !!document.querySelector('.mapmarks'), inv: !!document.querySelector('.invbook'), state: __g.state }));
    await openFromSettings(page, { home: false });
    const p0 = await st();
    await probe(page);
    ok('in game: Esc -> pause -> Game -> Report a bug opens the window over the pause menu', (await dlg(page)).open && (await dlg(page)).pause && p0.paused);
    await page.keyboard.down('KeyW'); await page.keyboard.down('KeyD'); await sleep(900); await page.keyboard.up('KeyW'); await page.keyboard.up('KeyD');
    await page.keyboard.type('mi1234 wasd');
    await page.keyboard.press('Space'); await page.keyboard.press('KeyM'); await page.keyboard.press('KeyI');
    await sleep(300);
    const p1 = await st(), d = await dlg(page);
    ok('in game: held W / D and typed M, I, digits went into the text box only', /mi1234 wasd/.test(d.text) && d.open && d.pause, JSON.stringify(d.text));
    const lk = await leaked(page);
    ok('in game: no key event reached the game\'s listeners (input.js)', lk.length === 0, lk.slice(0, 8).join());
    ok('in game: she did not move, no map, no satchel, still paused', Math.hypot(p1.x - p0.x, p1.z - p0.z) < 0.01 && !p1.inv && !p1.map && p1.paused, JSON.stringify({ p0, p1 }));
    await page.fill('#bugrep textarea', 'Mid-game: the shield icon flickers after a dodge roll.');
    await page.selectOption('#bugrep select', 'visual');
    await page.click('#bugrep [data-a=send]');
    await page.waitForSelector('#bugrep .bugdone:not([hidden])', { timeout: 15000 });
    const r = rows(`text like 'Mid-game: the shield icon%'`)[0];
    ok('in game: the context has the area, level, position, chapter and FPS', r?.context?.screen === 'play' && typeof r.context.area === 'string' && r.context.level >= 1 && Array.isArray(r.context.pos) && Number.isFinite(r.context.fps), JSON.stringify(r?.context));
    await page.keyboard.press('Escape'); await sleep(150);
    ok('in game: Esc closes the report window only; the pause menu stays', !(await dlg(page)).open && (await dlg(page)).pause);
    await page.keyboard.press('Escape'); await sleep(200);
    const p2 = await st(); await sleep(800); const p3 = await st();
    ok('in game: back in play, no key left held (she stands still)', !p3.paused && Math.hypot(p3.x - p2.x, p3.z - p2.z) < 0.05, JSON.stringify({ p2, p3 }));
    ok('in game: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await page.close();
  }

  // ============================================================== 7. online play: the pause menu has it too
  {
    const { page, errors } = await openPage(ctx, 'play=1&nohow=1&mode=online&lang=en');
    await waitPlay(page);
    await openFromSettings(page, { home: false });
    await page.fill('#bugrep textarea', 'Online play: the pause menu report works too.');
    await page.click('#bugrep [data-a=send]');
    await page.waitForSelector('#bugrep .bugdone:not([hidden])', { timeout: 15000 });
    const r = rows(`text like 'Online play: the pause%'`)[0];
    ok('online play: Report a bug in the pause menu sends with mode online', r?.mode === 'online' && r.context?.screen === 'play', JSON.stringify(r || await dlg(page)).slice(0, 300));
    ok('online play: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await page.close();
  }
  await ctx.close();
} catch (e) {
  fail++; console.log('FAIL  (crashed) ' + (e.stack || e));
} finally {
  await browser.close(); await s.stop(); srv.close();
}
console.log(`BUG REPORT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
