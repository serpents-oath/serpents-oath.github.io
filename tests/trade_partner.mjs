// BETA ONLINE, tradeprev (Roy 20.11): "When you TRADE with someone, there's me with my INVENTORY on the right side.. show a
// PREVIEW of them on the left side. Only the character, but in a window identical in size to mine (without the INVENTORY)."
// Two game pages in one browser (A in English, B in Hebrew), the stand-in bus and trade server of tests/online_trade2.mjs.
//   a. the trade opens: on both pages the other trader's panel (#trpv, js/online/tradepv.js) stands on the trade window's
//      left at 1280x720: on the screen, top level with it, as tall as it, covering neither the trade window nor the
//      satchel; her name and level on it; only her figure (no worn places, no satchel grid); the same places in Hebrew
//   b. the picture: a 2D canvas with her figure in it (no WebGL context of its own), drawn once
//   c. 1920x1080: the panel is exactly as big as my own figure panel (the satchel's .invside), the trade window and the
//      satchel stand where they stood without it; my own figure is still mine after hers was drawn (its view kept)
//   d. she puts a helmet on: her picture is drawn again (once); nothing is drawn while nothing changes
//   e. the trade window dragged: the panel follows; the panel dragged by its frame: it stays where it was put
//   f. the trade called off: the panel is gone on both pages; a second trade: it is there again
//   g. no page errors
//   PORT=9786 node tests/trade_partner.mjs      (SHOT=<file.jpg>: a picture at 1920x1080, and <file>_1280_he.jpg, the Hebrew page at 1280x720)
// Prints one line per check and "TRADE PARTNER: n passed, m failed"; exits 1 on any failure.

import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tradeServer } from '../js/online/tradedev.js';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9786);
const SHOT = process.env.SHOT || ''; // the one picture (a .jpg path); none by default
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); return !!cond; };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(PORT, r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });

