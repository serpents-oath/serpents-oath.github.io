// Roy 20.11 (the invitation codes are off for now): the game's own "Create account" form (js/home.js, BETA ONLINE in a
// browser without the launcher) asks for the invitation code unless the server says sign-up needs none
// (legal_info.invite_required === false, 20261230100000_invite_optional.sql; js/online/client.js inviteRequired()).
//   1. client.inviteRequired(): false only for an exact false; true when the server does not say, says true, or fails
//   2. in headless Chromium, against a small stand-in for Supabase in this file (no docker, nothing outside localhost):
//      the server says false -> no code field, and a sign-up is sent with no invite_code;
//      the server does not say / says true -> the code field, first, and an empty one stops the sign-up before anything is sent
//   node tests/invite_optional_home.mjs     (its own static server on PORT, default 8996; ONE headless browser)
// Prints one line per check and "INVITE HOME: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 8996);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

// ---- 1. the client, with a stand-in fetch
{
  globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
  const { createClient } = await import(path.join(ROOT, 'js/online/client.js'));
  const mk = (answer) => createClient({ url: 'http://localhost:1', key: 'k', storage: null, shell: null,
    fetchImpl: async (u) => { if (answer instanceof Error) throw answer; return { ok: answer.status ? answer.status < 300 : true, status: answer.status || 200, text: async () => JSON.stringify(answer.body) }; } });
  const LEGAL = { terms_version: '2026-10-30', min_age: 13 };
  ok('client: invite_required false -> no code needed', await mk({ body: { ...LEGAL, invite_required: false } }).inviteRequired() === false);
  ok('client: invite_required true -> the code', await mk({ body: { ...LEGAL, invite_required: true } }).inviteRequired() === true);
  ok('client: a server that does not say -> the code', await mk({ body: LEGAL }).inviteRequired() === true);
  ok('client: anything but an exact false -> the code', await mk({ body: { ...LEGAL, invite_required: 'false' } }).inviteRequired() === true && await mk({ body: { ...LEGAL, invite_required: null } }).inviteRequired() === true && await mk({ body: null }).inviteRequired() === true);
  ok('client: the server fails or cannot be reached -> the code', await mk({ status: 500, body: { message: 'x' } }).inviteRequired() === true && await mk(new Error('offline')).inviteRequired() === true);
}

// ---- 2. the form
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const fake = { says: undefined, log: [] }; // says: what legal_info answers for invite_required (undefined = it does not say)
const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/fake/')) { // the stand-in Supabase (same origin as the game: no CORS in the way)
    let body = ''; for await (const c of req) body += c;
    let j = {}; try { j = body ? JSON.parse(body) : {}; } catch { /* */ }
    const P = u.pathname.slice(5); fake.log.push({ path: P, body: j });
    const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (P === '/rest/v1/rpc/legal_info') return send(200, { terms_version: '2026-10-30', min_age: 13, ...(fake.says === undefined ? {} : { invite_required: fake.says }) });
    if (P === '/rest/v1/rpc/username_status') return send(200, 'AVAILABLE');
    if (P === '/auth/v1/signup') return send(422, { error_code: 'weak_password', msg: 'stand-in: the sign-up was reached' }); // (enough: the form sent it)
    return send(404, { message: 'not in the stand-in' });
  }
  const p = path.join(ROOT, decodeURIComponent(u.pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, r));
const PW = process.env.PW_CORE || process.env.PW || '/opt/node-tools/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const configJs = `export const SUPABASE_URL = 'http://localhost:${PORT}/fake'; export const SUPABASE_KEY = 'test-publishable-key'; export const EMAIL_DOMAIN = 'players.serpents-oath.invalid';`;
async function openRegister(says) {
  fake.says = says; fake.log.length = 0;
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.route('**/js/online/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: configJs }));
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://localhost:${PORT}/index.html?mode=online&lang=en&hour=21&still=1`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => document.querySelector('#title.home .rail.online form.login'), null, { timeout: 90000 });
  await page.click('#title [data-a=toreg]');
  await page.waitForFunction(() => document.querySelector('#title form.login.reg'), null, { timeout: 10000 });
  for (let i = 0; i < 40 && fake.log.filter((l) => l.path.endsWith('/legal_info')).length < 2; i++) await sleep(100); // (asked at the start and at the switch)
  await sleep(200);
  return { ctx, page, errors };
}
const view = (page) => page.evaluate(() => ({
  names: [...document.querySelectorAll('#title form.login input')].map((i) => i.name).join(),
  msg: document.querySelector('#title .omsg')?.textContent || '', bad: [...document.querySelectorAll('#title .fld.bad input')].map((i) => i.name).join(),
  busy: !!document.querySelector('#title [data-a=login]')?.disabled,
}));
const settle = (page) => page.waitForFunction(() => { const b = document.querySelector('#title [data-a=login]'); return !b || !b.disabled; }, null, { timeout: 30000 }).then(() => sleep(150));
const signups = () => fake.log.filter((l) => l.path === '/auth/v1/signup');
try {
  { // the codes are off
    const { ctx, page, errors } = await openRegister(false);
    let v = await view(page);
    ok('codes off: "Create account" has no invitation code field (username, password, password again)', v.names === 'username,password,password2', v.names);
    await page.fill('#title input[name=username]', 'Ariadne'); await page.fill('#title input[name=password]', 'new-pass-123'); await page.fill('#title input[name=password2]', 'new-pass-123');
    await page.click('#title [data-a=login]'); await settle(page);
    v = await view(page);
    ok('codes off: the sign-up is sent, with no invite_code', signups().length === 1 && !('invite_code' in signups()[0].body.data) && signups()[0].body.data.username === 'Ariadne', JSON.stringify(signups()[0]?.body.data));
    ok('codes off: nothing about an invitation code is said', !/invitation/i.test(v.msg) && !v.bad.includes('invite'), v.msg);
    ok('codes off: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await ctx.close();
  }
  for (const [says, what] of [[undefined, 'an older server (does not say)'], [true, 'codes on']]) {
    const { ctx, page, errors } = await openRegister(says);
    let v = await view(page);
    ok(`${what}: the invitation code field, first`, v.names === 'invite,username,password,password2', v.names);
    await page.fill('#title input[name=username]', 'Ariadne'); await page.fill('#title input[name=password]', 'new-pass-123'); await page.fill('#title input[name=password2]', 'new-pass-123');
    await page.click('#title [data-a=login]'); await settle(page);
    v = await view(page);
    ok(`${what}: an empty code stops the sign-up before anything is sent`, signups().length === 0 && /invitation code/i.test(v.msg) && v.bad === 'invite', v.msg + ' / ' + v.bad);
    await page.fill('#title input[name=invite]', 'abcd2345'); await page.click('#title [data-a=login]'); await settle(page);
    ok(`${what}: with a code the sign-up carries it as invite_code, in capitals`, signups().length === 1 && signups()[0].body.data.invite_code === 'ABCD2345', JSON.stringify(signups()[0]?.body.data));
    ok(`${what}: no page errors`, !errors.length, errors[0]?.slice(0, 200));
    await ctx.close();
  }
} finally { await browser.close(); srv.close(); }
console.log(`\nINVITE HOME: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
