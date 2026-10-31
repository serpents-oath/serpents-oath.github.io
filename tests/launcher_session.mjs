// The launcher's account hand-over (Roy 30.10: "pressing BETA ONLINE goes straight to the characters area"), in the real
// game against the local Supabase stand-in (server/supabase/test/stack.mjs), in headless Chromium. The launcher's game
// window gets window.soShell from launcher/app/game-preload.js; here an init script puts the same object in place:
//   1. a handed-over session: no sign-in form, straight to the sanctuary (the character select); no token in localStorage
//   2. an expired access token: refreshed on the way in, the renewed tokens sent back to the launcher (storeSession)
//   3. a dead refresh token: the game's own sign-in (the fallback), and the launcher is told (storeSession(null))
//   4. an account that is not finished (no birth date / gender / terms): the "finish your account" view; the server
//      refuses its characters meanwhile; finishing it lands on the sanctuary
//   5. new terms: an account that accepted an older version is asked again
//   6. the in-game sign-in still works for an account made in the launcher (a real address, signed in by username)
//   node tests/launcher_session.mjs   (PORT: the static server, default 13400; OB_PORT_BASE: the stack, default 13420)
// Prints one line per check and "LAUNCHER SESSION: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.OB_PORT_BASE ||= '13420';
const { startStack } = await import('../server/supabase/test/stack.mjs');
const { LEGAL } = await import('../js/online/legal.js');
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 13400);
const GAME = `http://localhost:${PORT}/index.html`;
const DOMAIN = 'players.serpents-oath.invalid';
const SIGNED = '#title.sanct .splace', FORM = '#title.home .rail.online form.login';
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
const s = await startStack({ log: (m) => console.log('[stack]', m) });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const configJs = `export const SUPABASE_URL = ${JSON.stringify(s.url)}; export const SUPABASE_KEY = ${JSON.stringify(s.keys.publishable)}; export const EMAIL_DOMAIN = ${JSON.stringify(DOMAIN)};`;