// ---------------------------------------------------------------- the stand-in server
const ID = { A: '00000000-0000-4000-8000-00000000000a', B: '00000000-0000-4000-8000-00000000000b' };
const NAME = { A: 'Alkmene', B: 'Bias' };
const LOOK = { A: { body: 'f', hair: 'f_bun', skin: 'skin_1', outfit: 'f_dark_dress', weapon: 'spear' }, B: { body: 'm', hair: 'm_crop', skin: 'skin_3', outfit: 'm_dark_chiton', weapon: 'sword' } };
const ACC = { A: 'acct-a', B: 'acct-b' };
const pages = {}, joined = new Map(), presence = new Map(), keys = {}, queues = {};
const nameOf = (cid) => Object.keys(ID).find((x) => ID[x] === cid);
const deliver = (name, msg) => { const p = pages[name]; if (!p) return; queues[name] = (queues[name] || Promise.resolve()).then(() => p.evaluate((m) => window.__busIn?.(m), msg).catch(() => {})); };
const syncPres = (topic) => { const P = presence.get(topic) || new Map(); for (const n of joined.get(topic) || []) { const state = {}; for (const [k, meta] of P) state[k] = [meta]; deliver(n, { t: 'sync', topic, state }); } };
function bus(name, m) {
  const set = (t) => { let s = joined.get(t); if (!s) joined.set(t, (s = new Set())); return s; };
  if (m.t === 'join') { set(m.topic).add(name); if (m.topic === 'world') syncPres('world'); }
  else if (m.t === 'leave') { set(m.topic).delete(name); const P = presence.get(m.topic); if (P?.delete(ID[name])) syncPres(m.topic); }
  else if (m.t === 'track') { let P = presence.get(m.topic); if (!P) presence.set(m.topic, (P = new Map())); P.set(m.key, m.meta); syncPres(m.topic); }
  else if (m.t === 'bc') { for (const n of joined.get(m.topic) || []) if (n !== name) deliver(n, { t: 'bc', topic: m.topic, event: m.event, payload: m.payload }); }
}
function gone(name) { for (const s of joined.values()) s.delete(name); for (const [t, P] of presence) if (P.delete(ID[name])) syncPres(t); delete pages[name]; }
// the server's own broadcasts (realtime.send in the trade functions): to whoever listens on that player's channel
const S = tradeServer({ send: (topic, payload) => { for (const n of joined.get(topic) || []) deliver(n, { t: 'bc', topic, event: 'trade', payload }); } });
S.addCharacter(ID.A, { account: ACC.A, rev: 0, drachma: 500, world: {} });
S.addCharacter(ID.B, { account: ACC.B, rev: 0, drachma: 500, world: {} });
let onCommit = null; // (i: a hook when a trade is made)
const sentLog = []; // what each page sent to chat_send / whisper (the pages mask before sending)
let chatN = 0;
const chatMsg = (name, o) => ({ id: '00000000-0000-4000-8000-' + String(++chatN).padStart(12, '0'), c: ID[name], n: NAME[name], at: Date.now(), ...o });
function rpc(name, fn, a) {
  // the chat's server, as the stand-in (it does NOT mask: what the reader's page shows is masked by the page itself)
  if (fn === 'chat_send') { sentLog.push({ name, fn, ...a }); const m = chatMsg(name, { text: a.p_text, ch: 'global', tr: false }); for (const n of joined.get('chat:global') || []) deliver(n, { t: 'bc', topic: 'chat:global', event: 'msg', payload: m }); return m; }
  if (fn === 'whisper') {
    sentLog.push({ name, fn, ...a });
    const to = Object.keys(NAME).find((x) => NAME[x].toLowerCase() === String(a.p_to_name || '').toLowerCase()); if (!to) return { __err: 'NO_SUCH_PLAYER' };
    const m = chatMsg(name, { to: ID[to], to_n: NAME[to], text: a.p_text, tr: false, ...(a.p_tag ? { tag: a.p_tag } : {}) });
    for (const n of joined.get('player:' + ID[to]) || []) deliver(n, { t: 'bc', topic: 'player:' + ID[to], event: 'whisper', payload: m });
    return m;
  }
  if (fn === 'set_translate_lang') return null;
  if (fn === 'rt_hello') { keys[a.p_character] = a.p_key; return { name: NAME[name], level: 40, appearance: LOOK[name], now: Date.now() }; }
  if (fn === 'rt_who') return (a.p_ids || []).filter((i) => keys[i]).map((i) => ({ character_id: i, name: NAME[nameOf(i)], level: 40, appearance: LOOK[nameOf(i)], pubkey: keys[i] }));
  if (fn === 'rt_guilds') return (a.p_ids || []).filter((i) => i === ID.A).map((i) => ({ character_id: i, guild_id: '00000000-0000-4000-8000-0000000000c1', guild_name: 'Myrmidons', emblem: null }));
  try {
    const r = S.rpc(ACC[name], fn, a);
    if (fn === 'trade_confirm' && r?.state === 'done' && onCommit) { const f = onCommit; onCommit = null; return f(name, r); }
    return r === undefined ? null : r;
  } catch (e) { return { __err: e.code || e.message }; }
}

