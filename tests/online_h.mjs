// BETA ONLINE Phase H in the real game: two players online together, against a local Supabase stand-in WITH Realtime
// (server/supabase/test/stack.mjs: Supabase's Postgres, Auth, PostgREST and Realtime in docker, every migration applied,
// private channels only), in two headless Chromium contexts signed in as two different characters:
//   1. both connect; each sees the other: listed (server name), a figure in the world near the right place, the name over it
//   2. one walks: the other sees the figure walk there smoothly (interpolated, the walk animation), then stand
//   3. chat: Enter opens the field on the LEFT, typing never reaches the game (key-leak probe), Enter sends; the line is in
//      both logs, a bubble over the speaker (on both screens) that fades; rate limit, length, mutes (server)
//   4. right-click on the other player: the menu (name, Whisper); Whisper opens "/w name "; the whisper arrives, shown apart;
//      "/r" answers; "/w" typed; a "/" command reaches the dispatch point (registerCommand)
//   5. forging: a client cannot put a name on a chat line (the RPC takes none; a direct broadcast on chat:global is
//      dropped), cannot show up or move as another character (signed presence and positions), cannot register a key for a
//      character not its own
//   6. channels: a signed-in player who is not the owner cannot join another's player: topic (private or public), never
//      receives its whispers; signed out, nothing can be joined
//   7. the campaign opens no websocket (and never loads the realtime library); online play without a character stays quiet
//   8. a player who leaves is gone from the other's world
//   node tests/online_h.mjs     (env PORT, OB_PORT_BASE default 54440, OB_TAG default rt54440; REUSE=1 uses a running stack)
// Prints one line per check and "ONLINE H: n passed, m failed"; exits 1 on any failure. Screenshots: SHOTS dir (default
// the scratchpad's shots/online_h).
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStack } from '../server/supabase/test/stack.mjs';

const SCRATCH = '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad';
const PW = process.env.PW_CORE || SCRATCH + '/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 54450), BASE = +(process.env.OB_PORT_BASE || 54440), TAG = process.env.OB_TAG || 'rt54440';
const SHOTS = process.env.SHOTS || SCRATCH + '/shots/online_h';
const GAME = `http://localhost:${PORT}/index.html`;
const DOMAIN = 'players.serpents-oath.invalid';
const VENDOR = '/js/vendor/supabase-js-2.117.3.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
await mkdir(SHOTS, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, r));

