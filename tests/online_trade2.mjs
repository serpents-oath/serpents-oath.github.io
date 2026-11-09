// BETA ONLINE (Roy 31.10): the trade window with the satchel docked beside it, things dragged in, and the traders' chat;
// curse words in the chats come out as asterisks.
//   "Make the trade window the same height as the INVENTORY, and instead of having an inventory inside the trade window, it
//    actually opens the INVENTORY window right next to it. You can close it if you want, but it reopens by default each
//    time, and then you drag the ITEMS into the trade window. Also add CHAT to the trade window so the two can talk inside it."
//   "In the game, limit curse words, asterisks should come out instead."
// Two game pages (A in English, B in Hebrew), the real realtime layer over a stand-in bus and the trade server's stand-in
// (as tests/online_trade.mjs); the chat stand-in here does NOT mask, so what a reader sees masked is the page's own masking.
//   a. the trade opens: on both pages the satchel opens docked beside the trade window (right of it, top edges level, the
//      same height exactly, both on the screen), no satchel grid inside the trade window; at 1280x720, 1920x1080 and
//      2560x1440 (HUD option 8, the default)
//   b. drag a stack from the satchel into the offer: all of it goes in (the other sees it); a click on it takes one back;
//      dragged out of the trade window it all goes back; right-click / double-click on a card in the satchel adds one;
//      a worn piece dropped on it is refused (said), nothing changes
//   c. close the satchel: the trade stays, its Satchel button shows; the satchel key (I) opens it again, docked
//   d. the trade chat both ways (English and Hebrew): sent masked (the stand-in got asterisks), shown masked on both, not in
//      the main chat; a raw line (an old page) is masked by the reader; Esc while typing leaves the field, the trade stays;
//      the game's keys do not fire while typing
//   e. pictures at 1920x1080 and 1280x720, English and Hebrew (SHOTS=<dir>)
//   f. complete the trade: things and drachmas moved; the satchel that opened with the trade closes with it
//   g. the main chat: a curse typed and sent shows asterisks on both pages (sent masked); a raw line and a name are masked
//   h. a second trade: the satchel opens docked again though it was closed last time
//   i. no page errors
//   PORT=9785 node tests/online_trade2.mjs      (SHOTS=<dir> for the pictures; on /mnt/ each picture is written once)
// Prints one line per check and "ONLINE TRADE 2: n passed, m failed"; exits 1 on any failure.

import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tradeServer } from '../js/online/tradedev.js';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9785);
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/online_trade2';
await mkdir(SHOTS, { recursive: true });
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
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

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
async function shot(P, file) {
  try { const b = await P.page.screenshot({ timeout: 120000 }); await writeFile(path.join(SHOTS, file), b, { flag: SHOTS.startsWith('/mnt/') ? 'wx' : 'w' }); console.log('      shot', file); }
  catch (e) { console.log('      (no shot', file, String(e.message || e).slice(0, 100) + ')'); }
}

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
await A.page.evaluate(async () => {
  const g = __g, W = await import('/js/weapons.js'), H = g.hero, lv = H.level;
  const spare = Object.keys(W.WEAPONS).find((id) => W.WEAPONS[id].style === 'blade' && !W.WEAPONS[id].legacy && id !== H.weapon && W.itemLevel(W.WEAPONS[id]) <= lv);
  H.addWeapon(spare); H.items.potion_hp = 6; delete H.items.potion_mp;
  window.__spare = spare;
  await g.online.save(g.onlineRecord(), { now: true });
});
const SPARE = await A.page.evaluate(() => window.__spare);
await B.page.evaluate(async () => { const g = __g; g.hero.items.potion_mp = 4; g.hero.items.potion_hp = 1; await g.online.save(g.onlineRecord(), { now: true }); });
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
// the two windows' places: equal heights, top edges level, the satchel right beside the trade window, both on the screen
const geo = (P) => P.page.evaluate(() => {
  const t = document.querySelector('#trwin')?.getBoundingClientRect(), b = document.querySelector('#inventory .invbook')?.getBoundingClientRect();
  if (!t || !b) return { t: !!t, b: !!b, ended: __g.trade.ended, farAt: __g.trade.farAt, st: __g.trade.state?.phase, invOpen: __g.ui.invOpen };
  const R = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  const on = (r) => r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5;
  return { vw: innerWidth, vh: innerHeight, trade: R(t), inv: R(b), dh: Math.abs(t.height - b.height), dtop: Math.abs(t.top - b.top), gap: Math.round(b.left - t.right), onScreen: on(t) && on(b),
     bagInside: !!document.querySelector('#trwin .trd-grid.bag, #trwin .igrid, #trwin .invpane, #trwin #inventory'), trading: document.querySelector('#inventory')?.classList.contains('trading') };
});
const docked = (g) => g.trade && g.inv && g.dh < 1 && g.dtop < 1 && g.gap >= 0 && g.gap <= 16 && g.onScreen && !g.bagInside;
async function setSize(w, h) { await Promise.all([A, B].map((P) => P.page.setViewportSize({ width: w, height: h }))); await sleep(1500); }

