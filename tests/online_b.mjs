// BETA ONLINE Phase B in the real game: the online home's sign-in and create-account forms against a local Supabase
// stand-in (server/supabase/test/stack.mjs: Supabase's Postgres, Supabase Auth and PostgREST in docker, with the Phase B
// migration), in headless Chromium, driven with keys and clicks:
//   1. not set up (placeholder config): a clear message, nothing sent
//   2. create an account: the switch, the rules (length, taken, passwords differ, too short), success -> the sanctuary
//      (Phase C's character select; tests/online_cd.mjs tests it)
//   3. the campaign's saves are walled off in online mode (save.js and js/online/guard.js)
//   4. a reload restores the session; sign out; wrong password; sign in with Enter; a second browser; Hebrew messages
//   5. the server cannot be reached; an ended session
//   6. in online play the pause menu has no Codes (the campaign's still has), and nothing is saved into a campaign slot
//   node tests/online_b.mjs        (starts its own static server on PORT, default 8995, and the docker stack)
// Prints one line per check and "ONLINE B: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStack } from '../server/supabase/test/stack.mjs';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 8995);
const GAME = `http://localhost:${PORT}/index.html`;
const DOMAIN = 'players.serpents-oath.invalid';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

// the game folder over http (the launcher uses file://; the online calls are cross-origin either way)
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, r));
const s = await startStack({ log: (m) => console.log('[stack]', m) });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

const configJs = (url, key) => `export const SUPABASE_URL = ${JSON.stringify(url)}; export const SUPABASE_KEY = ${JSON.stringify(key)}; export const EMAIL_DOMAIN = ${JSON.stringify(DOMAIN)};`;
async function newContext(config = { url: s.url, key: s.keys.publishable }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  // no internet in the test (Google Fonts, the update check): fail those at once instead of waiting on them
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  if (config) await ctx.route('**/js/online/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: configJs(config.url, config.key) }));
  return ctx;
}
async function openOnline(ctx, q = 'lang=en&hour=21&still=1') {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  const pending = new Set(); page.on('request', (r) => pending.add(r.url())); page.on('requestfinished', (r) => pending.delete(r.url())); page.on('requestfailed', (r) => pending.delete(r.url()));
  try { await page.goto(`${GAME}?mode=online&${q}`, { waitUntil: 'domcontentloaded', timeout: 90000 }); }
  catch (e) { console.log('STUCK on', [...pending].slice(0, 8).join(' | ')); throw e; }
  // settled: the sign-in form (or a message on it), or, with a session, the sanctuary with its characters
  await page.waitForFunction(() => document.querySelector('#title.sanct .splace') || document.querySelector('#title.home .rail.online form.login'), null, { timeout: 90000 });
  await sleep(300);
  return { page, errors };
}
// Phase C: once signed in, the home hands over to the sanctuary (js/online/sanctuary.js: the characters, the account, Sign out)
const SIGNED = '#title.sanct .splace';
const view = (page) => page.evaluate(() => ({
  form: document.querySelector('#title form.login') ? (document.querySelector('#title form.login.reg') ? 'register' : 'signin') : document.querySelector('#title.sanct') ? 'in' : 'other',
  msg: document.querySelector('#title .omsg, #title .snote')?.textContent || '', kind: document.querySelector('#title .omsg, #title .snote')?.className || '',
  focus: document.activeElement?.name || document.activeElement?.dataset?.a || (document.activeElement?.classList.contains('splace') ? 'place' + document.activeElement.dataset.slot : ''),
  bad: [...document.querySelectorAll('#title .fld.bad input')].map((i) => i.name).join(),
  // who is signed in: the home's greeting; in the sanctuary not on the screen (select v2, Roy 27.10), only in Sign out's tooltip
  hello: document.querySelector('#title .ohello')?.textContent || document.querySelector('#title.sanct [data-a=signout]')?.title || '',
  settings: !!document.querySelector('#title [data-a=settings]'),
  text: document.querySelector('#title .scene')?.innerText || '',
}));
async function fill(page, vals) { for (const [k, v] of Object.entries(vals)) await page.fill(`#title input[name=${k}]`, v); }
const settle = (page) => page.waitForFunction(() => { const b = document.querySelector('#title [data-a=login]'); return !b || !b.disabled; }, null, { timeout: 30000 }).then(() => sleep(150));
const CAMPAIGN = {
  'serpents-oath-save-1': JSON.stringify({ v: 2, hero: { level: 9 }, story: { ch: 'ch1' }, t: 1700000000000 }),
  'serpents-oath-save-2': JSON.stringify({ v: 2, hero: { level: 31 }, story: { ch: 'ch3' }, t: 1700000001000 }),
  'serpents-oath-active': '1', 'serpents-oath-player': JSON.stringify({ music: false, keys: { up: 'w' }, t: 1 }),
  'serpents-oath-slots': '1', 'serpents-oath-thumb-1': 'data:image/jpeg;base64,AAAA',
};
const campaignNow = (page) => page.evaluate((keys) => Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)])), Object.keys(CAMPAIGN));
const sameCampaign = (got) => Object.entries(CAMPAIGN).every(([k, v]) => got[k] === v);