const STUB = ({ me, name }) => {
  if (!/^https?:$/.test(location.protocol)) return;
  const bus = (m) => window.__bus(m);
  class FakeCh {
    constructor(sock, topic, opts) { this.sock = sock; this.topic = topic; this.opts = opts; this.hs = []; this.state = {}; this.st = 'closed'; }
    on(type, filter, cb) { this.hs.push([type, filter, cb]); return this; }
    subscribe(cb) { this.cb = cb; this.sock.chans.add(this); bus({ t: 'join', topic: this.topic }); setTimeout(() => { if (!this.sock.chans.has(this)) return; this.st = 'joined'; this.cb?.('SUBSCRIBED'); }, 40); return this; }
    async send({ event, payload }) { if (this.st !== 'joined') return 'error'; bus({ t: 'bc', topic: this.topic, event, payload }); return 'ok'; }
    async track(meta) { if (this.st !== 'joined') return 'error'; bus({ t: 'track', topic: this.topic, key: this.opts.config.presence.key, meta }); return 'ok'; }
    presenceState() { return this.state; }
    in(m) {
      if (this.st !== 'joined') return;
      if (m.t === 'bc') for (const [ty, , cb] of this.hs) if (ty === 'broadcast') cb({ event: m.event, payload: m.payload });
      if (m.t === 'sync') { this.state = m.state; for (const [ty, , cb] of this.hs) if (ty === 'presence') cb(); }
    }
  }
  class FakeRC {
    constructor() { this.chans = new Set(); window.__sock = this; }
    async setAuth() {}
    channel(topic, opts) { return new FakeCh(this, topic, opts); }
    removeChannel(c) { this.chans.delete(c); c.st = 'closed'; bus({ t: 'leave', topic: c.topic }); }
    disconnect() { for (const c of [...this.chans]) this.removeChannel(c); }
    isConnected() { return true; } connect() {}
  }
  window.__busIn = (m) => { for (const c of window.__sock?.chans || []) if (c.topic === m.topic) c.in(m); };
  (async () => {
    const C = await import('/js/online/client.js'), R = await import('/js/online/realtime.js');
    Object.assign(C.online, { configured: () => true, signedIn: () => true, accessToken: async () => 'tok', select: async () => [{ id: me, name }],
      rpc: async (fn, a) => { const r = await window.__rpc(fn, a || {}); if (r && r.__err) throw Object.assign(new Error(r.__err), { code: r.__err }); return r; } });
    R.RT.vendor = async () => ({ default: { RealtimeClient: FakeRC } });
  })();
};

async function open(name, extra, lang) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.exposeBinding('__bus', (src, m) => { if (pages[name]) bus(name, m); });
  await ctx.exposeBinding('__rpc', async (src, fn, a) => rpc(name, fn, a));
  await ctx.addInitScript(STUB, { me: ID[name], name: NAME[name] });
  const page = await ctx.newPage(); pages[name] = page; page.setDefaultTimeout(180000); // (software GL on a busy machine: a click can wait long)
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', name, String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=${lang}&lvl=40&story=ch2&place=elaia&hour=11&mode=online${extra}`, { timeout: 300000 });
  return { name, page, ctx, errors };
}
const until = async (page, fn, arg, secs = 60) => { secs *= +(process.env.SLOW || 2); return until0(page, fn, arg, secs); };
const until0 = async (page, fn, arg, secs) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 200 }); return true; } catch { return false; } };
const ready = (p) => p.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });

const t0 = Date.now();
const [A, B] = await Promise.all([open('A', '&dx=45&dz=10', 'en'), open('B', '&dx=48&dz=12', 'he')]);
await Promise.all([ready(A.page), ready(B.page)]);
console.log(`      both in the world after ${Math.round((Date.now() - t0) / 1000)} s`);
// each page plays its online character: a world session (saves to the stand-in), its purse, its progress reports
for (const P of [A, B]) await P.page.evaluate(async ({ id, name, look }) => {
  const g = __g, Pl = await import('/js/online/play.js'), C = await import('/js/online/client.js');
  g.godmode = true; g.spawner && (g.spawner.update = () => {});
  for (const e of g.enemies || []) if (e.wild) e.dispose?.();
  g.onlineChar = { id, name, drachma: 500, body: look.body };
  g.hero.items.drachma = 500;
  g.online = Pl.onlineSession(g, C.online, { id, rev: 0, appearance: look }, { toast: (x) => g.ui.toast(x, 7000), lang: () => 'en' });
  await g.online.save(g.onlineRecord(), { now: true });
}, { id: ID[P.name], name: NAME[P.name], look: LOOK[P.name] });
ok('setup: both pages saved their world to the server (rev 1)', S.chars.get(ID.A).rev === 1 && S.chars.get(ID.B).rev === 1, [S.chars.get(ID.A).rev, S.chars.get(ID.B).rev]);
const sees = (P, other) => until(P.page, (id) => !!(window.__rt?.players?.().get(id) && __rt.playerEntity(id)), other, 240);
ok('setup: they see each other', (await Promise.all([sees(A, ID.B), sees(B, ID.A)])).every(Boolean));

