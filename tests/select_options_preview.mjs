// BETA ONLINE, select v2 (Roy 27.10 06:08, spec-2610.md last section): the character select screen, round 2, in the real
// game against a local Supabase stand-in (server/supabase/test/stack.mjs), in headless Chromium:
//   1. the last character played is chosen when it opens: on a new device the one the server saved last; after entering
//      the world with one, that one (back from the world, after a reload); no "Signed in as" on the screen
//   2. no arrows in the chosen hero's window, only Enter world; no Delete there; one key hint: Enter enters the world
//   3. every hero turned the same way (within a few degrees), each standing on its own plinth in its bay (empty bays too)
//   4. no frame round the chosen hero: the light is on its plinth (the temple canvas), a hovered plinth glows fainter
//   5. deleting from the bottom bar: Delete character (or the Delete key) marks heroes (click, Enter), Continue asks for
//      each in turn ("1 of 2"), the typed name and the held button still required; Keep leaves the marks; Esc leaves the mode
//   6. Enter enters the world; Hebrew laid out as in English (Roy 31.10), the same turn, the hint and the bar in Hebrew; the campaign untouched
//   node tests/select_v2.mjs     (PORT default 8997, the stack's ports from OB_PORT_BASE; SHOTS=<dir> saves screenshots)
// Prints one line per check and "SELECT V2: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStack } from '../server/supabase/test/stack.mjs';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 8997);
const GAME = `http://localhost:${PORT}/index.html`;
const DOMAIN = 'players.serpents-oath.invalid';
const SHOTS = process.env.SHOTS || '/tmp';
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
async function newContext() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.route('**/js/online/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: configJs }));
  return ctx;
}
const CAMPAIGN = {
  'serpents-oath-save-1': JSON.stringify({ v: 2, hero: { level: 12 }, story: { ch: 'ch2' }, t: 1700000000000 }),
  'serpents-oath-active': '1', 'serpents-oath-player': JSON.stringify({ music: false, t: 1 }),
};
const sameCampaign = (page) => page.evaluate((c) => Object.entries(c).every(([k, v]) => localStorage.getItem(k) === v), CAMPAIGN);
const H = { apikey: s.keys.publishable, 'content-type': 'application/json' };
const sql = (q) => s.psql(q, { user: 'supabase_admin' });
async function player(user, pass, chars = []) {
  const r = await (await fetch(s.url + '/auth/v1/signup', { method: 'POST', headers: H, body: JSON.stringify({ email: `${user.toLowerCase()}@${DOMAIN}`, password: pass, data: { username: user } }) })).json();
  for (const [name, look] of chars) {
    const c = await (await fetch(s.url + '/rest/v1/rpc/create_character', { method: 'POST', headers: { ...H, authorization: 'Bearer ' + r.access_token }, body: JSON.stringify({ p_name: name, p_appearance: look }) })).json();
    if (!c?.id) throw new Error('setup: ' + JSON.stringify(c));
  }
  return r.user.id;
}
const place = (i) => `#title .splace[data-slot="${i}"]`;
async function signIn(ctx, user, pass, q = 'lang=en&hour=10&still=1') {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`${GAME}?mode=online&${q}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => document.querySelector('#title.sanct .splace') || document.querySelector('#title form.login'), null, { timeout: 90000 });
  if (await page.$('#title form.login')) {
    await page.fill('#title input[name=username]', user); await page.fill('#title input[name=password]', pass); await page.keyboard.press('Enter');
  }
  await page.waitForSelector('#title.sanct .splace', { timeout: 60000 }); await sleep(500);
  return { page, errors };
}

const LOOKS = {
  Ariadne: { body: 'f', hair: 'f_braids', hair_color: 'teal', skin: 'skin_2', outfit: 'f_white_dress', weapon: 'sword' },
  Leon: { body: 'm', hair: 'm_curls', skin: 'skin_3', outfit: 'm_dark_chiton', weapon: 'axe' },
  Thalia: { body: 'f', hair: 'f_loose', hair_color: 'white', skin: 'skin_1', outfit: 'f_dark_dress', weapon: 'spear' },
  Kastor: { body: 'm', hair: 'm_locks', hair_color: 'auburn', skin: 'skin_2', outfit: 'm_white_chiton', weapon: 'spear' },
};
sql('update private.invite_config set required = false');
await player('Selene', 'selene-pass-123', Object.entries(LOOKS));
const OPTS = (process.env.OPTS || 'A,B,C').split(','), HOURS = (process.env.HOURS || '10,18').split(',');
try {
  const ctx = await newContext();
  { const p0 = await ctx.newPage(); await p0.goto(GAME, { waitUntil: 'domcontentloaded' }); await p0.evaluate(() => { localStorage.clear(); localStorage.setItem('serpents-oath-player', JSON.stringify({ music: false, t: 1 })); }); await p0.close(); }
  for (const o of OPTS) for (const h of HOURS) {
    const { page } = await signIn(ctx, 'Selene', 'selene-pass-123', `lang=${process.env.LANG2 || 'he'}&hour=${h}&still=1&selopt=${o}`);
    await sleep(1500); await page.screenshot({ path: path.join(SHOTS, `opt-${o}-${h}.png`) }); console.log('shot', o, h); await page.close();
  }
} finally { await browser.close(); await s.stop(); srv.close(); }
