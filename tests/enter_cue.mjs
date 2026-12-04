// Roy 03.12: the magical entering cue (audio.js SFX.enter_world) plays exactly once on each entry path, with 0 page errors:
//   campaign  home screen: New Game (fresh player) and Continue (one save, pick the card)
//   online    the character select: Enter (a stand-in for Supabase answered by Playwright, as tests/charsel66_enter.mjs)
//   ?oldenter=1  the old sound is reachable: online enter_world carries old: 'door_temple'; the cue itself is not synthesised
//   PORT=<n> node tests/enter_cue.mjs   (needs `python3 -m http.server <n>` in the repo root)
// Prints one line per check and "ENTER CUE: n passed, m failed"; exits 1 on any failure.

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9950);
const GAME = `http://localhost:${PORT}/index.html`;
const SB = 'http://sb.test';
const SHOTS = process.env.SHOTS || '';
const LAG = +(process.env.LAG || 600); // ms per server call
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

const { LEGAL } = await import('../js/online/legal.js').catch(() => ({ LEGAL: { version: '1' } }));
const UID = '00000000-0000-4000-8000-000000000001';
const chars = [
  { id: 'c-1', slot: 0, name: 'Ione', level: 7, exp: 10, hp: 100, mp: 50, drachma: 5, rev: 1, world: {}, appearance: { body: 'f' }, gear: null, weapon: null, portrait_png: 'x', portrait_at: new Date().toISOString(), updated_at: '2026-11-01' },
  { id: 'c-2', slot: 1, name: 'Damon', level: 3, exp: 0, hp: 100, mp: 50, drachma: 0, rev: 1, world: {}, appearance: { body: 'm' }, gear: null, weapon: null, portrait_png: 'x', portrait_at: new Date().toISOString(), updated_at: '2026-10-01' },
];
const configJs = `export const SUPABASE_URL = ${JSON.stringify(SB)}; export const SUPABASE_KEY = 'sb_publishable_test'; export const EMAIL_DOMAIN = 'players.serpents-oath.invalid';`;
const session = { access_token: 'tok', refresh_token: 'ref', expires_at: Math.floor(Date.now() / 1000) + 86400, user: { id: UID, username: 'Tester' } };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });


const HOOK = () => { const a = window.__g.audio, o = a.sfxPlay.bind(a); window.__sfx = []; a.sfxPlay = (n, v) => { window.__sfx.push(n === 'enter_world' ? 'enter_world' + (v && v.old ? ':' + v.old : '') : n); return o(n, v); }; };
const cnt = (l, n) => l.filter((x) => x.split(':')[0] === n).length;

async function onlineEnter(label, q) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript((s) => { try { localStorage.setItem('so-online-session', JSON.stringify(s)); localStorage.setItem('serpents-oath-player', JSON.stringify({ music: false, sfx: true, t: 1 })); } catch { /* */ } }, session);
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && u.hostname !== 'sb.test' && /^https?:$/.test(u.protocol), (r) => r.abort());
  await ctx.route('**/js/online/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: configJs }));
  await ctx.route(`${SB}/**`, async (route) => {
    const u = new URL(route.request().url()), p = u.pathname + u.search;
    const json = (b, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b), headers: { 'access-control-allow-origin': '*' } });
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (p.startsWith('/rest/v1/profiles')) return json([{ username: 'Tester', is_admin: false, birth_date: '1990-01-01', gender: 'female', terms_version: LEGAL.version }]);
    if (p.startsWith('/rest/v1/rpc/rt_hello')) return json({ code: 'P0001', message: 'KEY_INVALID' }, 400);
    if (p.startsWith('/rest/v1/rpc/world_clock')) return json(Date.now() / 1000);
    if (p.startsWith('/rest/v1/characters') && /id=eq/.test(p)) return json(chars.filter((c) => p.includes(c.id)));
    if (p.startsWith('/rest/v1/characters')) return json(chars);
    if (p.startsWith('/rest/v1/character_skills')) return json([]);
    return json(null);
  });
  const page = await ctx.newPage(); const errors = []; let loading = false;
  page.on('pageerror', (e) => { if (!loading) { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); } });
  await page.goto(`${GAME}?mode=online&lang=en&hour=10&still=1${q}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForSelector('#title.sanct .swin.sel [data-a=enter]', { timeout: 60000 });
  await sleep(800);
  await page.evaluate(HOOK);
  await page.click('#title .swin.sel [data-a=enter]'); loading = true;
  await sleep(4000);
  const log = await page.evaluate(() => window.__sfx), act = await page.evaluate(() => window.__g.audio.active?.length ?? -1);
  ok(`online ${label}: enter_world played exactly once`, cnt(log, 'enter_world') === 1, JSON.stringify(log));
  ok(`online ${label}: no temple door from anywhere else`, cnt(log, 'door_temple') === 0 && cnt(log, 'door') === 0, JSON.stringify(log));
  ok(`online ${label}: no page errors before the world loads`, errors.length === 0, errors[0]?.slice(0, 200) || '');
  await ctx.close(); return { log, act };
}

async function campaign(label, store, click, q = '') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(); const errors = []; let loading = false;
  page.on('pageerror', (e) => { if (!loading) { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); } });
  await page.goto(`${GAME}?lang=en&nosave=1${q}`);
  await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('serpents-oath-lang', 'en'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); }, store);
  await page.reload();
  await page.waitForSelector('#title.home .rail .li', { timeout: 60000 });
  await sleep(600);
  await page.evaluate(HOOK);
  await click(page); loading = true;
  await sleep(5000);
  const log = await page.evaluate(() => window.__sfx);
  ok(`campaign ${label}: enter_world played exactly once`, cnt(log, 'enter_world') === 1, JSON.stringify(log));
  ok(`campaign ${label}: no door sound`, !log.some((n) => /^door/.test(n)), JSON.stringify(log));
  ok(`campaign ${label}: no page errors before the world loads`, errors.length === 0, errors[0]?.slice(0, 200) || '');
  await ctx.close(); return log;
}
const rec = { v: 2, wh: 5018, hero: { level: 3 }, story: { ch: 1, done: [] }, stage: 1, flags: {}, discovered: [], pt: 600, t: Date.now() - 864e5, sum: { ch: 1, lv: 3, area: 'elaia' }, campaignDifficulty: { id: 'hero', locked: true, selectedAt: new Date().toISOString(), configVersionAtSelection: 1 } };
await campaign('New Game', {}, async (p) => { await p.click('[data-a=new]'); await p.click('.dcard[data-tier=hero]'); await p.click('.dgo'); await p.click('[data-a=dyes]'); }); // (Roy 03.12: the difficulty is chosen first)
await campaign('Continue', { 'serpents-oath-save-1': rec }, async (p) => { await p.click('[data-a=continue]'); await p.waitForSelector('.row[data-slot]', { timeout: 10000 }); await p.click('.row[data-slot]'); });
await onlineEnter('', '');
const o = await onlineEnter('?oldenter=1', '&oldenter=1');
ok('online ?oldenter=1: the cue asks for the old temple door', o.log.some((n) => n === 'enter_world:door_temple'), JSON.stringify(o.log));
await browser.close();
console.log(`ENTER CUE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