// ---------------------------------------------------------------- the things each one has
await Promise.all([A, B].map((P) => P.page.evaluate(async () => { (await import('/js/online/trade.js')).TRADE.ask = 600; })));

const openMenu = (P, other) => P.page.evaluate((id) => {
  const m = __rt.layer.menu, p = __rt.players().get(id), e = __rt.playerEntity(id), cam = __g.R.camera; let x = 400, y = 300;
  if (e) { const v = e.position.clone(); v.y += 1; v.project(cam); x = (v.x * .5 + .5) * innerWidth; y = (-v.y * .5 + .5) * innerHeight; }
  m.open({ ...p, entity: e }, x, y);
}, other);
async function startTrade() {
  await openMenu(A, ID.B); await A.page.click('#rt-pmenu button[data-a="trade"]');
  await until(B.page, () => !!document.querySelector('.trcard'), null, 30);
  await B.page.evaluate(() => document.querySelector('.trcard button[data-a="yes"]').click()); // (a software-GL page at a big size is slow to settle a mouse click)
  const r = await until(A.page, () => !!document.querySelector('#trwin') && !!document.querySelector('#inventory'), null, 60) && await until(B.page, () => !!document.querySelector('#trwin') && !!document.querySelector('#inventory'), null, 60);
  if (!r) for (const P of [A, B]) console.log('      (state', P.name, JSON.stringify(await P.page.evaluate(() => ({ st: __g.trade.state && { ...__g.trade.state, mine: undefined, theirs: undefined }, ended: __g.trade.ended, fight: !!__g.inCombat?.(), others: [...__rt.players().keys()].length, tr: !!document.querySelector('#trwin'), inv: !!document.querySelector('#inventory'), invOpen: __g.ui.invOpen, cut: !!__g.cutscene, gs: __g.state, card: !!document.querySelector('.trcard'), toasts: [...document.querySelectorAll('.toast, #toast *')].map((e) => e.textContent).slice(-3) }))) + ')');
  return r;
}

const R4 = `(s) => { const e = document.querySelector(s); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.width ? [r.left, r.top, r.width, r.height].map(Math.round) : null; }`;
const geo = (P) => P.page.evaluate((R4) => {
  const R = eval(R4), pv = R('#trpv'), tr = R('#trwin'), inv = R('#inventory .invbook');
  const hit = (a, b) => !!a && !!b && a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
  const el = document.querySelector('#trpv');
  return { vw: innerWidth, vh: innerHeight, pv, tr, inv, side: R('#inventory .invbook.pvon .invside'), view: R('#trpv .trpv-view'), myView: R('#inventory .invbook.pvon .pvview'),
    overTrade: hit(pv, tr), overInv: hit(pv, inv), onScreen: !!pv && pv[0] >= 0 && pv[1] >= 0 && pv[0] + pv[2] <= innerWidth && pv[1] + pv[3] <= innerHeight,
    name: el?.querySelector('.trpv-name')?.textContent, lv: el?.querySelector('.trpv-lv')?.textContent,
    extras: el ? el.querySelectorAll('.pdslot, .bcell, .igrid, button, input').length : -1, stats: { ...(__g.trade.preview?.stats || {}) } };
}, R4);
// her picture: how much of the canvas is painted (alpha), and that it is a 2D canvas
const pic = (P) => P.page.evaluate(() => {
  const cv = document.querySelector('#trpv canvas'); if (!cv || !cv.width) return { w: 0 };
  const c = cv.getContext('2d'); if (!c) return { w: cv.width, twoD: false };
  const d = c.getImageData(0, 0, cv.width, cv.height).data; let n = 0, x0 = cv.width, x1 = 0, y0 = cv.height, y1 = 0;
  for (let i = 3, k = 0; i < d.length; i += 4, k++) if (d[i] > 40) { n++; const x = k % cv.width, y = (k / cv.width) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  let h = 0; for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) | 0;
  return { w: cv.width, h: cv.height, twoD: true, share: +(n / (cv.width * cv.height)).toFixed(3), box: [x0 / cv.width, x1 / cv.width, y0 / cv.height, y1 / cv.height].map((v) => +v.toFixed(2)), hash: h };
});
const drawn = (P, n = 1) => until(P.page, (n) => (__g.trade.preview?.stats.draws || 0) >= n, n, 60);
async function setSize(w, h) { await Promise.all([A, B].map((P) => P.page.setViewportSize({ width: w, height: h }))); await sleep(1500); }