// the stack (REUSE=1: one already running on BASE, e.g. node server/supabase/test/stack.mjs --realtime)
let s;
if (process.env.REUSE) {
  const PWD = 'obtest-local-only';
  const psql = (sql, { user = 'postgres' } = {}) => { const r = spawnSync('psql', ['-h', '127.0.0.1', '-p', String(BASE), '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-A', '-t', '-c', sql], { env: { ...process.env, PGPASSWORD: PWD }, encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); return r.stdout.trim(); };
  s = { url: `http://127.0.0.1:${BASE + 3}`, keys: { publishable: 'sb_publishable_localtest_0000000000000000' }, psql, stop: async () => {} };
} else s = await startStack({ base: BASE, tag: TAG, realtime: true, log: (m) => console.log('[stack]', m) });
const KEY = s.keys.publishable;
// two browsers: each player's page gets its own GPU process (one software-rendered world keeps a shared one too busy for
// a second page even to load)
const launch = () => chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const browser = await launch(), browser2 = await launch();

// ---------- accounts and characters, made the way the game makes them (Auth sign-up, rpc create_character) ----------
async function api(p, body, token, method = 'POST') {
  const r = await fetch(s.url + p, { method, headers: { apikey: KEY, 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; }
  return { ok: r.ok, status: r.status, d };
}
const LOOK = { body: 'f', hair: 'f_braids', skin: 'skin_2', outfit: 'f_white_dress', weapon: 'sword' };
async function player(username, charName, look = LOOK) {
  const email = `${username}@${DOMAIN}`, password = username + '-pass-1';
  let r = await api('/auth/v1/signup', { email, password, data: { username } });
  if (!r.d?.access_token) r = await api('/auth/v1/token?grant_type=password', { email, password });
  const d = r.d;
  let c = await api('/rest/v1/rpc/create_character', { p_name: charName, p_appearance: look }, d.access_token);
  if (!c.ok) c = { d: (await api(`/rest/v1/characters?select=*&name_norm=eq.${charName.toLowerCase()}`, undefined, d.access_token, 'GET')).d?.[0] };
  return { username, token: d.access_token, session: { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (d.expires_in || 3600), user: { id: d.user.id, username, isAdmin: false } }, ch: c.d };
}
const HERA = await player('hera_h', 'Hera'), ZEUS = await player('zeus_h', 'Kadmos', { body: 'm', hair: 'm_crop', skin: 'skin_1', outfit: 'm_dark_chiton', weapon: 'spear' }), ERIS = await player('eris_h', 'Eris');
console.log('characters', HERA.ch?.id, ZEUS.ch?.id, ERIS.ch?.id);

const configJs = `export const SUPABASE_URL = ${JSON.stringify(s.url)}; export const SUPABASE_KEY = ${JSON.stringify(KEY)}; export const EMAIL_DOMAIN = ${JSON.stringify(DOMAIN)};`;
async function newContext(who, br = browser) {
  const ctx = await br.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.route('**/js/online/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: configJs }));
  if (who) await ctx.addInitScript((sess) => { try { localStorage.setItem('so-online-session', JSON.stringify(sess)); } catch { /* */ } }, who.session);
  return ctx;
}
// both near Elaia, a few metres apart, in daylight
const PLACE = (dx, dz) => `play=1&nohow=1&nosave=1&lvl=12&story=ch2&place=elaia&dx=${dx}&dz=${dz}&hour=11&lang=en`;
// q: a dev start (?play=1...), or 'sanctuary': the real way in (the sanctuary, the first hero chosen, Enter world)
async function open(ctx, q, wait = true) {
  const page = await ctx.newPage(); const errors = [], sockets = [], reqs = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  page.on('websocket', (w) => sockets.push(w.url()));
  page.on('request', (r) => reqs.push(r.url()));
  page.on('requestfailed', (r) => console.log('  [reqfail]', r.url().slice(0, 120), r.failure()?.errorText));
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(s.url)) console.log('  [http]', r.status(), r.url().slice(s.url.length, s.url.length + 100)); });
  if (q === 'sanctuary') {
    await page.goto(`${GAME}?mode=online&lang=en&still=1&nohow=1`, { waitUntil: 'domcontentloaded', timeout: 300000 });
    await page.waitForSelector('#title.sanct .splace[data-slot="0"]', { timeout: 300000 });
    await page.click('#title .splace[data-slot="0"]'); await page.keyboard.press('Enter');
  } else await page.goto(`${GAME}?${q}`, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 480000 });
  page.on('console', (m) => { if (/online|rt|realtime|error/i.test(m.text())) console.log('  [page]', m.type(), m.text().slice(0, 300)); });
  if (wait) {
    try { await page.waitForFunction(() => window.__rt?.status === 'on' && __rt.chat, null, { timeout: 300000 }); } catch (e) {
      console.log('  rt state:', JSON.stringify(await page.evaluate(() => ({ s: window.__rt?.status, err: window.__rt?.lastError, d: window.__rt?._debug?.() })).catch((x) => String(x))).slice(0, 1500));
      console.log('  stack requests:', reqs.filter((u) => u.startsWith(s.url)).map((u) => u.slice(s.url.length, s.url.length + 80)).join(' | '));
      throw e;
    }
  }
  return { page, errors, sockets, reqs };
}
const st = (page) => page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z, paused: !!__g.paused, pause: !!document.getElementById('pause'), inv: !!__g.ui.invOpen, map: !!__g.ui.mapOpen }));
const seen = (page, id) => page.evaluate((id) => {
  const p = __rt.players().get(id), e = __rt.playerEntity(id), a = __rt.layer.avatars.get(id);
  const tag = document.querySelector(`.rt-tag[data-id="${id}"]`);
  return p ? { name: p.name, level: p.level, x: p.x, z: p.z, anim: p.anim, zone: p.zone, shown: !!e, ex: e?.position.x, ez: e?.position.z, moving: !!a?.anim.moving,
    tag: tag && !tag.hidden ? tag.querySelector('.rt-name').textContent : null, bub: tag?.querySelector('.rt-bub:not([hidden])')?.textContent || null } : null;
}, id);
const probe = (page) => page.evaluate(() => { window.__leak = []; for (const t of [window, document]) for (const ty of ['keydown', 'keyup']) t.addEventListener(ty, (e) => window.__leak.push(ty + ':' + e.code)); });
const leaked = (page) => page.evaluate(() => { const l = window.__leak.slice(); window.__leak.length = 0; return l; });
const log = (page) => page.evaluate(() => [...document.querySelectorAll('#rt-chat .rt-l')].map((li) => li.className.replace('rt-l ', '') + '|' + li.textContent));
const shot = async (page, name) => { try { await page.screenshot({ path: path.join(SHOTS, name), timeout: 240000 }); console.log('shot', path.join(SHOTS, name)); } catch (e) { console.log('shot failed', name, e.message.split('\n')[0]); } };
// (every wait x SLOWK, default 3: a machine busy with other software-rendered games answers slowly; a pass is never slower)
const SLOWK = +(process.env.SLOWK || 3);
async function until(page, fn, arg, ms = 20000) { try { await page.waitForFunction(fn, arg, { timeout: ms * SLOWK, polling: 200 }); return true; } catch { return false; } }

