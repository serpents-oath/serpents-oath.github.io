// BETA ONLINE, round 66 (Roy, v42): "after choosing a character, before the loading screen, the temple is shown from the
// inside for a moment". Entering the world from the character select (js/online/sanctuary.js enter -> main.js startOnline ->
// startGame) used to remove the select screen first and only then ask the server (the Companion lease check, the character,
// the world clock): for that wait the page showed the 3D scene behind it, the title's ring of columns. Now the loading screen
// covers the page before the select screen goes, and on an error the select screen comes back under it before it lifts.
// No server: a stand-in for Supabase answered by Playwright (with a delay on every call, as over the internet).
//   1. enter (with the leave animation, and ?still=1): every animation frame from the click until the loading screen shows
//      has the select screen or the loading screen on top; never neither (the 3D title scene alone)
//   2. the loading screen is opaque and is there within a frame of the select screen going
//   3. an error on the way (the character not found): back on the select with the message, never the 3D scene between
//   4. no page errors (until the world starts loading)
//   PORT=<n> node tests/charsel66_enter.mjs   (needs `python3 -m http.server <n>` in the repo root; SHOTS=<dir>: frames every ~100 ms)
import { mkdirSync } from 'node:fs';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9700);
const GAME = `http://localhost:${PORT}/index.html`;
const SB = 'http://sb.test';
const SHOTS = process.env.SHOTS || '';
const LAG = +(process.env.LAG || 600); // ms per server call
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const { LEGAL } = await import('../js/online/legal.js').catch(() => ({ LEGAL: { version: '1' } }));
const UID = '00000000-0000-4000-8000-000000000001';
const chars = [
  { id: 'c-1', slot: 0, name: 'Ione', level: 7, exp: 10, hp: 100, mp: 50, drachma: 5, rev: 1, world: {}, appearance: { body: 'f' }, gear: null, weapon: null, portrait_png: 'x', portrait_at: new Date().toISOString(), updated_at: '2026-11-01' },
  { id: 'c-2', slot: 1, name: 'Damon', level: 3, exp: 0, hp: 100, mp: 50, drachma: 0, rev: 1, world: {}, appearance: { body: 'm' }, gear: null, weapon: null, portrait_png: 'x', portrait_at: new Date().toISOString(), updated_at: '2026-10-01' },
];
const configJs = `export const SUPABASE_URL = ${JSON.stringify(SB)}; export const SUPABASE_KEY = 'sb_publishable_test'; export const EMAIL_DOMAIN = 'players.serpents-oath.invalid';`;
const session = { access_token: 'tok', refresh_token: 'ref', expires_at: Math.floor(Date.now() / 1000) + 86400, user: { id: UID, username: 'Tester' } };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