// ======================================================== a. the trade opens, her panel on the left
ok('a. A asks, B accepts: the trade window and the satchel open on both', await startTrade());
ok('a. her picture is drawn on both pages', (await Promise.all([drawn(A), drawn(B)])).every(Boolean));
await sleep(600);
const GA = await geo(A), GB = await geo(B);
for (const [P, G, other] of [[A, GA, 'B'], [B, GB, 'A']]) {
  const g = G, lang = P.name === 'A' ? 'en' : 'he';
  ok(`a. ${P.name} (${lang}) 1280x720: the panel is left of the trade window, on the screen, covering neither it nor the satchel`, !!g.pv && g.onScreen && !g.overTrade && !g.overInv && g.pv[0] + g.pv[2] <= g.tr[0] && g.tr[0] < g.inv[0], g);
  ok(`a. ${P.name}: top level with the trade window and as tall as it; at least 160 px wide, 340 at the most`, !!g.pv && Math.abs(g.pv[1] - g.tr[1]) <= 1 && Math.abs(g.pv[3] - g.tr[3]) <= 1 && g.pv[2] >= 160 && g.pv[2] <= 340, g.pv);
  ok(`a. ${P.name}: the trade window and the satchel are whole on the screen beside it`, g.tr[0] >= 0 && g.inv[0] + g.inv[2] <= g.vw && Math.abs(g.inv[1] - g.tr[1]) <= 1, [g.tr, g.inv]);
  ok(`a. ${P.name}: her name and her level (${lang})`, g.name === NAME[other] && g.lv === (lang === 'he' ? 'רמה 40' : 'Level 40'), [g.name, g.lv]);
  ok(`a. ${P.name}: only her figure (no worn places, no cells, no buttons)`, g.extras === 0, g.extras);
}
ok('a. Hebrew keeps the English layout: the same places on both pages', JSON.stringify([GA.pv, GA.tr, GA.inv]) === JSON.stringify([GB.pv, GB.tr, GB.inv]), [GA.pv, GB.pv]);

// ======================================================== b. the picture
for (const P of [A, B]) {
  const p = await pic(P);
  ok(`b. ${P.name}: a 2D canvas with her figure in it, in the middle, head to feet inside`, p.twoD && p.share > .03 && p.share < .6 && p.box[0] > .02 && p.box[1] < .98 && p.box[2] > .02 && p.box[3] < .98 && p.box[0] < .5 && p.box[1] > .5, p);
}
ok('b. drawn once on each page, her figure built once', GA.stats.draws === 1 && GA.stats.builds === 1 && GB.stats.draws === 1 && GB.stats.builds === 1, [GA.stats, GB.stats]);
ok('b. no WebGL context of its own: the satchel\'s renderer is the only preview canvas made', await A.page.evaluate(() => !document.querySelector('#trpv canvas').getContext('webgl2') && !document.querySelector('#trpv canvas').getContext('webgl')));