const H = { apikey: s.keys.publishable, 'content-type': 'application/json' };
async function api(p, body, token) {
  const r = await fetch(s.url + p, { method: 'POST', headers: { ...H, ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
  const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch { d = t; }
  if (!r.ok) throw new Error(`${p} ${r.status} ${t}`);
  return d;
}
const signUp = (email, password, data) => api('/auth/v1/signup', { email, password, data });
const passwordSession = (email, password) => api('/auth/v1/token?grant_type=password', { email, password });
// the session as the launcher hands it (game-preload.js's shape)
const handed = (d, username = null) => ({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at, user: { id: d.user.id, username, isAdmin: false } });
const sql = (q) => s.psql(q, { user: 'supabase_admin' });

async function open(session, { lang = 'en' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.route('**/js/online/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: configJs }));
  // the launcher's window.soShell (game-preload.js), with storeSession recording what goes back to the launcher
  await ctx.addInitScript(({ session, lang }) => {
    window.__stored = [];
    window.soShell = { launcher: true, lang, mode: 'online', version: 'test', session, storeSession: (x) => { window.__stored.push(x); }, setFullScreen: async () => {}, isFullScreen: async () => false, onFullScreen: () => {} };
  }, { session, lang });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  // no ?mode=online: the launcher's soShell.mode alone says so, as in the desktop app
  await page.goto(`${GAME}?hour=21&still=1`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(({ a, b }) => document.querySelector(a) || document.querySelector(b), { a: SIGNED, b: FORM }, { timeout: 90000 });
  await sleep(400);
  return { ctx, page, errors };
}
const where = (page) => page.evaluate(() => ({
  view: document.querySelector('#title.sanct') ? 'sanctuary' : document.querySelector('#title form.login.fin') ? 'finish' : document.querySelector('#title form.login.reg') ? 'register' : document.querySelector('#title form.login') ? 'signin' : 'other',
  msg: document.querySelector('#title .omsg, #title .snote')?.textContent || '',
  who: document.querySelector('#title.sanct [data-a=signout]')?.title || '',
  stored: window.__stored,
  local: localStorage.getItem('so-online-session'),
  bad: [...document.querySelectorAll('#title .fld.bad')].map((f) => f.querySelector('[name]')?.name).join(),
  text: document.querySelector('#title')?.innerText || '',
}));

try {
  // two players: a finished one (the test fixture fills the profile, as an account made in the launcher has it) and one
  // made the old way whose profile we then empty (an account from before this change)
  await signUp(`hero_one@${DOMAIN}`, 'hero-one-pass', { username: 'Hero_One' });
  await signUp(`old_timer@${DOMAIN}`, 'old-timer-pass', { username: 'Old_Timer' });
  sql(`update public.profiles set birth_date = null, gender = null, terms_version = null, terms_accepted_at = null where username_norm = 'old_timer'`);
  // an account made in the launcher's register form: a real address, the full metadata
  await signUp('ariadne@example.com', 'ariadne-pass-9', { username: 'Ariadne', birth_date: '1995-04-12', gender: 'female', terms_version: LEGAL.version });
  ok('setup: the launcher-style account has its profile', sql(`select gender || ' ' || birth_date || ' ' || terms_version from public.profiles where username_norm = 'ariadne'`) === `female 1995-04-12 ${LEGAL.version}`);

  // ============================================================== 1. straight to the character select
  {
    const d = await passwordSession(`hero_one@${DOMAIN}`, 'hero-one-pass');
    const { ctx, page, errors } = await open(handed(d, 'Hero_One'));
    const v = await where(page);
    ok('hand-over: BETA ONLINE with the launcher\'s session lands on the character select, no sign-in form', v.view === 'sanctuary', v.view + ' ' + v.msg);
    ok('hand-over: the account is the launcher\'s (Sign out\'s tooltip)', /Hero_One/.test(v.who), v.who);
    ok('hand-over: no copy of the token in localStorage', v.local === null);
    ok('hand-over: no page errors', !errors.length, errors[0]?.slice(0, 200));
    // sign out in the game: the launcher is told (null), and the game's own sign-in shows
    await page.click('#title.sanct [data-a=signout]');
    await page.waitForSelector(FORM, { timeout: 30000 }); await sleep(300);
    const w = await where(page);
    ok('hand-over: Sign out in the game -> its own sign-in, and the launcher hears null', w.view === 'signin' && w.stored.length >= 1 && w.stored[w.stored.length - 1] === null, JSON.stringify(w.stored).slice(0, 120));
    await ctx.close();
  }

  // ============================================================== 2. an expired access token is refreshed
  {
    const d = await passwordSession(`hero_one@${DOMAIN}`, 'hero-one-pass');
    const old = handed(d, 'Hero_One'); old.expires_at = Math.floor(Date.now() / 1000) - 30; // ran out half a minute ago
    const { ctx, page, errors } = await open(old);
    const v = await where(page);
    ok('expired: the access token is refreshed and the player still lands on the character select', v.view === 'sanctuary', v.view + ' ' + v.msg);
    const back = v.stored.find((x) => x && x.refresh_token);
    ok('expired: the renewed tokens go back to the launcher (storeSession), a new refresh token, the same user', !!back && back.refresh_token !== d.refresh_token && back.user?.id === d.user.id && back.expires_at > Date.now() / 1000, JSON.stringify(back || null).slice(0, 80));
    ok('expired: still nothing in localStorage', v.local === null);
    ok('expired: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await ctx.close();
  }

  // ============================================================== 3. a dead refresh token -> the in-game sign-in
  {
    const d = await passwordSession(`hero_one@${DOMAIN}`, 'hero-one-pass');
    await api('/auth/v1/logout?scope=local', {}, d.access_token).catch(() => {}); // the refresh token is revoked
    const dead = handed(d, 'Hero_One'); dead.expires_at = Math.floor(Date.now() / 1000) - 30;
    const { ctx, page, errors } = await open(dead);
    const v = await where(page);
    ok('dead session: the game falls back to its own sign-in with a message', v.view === 'signin' && /session|sign in/i.test(v.msg), v.view + ' | ' + v.msg);
    ok('dead session: the launcher is told the session is gone (null)', v.stored.includes(null), JSON.stringify(v.stored).slice(0, 120));
    // the fallback works: the game's own sign-in (kept in localStorage as before)
    await page.fill('#title input[name=username]', 'Hero_One'); await page.fill('#title input[name=password]', 'hero-one-pass');
    await page.click('#title [data-a=login]');
    await page.waitForSelector(SIGNED, { timeout: 30000 }); await sleep(200);
    const w = await where(page);
    ok('dead session: signing in in the game lands on the character select; that session is the game\'s own (localStorage)', w.view === 'sanctuary' && !!w.local);
    ok('dead session: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await ctx.close();
  }

  // ============================================================== 4. finish your account
  {
    const d = await passwordSession(`old_timer@${DOMAIN}`, 'old-timer-pass');
    // the server's side first: no characters for an unfinished account, whatever the page does
    const r = await fetch(`${s.url}/rest/v1/rpc/create_character`, { method: 'POST', headers: { ...H, authorization: 'Bearer ' + d.access_token }, body: JSON.stringify({ p_name: 'Nobody', p_appearance: { body: 'f', hair: 'f_braids', skin: 'skin_2', outfit: 'f_white_dress', weapon: 'sword' } }) });
    const rt = await r.text();
    const ins = await fetch(`${s.url}/rest/v1/characters`, { method: 'POST', headers: { ...H, authorization: 'Bearer ' + d.access_token, prefer: 'return=minimal' }, body: JSON.stringify({ slot: 0, name: 'Nobody' }) });
    ok('server: an unfinished account cannot make a character (the RPC or the table refuses it)', !ins.ok && !r.ok && /PROFILE_INCOMPLETE/.test(rt) && sql(`select count(*) from public.characters c join public.profiles p on p.id = c.account_id where p.username_norm = 'old_timer'`) === '0', `${r.status} ${rt.slice(0, 80)} | ${ins.status}`);
    const st = await api('/rest/v1/rpc/account_status', {}, d.access_token);
    ok('server: account_status says the profile is not ready', st && st.ready === false && st.has_profile === true, JSON.stringify(st).slice(0, 160));

    const { ctx, page, errors } = await open(handed(d, 'Old_Timer'));
    let v = await where(page);
    ok('finish: an unfinished account sees "Finish your account", not the character select', v.view === 'finish' && /Finish your account/.test(v.text), v.view);
    ok('finish: no username field (the account has one already)', !(await page.$('#title form.fin input[name=username]')));
    // nothing filled: the date is asked for
    await page.click('#title form.fin [data-a=login]'); await sleep(300);
    v = await where(page);
    ok('finish: an empty form is explained (the date of birth), its field marked', /birth/i.test(v.msg) && /bd/.test(v.bad), v.msg + ' | ' + v.bad);
    // too young (the server's check: the page sends it, the server says no)
    const y = new Date().getFullYear() - 10;
    await page.selectOption('#title select[name=bd]', '05'); await page.selectOption('#title select[name=bm]', '06'); await page.selectOption('#title select[name=by]', String(y));
    await page.selectOption('#title select[name=gender]', 'male');
    await page.click('#title form.fin [data-a=login]'); await sleep(300);
    v = await where(page);
    ok('finish: the terms are required', /terms/i.test(v.msg) && /terms/.test(v.bad), v.msg);
    await page.check('#title input[name=terms]');
    await page.click('#title form.fin [data-a=login]');
    await page.waitForFunction(() => { const b = document.querySelector('#title form.fin [data-a=login]'); return b && !b.disabled; }, null, { timeout: 30000 }); await sleep(200);
    v = await where(page);
    ok(`finish: under ${LEGAL.minAge} is refused by the server, with the reason`, v.view === 'finish' && new RegExp(String(LEGAL.minAge)).test(v.msg) && /bd/.test(v.bad), v.msg);
    ok('finish: nothing was saved for the too-young try', sql(`select coalesce(birth_date::text, 'none') from public.profiles where username_norm = 'old_timer'`) === 'none');
    // the terms can be read in place
    await page.click('#title form.fin [data-a=terms]'); await sleep(200);
    const terms = await page.evaluate(() => document.querySelector('#title .oterms')?.innerText || '');
    ok('finish: "Read the terms" shows the Terms of Service and the Privacy Policy', /Terms of Service/.test(terms) && /Privacy Policy/.test(terms) && terms.length > 2000, String(terms.length));
    ok('finish: the form keeps what was filled when the terms open', await page.evaluate(() => document.querySelector('#title select[name=gender]').value === 'male' && document.querySelector('#title input[name=terms]').checked));
    await page.selectOption('#title select[name=by]', '1990');
    await page.click('#title form.fin [data-a=login]');
    await page.waitForSelector(SIGNED, { timeout: 30000 }); await sleep(300);
    v = await where(page);
    ok('finish: a good form lands on the character select', v.view === 'sanctuary', v.view + ' ' + v.msg);
    ok('finish: the server keeps the date, the gender, the terms version and when they were accepted', sql(`select birth_date || ' ' || gender || ' ' || terms_version || ' ' || (terms_accepted_at > now() - interval '5 minutes') from public.profiles where username_norm = 'old_timer'`) === `1990-06-05 male ${LEGAL.version} true`);
    ok('finish: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await ctx.close();
  }

  // ============================================================== 5. new terms are asked again
  {
    sql(`update public.profiles set terms_version = '2020-01-01' where username_norm = 'hero_one'`);
    const d = await passwordSession(`hero_one@${DOMAIN}`, 'hero-one-pass');
    const { ctx, page, errors } = await open(handed(d, 'Hero_One'), { lang: 'he' });
    let v = await where(page);
    ok('new terms: an older acceptance -> the finish view, saying the terms were updated (Hebrew)', v.view === 'finish' && /התנאים התעדכנו/.test(v.text), v.view);
    ok('new terms: the date of birth is kept and cannot be changed', await page.evaluate(() => document.querySelector('#title select[name=by]').disabled && document.querySelector('#title select[name=by]').value === '2000'));
    await page.check('#title input[name=terms]');
    await page.click('#title form.fin [data-a=login]');
    await page.waitForSelector(SIGNED, { timeout: 30000 }); await sleep(200);
    v = await where(page);
    ok('new terms: accepting them lands on the character select', v.view === 'sanctuary');
    ok('new terms: the new version is recorded', sql(`select terms_version from public.profiles where username_norm = 'hero_one'`) === LEGAL.version);
    ok('new terms: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await ctx.close();
  }

  // ============================================================== 6. the in-game sign-in for a launcher account
  {
    const { ctx, page, errors } = await open(null);
    let v = await where(page);
    ok('no session from the launcher: the game shows its own sign-in', v.view === 'signin');
    await page.fill('#title input[name=username]', 'ariadne'); await page.fill('#title input[name=password]', 'wrong-pass-1');
    await page.click('#title [data-a=login]');
    await page.waitForFunction(() => { const b = document.querySelector('#title [data-a=login]'); return b && !b.disabled; }, null, { timeout: 30000 }); await sleep(200);
    v = await where(page);
    ok('in-game sign-in: a wrong password for a launcher account is refused', v.view === 'signin' && /password/i.test(v.msg), v.msg);
    await page.fill('#title input[name=password]', 'ariadne-pass-9');
    await page.click('#title [data-a=login]');
    await page.waitForSelector(SIGNED, { timeout: 30000 }); await sleep(200);
    v = await where(page);
    ok('in-game sign-in: a launcher account (real address) signs in by username and lands on the character select', v.view === 'sanctuary' && /Ariadne/.test(v.who), v.who);
    ok('in-game sign-in: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await ctx.close();
  }
} catch (e) {
  fail++; console.log('FAIL  crashed', e.stack || e);
} finally {
  await browser.close().catch(() => {});
  await s.stop().catch(() => {});
  srv.close();
}
console.log(`LAUNCHER SESSION: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