try {
  // ============================================================== 7a. the campaign: no socket, no library
  {
    const ctx = await newContext(HERA);
    const c = await open(ctx, PLACE(40, 10) + '&mode=campaign', false);
    await sleep(6000);
    ok('campaign: no websocket at all (signed in on this browser, all the same)', c.sockets.length === 0, c.sockets.join());
    ok('campaign: the realtime library and the online layer are never loaded', !c.reqs.some((u) => u.includes('/js/vendor/') || u.includes('/online/layer.js') || u.includes('/online/realtime.js')) && await c.page.evaluate(() => !window.__rt));
    ok('campaign: no page errors', !c.errors.length, c.errors[0]?.slice(0, 160));
    await ctx.close();
  }

  // ============================================================== 1. two players connect and see each other
  const ctxA = await newContext(HERA), ctxB = await newContext(ZEUS, browser2);
  // one after the other: two software-rendered worlds loading at once starve each other's main thread
  const A = await open(ctxA, 'sanctuary'), B = await open(ctxB, 'sanctuary');
  // both new heroes start on the same spot by the hamlet near Elaia (play.js onlineSpawn): Kadmos steps 4 m aside
  await B.page.evaluate(() => { const p = __g.player; p.pos.x += 3; p.pos.z += 2; p.snapGround?.(); });
  ok('connect: entered through the sanctuary (Enter world), the world clock\'s game', await A.page.evaluate(() => !!__g.onlineChar && !!__g.online));
  ok('connect: both online, each as its own character', (await A.page.evaluate(() => __rt.meId())) === HERA.ch.id && (await B.page.evaluate(() => __rt.meId())) === ZEUS.ch.id);
  ok('connect: one websocket each, to /realtime/v1', A.sockets.length === 1 && /\/realtime\/v1\/websocket/.test(A.sockets[0]) && B.sockets.length === 1, A.sockets.join());
  const bothSee = await until(A.page, (id) => __rt.playerEntity(id), ZEUS.ch.id, 30000) && await until(B.page, (id) => __rt.playerEntity(id), HERA.ch.id, 30000);
  let a = await seen(A.page, ZEUS.ch.id), b = await seen(B.page, HERA.ch.id);
  const pB = await st(B.page), pA = await st(A.page);
  ok('see: each lists the other with the server\'s name and level', a?.name === 'Kadmos' && b?.name === 'Hera' && a.level === 1, JSON.stringify({ a, b }));
  ok('see: the other stands in my world where they really are (< 1 m)', bothSee && Math.hypot(a.ex - pB.x, a.ez - pB.z) < 1 && Math.hypot(b.ex - pA.x, b.ez - pA.z) < 1, JSON.stringify({ a, pB }));
  // (Roy 28.10 "each other's HP", js/online/overhead.js: a non-member shows a quiet HP bar too, without the party's green)
  ok('see: the name and a quiet HP bar over the other\'s head (no party look, no level)', a.tag === 'Kadmos' && b.tag === 'Hera' && await A.page.evaluate((id) => { const e = document.querySelector(`.rt-tag[data-id="${id}"]`); return !e.querySelector('.rt-hp').hidden && !e.classList.contains('party') && !/\d/.test(e.querySelector('.rt-line').textContent); }, ZEUS.ch.id));
  ok('see: the zone is the overworld cell, the same for both', /^w\.\d+\.\d+$/.test(a.zone) && a.zone === b.zone, a.zone);
  const api1 = await A.page.evaluate((id) => { const p = __rt.players().get(id); return Object.keys(p).filter((k) => ['character_id', 'name', 'level', 'weapon', 'appearance', 'zone', 'x', 'z', 'ry', 'anim', 'hp', 'maxHp', 'party_id', 'guild_id', 'guild_emblem'].includes(k)).length; }, ZEUS.ch.id);
  ok('api: players() entries carry every field of the contract', api1 === 15, String(api1));
  ok('api: the other\'s look and weapon come through (a man with a spear)', a && await A.page.evaluate((id) => { const p = __rt.players().get(id); return p.appearance.body === 'm' && /spear/.test(__rt.layer.avatars.get(id).weapon); }, ZEUS.ch.id));

  // ============================================================== 2. one walks, the other sees it
  {
    // A records, every frame, where it draws Kadmos (so the check does not depend on how often this test can look)
    await A.page.evaluate((id) => {
      window.__trk = []; window.__trkStop = false;
      const f = () => { const e = __rt.playerEntity(id), av = __rt.layer.avatars.get(id); if (e) __trk.push([performance.now(), e.position.x, e.position.z, !!av?.anim.moving]); if (!__trkStop) requestAnimationFrame(f); };
      f();
    }, ZEUS.ch.id);
    const from = await seen(A.page, ZEUS.ch.id), start = await st(B.page);
    await B.page.bringToFront();
    await B.page.keyboard.down('KeyD');
    // walk until Kadmos has really gone 5 m (a loaded machine runs few frames a second)
    for (let i = 0; i < 120; i++) { await sleep(250); const p = await st(B.page); if (Math.hypot(p.x - start.x, p.z - start.z) > 5) break; }
    await B.page.keyboard.up('KeyD');
    const real = await st(B.page);
    const caught = await until(A.page, ({ id, x, z }) => { const e = __rt.playerEntity(id); return e && Math.hypot(e.position.x - x, e.position.z - z) < .6 && !__rt.layer.avatars.get(id).anim.moving; }, { id: ZEUS.ch.id, x: real.x, z: real.z }, 20000);
    const trk = await A.page.evaluate(() => { window.__trkStop = true; return window.__trk; });
    const to = await seen(A.page, ZEUS.ch.id);
    const dist = Math.hypot(to.ex - from.ex, to.ez - from.ez);
    ok('walk: the other sees the figure cross the ground (> 3 m)', dist > 3, dist.toFixed(2));
    ok('walk: it ends where the walker really stopped (< 0.6 m)', caught, JSON.stringify({ to, real }));
    const steps = trk.slice(1).map((v, i) => ({ d: Math.hypot(v[1] - trk[i][1], v[2] - trk[i][2]), dt: (v[0] - trk[i][0]) / 1000 }));
    const movingFrames = steps.filter((x) => x.d > .005).length, fastest = Math.max(...steps.map((x) => x.d / Math.max(x.dt, 1 / 120)));
    ok('walk: smooth: drawn moving over many frames, never faster than a run (no jumps)', movingFrames >= 6 && fastest < 14, `${movingFrames} moving frames of ${steps.length}, fastest ${fastest.toFixed(1)} m/s`);
    ok('walk: the figure walks (its legs animate) while moving, and stands after', trk.some((v) => v[3]) && !to.moving && to.anim === 'idle', JSON.stringify(to.anim));
  }

  // ============================================================== 3. chat
  {
    await A.page.bringToFront();
    await probe(A.page);
    const before = await st(A.page);
    await A.page.keyboard.press('Enter'); await sleep(250);
    const opened = await A.page.evaluate(() => { const f = document.querySelector('#rt-chat .rt-entry input'), r = f?.getBoundingClientRect(); return { focus: document.activeElement === f, left: r?.left, right: r?.right, w: innerWidth, open: __rt.chat.isOpen }; });
    ok('chat: Enter opens the field, focused, on the left of the screen', opened.open && opened.focus && opened.right < opened.w / 2, JSON.stringify(opened));
    const text = 'Hello Kadmos WASD 12345 QERFXZ PGB IMK';
    await A.page.keyboard.type(text, { delay: 15 });
    await A.page.keyboard.press('Tab'); await A.page.keyboard.press('Escape');
    const mid = await st(A.page);
    const lk = await leaked(A.page);
    ok('chat: no key event reached the game\'s listeners while typing (input.js, main.js)', lk.length === 0, lk.slice(0, 8).join());
    ok('chat: she did not move, no pause, satchel, map or window opened', Math.hypot(mid.x - before.x, mid.z - before.z) < .01 && !mid.pause && !mid.inv && !mid.map && !mid.paused, JSON.stringify({ before, mid }));
    ok('chat: Esc closed only the field (no pause menu)', !(await A.page.evaluate(() => __rt.chat.isOpen)) && !mid.pause);
    await A.page.keyboard.press('Enter'); await sleep(200);
    await A.page.keyboard.type(text, { delay: 10 });
    // the bubbles are watched for from before the send (they last a few seconds; a loaded machine looks slowly)
    const bubble = (page, sel) => page.waitForFunction((sel) => { const b = document.querySelector(sel); if (!b || b.hidden) return null; const r = b.getBoundingClientRect(); return r.width ? { text: b.querySelector('span').textContent, w: r.width, h: r.height } : null; }, sel, { timeout: 20000, polling: 'raf' }).then((h) => h.jsonValue(), () => null);
    const bubBP = bubble(B.page, `.rt-tag[data-id="${HERA.ch.id}"] .rt-bub`), bubAP = bubble(A.page, '.rt-tag.me .rt-bub');
    await A.page.keyboard.press('Enter');
    const gotB = await until(B.page, (t) => [...document.querySelectorAll('#rt-chat .rt-l.say')].some((li) => li.textContent === 'Hera: ' + t), text, 10000);
    ok('chat: the second Enter sends; the other\'s log has "Hera: ..."', gotB, (await log(B.page)).slice(-3).join(' / '));
    ok('chat: the field closed after sending', !(await A.page.evaluate(() => __rt.chat.isOpen)));
    ok('chat: my own log has my line too (marked as mine)', await until(A.page, (t) => [...document.querySelectorAll('#rt-chat .rt-l.say.mine')].some((li) => li.textContent.endsWith(t)), text, 8000));
    const [bubB, bubA] = await Promise.all([bubBP, bubAP]);
    ok('bubble: over the speaker on the other\'s screen, and over me on mine', bubB?.text === text && bubA?.text === text, JSON.stringify({ bubB, bubA }));
    ok('bubble: small (under 200 x 70 px)', bubB && bubB.w <= 200 && bubB.h <= 70, JSON.stringify(bubB));
    ok('bubble: gone after a few seconds', await until(B.page, (id) => document.querySelector(`.rt-tag[data-id="${id}"] .rt-bub`)?.hidden, HERA.ch.id, 20000));
    // for the picture: a bubble that stays while the (slow, software-rendered) screenshot is taken
    await B.page.evaluate(async () => { const m = await import('./js/online/overhead.js'); m.OH.bubbleMin = m.OH.bubbleMax = 600000; });
    await A.page.evaluate(() => __rt.rpc('chat_send', { p_channel: 'global', p_text: 'Χαίρε! Shall we head for Elaia?' }));
    await until(B.page, (id) => !document.querySelector(`.rt-tag[data-id="${id}"] .rt-bub`)?.hidden, HERA.ch.id, 20000);
    await shot(B.page, 'h_chat_bubble_B.png');
    await B.page.evaluate(async () => { const m = await import('./js/online/overhead.js'); m.OH.bubbleMin = 4200; m.OH.bubbleMax = 9000; for (const T of __rt.layer.overhead.tags.values()) if (T.bubT) T.bubT = performance.now(); });
    await sleep(8500); // (the burst window of the rate limit passes)
    // the server's rules
    const long = await A.page.evaluate(() => __rt.rpc('chat_send', { p_channel: 'global', p_text: 'x'.repeat(201) }).then(() => 'sent', (e) => e.code));
    ok('server: a line over 200 characters is refused (CHAT_LENGTH)', long === 'CHAT_LENGTH', long);
    const burst = await A.page.evaluate(async () => { const out = []; for (let i = 0; i < 7; i++) out.push(await __rt.rpc('chat_send', { p_channel: 'global', p_text: 'spam ' + i }).then(() => 'ok', (e) => e.code)); return out; });
    ok('server: a burst is rate-limited per account (CHAT_RATE)', burst.includes('CHAT_RATE') && burst[0] === 'ok', burst.join());
    await A.page.keyboard.press('Enter'); await A.page.keyboard.type('one more'); await A.page.keyboard.press('Enter');
    ok('chat: the limit is said in the log, plainly', await until(A.page, () => [...document.querySelectorAll('#rt-chat .rt-l.sys.bad')].some((li) => /Slow down/.test(li.textContent)), null, 6000));
    s.psql(`insert into private.chat_mutes (account_id, until, reason) values ('${ERIS.session.user.id}', now() + interval '1 hour', 'test') on conflict (account_id) do update set until = excluded.until`, { user: 'postgres' });
    await api('/rest/v1/rpc/rt_hello', { p_character: ERIS.ch.id, p_key: 'A'.repeat(87) }, ERIS.token);
    const muted = await api('/rest/v1/rpc/chat_send', { p_channel: 'global', p_text: 'let me speak' }, ERIS.token);
    ok('server: a muted account cannot speak (MUTED)', !muted.ok && muted.d?.message === 'MUTED', JSON.stringify(muted.d));
  }

  // ============================================================== 4. the right-click menu, whispers, commands
  {
    await sleep(8500); // (past the burst window)
    await B.page.bringToFront();
    const pos = await B.page.evaluate((id) => { const o = __rt.playerEntity(id); const v = o.position.clone(); v.y += 1.1; v.project(__g.R.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, HERA.ch.id);
    await B.page.mouse.move(pos.x, pos.y); await B.page.mouse.down({ button: 'right' }); await B.page.mouse.up({ button: 'right' }); await sleep(250);
    const menu = await B.page.evaluate(() => { const m = document.getElementById('rt-pmenu'); return m && { head: m.querySelector('.rt-pm-head b').textContent, items: [...m.querySelectorAll('button')].map((b) => b.textContent), block: __g.player.block }; });
    ok('menu: right-click on the other player opens it, with the name and Whisper', menu?.head === 'Hera' && menu.items.includes('Whisper'), JSON.stringify(menu));
    ok('menu: the right button did not raise her shield', menu && !menu.block);
    await shot(B.page, 'h_menu_B.png');
    await B.page.click('#rt-pmenu [data-a=whisper]', { timeout: 120000 }); await sleep(200);
    const pre = await B.page.evaluate(() => ({ v: document.querySelector('#rt-chat input').value, chan: document.querySelector('#rt-chat .rt-chan').textContent, open: __rt.chat.isOpen }));
    ok('menu: Whisper opens the chat with "/w Hera "', pre.open && pre.v === '/w Hera ' && /Whisper/.test(pre.chan), JSON.stringify(pre));
    await B.page.keyboard.type('a secret for you'); await B.page.keyboard.press('Enter');
    const gotW = await until(A.page, () => [...document.querySelectorAll('#rt-chat .rt-l.wh.in')].some((li) => /Kadmos/.test(li.textContent) && /a secret for you/.test(li.textContent)), null, 8000);
    ok('whisper: it reaches Hera, shown apart (From Kadmos)', gotW, (await log(A.page)).slice(-2).join(' / '));
    ok('whisper: Kadmos\'s log shows "To Hera"', await until(B.page, () => [...document.querySelectorAll('#rt-chat .rt-l.wh.out')].some((li) => /Hera/.test(li.textContent)), null, 5000));
    ok('whisper: no bubble for a whisper', !(await seen(A.page, ZEUS.ch.id)).bub);
    await A.page.bringToFront();
    await A.page.keyboard.press('Enter'); await A.page.keyboard.type('/r got it'); await A.page.keyboard.press('Enter');
    ok('whisper: "/r" answers the last whisper', await until(B.page, () => [...document.querySelectorAll('#rt-chat .rt-l.wh.in')].some((li) => /got it/.test(li.textContent)), null, 8000));
    await A.page.keyboard.press('Enter'); await A.page.keyboard.type('/w kadmos typed by hand'); await A.page.keyboard.press('Enter');
    ok('whisper: "/w name text" typed (any case of the name)', await until(B.page, () => [...document.querySelectorAll('#rt-chat .rt-l.wh.in')].some((li) => /typed by hand/.test(li.textContent)), null, 8000));
    await A.page.keyboard.press('Enter'); await A.page.keyboard.type('/w Nobody hello'); await A.page.keyboard.press('Enter');
    ok('whisper: to a name that does not exist, the log says so', await until(A.page, () => [...document.querySelectorAll('#rt-chat .rt-l.sys.bad')].some((li) => /no character by that name/i.test(li.textContent)), null, 6000));
    await A.page.evaluate(() => { window.__cmd = null; __rt.chat.registerCommand('roll', (c) => { window.__cmd = c.args; }); });
    await A.page.keyboard.press('Enter'); await A.page.keyboard.type('/roll 1d20'); await A.page.keyboard.press('Enter'); await sleep(200);
    ok('commands: a "/" line reaches the registered handler, and is not sent as chat', (await A.page.evaluate(() => window.__cmd)) === '1d20' && !(await log(B.page)).some((l) => /roll/.test(l)));
    // ("/?" itself is a command now: js/admindrop.js lists the codes and commands with it, Roy 29.10)
    await A.page.keyboard.press('Enter'); await A.page.keyboard.type('/nosuchthing'); await A.page.keyboard.press('Enter');
    ok('commands: an unknown one is answered in the log', await until(A.page, () => [...document.querySelectorAll('#rt-chat .rt-l.sys.bad')].some((li) => /No such command/.test(li.textContent)), null, 4000));
    // the picture: the chat open (the whole log shows while it is; closed, lines fade after 30 s), a whisper half typed
    await A.page.keyboard.press('Enter'); await A.page.keyboard.type('/w Kadmos see you at the well');
    await shot(A.page, 'h_chat_log_A.png');
    await A.page.keyboard.press('Escape');
  }

  // ============================================================== 4b. party HP bars and the guild emblem over heads (social)
  {
    const tagOf = (page, id) => page.evaluate((id) => { const e = document.querySelector(`.rt-tag[data-id="${id}"]`); return e && { shown: !e.hidden, name: e.querySelector('.rt-name').textContent, hp: !e.querySelector('.rt-hp').hidden, party: e.classList.contains('party'), w: e.querySelector('.rt-hp i').style.width, emb: !e.querySelector('.rt-emb').hidden && /^url\("data:image\/png/.test(e.querySelector('.rt-emb').style.backgroundImage), guild: e.querySelector('.rt-guild').hidden ? '' : e.querySelector('.rt-guild').textContent }; }, id);
    const refresh = (page) => page.evaluate(() => window.__social?.refresh());
    let a0 = await tagOf(A.page, ZEUS.ch.id), b0 = await tagOf(B.page, HERA.ch.id);
    ok('party: not in a party, the other\'s quiet HP bar only (no party look)', a0 && a0.hp && !a0.party && b0 && b0.hp && !b0.party, JSON.stringify({ a0, b0 }));
    // Hera asks Kadmos to her party; he accepts (the social RPCs, as the windows send them)
    const inv = await api('/rest/v1/rpc/party_invite', { p_char: HERA.ch.id, p_name: 'Kadmos' }, HERA.token);
    const acc = await api('/rest/v1/rpc/invite_answer', { p_char: ZEUS.ch.id, p_invite: inv.d?.invite_id, p_accept: true }, ZEUS.token);
    ok('party: formed on the server', inv.ok && acc.ok, JSON.stringify({ inv: inv.d, acc: acc.d }));
    await refresh(A.page); await refresh(B.page);
    const hpA = await until(A.page, (id) => { const e = document.querySelector(`.rt-tag[data-id="${id}"]`); return e && !e.hidden && !e.querySelector('.rt-hp').hidden && parseFloat(e.querySelector('.rt-hp i').style.width) > 0; }, ZEUS.ch.id, 20000);
    const hpB = await until(B.page, (id) => { const e = document.querySelector(`.rt-tag[data-id="${id}"]`); return e && !e.hidden && !e.querySelector('.rt-hp').hidden; }, HERA.ch.id, 20000);
    a0 = await tagOf(A.page, ZEUS.ch.id); b0 = await tagOf(B.page, HERA.ch.id);
    ok('party: each sees the other\'s HP bar under the name (full: 100%)', hpA && hpB && parseFloat(a0.w) === 100, JSON.stringify({ a0, b0 }));
    // Hera is hurt: Kadmos sees her bar drop (her hp goes out with her position)
    await A.page.evaluate(() => { __g.hero.hp = Math.round(__g.hero.maxHp * .4); });
    ok('party: her HP over her head follows (40%)', await until(B.page, (id) => Math.abs(parseFloat(document.querySelector(`.rt-tag[data-id="${id}"] .rt-hp i`).style.width) - 40) < 1.5, HERA.ch.id, 20000), JSON.stringify(await tagOf(B.page, HERA.ch.id)));
    // a guild for Hera, with an emblem drawn in her page (32 x 32): Kadmos sees the emblem and the name beside hers
    const em = await A.page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.fillStyle = '#142d63'; x.fillRect(0, 0, 32, 32); x.fillStyle = '#f6d67a'; x.fillRect(6, 14, 20, 4); x.fillRect(14, 6, 4, 20); return c.toDataURL('image/png').split(',')[1]; });
    s.psql(`update public.characters set drachma = 900 where id = '${HERA.ch.id}'`);
    const gc = await api('/rest/v1/rpc/guild_create', { p_char: HERA.ch.id, p_name: 'Golden Fleece', p_emblem: em }, HERA.token);
    ok('guild: Hera founds Golden Fleece with an emblem (server)', gc.ok, JSON.stringify(gc.d));
    await refresh(A.page);
    await A.page.evaluate(() => __rt.setMyState({ guild_id: __social.state()?.guild?.id || null })); // (what social tells the others; the emblem itself comes from the server)
    const embB = await until(B.page, (id) => { const e = document.querySelector(`.rt-tag[data-id="${id}"]`); return e && !e.querySelector('.rt-emb').hidden && /Golden Fleece/.test(e.querySelector('.rt-guild').textContent); }, HERA.ch.id, 30000);
    b0 = await tagOf(B.page, HERA.ch.id);
    ok('guild: Kadmos sees her emblem before her name and "Golden Fleece" after it (from the server, not her message)', embB && b0.emb && b0.guild === 'Golden Fleece' && b0.name === 'Hera', JSON.stringify(b0));
    ok('guild: players() carries the server\'s guild for her', await B.page.evaluate((id) => { const p = __rt.players().get(id); return p.guild_name === 'Golden Fleece' && /^data:image\/png;base64,/.test(p.guild_emblem); }, HERA.ch.id));
    const mineA = await A.page.evaluate(() => { const e = document.querySelector('.rt-tag.me'); return e && { line: getComputedStyle(e.querySelector('.rt-line')).display !== 'none', emb: !e.querySelector('.rt-emb').hidden }; });
    ok('guild: over herself, her emblem and guild too (as the others see them)', mineA?.line && mineA.emb, JSON.stringify(mineA));
    await B.page.bringToFront();
    await shot(B.page, 'h_party_guild_B.png');
    // she leaves the party: the bar goes, the name (and emblem) stay
    await api('/rest/v1/rpc/party_leave', { p_char: HERA.ch.id }, HERA.token);
    await refresh(A.page); await refresh(B.page);
    ok('party: out of the party again, the party look goes (a non-member keeps only the quiet bar)', await until(B.page, (id) => { const e = document.querySelector(`.rt-tag[data-id="${id}"]`); return e && !e.classList.contains('party') && !e.querySelector('.rt-hp').hidden; }, HERA.ch.id, 20000) && await until(A.page, (id) => { const e = document.querySelector(`.rt-tag[data-id="${id}"]`); return e && !e.classList.contains('party') && !e.querySelector('.rt-hp').hidden; }, ZEUS.ch.id, 20000));
    await A.page.evaluate(() => { __g.hero.hp = __g.hero.maxHp; });
  }

  // ============================================================== 5. forging
  {
    const noName = await api('/rest/v1/rpc/chat_send', { p_channel: 'global', p_text: 'as zeus', p_name: 'Kadmos' }, ERIS.token);
    ok('forge: chat_send takes no name (a call with one is refused)', !noName.ok && noName.status === 404, `${noName.status}`);
    const hello = await api('/rest/v1/rpc/rt_hello', { p_character: ZEUS.ch.id, p_key: 'B'.repeat(87) }, ERIS.token);
    ok('forge: no one can register a key for a character not their own', !hello.ok && hello.d?.message === 'NOT_FOUND', JSON.stringify(hello.d));
    // Eris, signed in, on her own raw socket in Hera's page: a direct broadcast on chat:global, a presence and a position as Kadmos
    const zoneB = (await seen(A.page, ZEUS.ch.id)).zone;
    const before = await seen(A.page, ZEUS.ch.id);
    const forged = await A.page.evaluate(async ({ url, key, token, zeus, zone, vendor, at }) => {
      const sb = (await import(vendor)).default;
      const c = new sb.RealtimeClient(url + '/realtime/v1', { params: { apikey: key }, accessToken: async () => token }); await c.setAuth(token);
      const join = (topic, cfg = {}) => new Promise((res) => { const ch = c.channel(topic, { config: { private: true, ...cfg } }); ch.subscribe((st) => { if (st !== 'SUBSCRIBED' && st !== 'CHANNEL_ERROR') return; res({ ch, st }); }); setTimeout(() => res({ ch, st: 'TIMEOUT' }), 8000); });
      const chat = await join('chat:global');
      const r1 = await chat.ch.send({ type: 'broadcast', event: 'msg', payload: { c: zeus, n: 'Kadmos', text: 'FORGED LINE', ch: 'global', at: Date.now() } });
      const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
      const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const sign = async (o) => { const d = JSON.stringify(o); return { d, s: b64(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(d)))) }; };
      const w = await join('world', { presence: { key: zeus, enabled: true } });
      await w.ch.track({ c: zeus, ...(await sign({ c: zeus, t: at, z: zone, sl: { level: 300 } })) });
      const z = await join('zone:' + zone);
      for (let q = 0; q < 6; q++) { await z.ch.send({ type: 'broadcast', event: 'st', payload: { c: zeus, ...(await sign({ c: zeus, q: 1e9 + q, t: at + q, x: 0, y: 0, z: 0, r: 0, a: 'run', h: 1, m: 1, k: 0, zn: zone })) } }); await new Promise((r) => setTimeout(r, 120)); }
      window.__eris = c;
      return { chat: chat.st, world: w.st, zone: z.st, r1 };
    }, { url: s.url, key: KEY, token: ERIS.token, zeus: ZEUS.ch.id, zone: zoneB, vendor: VENDOR, at: Date.now() + 5000 });
    await sleep(2500);
    const after = await seen(A.page, ZEUS.ch.id), list = await A.page.evaluate(() => [...__rt.players().values()].map((p) => p.name));
    ok('forge: a direct broadcast on chat:global never shows (Realtime drops it: players may not write there)', !(await log(A.page)).some((l) => /FORGED/.test(l)) && !(await log(B.page)).some((l) => /FORGED/.test(l)), JSON.stringify(forged));
    ok('forge: a presence and positions signed by another key do not move or change Kadmos', Math.hypot(after.ex - before.ex, after.ez - before.ez) < .5 && after.level === 1 && list.filter((n) => n === 'Kadmos').length === 1, JSON.stringify({ before, after, list }));
    await A.page.evaluate(() => window.__eris?.disconnect());
  }

  // ============================================================== 6. channels
  {
    const r = await A.page.evaluate(async ({ url, key, eris, zeus, vendor }) => {
      const sb = (await import(vendor)).default;
      const mk = async (tok) => { const c = new sb.RealtimeClient(url + '/realtime/v1', { params: { apikey: key }, accessToken: async () => tok }); if (tok) await c.setAuth(tok); return c; };
      const join = (c, topic, priv, got) => new Promise((res) => { const ch = c.channel(topic, { config: { private: priv } }); ch.on('broadcast', { event: '*' }, (m) => got.push(m.event)); ch.subscribe((st) => res(st)); setTimeout(() => res('TIMEOUT'), 8000); });
      const got = [], ce = await mk(eris), ca = await mk(null), cp = await mk(eris);
      const out = { priv: await join(ce, 'player:' + zeus, true, got), pub: await join(cp, 'player:' + zeus, false, got), anonWorld: await join(ca, 'world', true, got), anonChat: await join(await mk(null), 'chat:global', true, got), own: await join(await mk(eris), 'player:' + '00000000-0000-0000-0000-000000000000', true, got) };
      window.__snoop = { got, cs: [ce, ca, cp] };
      return out;
    }, { url: s.url, key: KEY, eris: ERIS.token, zeus: ZEUS.ch.id, vendor: VENDOR });
    ok('channels: Eris cannot join Kadmos\'s player: topic (private)', r.priv === 'CHANNEL_ERROR', r.priv);
    ok('channels: nor as a public channel (private channels only)', r.pub === 'CHANNEL_ERROR', r.pub);
    ok('channels: signed out, not even world or chat:global', r.anonWorld === 'CHANNEL_ERROR' && r.anonChat === 'CHANNEL_ERROR', JSON.stringify(r));
    await A.page.evaluate(() => __rt.rpc('whisper', { p_to_name: 'Kadmos', p_text: 'only for Kadmos' }));
    await sleep(2000);
    const snooped = await A.page.evaluate(() => { const g2 = window.__snoop.got.slice(); for (const c of window.__snoop.cs) c.disconnect(); return g2; });
    ok('channels: a whisper reaches its owner only', snooped.length === 0 && await until(B.page, () => [...document.querySelectorAll('#rt-chat .rt-l.wh.in')].some((li) => /only for Kadmos/.test(li.textContent)), null, 5000), snooped.join());
  }

  // ============================================================== 7b. online play without a character: quiet
  {
    const fresh = await (async () => { const email = `loner_h@${DOMAIN}`, password = 'loner_h-pass-1'; let r = await api('/auth/v1/signup', { email, password, data: { username: 'loner_h' } }); if (!r.d?.access_token) r = await api('/auth/v1/token?grant_type=password', { email, password }); return { session: { access_token: r.d.access_token, refresh_token: r.d.refresh_token, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: r.d.user.id, username: 'loner_h' } } }; })();
    const br3 = await launch(), ctx = await newContext(fresh, br3); // (a browser of its own, as above)
    const c = await open(ctx, PLACE(10, 10) + '&mode=online', false);
    await until(c.page, () => window.__rt?.lastError === 'NO_CHARACTER', null, 180000); await sleep(3000);
    ok('online, no character yet: no socket, no error, no toast loop', c.sockets.length === 0 && !c.errors.length && (await c.page.evaluate(() => window.__rt?.lastError)) === 'NO_CHARACTER', JSON.stringify({ s: c.sockets, e: c.errors[0] }));
    await ctx.close(); await br3.close();
  }

  // ============================================================== 8. leaving
  {
    ok('no page errors in either game', !A.errors.length && !B.errors.length, (A.errors[0] || B.errors[0] || '').slice(0, 200));
    await B.page.close();
    ok('leave: the one who left is gone from the other\'s list and world', await until(A.page, (id) => !__rt.players().has(id) && !__rt.playerEntity(id) && !document.querySelector(`.rt-tag[data-id="${id}"]:not([hidden])`), ZEUS.ch.id, 20000));
  }
  await ctxA.close(); await ctxB.close();
} catch (e) {
  fail++; console.log('FAIL  (crashed) ' + (e.stack || e));
} finally {
  await browser.close(); await browser2.close(); await s.stop(); srv.close();
}
console.log(`ONLINE H: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