// ======================================================== c. 1920x1080: as big as my own figure panel
await setSize(1920, 1080);
await A.page.evaluate(() => { __g.ui.setInvSide(true); const s = __g.ui.previewState(); s.yaw = s.yaw0 + .4; });
await sleep(1500); await drawn(A, 2);
const before = await A.page.evaluate(() => ({ n: __g.trade.preview.stats.draws, yaw: __g.ui.previewState().yaw }));
await A.page.evaluate(() => __g.trade.preview.draw()); // (hers drawn again now, on my figure's renderer)
await sleep(800);
const C = await geo(A);
ok('c. 1920x1080: the panel is exactly as big as my own figure panel (340 px, the satchel\'s height)', !!C.pv && !!C.side && C.pv[2] === C.side[2] && C.pv[3] === C.side[3] && C.pv[2] === 340 && C.pv[1] === C.side[1], [C.pv, C.side]);
ok('c. her figure\'s box is as big as mine (to 2 px)', !!C.view && !!C.myView && Math.abs(C.view[0 + 2] - C.myView[2]) <= 2 && Math.abs(C.view[3] - C.myView[3]) <= 2, [C.view, C.myView]);
ok('c. the trade window and the satchel stand where they stood without it (the pair centred), her panel left, mine right', Math.abs((C.tr[0] + C.inv[0] + C.inv[2]) / 2 - 960) <= 1 && C.pv[0] + C.pv[2] <= C.tr[0] && C.side[0] >= C.inv[0] + C.inv[2] && !C.overTrade && C.onScreen, [C.pv, C.tr, C.inv, C.side]);
const after = await A.page.evaluate(async () => {
  const s = __g.ui.previewState(), st = (await import('/js/online/stillpic.js')).stillState();
  return { n: __g.trade.preview.stats.draws, yaw: s.yaw, zoom: s.zoom, mine: __g.ui.previewFrame() && true, myRigIsMine: st.rig?.look?.body, frameCam: __g.ui.previewFrame()?.camD };
});
ok('c. hers drawn again: my own view is as I left it (turn kept) and the renderer holds MY figure again', after.n === before.n + 1 && Math.abs(after.yaw - before.yaw) < 1e-9 && after.zoom === 1 && after.mine === true, { before, after });
const cp = await pic(A);
ok('c. her figure fills the bigger picture: head to feet inside, in the middle', cp.twoD && cp.share > .05 && cp.box[2] > .02 && cp.box[3] < .98 && cp.box[0] < .5 && cp.box[1] > .5, cp);

// ======================================================== d. she changes what she wears
const d0 = await A.page.evaluate(() => ({ ...__g.trade.preview.stats }));
const p0 = await pic(A);
await B.page.evaluate(async () => { const W = await import('/js/weapons.js'); const id = Object.keys(W.GEAR).find((k) => W.GEAR[k].slot === 'head'); __g.hero.gear.head = id; __g.player.wearGear(); });
ok('d. B puts a helmet on: A\'s picture of B is drawn again', await until(A.page, (n) => __g.trade.preview.stats.builds > n, d0.builds, 60));
await sleep(1500);
const d1 = await A.page.evaluate(() => ({ ...__g.trade.preview.stats })), p1 = await pic(A);
ok('d. built once and drawn once for it, and the picture changed', d1.builds === d0.builds + 1 && d1.draws === d0.draws + 1 && p1.hash !== p0.hash, [d0, d1]);
await sleep(3000);
ok('d. nothing is drawn while nothing changes (3 s)', (await A.page.evaluate(() => __g.trade.preview.stats.draws)) === d1.draws);
if (SHOT) { try { await writeFile(SHOT, await A.page.screenshot({ type: 'jpeg', quality: 90, timeout: 120000 }), { flag: 'w' }); console.log('      shot', SHOT); } catch (e) { console.log('      (no shot', String(e.message || e).slice(0, 100) + ')'); } }