async function run(label, { q = 'lang=en&hour=10', missing = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript((s) => { try { localStorage.setItem('so-online-session', JSON.stringify(s)); localStorage.setItem('serpents-oath-player', JSON.stringify({ music: false, sfx: false, t: 1 })); } catch { /* */ } }, session);
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && u.hostname !== 'sb.test' && /^https?:$/.test(u.protocol), (r) => r.abort());
  await ctx.route('**/js/online/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: configJs }));
  let entering = false;
  const seen = [];
  await ctx.route(`${SB}/**`, async (route) => {
    const u = new URL(route.request().url()), p = u.pathname + u.search;
    seen.push(p);
    const json = (b, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b), headers: { 'access-control-allow-origin': '*' } });
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (entering) await sleep(LAG);
    if (p.startsWith('/rest/v1/profiles')) return json([{ username: 'Tester', is_admin: false, birth_date: '1990-01-01', gender: 'female', terms_version: LEGAL.version }]);
    if (p.startsWith('/rest/v1/rpc/rt_hello')) return json({ code: 'P0001', message: 'KEY_INVALID' }, 400);
    if (p.startsWith('/rest/v1/rpc/world_clock')) return json(Date.now() / 1000);
    if (p.startsWith('/rest/v1/characters') && /id=eq/.test(p)) return json(missing ? [] : chars.filter((c) => p.includes(encodeURIComponent(c.id)) || p.includes(c.id)));
    if (p.startsWith('/rest/v1/characters')) return json(chars);
    if (p.startsWith('/rest/v1/character_skills')) return json([]);
    return json(null);
  });
  // the boot, sign-in restored -> the select: what covers the page each frame until the select screen is up
  await ctx.addInitScript(() => {
    const log = window.__boot = [];
    const tick = () => {
      const t = document.querySelector('#title');
      if (document.body) log.push({ home: !!t && !t.classList.contains('sanct'), sel: !!document.querySelector('#title.sanct'), load: !!document.getElementById('loading'), title3d: window.__g?.state === 'title' });
      if (!document.querySelector('#title.sanct .splace') && log.length < 5000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const page = await ctx.newPage();
  const errors = [];
  let worldLoading = false;
  page.on('pageerror', (e) => { if (!worldLoading) { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); } });
  await page.goto(`${GAME}?mode=online&${q}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForSelector('#title.sanct .swin.sel [data-a=enter]', { timeout: 30000 }).catch(async (e) => { console.log('SEEN', seen.join(' | ')); console.log((await page.evaluate(() => document.getElementById('title')?.innerText || 'no title')).slice(0, 800)); throw e; });
  await sleep(1200);
  const boot = await page.evaluate(() => window.__boot);
  // every frame: what covers the page (the select screen, the loading screen, or nothing: the 3D scene)
  await page.evaluate(() => {
    const log = window.__cover = [];
    const opaque = (el) => { if (!el) return false; const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity >= .99; };
    const tick = () => {
      const title = document.querySelector('#title.sanct'), ld = document.getElementById('loading');
      log.push({ t: performance.now(), sel: !!title && title.isConnected, load: opaque(ld), loadIn: !!ld, home: !!document.querySelector('#title:not(.sanct)') });
      if (!window.__stop && log.length < 3000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  entering = true;
  let shotN = 0; const shoot = async () => { if (SHOTS) { try { await page.screenshot({ path: `${SHOTS}/${label}-${String(shotN++).padStart(3, '0')}.png`, timeout: 5000 }); } catch { /* */ } } };
  await page.click('#title .swin.sel [data-a=enter]');
  const t0 = Date.now();
  let res = null;
  while (Date.now() - t0 < 30000) {
    await shoot();
    res = await page.evaluate(() => ({ loading: !!document.getElementById('loading'), sel: !!document.querySelector('#title.sanct'), state: window.__g?.state }));
    if (missing ? (res.sel && Date.now() - t0 > LAG * 3) : res.loading && !res.sel && res.state === 'loading') break;
    await sleep(SHOTS ? 0 : 100);
  }
  worldLoading = !missing;
  for (let i = 0; i < 3; i++) { await sleep(100); await shoot(); }
  const log = await page.evaluate(() => { window.__stop = true; return window.__cover; });
  const bare = log.filter((f) => !f.sel && !f.load);
  return { ctx, page, errors, log, bare, res, seen, boot };
}

for (const [label, q] of [['anim', 'lang=en&hour=10'], ['still', 'lang=en&hour=10&still=1']]) {
  const r = await run(label, { q });
  ok(`${label}: enter reaches the loading screen`, r.res?.loading && !r.res?.sel, JSON.stringify(r.res));
  ok(`${label}: no frame without a cover (3D title scene alone) between Enter and the loading screen`, r.bare.length === 0, `${r.bare.length} of ${r.log.length} frames bare`);
  const firstGone = r.log.findIndex((f) => !f.sel);
  ok(`${label}: the loading screen is up (opaque) when the select screen goes`, firstGone > 0 && r.log[firstGone].load, firstGone > 0 ? JSON.stringify(r.log[firstGone]) : 'select never went');
  const bootBare = r.boot.filter((f) => f.title3d && !f.home && !f.sel && !f.load);
  ok(`${label}: page load -> select: never a frame without the home or the select screen on top`, r.boot.length > 0 && bootBare.length === 0, `${bootBare.length} of ${r.boot.length} frames bare`);
  ok(`${label}: no page errors`, r.errors.length === 0, r.errors[0]?.slice(0, 200) || '');
  await r.ctx.close();
}
{
  const r = await run('missing', { missing: true });
  await r.page.waitForSelector('#title.sanct .splace', { timeout: 30000 }).catch(() => {});
  const back = await r.page.evaluate(() => ({ sel: !!document.querySelector('#title.sanct .splace'), note: document.querySelector('#title .snote')?.textContent || '', loading: !!document.getElementById('loading') }));
  ok('error on the way: back on the select with a message, the loading screen gone', back.sel && back.note.length > 0 && !back.loading, JSON.stringify(back));
  ok('error on the way: no bare frame', r.bare.length === 0, `${r.bare.length} of ${r.log.length}`);
  ok('error on the way: no page errors', r.errors.length === 0, r.errors[0]?.slice(0, 200) || '');
  await r.ctx.close();
}
await browser.close();
console.log(`CHARSEL66 ENTER: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