// ======================================================== a. the trade opens, the satchel docked beside it
ok('a. A asks, B accepts: the trade window and the satchel open on both', await startTrade());
await sleep(800);
for (const P of [A, B]) {
  const g = await geo(P);
  ok(`a. ${P.name} (${P.name === 'A' ? 'en' : 'he'}) 1280x720: the satchel docked right of the trade window, same height, tops level, both on screen, no satchel grid inside`, docked(g), g);
}
ok('a. HUD option 8 (the default) is on', await A.page.evaluate(() => document.getElementById('ui')?.classList.contains('hud-o8')), await A.page.evaluate(() => document.getElementById('ui')?.className));
ok('a. Hebrew keeps the English layout: the same places on both pages', JSON.stringify((await geo(A)).trade) === JSON.stringify((await geo(B)).trade) && JSON.stringify((await geo(A)).inv) === JSON.stringify((await geo(B)).inv), [(await geo(A)).trade, (await geo(B)).trade]);
for (const [w, h] of [[1920, 1080], [2560, 1440], [1280, 720]]) {
  await setSize(w, h);
  for (const P of [A, B]) { const g = await geo(P); ok(`a. ${P.name} ${w}x${h}: docked, same height, both fully on screen`, docked(g) && g.vw === w, g); }
}

// ======================================================== b. dragging things in and out
const invCell = async (P, k, id) => {
  const sel = `#inventory .bcell[data-k="${k === 'i' ? 'item' : k === 'w' ? 'weapon' : 'gear'}:${id}"]`;
  for (const tab of ['use', 'items', 'weapons', 'gear']) { if (await P.page.$(sel)) break; await P.page.click(`#inventory .tab[data-tab="${tab}"]`); }
  return sel;
};
const center = async (P, sel) => { const r = await P.page.locator(sel).first().boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
async function drag(P, from, to) {
  const [x0, y0] = await center(P, from), [x1, y1] = await center(P, to);
  await P.page.mouse.move(x0, y0); await P.page.mouse.down();
  await P.page.mouse.move(x0 + 12, y0 + 4, { steps: 3 }); await P.page.mouse.move(x1, y1, { steps: 12 }); await sleep(150);
  await P.page.mouse.up(); await sleep(300);
}
const mine = (P) => P.page.evaluate(() => JSON.stringify(__g.trade.state?.mine));
const seesOffer = (P, w) => until(P.page, (w) => JSON.stringify(__g.trade.state?.theirs) === JSON.stringify(w), w, 30);
await drag(A, await invCell(A, 'i', 'potion_hp'), '#trwin .trd-side.mine');
ok('b. a stack dragged from the satchel onto the trade window: all 6 healing draughts in the offer', await mine(A) === JSON.stringify({ d: 0, i: [['i', 'potion_hp', 6]] }), await mine(A));
ok('b. B sees them in A\'s side', await seesOffer(B, { d: 0, i: [['i', 'potion_hp', 6]] }));
await A.page.click('#trwin .trd-grid[data-side="mine"] .trd-cell[data-id="potion_hp"]');
ok('b. a click on it in the offer takes one back (5)', await mine(A) === JSON.stringify({ d: 0, i: [['i', 'potion_hp', 5]] }), await mine(A));
await drag(A, '#trwin .trd-grid[data-side="mine"] .trd-cell[data-id="potion_hp"]', '#inventory .invpane');
ok('b. dragged out of the trade window (onto the satchel): all of it back', await mine(A) === JSON.stringify({ d: 0, i: [] }), await mine(A));
await A.page.click(await invCell(A, 'i', 'potion_hp'), { button: 'right' });
ok('b. right-click on the satchel card: one in the offer', await mine(A) === JSON.stringify({ d: 0, i: [['i', 'potion_hp', 1]] }), await mine(A));
await A.page.dblclick(await invCell(A, 'i', 'potion_hp'));
ok('b. double-click on it: one more (and the draught is not drunk)', await mine(A) === JSON.stringify({ d: 0, i: [['i', 'potion_hp', 2]] }) && await A.page.evaluate(() => __g.hero.count('potion_hp')) === 6, await mine(A));
await drag(A, await invCell(A, 'w', SPARE), '#trwin .trd-side.mine');
ok('b. the spare sword dragged in', await until(A.page, (s) => __g.trade.state?.mine.i.some((x) => x[1] === s), SPARE, 10), await mine(A));
const wornId = await A.page.evaluate(() => __g.hero.weapon);
const before = await mine(A);
await A.page.evaluate(() => { const c = document.querySelector('#previewwin .pdslot[data-slot="main"], #inventory .pdslot[data-slot="main"]'); window.__wornSel = c ? (c.closest('#previewwin') ? '#previewwin' : '#inventory') + ' .pdslot[data-slot="main"]' : null; });
const wornSel = await A.page.evaluate(() => window.__wornSel);
if (wornSel) {
  await A.page.evaluate(() => { window.__toasts = []; const o = __g.ui.toast; __g.ui.toast = (h, ms) => { window.__toasts.push(String(h)); return o.call(__g.ui, h, ms); }; });
  await drag(A, wornSel, '#trwin .trd-side.mine');
  const toasts = await A.page.evaluate(() => window.__toasts);
  ok('b. the weapon in her hand dropped on the trade window: refused and said why, the offer unchanged', await mine(A) === before && toasts.some((x) => /Worn things/.test(x)), { toasts, worn: wornId });
} else ok('b. (the worn slot not found: skipped)', true);
await seesOffer(B, JSON.parse(await mine(A)));
if (!SHOTS.startsWith('/mnt/')) await shot(A, 'dev_en_dragged.png');

// ======================================================== c. close the satchel, open it again
await A.page.click('#inventory .invhead .x');
ok('c. the satchel closed: the trade stays open, its Satchel button shows', await until(A.page, () => !document.querySelector('#inventory') && !!document.querySelector('#trwin') && !document.querySelector('#trwin [data-a="satchel"]').hidden && !!__g.trade.state, null, 10));
await A.page.mouse.click(5, 300); // (focus on the page, not on a field)
await A.page.keyboard.press('KeyI');
ok('c. the satchel key (I) opens it again', await until(A.page, () => !!document.querySelector('#inventory'), null, 10));
await sleep(500);
const gC = await geo(A);
ok('c. ... docked again beside the trade window (same height, tops level)', docked(gC) && gC.trading, gC);
ok('c. the Satchel button hides again', await A.page.evaluate(() => document.querySelector('#trwin [data-a="satchel"]').hidden));
await A.page.click('#inventory .invhead .x'); await until(A.page, () => !document.querySelector('#inventory'), null, 10);
await A.page.click('#trwin [data-a="satchel"]');
const gC2 = (await until(A.page, () => !!document.querySelector('#inventory.trading'), null, 10)) && (await sleep(500), await geo(A));
ok('c. the trade window\'s Satchel button opens it docked too', gC2 && docked(gC2), gC2);

// ======================================================== d. the trade chat
const logOf = (P) => P.page.evaluate(() => [...document.querySelectorAll('#trwin .trd-log li:not(.sys)')].map((li) => li.textContent));
const mainWh = (P) => P.page.evaluate(() => [...document.querySelectorAll('#rt-chat .rt-l.wh')].map((li) => li.textContent));
await A.page.click('#trwin input[name="trsay"]');
await A.page.keyboard.type('you are a fucking bastard, deal?');
await A.page.keyboard.press('Enter');
ok('d. A sends in the trade chat: it went out masked, tagged with the trade, to B', await until(A.page, () => document.querySelectorAll('#trwin .trd-log li.me').length >= 1, null, 20)
  && sentLog.some((x) => x.name === 'A' && x.fn === 'whisper' && x.p_text === 'you are a ******* *******, deal?' && x.p_to_name === NAME.B && /^trade:/.test(x.p_tag || '')), sentLog.slice(-1));
ok('d. A\'s own line shows masked', (await logOf(A)).some((x) => x === `${NAME.A}: you are a ******* *******, deal?`), await logOf(A));
ok('d. B sees it in the trade window, masked', await until(B.page, (n) => [...document.querySelectorAll('#trwin .trd-log li.them')].some((li) => li.textContent === `${n}: you are a ******* *******, deal?`), NAME.A, 20), await logOf(B));
ok('d. ... and not in the main chat', (await mainWh(B)).length === 0, await mainWh(B));
await B.page.click('#trwin input[name="trsay"]');
await B.page.keyboard.type('יא זונה, בסדר גמור');
await B.page.keyboard.press('Enter');
ok('d. B answers in Hebrew: A sees it masked (Hebrew)', await until(A.page, (n) => [...document.querySelectorAll('#trwin .trd-log li.them')].some((li) => li.textContent === `${n}: יא ****, בסדר גמור`), NAME.B, 20), await logOf(A));
ok('d. B\'s own Hebrew line masked too', (await logOf(B)).some((x) => x === `${NAME.B}: יא ****, בסדר גמור`), await logOf(B));
ok('d. the Hebrew line reads in its own direction (unicode-bidi: plaintext) in the English layout', await B.page.evaluate(() => { const li = [...document.querySelectorAll('#trwin .trd-log li.me')].pop(); return getComputedStyle(li).unicodeBidi === 'plaintext' && getComputedStyle(document.querySelector('#trwin')).direction === 'ltr'; }));
// a raw line (an old page, or one sent around the page's own masking): the reader masks it
const TID = await A.page.evaluate(() => __g.trade.state.id);
deliver('B', { t: 'bc', topic: 'player:' + ID.B, event: 'whisper', payload: chatMsg('A', { to: ID.B, to_n: NAME.B, text: 'this is a shit deal', tag: 'trade:' + TID }) });
ok('d. a raw line from an old page: masked by the reader', await until(B.page, (n) => [...document.querySelectorAll('#trwin .trd-log li.them')].some((li) => li.textContent === `${n}: this is a **** deal`), NAME.A, 20), await logOf(B));
// Esc while typing: the field lets go, the trade stays; the game's keys do not fire while typing
await A.page.click('#trwin input[name="trsay"]');
const pos0 = await A.page.evaluate(() => [__g.player.pos.x, __g.player.pos.z, !!document.querySelector('#inventory')]);
await A.page.keyboard.type('wait i check');
await A.page.keyboard.down('KeyW'); await sleep(400); await A.page.keyboard.up('KeyW');
await A.page.keyboard.press('Escape');
await sleep(400);
const afterEsc = await A.page.evaluate(() => ({ trade: !!__g.trade.state && !!document.querySelector('#trwin'), inv: !!document.querySelector('#inventory'), focus: document.activeElement?.name || document.activeElement?.tagName, val: document.querySelector('#trwin input[name="trsay"]').value, pause: !!document.getElementById('pause'), pos: [__g.player.pos.x, __g.player.pos.z] }));
ok('d. Esc while typing: the field lets go, the trade and the satchel stay open, no pause menu', afterEsc.trade && afterEsc.inv === pos0[2] && afterEsc.focus !== 'trsay' && !afterEsc.pause, afterEsc);
ok('d. typing "i" and "w" in the field: the satchel did not toggle and she did not walk', afterEsc.val.includes('wait i check') && Math.hypot(afterEsc.pos[0] - pos0[0], afterEsc.pos[1] - pos0[1]) < 0.05, { pos0, afterEsc });
await A.page.evaluate(() => { document.querySelector('#trwin input[name="trsay"]').value = ''; });
ok('d. the trade chat log is not hidden after the main chat\'s idle time (no fade there)', await B.page.evaluate(() => { const l = document.querySelector('#trwin .trd-log'); return getComputedStyle(l).opacity === '1' && getComputedStyle(l).visibility === 'visible' && ![...l.children].some((li) => li.classList.contains('old')); }));

// ======================================================== e. the pictures
await A.page.fill('#trwin input[name="trdrachma"]', '40'); await A.page.press('#trwin input[name="trdrachma"]', 'Tab');
await B.page.click(await invCell(B, 'i', 'potion_mp'), { button: 'right' }); await B.page.click(await invCell(B, 'i', 'potion_mp'), { button: 'right' });
await seesOffer(A, { d: 0, i: [['i', 'potion_mp', 2]] });
await A.page.click('#trwin input[name="trsay"]'); await A.page.keyboard.type('2 nectars for 2 draughts and the sword?'); await A.page.keyboard.press('Enter');
await until(B.page, () => document.querySelectorAll('#trwin .trd-log li.them').length >= 3, null, 20);
await B.page.click('#trwin input[name="trsay"]'); await B.page.keyboard.type('סגור, נועלים'); await B.page.keyboard.press('Enter');
await until(A.page, () => document.querySelectorAll('#trwin .trd-log li.them').length >= 2, null, 20);
for (const P of [A, B]) await P.page.evaluate(() => { document.activeElement?.blur?.(); __g.ui.itemTipHide?.(); });
await A.page.mouse.move(5, 5); await B.page.mouse.move(5, 5);
await sleep(1200);
ok('e. 1280x720 (A, B): docked for the pictures', docked(await geo(A)) && docked(await geo(B)), [await geo(A), await geo(B)]);
await shot(A, 'trade_en_1280x720.png'); await shot(B, 'trade_he_1280x720.png');
await setSize(1920, 1080);
ok('e. 1920x1080 (A, B): docked for the pictures', docked(await geo(A)) && docked(await geo(B)), [await geo(A), await geo(B)]);
await shot(A, 'trade_en_1920x1080.png'); await shot(B, 'trade_he_1920x1080.png');
await setSize(1280, 720);

// ======================================================== f. complete the trade
const held = (P) => P.page.evaluate((s) => ({ hp: __g.hero.count('potion_hp'), mp: __g.hero.count('potion_mp'), sw: __g.hero.copies(s), d: __g.hero.count('drachma') }), SPARE);
const h0 = { A: await held(A), B: await held(B) };
const wantA = JSON.parse(await mine(A));
await seesOffer(B, wantA);
await A.page.click('#trwin [data-a="lock"]'); await B.page.click('#trwin [data-a="lock"]');
const bothLocked = (P) => until(P.page, () => !document.querySelector('#trwin [data-a="confirm"]').disabled, null, 30);
ok('f. both locked: Confirm on', await bothLocked(A) && await bothLocked(B));
await A.page.click('#trwin [data-a="confirm"]'); await until(A.page, () => __g.trade.state?.phase === 'confirm', null, 30);
await B.page.click('#trwin [data-a="confirm"]');
const doneOn = (P) => until(P.page, () => !__g.trade.state && !!__g.trade.last && !document.querySelector('#trwin'), null, 60);
ok('f. done on both pages, trade windows closed', await doneOn(A) && await doneOn(B));
await sleep(1500);
const h1 = { A: await held(A), B: await held(B) };
ok('f. A: -2 draughts, +2 nectars, the swords, -40 drachmas; B the other way', h1.A.hp === h0.A.hp - 2 && h1.A.mp === h0.A.mp + 2 && h1.A.sw === h0.A.sw - wantA.i.find((x) => x[0] === 'w')[2] && h1.A.d === h0.A.d - 40
  && h1.B.hp === h0.B.hp + 2 && h1.B.mp === h0.B.mp - 2 && h1.B.sw === h0.B.sw + wantA.i.find((x) => x[0] === 'w')[2] && h1.B.d === h0.B.d + 40, { h0, h1, wantA });
ok('f. the satchel that opened with the trade closed with it (both pages)', await A.page.evaluate(() => !document.querySelector('#inventory')) && await B.page.evaluate(() => !document.querySelector('#inventory')));

// ======================================================== g. the main chat
await A.page.mouse.click(5, 300);
await A.page.keyboard.press('Enter');
await until(A.page, () => !document.querySelector('#rt-chat .rt-entry').hidden, null, 10);
await A.page.keyboard.type('what the fuck is that, a cyclops?');
await A.page.keyboard.press('Enter');
const mainLog = (P) => P.page.evaluate(() => [...document.querySelectorAll('#rt-chat .rt-l.say')].map((li) => li.textContent));
ok('g. the main chat: sent masked', await until(A.page, () => true, null, 1) && sentLog.some((x) => x.fn === 'chat_send' && x.p_text === 'what the **** is that, a cyclops?'), sentLog.filter((x) => x.fn === 'chat_send'));
ok('g. B sees it masked', await until(B.page, (n) => [...document.querySelectorAll('#rt-chat .rt-l.say')].some((li) => li.textContent === `${n}: what the **** is that, a cyclops?`), NAME.A, 20), await mainLog(B));
ok('g. A\'s own line masked', await until(A.page, (n) => [...document.querySelectorAll('#rt-chat .rt-l.say')].some((li) => li.textContent === `${n}: what the **** is that, a cyclops?`), NAME.A, 20), await mainLog(A));
for (const n of joined.get('chat:global') || []) if (n === 'B') deliver(n, { t: 'bc', topic: 'chat:global', event: 'msg', payload: { ...chatMsg('A', { text: 'hola puta madre', ch: 'global' }), n: 'Shithead' } });
ok('g. a raw line and a raw name (an old server or page): masked by the reader', await until(B.page, () => [...document.querySelectorAll('#rt-chat .rt-l.say')].some((li) => li.textContent === '********: hola **** madre'), null, 20), await mainLog(B));
ok('g. the speech bubble over her is masked too', await B.page.evaluate(() => ![...document.querySelectorAll('.rt-bub, .bubble, [class*="bub"]')].some((e) => /fuck|puta/i.test(e.textContent))));

// ======================================================== h. a second trade: the satchel docked again
ok('h. a second trade: the satchel opens again (it was closed after the last one)', await startTrade());
await sleep(800);
ok('h. ... docked beside the trade window on both', docked(await geo(A)) && docked(await geo(B)), [await geo(A), await geo(B)]);
await B.page.click('#trwin [data-a="cancel"]');
ok('h. called off: both windows go on both pages', await until(A.page, () => !document.querySelector('#trwin') && !document.querySelector('#inventory'), null, 30) && await until(B.page, () => !document.querySelector('#trwin') && !document.querySelector('#inventory'), null, 30));

// ======================================================== i.
ok('i. no page errors', !A.errors.length && !B.errors.length, [...A.errors, ...B.errors].slice(0, 2));
await A.ctx.close().catch(() => {}); await B.ctx.close().catch(() => {});
await browser.close(); server.close();
console.log(`ONLINE TRADE 2: ${pass} passed, ${fail} failed  (${Math.round((Date.now() - t0) / 1000)} s)`);
process.exit(fail ? 1 : 0);