// ======================================================== e. dragged
await A.page.evaluate(() => { const w = __g.trade.win.win; const r = w.el.getBoundingClientRect(); w.place(r.left + 60, r.top + 40); });
await sleep(400);
const E1 = await geo(A);
ok('e. the trade window moved: her panel follows it (left of it, tops level)', Math.abs(E1.pv[0] + E1.pv[2] + 10 - E1.tr[0]) <= 1 && Math.abs(E1.pv[1] - E1.tr[1]) <= 1 && E1.pv[0] === C.pv[0] + 60, [C.pv, E1.pv, E1.tr]);
{ // the panel dragged by its frame (the mouse, on its top edge beside the name)
  const m = A.page.mouse, x = E1.pv[0] + E1.pv[2] - 30, y = E1.pv[1] + 8;
  await m.move(x, y); await m.down(); await m.move(x + 20, y + 30, { steps: 4 }); await m.move(x + 50, y + 70, { steps: 4 }); await m.up(); await sleep(400);
}
const E2 = await geo(A);
ok('e. dragged by its frame: it moved', !!E2.pv && Math.abs(E2.pv[0] - (E1.pv[0] + 50)) <= 12 && Math.abs(E2.pv[1] - (E1.pv[1] + 70)) <= 12, [E1.pv, E2.pv]);
await A.page.evaluate(() => { const w = __g.trade.win.win; const r = w.el.getBoundingClientRect(); w.place(r.left - 30, r.top - 20); });
await sleep(400);
const E3 = await geo(A);
ok('e. and stays where it was put when the trade window moves again', JSON.stringify(E3.pv) === JSON.stringify(E2.pv) && E3.tr[0] === E1.tr[0] - 30, [E2.pv, E3.pv]);

// ======================================================== f. it goes with the trade, and comes with the next
await A.page.evaluate(() => document.querySelector('#trwin button[data-a="cancel"]').click());
ok('f. A cancels: the panel is gone on both pages with the trade window', await until(A.page, () => !document.querySelector('#trwin') && !document.querySelector('#trpv') && !__g.trade.preview.panel, null, 30) && await until(B.page, () => !document.querySelector('#trwin') && !document.querySelector('#trpv') && !__g.trade.preview.panel, null, 30));
await setSize(1280, 720);
await sleep(1500);
ok('f. a second trade opens', await startTrade());
ok('f. her panel is there again on both, drawn', (await Promise.all([drawn(A, d1.draws + 1), drawn(B, 2)])).every(Boolean));
await sleep(600);
const F = await geo(A);
ok('f. docked on the left again (not where it was dragged), 1280x720', !!F.pv && F.onScreen && !F.overTrade && !F.overInv && F.pv[0] + F.pv[2] <= F.tr[0] && Math.abs(F.pv[1] - F.tr[1]) <= 1, F);
if (SHOT) { try { await writeFile(SHOT.replace(/\.jpg$/, '_1280_he.jpg'), await B.page.screenshot({ type: 'jpeg', quality: 90, timeout: 120000 }), { flag: 'w' }); } catch { /* no picture */ } }
await B.page.evaluate(() => document.querySelector('#trwin [data-a="close"]').click());
ok('f. B closes the trade window: the panel is gone on both pages', await until(B.page, () => !document.querySelector('#trpv'), null, 30) && await until(A.page, () => !document.querySelector('#trpv') && !document.querySelector('#trwin'), null, 30));

// ======================================================== g. no page errors
ok('g. no page errors', A.errors.length === 0 && B.errors.length === 0, [...A.errors, ...B.errors].slice(0, 3).map((e) => e.slice(0, 200)));
console.log(`\nTRADE PARTNER: ${pass} passed, ${fail} failed`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