// a player who exists already (made through the game's own client code path, by a direct sign-up)
await fetch(s.url + '/auth/v1/signup', { method: 'POST', headers: { apikey: s.keys.publishable, 'content-type': 'application/json' }, body: JSON.stringify({ email: `taken_name@${DOMAIN}`, password: 'taken-pass-1', data: { username: 'taken_name' } }) });

try {
  // ============================================================== 1. not set up
  {
    const ctx = await newContext({ url: 'https://YOUR-PROJECT-REF.supabase.co', key: 'YOUR-ANON-OR-PUBLISHABLE-KEY' });
    const { page, errors } = await openOnline(ctx);
    await fill(page, { username: 'someone', password: 'some-pass-1' }); await page.keyboard.press('Enter'); await settle(page);
    const v = await view(page);
    ok('not set up: a clear message, still on the sign-in', v.form === 'signin' && /not set up/.test(v.msg) && /err/.test(v.kind), v.msg);
    ok('not set up: no page errors', !errors.length, errors[0]?.slice(0, 160));
    await ctx.close();
  }

  // ============================================================== 2. create an account
  const ctx = await newContext();
  {
    const p0 = await ctx.newPage(); await p0.goto(GAME, { waitUntil: 'domcontentloaded' });
    await p0.evaluate((c) => { localStorage.clear(); for (const [k, v] of Object.entries(c)) localStorage.setItem(k, v); }, CAMPAIGN); await p0.close();
    const { page, errors } = await openOnline(ctx);
    let v = await view(page);
    ok('sign in: the form, its username field focused, a "Create an account" switch', v.form === 'signin' && v.focus === 'username' && /Create an account/.test(v.text));
    await page.keyboard.press('ArrowUp');
    ok('sign in: the switch is reachable with the arrows', (await view(page)).focus === 'toreg');
    await page.keyboard.press('Enter'); await sleep(200);
    v = await view(page);
    ok('create: Enter on the switch opens the create-account form (3 fields, no Settings)', v.form === 'register' && (await page.$$('#title input')).length === 3 && !v.settings && v.focus === 'username');
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await sleep(200);
    ok('create: Esc goes back to the sign-in', (await view(page)).form === 'signin');
    await page.click('#title [data-a=toreg]'); await sleep(200);
    await fill(page, { username: 'Ab', password: 'new-pass-123', password2: 'new-pass-123' }); await page.click('#title [data-a=login]'); await settle(page);
    v = await view(page);
    ok('create: a too-short username is explained, its field marked', /3 to 16 characters/.test(v.msg) && v.bad === 'username' && v.focus === 'username', v.msg);
    await fill(page, { username: 'Taken_Name', password: 'new-pass-123', password2: 'new-pass-123' }); await page.click('#title [data-a=login]'); await settle(page);
    v = await view(page);
    ok('create: a taken username (any case) is explained', /taken/.test(v.msg) && v.bad === 'username', v.msg);
    await fill(page, { username: 'Ariadne', password: 'new-pass-123', password2: 'new-pass-12' }); await page.click('#title [data-a=login]'); await settle(page);
    v = await view(page);
    ok('create: two different passwords are caught before sending', /not the same/.test(v.msg) && v.bad === 'password2' && v.focus === 'password2', v.msg);
    await fill(page, { password: 'short', password2: 'short' }); await page.click('#title [data-a=login]'); await settle(page);
    v = await view(page);
    ok('create: a short password is explained', /at least 8/.test(v.msg) && v.bad === 'password', v.msg);
    await fill(page, { username: 'Ariadne', password: 'ariadne-pass-1', password2: 'ariadne-pass-1' });
    await page.click('#title [data-a=login]');
    const busy = await page.evaluate(() => ({ dis: document.querySelector('#title [data-a=login]')?.disabled, msg: document.querySelector('#title .omsg')?.textContent }));
    await page.waitForSelector(SIGNED, { timeout: 30000 }); await sleep(200);
    v = await view(page);
    ok('create: while sending, the button is locked and says so', busy.dis === true && /Creating/.test(busy.msg), JSON.stringify(busy));
    ok('create: success -> the sanctuary: the name (Sign out\'s tooltip, not written on the screen), no characters yet, only a "+" in each place (no "New hero" window), the first focused', v.form === 'in' && /Signed in as\s*Ariadne/.test(v.hello) && !/Signed in as/.test(v.text) && /0\s*\/\s*5/.test(v.text) && !/New hero/.test(v.text) && /ready/.test(v.msg) && v.focus === 'place0', `${v.hello} | ${v.msg} | ${v.focus}`);
    const sess = await page.evaluate(() => JSON.parse(localStorage.getItem('so-online-session') || 'null'));
    ok('create: the session is kept (so-online-session), and no synthetic address is shown', !!sess?.refresh_token && !/@|invalid/.test(v.text));
    ok('create: the account exists on the server', s.psql(`select count(*) from public.profiles where username_norm = 'ariadne'`, { user: 'supabase_admin' }) === '1');

    // ============================================================== 3. the campaign is walled off
    ok('guard: the campaign\'s saves are exactly as they were', sameCampaign(await campaignNow(page)));
    const g = await page.evaluate(() => {
      localStorage.setItem('serpents-oath-save-1', 'overwritten'); localStorage.removeItem('serpents-oath-active');
      localStorage.setItem('serpents-oath-thumb-2', 'x'); localStorage.setItem('serpents-oath-player', '{}'); localStorage.setItem('serpents-oath-slots', '0');
      localStorage.setItem('so-online-test', 'fine');
      localStorage.clear();
      return { blocked: globalThis.__soGuard?.blocked || 0, thumb2: localStorage.getItem('serpents-oath-thumb-2'), mine: localStorage.getItem('so-online-test') };
    });
    ok('guard: writes, removes and clear() of campaign keys are blocked in online mode', sameCampaign(await campaignNow(page)) && g.blocked >= 6 && g.thumb2 === null, JSON.stringify(g));
    ok('guard: other keys still work (clear() removed the online ones)', g.mine === null);
    ok('create: no page errors', !errors.length, errors[0]?.slice(0, 160));
    await page.close();
  }

  // ============================================================== 4. sessions
  {
    // clear() above took the session too: sign in again first
    const { page, errors } = await openOnline(ctx);
    await fill(page, { username: 'ariadne', password: 'ariadne-pass-1' }); await page.keyboard.press('Enter');
    await page.waitForSelector(SIGNED, { timeout: 30000 });
    ok('sign in: the username in another case, Enter in the password field', /Ariadne/.test((await view(page)).hello));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector(SIGNED, { timeout: 60000 }); await sleep(200);
    ok('reload: the session is restored, straight to the signed-in card', /Ariadne/.test((await view(page)).hello));
    const page2 = (await openOnline(ctx)).page;
    ok('a second tab of the same browser is signed in too', (await view(page2)).form === 'in'); await page2.close();
    const other = await newContext();
    const { page: pb } = await openOnline(other);
    await fill(pb, { username: 'Ariadne', password: 'ariadne-pass-1' }); await pb.keyboard.press('Enter');
    await pb.waitForSelector(SIGNED, { timeout: 30000 });
    ok('a second device (another browser profile) signs in to the same account', /Ariadne/.test((await view(pb)).hello));
    await page.click('#title [data-a=signout]'); await page.waitForSelector('#title form.login', { timeout: 30000 }); await sleep(200);
    let v = await view(page);
    ok('sign out: back to the sign-in, "Signed out.", the session gone', v.form === 'signin' && /Signed out/.test(v.msg) && !(await page.evaluate(() => localStorage.getItem('so-online-session'))));
    await pb.close(); const { page: pb2 } = await openOnline(other);
    ok('sign out on one device leaves the other signed in', /Ariadne/.test((await view(pb2)).hello));
    await other.close();
    await fill(page, { username: 'Ariadne', password: 'wrong-pass-1' }); await page.keyboard.press('Enter'); await settle(page);
    v = await view(page);
    ok('sign in: a wrong password is said plainly, the password cleared and focused', /Wrong username or password/.test(v.msg) && v.focus === 'password' && (await page.$eval('#title input[name=password]', (i) => i.value)) === '' && (await page.$eval('#title input[name=username]', (i) => i.value)) === 'Ariadne', v.msg);
    await page.keyboard.type('ariadne-pass-1'); await page.keyboard.press('Enter');
    await page.waitForSelector(SIGNED, { timeout: 30000 });
    ok('sign in: then the right one works', /Ariadne/.test((await view(page)).hello));
    ok('sessions: the campaign\'s saves are still untouched', sameCampaign(await campaignNow(page)));
    ok('sessions: no page errors', !errors.length, errors[0]?.slice(0, 160));
    await page.close();
    const he = await newContext();
    const { page: ph } = await openOnline(he, 'lang=he&hour=21&still=1');
    await fill(ph, { username: 'Ariadne', password: 'nope-nope-1' }); await ph.keyboard.press('Enter'); await settle(ph);
    ok('Hebrew: the messages are in Hebrew', /שם המשתמש או הסיסמה לא נכונים/.test((await view(ph)).msg), (await view(ph)).msg);
    await he.close();
  }

  // ============================================================== 5. the server cannot be reached; an ended session
  {
    const down = await newContext({ url: 'http://127.0.0.1:9', key: s.keys.publishable });
    const { page } = await openOnline(down);
    await fill(page, { username: 'Ariadne', password: 'ariadne-pass-1' }); await page.keyboard.press('Enter'); await settle(page);
    const v = await view(page);
    ok('unreachable: "Could not reach the server", still on the sign-in', v.form === 'signin' && /Could not reach the server/.test(v.msg), v.msg);
    await down.close();
    const ended = await newContext();
    const pe = await ended.newPage(); await pe.goto(GAME, { waitUntil: 'domcontentloaded' });
    await pe.evaluate(() => localStorage.setItem('so-online-session', JSON.stringify({ access_token: 'x.y.z', refresh_token: 'gone-token', expires_at: 0, user: { id: '00000000-0000-0000-0000-000000000000' } })));
    await pe.close();
    const { page: p2 } = await openOnline(ended);
    const v2 = await view(p2);
    ok('ended session: back to the sign-in with "The session has ended"', v2.form === 'signin' && /session has ended/.test(v2.msg) && !(await p2.evaluate(() => localStorage.getItem('so-online-session'))), v2.msg);
    await ended.close();
  }

  // ============================================================== 6. online play: no Codes, no campaign slot written
  {
    const play = async (q) => {
      const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(`${GAME}?play=1&nohow=1&lang=en&${q}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 240000 }); await sleep(1500);
      await page.keyboard.press('Escape'); await page.waitForSelector('#pause', { timeout: 20000 }); await sleep(300);
      return { page, errors, codes: !!(await page.$('#pause .codes')) };
    };
    const on = await play('mode=online');
    ok('online play: the pause menu has no Codes', on.codes === false);
    await on.page.evaluate(() => { __g.autosave?.(); }); await sleep(1500);
    ok('online play: an autosave writes no campaign slot (the active slot\'s save is unchanged)', sameCampaign(await campaignNow(on.page)));
    ok('online play: no page errors', !on.errors.length, on.errors[0]?.slice(0, 160));
    await on.page.close();
    const camp = await play('mode=campaign&nosave=1');
    ok('campaign play: the pause menu still has Codes', camp.codes === true);
    await camp.page.close();
  }
  await ctx.close();
} catch (e) {
  fail++; console.log('FAIL  (crashed) ' + (e.stack || e));
} finally {
  await browser.close(); await s.stop(); srv.close();
}
console.log(`ONLINE B: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
