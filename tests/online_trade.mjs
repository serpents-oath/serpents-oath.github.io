// BETA ONLINE (Roy 29.10): Info and Trade on the right-click menu of another player.
// Two game pages (two browser contexts: A in English, B in Hebrew) run the REAL realtime layer over a stand-in for Supabase
// Realtime (as tests/online_sync.mjs: this script passes the broadcasts and presence between them; everything signed is
// really signed and checked), and this script is also the server: js/online/tradedev.js, the trade functions of
// server/supabase/migrations/20261105120000_trade.sql in JavaScript (tests/trade_sql.mjs checks the two agree), with the world
// save and the purse. Each page plays an online character with a world session (play.js onlineSession) and progress reports.
//   a. the menu: Info and Trade on the other player's right-click menu (and Whisper still there)
//   b. Info: A is a tier-2 archer: B's Info window shows only the tier-2 title, in the female form (Hebrew), and A's English
//      page shows B's (no job: "No job yet"); her figure is drawn; her guild; level
//   c. Equipment: the second window lists what she wears (bow, helmet) with icons; the satchel's hover card over a piece
//   d. decline: A asks, B declines: A is told, both free; the card declines by itself after its time
//   e. a full trade both ways: items, a weapon, a piece of gear and drachmas each way, both sides seen live, Lock / change
//      unlocks both / Lock / Confirm (double-clicked on A); the items and purses moved once, on the pages and on the server;
//      both pages save on after it (their rev the server's)
//   f. double confirm: the same confirm sent again moves nothing
//   g. cancel by walking away: called off for both, nothing moved
//   h. page closed mid-trade (before its confirm): A's confirm is called off, nothing moved, A saves on
//   i. page closed just after the server made the trade (its answer never arrives): A gets it, B's saved world has it; every
//      item and drachma counted once over the two
//   j. no page errors
//   PORT=9783 node tests/online_trade.mjs      (serves this folder itself on PORT; SHOTS=<dir> for the pictures)
// Prints one line per check and "ONLINE TRADE: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tradeServer } from '../js/online/tradedev.js';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9783);
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/online_trade';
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
function rpc(name, fn, a) {
  if (fn === 'rt_hello') { keys[a.p_character] = a.p_key; return { name: NAME[name], level: 40, appearance: LOOK[name], now: Date.now() }; }
  if (fn === 'rt_who') return (a.p_ids || []).filter((i) => keys[i]).map((i) => ({ character_id: i, name: NAME[nameOf(i)], level: 40, appearance: LOOK[nameOf(i)], pubkey: keys[i], ...(nameOf(i) === 'A' ? { job2: 'mage', job2_level: 52 } : { job2: 'warrior', job2_level: 33 }) }));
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
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 680 } });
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

// ---------------------------------------------------------------- A: a tier-2 archer with a bow and a helmet
const kitA = await A.page.evaluate(async () => {
  const g = __g, W = await import('/js/weapons.js'), { devServer } = await import('/js/online/jobsdev.js');
  const dv = devServer(g, { level: g.hero.level, exp: g.hero.exp, lethe: 1, jobs: { archer: { level: 40, exp: 0, tier: 2, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, hp: 0, mp: 0 }, frac: 0 } }, active: 'archer' });
  g.onlineStats.useClient(dv); await g.onlineStats.bind('local'); g.jobs.refresh();
  const H = g.hero, lv = H.level;
  const bow = Object.keys(W.WEAPONS).find((id) => W.WEAPONS[id].style === 'bow' && !W.WEAPONS[id].legacy && W.itemLevel(W.WEAPONS[id]) <= lv);
  const helm = Object.keys(W.GEAR).find((id) => W.GEAR[id].slot === 'head' && !W.GEAR[id].legacy && W.itemLevel(W.GEAR[id]) <= lv);
  const boots = Object.keys(W.GEAR).find((id) => W.GEAR[id].slot === 'feet' && !W.GEAR[id].legacy && W.itemLevel(W.GEAR[id]) <= lv);
  const spare = Object.keys(W.WEAPONS).find((id) => W.WEAPONS[id].style === 'blade' && !W.WEAPONS[id].legacy && id !== bow && W.itemLevel(W.WEAPONS[id]) <= lv);
  H.addWeapon(bow); g.player.equip(bow); H.addGear(helm); H.wear(helm); g.player.wearGear();
  H.addWeapon(spare); H.items.potion_hp = 6; H.items.potion_mp = 0; delete H.items.potion_mp;
  await g.online.save(g.onlineRecord(), { now: true });
  return { bow, helm, boots, spare, job: g.jobs.active, tier: g.jobs.tier, weapon: H.weapon, head: H.gear.head };
});
ok('setup: A is a tier-2 archer holding a bow, a helmet on', kitA.job === 'archer' && kitA.tier === 2 && kitA.weapon === kitA.bow && kitA.head === kitA.helm, kitA);
const kitB = await B.page.evaluate(async (boots) => {
  const g = __g, H = g.hero;
  H.addGear(boots); H.items.potion_mp = 4; H.items.potion_hp = 1;
  await g.online.save(g.onlineRecord(), { now: true });
  return { boots, gear: [...H.gearOwned], items: { ...H.items } };
}, kitA.boots);
// B sees A's job (her presence carries it now)
ok('b. A publishes her job with her presence (jb: archer:2)', await until(B.page, (id) => __rt.players().get(id)?.jb === 'archer:2', ID.A, 240), await B.page.evaluate((id) => __rt.players().get(id)?.jb, ID.A));
await until(B.page, (id) => __rt.players().get(id)?.weapon === __rt.players().get(id)?.weapon && !!__rt.players().get(id)?.gear?.head, ID.A, 30);

// ======================================================== a. the menu
const openMenu = (P, other) => P.page.evaluate((id) => {
  const m = __rt.layer.menu, p = __rt.players().get(id), e = __rt.playerEntity(id), cam = __g.R.camera; let x = 400, y = 300;
  if (e) { const v = e.position.clone(); v.y += 1; v.project(cam); x = (v.x * .5 + .5) * innerWidth; y = (-v.y * .5 + .5) * innerHeight; }
  m.open({ ...p, entity: e }, x, y); return [...document.querySelectorAll('#rt-pmenu button')].map((b) => b.dataset.a);
}, other);
const menuB = await openMenu(B, ID.A);
ok('a. B\'s menu on A: Info, Whisper, Trade (Info first)', menuB[0] === 'info' && menuB.includes('trade') && menuB.includes('whisper'), menuB);
await shot(B, 'he_menu.png');

// ======================================================== b. Info
await B.page.click('#rt-pmenu button[data-a="info"]');
await until(B.page, () => !!document.querySelector('#trinfo .trg-job'), null, 30);
await until(B.page, () => !!__g.inspect?.draws?.()?.frameNdc?.(), null, 60);
const infoB = await B.page.evaluate(() => { const el = document.querySelector('#trinfo'); return el && { name: el.querySelector('.trg-name')?.textContent, lv: el.querySelector('.trg-lv b')?.textContent, job: el.querySelector('.trg-job')?.textContent, data: el.querySelector('.trg-job')?.dataset.job, guild: el.querySelector('.trg-guild b')?.textContent, j2: el.querySelector('.trg-j2')?.textContent.trim().replace(/\s+/g, ' '), j2d: el.querySelector('.trg-j2')?.dataset.job2, j2font: parseFloat(getComputedStyle(el.querySelector('.trg-j2') || el).fontSize), nameFont: parseFloat(getComputedStyle(el.querySelector('.trg-name')).fontSize), framed: !!__g.inspect.draws()?.frameNdc?.() }; });
const infoGeo = (P) => P.page.evaluate(() => {
  const w = document.querySelector('#trinfo'), f = w.querySelector('.trg-fig').getBoundingClientRect(), a = w.querySelector('.trg-eq').getBoundingClientRect(), r = w.getBoundingClientRect(), b = w.querySelector('.trg-eq');
  const fonts = [...w.querySelectorAll('.trg-facts *, .trg-facts')].filter((e) => e.textContent.trim() && e.getClientRects().length).map((e) => parseFloat(getComputedStyle(e).fontSize));
  const q = document.querySelector('#treqwin')?.getBoundingClientRect();
  return { w: Math.round(r.width), h: Math.round(r.height), fig: [Math.round(f.width), Math.round(f.height)], arrow: [Math.round(a.width), Math.round(a.height)], side: a.left >= f.right - 1 ? 'right' : a.right <= f.left + 1 ? 'left' : 'over',
    gap: Math.round(a.left >= f.right - 1 ? a.left - f.right : f.left - a.right), minFont: Math.min(...fonts), points: new DOMMatrix(getComputedStyle(b.querySelector('svg')).transform).a < 0 ? 'left' : 'right', title: b.title, expanded: b.getAttribute('aria-expanded'), eqSide: q ? (q.left >= r.right - 1 ? 'right' : q.right <= r.left + 1 ? 'left' : 'over') : null };
});
const TIER = await B.page.evaluate(async () => { const J = await import('/js/online/jobs.js'); return { f2: J.TIER_NAME.archer[2].f, m2: J.TIER_NAME.archer[2].m, f1: J.TIER_NAME.archer[1].f, job: J.JOB_NAME.archer.f }; });
ok('b. Info (Hebrew): her tier-2 title only, in the female form', infoB?.job === TIER.f2.he && infoB.data === 'archer:2', { infoB, want: TIER.f2.he });
ok('b. Info: the one title, not the tier-1 one nor "job · title"', infoB.job.trim() === TIER.f2.he && !infoB.job.includes(TIER.f1.he) && !/[·:|]/.test(infoB.job), infoB.job);
ok('b. Info: name, level, guild', infoB.name === NAME.A && infoB.lv === '40' && infoB.guild === 'Myrmidons', infoB);
ok('b. Info (Hebrew): the second job in a subtler line (server level 52)', /^משני:/.test(infoB.j2 || '') && /52$/.test(infoB.j2) && infoB.j2d === 'mage' && infoB.j2font < infoB.nameFont, infoB);
ok('b. Info: her figure is drawn (the preview framed her)', infoB.framed);
const gB = await infoGeo(B); console.log('      Info (he):', JSON.stringify(gB));
ok('b. Info is compact (at most 310 x 250, a 120 x 160 figure, no text under 12 px)', gB.w <= 310 && gB.h <= 250 && gB.fig[0] === 120 && gB.fig[1] === 160 && gB.minFont >= 12, gB);
ok('b. the Equipment arrow sits right by the figure, on its outer side (right: Hebrew keeps the English layout, 0464e98), pointing out, with its tooltip', gB.side === 'right' && gB.points === 'right' && gB.gap <= 6 && gB.title === 'הצגת הציוד' && gB.expanded === 'false', gB);
await shot(B, 'he_info-v2.png');
// A's English page on B (no job)
await openMenu(A, ID.B);
await A.page.click('#rt-pmenu button[data-a="info"]');
await until(A.page, () => !!document.querySelector('#trinfo .trg-job'), null, 30);
const infoA = await A.page.evaluate(() => { const el = document.querySelector('#trinfo'); return { name: el.querySelector('.trg-name')?.textContent, job: el.querySelector('.trg-job')?.textContent, none: el.querySelector('.trg-job')?.classList.contains('none'), j2: el.querySelector('.trg-j2')?.textContent.trim().replace(/\s+/g, ' ') }; });
ok('b. Info (English) on a player with no job: "No job yet"', infoA.name === NAME.B && infoA.job === 'No job yet' && infoA.none, infoA);
ok('b. Info (English): Second: Warrior 33', infoA.j2 === 'Second: Warrior 33', infoA);
// the English title of a tier-2 archer, from A's own page (her job module)
ok('b. the same title in English: Scythian Archer', (await A.page.evaluate(async (id) => { const I = await import('/js/online/inspect.js'); return I.jobTitle(I.jobOf({ jb: 'archer:2' }), 'f'); })) === 'Scythian Archer');
await until(A.page, () => !!__g.inspect?.draws?.()?.frameNdc?.(), null, 60);
const gA = await infoGeo(A); console.log('      Info (en):', JSON.stringify(gA));
ok('b. English: the arrow on the figure\'s right, "Show equipment"', gA.side === 'right' && gA.points === 'right' && gA.gap <= 6 && gA.title === 'Show equipment' && gA.minFont >= 12, gA);
await shot(A, 'en_info-v2.png');
// the arrow from the keyboard: Tab-reachable (a button), Enter opens Equipment on the right, Enter again shuts it
await A.page.focus('#trinfo .trg-eq'); await A.page.keyboard.press('Enter');
await until(A.page, () => !!document.querySelector('#treqwin') && document.querySelector('#trinfo .trg-eq').getAttribute('aria-expanded') === 'true', null, 30);
await A.page.waitForTimeout(400); // (the arrow's turn)
const gA2 = await infoGeo(A);
ok('b. keyboard: Enter on the arrow opens Equipment to the right, the arrow now "Hide equipment"', gA2.expanded === 'true' && gA2.points === 'left' && gA2.title === 'Hide equipment' && gA2.eqSide === 'right', gA2);
await shot(A, 'en_equipment-v2.png');
await A.page.keyboard.press('Enter');
ok('b. keyboard: Enter again shuts it', await until(A.page, () => !document.querySelector('#treqwin') && document.querySelector('#trinfo .trg-eq').getAttribute('aria-expanded') === 'false', null, 30));
await A.page.evaluate(() => __g.inspect.closeInfo());

// ======================================================== c. Equipment
await B.page.click('#trinfo .trg-eq');
await until(B.page, () => document.querySelectorAll('#treqwin .treq-row').length >= 2, null, 30);
const eqB = await B.page.evaluate(() => [...document.querySelectorAll('#treqwin .treq-row')].map((r) => ({ id: r.querySelector('.treq-ic').dataset.id, nm: r.querySelector('.treq-nm').textContent, icon: !!r.querySelector('.treq-ic').style.backgroundImage })));
ok('c. Equipment lists her bow and her helmet', eqB.some((x) => x.id === kitA.bow) && eqB.some((x) => x.id === kitA.helm), eqB);
await until(B.page, () => [...document.querySelectorAll('#treqwin .treq-ic')].every((e) => e.style.backgroundImage.startsWith('url(')), null, 90);
ok('c. every piece has its icon', await B.page.evaluate(() => [...document.querySelectorAll('#treqwin .treq-ic')].every((e) => e.style.backgroundImage.startsWith('url('))));
await B.page.hover('#treqwin .treq-row:nth-child(1)');
await until(B.page, () => document.querySelector('#itemtip')?.classList.contains('on'), null, 10);
const tipB = await B.page.evaluate(() => ({ on: document.querySelector('#itemtip')?.classList.contains('on'), nm: document.querySelector('#itemtip .tt-nm')?.textContent, foot: !!document.querySelector('#itemtip .tt-foot'), stats: !!document.querySelector('#itemtip .tt-stats, #itemtip .bonus') }));
ok('c. the satchel\'s hover card over a piece (name, numbers; no satchel moves)', tipB.on && tipB.nm === eqB[0].nm && !tipB.foot, tipB);
await B.page.mouse.move(5, 5); await until(B.page, () => !document.querySelector('#itemtip')?.classList.contains('on'), null, 10);
const gB2 = await infoGeo(B);
ok('c. Hebrew (the English layout): Equipment opens on the right of Info, the arrow turned back', gB2.eqSide === 'right' && gB2.points === 'left' && gB2.expanded === 'true' && gB2.title === 'הסתרת הציוד', gB2);
await shot(B, 'he_equipment-v2.png');
await B.page.mouse.move(5, 5);
await B.page.click('#trinfo .trg-eq');
ok('c. the arrow again shuts Equipment', await until(B.page, () => !document.querySelector('#treqwin'), null, 30));
await B.page.evaluate(() => { __g.inspect.closeEq(); __g.inspect.closeInfo(); });

// ======================================================== d. decline, and the card's own time
// (the card's 20 s is long enough for a person, not for a slow software-GL page taking a screenshot: 120 s here, 4 s for its own test)
await Promise.all([A, B].map((P) => P.page.evaluate(async () => { (await import('/js/online/trade.js')).TRADE.ask = 120; })));
const ask = async () => { await openMenu(A, ID.B); await A.page.click('#rt-pmenu button[data-a="trade"]'); return until(B.page, () => !!document.querySelector('.trcard'), null, 30); };
ok('d. A asks: B gets the card', await ask());
await until(B.page, () => +getComputedStyle(document.querySelector('.trcard')).opacity > .9, null, 20); // the soinvin fade-in, slow on swiftshader
const cardBox = await B.page.evaluate(() => { const c = document.querySelector('.trcard'), r = c.getBoundingClientRect(), st = getComputedStyle(c); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), op: st.opacity, vis: st.visibility, top: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.trcard') === c }; });
ok('d. the card shows at the top of the screen, on top', cardBox.w > 200 && cardBox.h > 20 && cardBox.y >= 0 && cardBox.y < 200 && +cardBox.op > .9 && cardBox.top, cardBox);
await shot(B, 'he_ask.png');
await B.page.click('.trcard button[data-a="no"]');
ok('d. B declines: A is free again', await until(A.page, () => !__g.trade.state, null, 30));
ok('d. B is free, its card gone', await B.page.evaluate(() => !__g.trade.state && !document.querySelector('.trcard')));
await Promise.all([A, B].map((P) => P.page.evaluate(async () => { (await import('/js/online/trade.js')).TRADE.ask = 4; })));
await ask();
ok('d. unanswered, the card declines by itself (and A hears it)', await until(B.page, () => !document.querySelector('.trcard') && !__g.trade.state, null, 20) && await until(A.page, () => !__g.trade.state, null, 20));
await Promise.all([A, B].map((P) => P.page.evaluate(async () => { (await import('/js/online/trade.js')).TRADE.ask = 120; })));

// ======================================================== e. a full trade both ways
const held = (P) => P.page.evaluate((k) => ({ ...__g.hero.items, spare: __g.hero.copies(k.spare), boots: __g.hero.copies(k.boots) }), kitA);
const before = { A: await held(A), B: await held(B) };
await ask();
await B.page.click('.trcard button[data-a="yes"]');
ok('e. accepted: the window opens on both', await until(A.page, () => !!document.querySelector('#trwin'), null, 30) && await until(B.page, () => !!document.querySelector('#trwin'), null, 30));
// (Roy 31.10: no satchel grid in the trade window any more: the satchel itself stands docked beside it; a right-click on a
// card there puts one into the offer, Shift all; tests/online_trade2.mjs checks the drag and the rest)
const invCell = async (P, k, id) => {
  const sel = `#inventory .bcell[data-k="${k === 'i' ? 'item' : k === 'w' ? 'weapon' : 'gear'}:${id}"]`;
  if (!(await until(P.page, () => !!document.querySelector('#inventory'), null, 5))) { // (diagnostics: who closed it)
    console.log('      (no satchel on', P.name, JSON.stringify(await P.page.evaluate(() => ({ invOpen: __g.ui.invOpen, cut: !!__g.cutscene, st: __g.state, over: [...document.querySelectorAll('#ui > .overlay')].map((o) => o.id), tr: __g.trade.state?.phase }))) + ')');
    await P.page.evaluate(() => __g.trade.openSatchel());
  }
  for (const tab of ['use', 'items', 'weapons', 'gear']) { if (await P.page.$(sel)) break; await P.page.click(`#inventory .tab[data-tab="${tab}"]`); }
  return sel;
};
const bagClick = async (P, k, id, shift = false) => P.page.click(await invCell(P, k, id), { button: 'right', modifiers: shift ? ['Shift'] : [] });
// A: 2 healing draughts, the spare sword, 100 drachmas; B: 3 nectars, the boots, 30 drachmas
await bagClick(A, 'i', 'potion_hp'); await bagClick(A, 'i', 'potion_hp'); await bagClick(A, 'w', kitA.spare);
await A.page.fill('#trwin input[name="trdrachma"]', '100'); await A.page.press('#trwin input[name="trdrachma"]', 'Tab');
await bagClick(B, 'i', 'potion_mp'); await bagClick(B, 'i', 'potion_mp'); await bagClick(B, 'i', 'potion_mp'); await bagClick(B, 'g', kitA.boots);
await B.page.fill('#trwin input[name="trdrachma"]', '30'); await B.page.press('#trwin input[name="trdrachma"]', 'Tab');
const wantA = { d: 100, i: [['i', 'potion_hp', 2], ['w', kitA.spare, 1]] }, wantB = { d: 30, i: [['g', kitA.boots, 1], ['i', 'potion_mp', 3]] };
const seesOffer = (P, w) => until(P.page, (w) => JSON.stringify(__g.trade.state?.theirs) === JSON.stringify(w), w, 30);
ok('e. B sees A\'s side live (2 draughts, the sword, 100)', await seesOffer(B, wantA), await B.page.evaluate(() => __g.trade.state?.theirs));
ok('e. A sees B\'s side live (3 nectars, the boots, 30)', await seesOffer(A, wantB), await A.page.evaluate(() => __g.trade.state?.theirs));
// (icons: on A's page, the tier-2 archer's, the icon queue is still busy with her skill tiles on swiftshader, the same on
// master, so A's cells keep the satchel's stand-in sprite there; B's page draws the real ones)
const cellsBg = (P) => P.page.evaluate(() => [...document.querySelectorAll('#trwin .trd-grid[data-side="theirs"] .trd-cell[data-id] .tic')].map((e) => [e.parentElement.dataset.id, e.style.backgroundImage.slice(0, 24)]));
// (Roy 31.10: the satchel now stands open beside the trade window and queues its own icons first, 240 weapons on this dev
// kit: a cell may keep the stand-in sprite a while on swiftshader)
await until(B.page, () => [...document.querySelectorAll('#trwin .trd-grid[data-side="theirs"] .trd-cell[data-id] .tic')].every((e) => e.style.backgroundImage.startsWith('url(')), null, 60);
const bgB = await cellsBg(B);
ok('e. B\'s page shows A\'s things (an icon, or the stand-in sprite while it is drawn)', bgB.length === 2 && bgB.every(([, b]) => /^(url\(|var\(--pi-)/.test(b)), bgB);
const bgA = await cellsBg(A);
ok('e. A\'s page shows B\'s things (an icon, or the stand-in sprite while it is drawn)', bgA.length === 2 && bgA.every(([, b]) => /^(url\(|var\(--pi-)/.test(b)), bgA);
ok('e. the worn bow and helmet stay: A\'s satchel offers only their spare copies', await A.page.evaluate((k) => [k.bow, k.helm].every((id) => { const c = __g.trade.tradeable().find((x) => x.id === id), n = __g.hero.copies(id) - 1; return n > 0 ? c?.max === n : !c; }), kitA));
ok('e. quest things and the creation outfit are never offered', await A.page.evaluate(async () => { const W = await import('/js/weapons.js'); return __g.trade.tradeable().every((c) => !['val_dress', 'battle_dress', 'leather_chiton', 'dark_chiton', 'drachma', 'lethe_water'].includes(c.id) && !(c.k === 'i' && ['quest', 'key'].includes(W.ITEMS[c.id]?.kind))); }));
ok('e. Confirm is off before both lock', await A.page.evaluate(() => document.querySelector('#trwin [data-a="confirm"]').disabled));
await A.page.click('#trwin [data-a="lock"]'); await B.page.click('#trwin [data-a="lock"]');
const bothLocked = (P) => until(P.page, () => !document.querySelector('#trwin [data-a="confirm"]').disabled, null, 30);
ok('e. both locked: Confirm on, on both', await bothLocked(A) && await bothLocked(B));
await shot(A, 'en_trade_locked.png'); await shot(B, 'he_trade_locked.png');
// Roy 29.10: "trade refuses to complete when the receiver can't fit the items".
// Roy 29.10 (cont.): B's Weapons tab full (60 spare copies of the spear in hand): A's sword has no slot: B's Confirm goes off with the reason (Hebrew); room again, it comes back
const hpB0 = await B.page.evaluate(() => { const H = __g.hero, n = H.spare[H.weapon] | 0; H.devKit = false; H.addSpare(H.weapon, 60); return n; }); // (devKit off: the lvl= start's armoury has no limit, main.js; a player's satchel here)
await B.page.click('#trwin [data-a="lock"]'); await B.page.click('#trwin [data-a="lock"]');
const fullB = await until(B.page, () => !!__g.trade.state?.myLock && document.querySelector('#trwin [data-a="confirm"]').disabled && /מקום/.test(document.querySelector('#trwin .omsg')?.textContent || ''), null, 30);
const fullMsg = await B.page.evaluate(() => ({ msg: document.querySelector('#trwin .omsg')?.textContent, room: __g.satchel.tradeRoom(__g.hero, __g.trade.state.mine, __g.trade.state.theirs) }));
await shot(B, 'he_trade_full.png');
await B.page.evaluate((n) => { const H = __g.hero; if (n) H.spare[H.weapon] = n; else delete H.spare[H.weapon]; H.devKit = true; }, hpB0);
await B.page.click('#trwin [data-a="lock"]'); await B.page.click('#trwin [data-a="lock"]');
ok('e. (Roy 29.10) no room in B\'s satchel for A\'s things: B\'s Confirm off, the reason said; room again: on', fullB && fullMsg.room === 'weapons' && await bothLocked(B), fullMsg);
// a change unlocks both
await B.page.click(`#trwin .trd-grid[data-side="mine"] .trd-cell[data-id="potion_mp"]`);
ok('e. B takes a nectar back: both unlocked, Confirm off on both', await until(A.page, () => !__g.trade.state?.myLock && document.querySelector('#trwin [data-a="confirm"]').disabled, null, 30) && await B.page.evaluate(() => !__g.trade.state.myLock && document.querySelector('#trwin [data-a="confirm"]').disabled));
await bagClick(B, 'i', 'potion_mp');
await seesOffer(A, wantB);
await A.page.click('#trwin [data-a="lock"]'); await B.page.click('#trwin [data-a="lock"]');
await bothLocked(A); await bothLocked(B);
const revs0 = { A: S.chars.get(ID.A).rev, B: S.chars.get(ID.B).rev };
await A.page.dblclick('#trwin [data-a="confirm"]'); // (a double click: one confirm)
await until(A.page, () => __g.trade.state?.phase === 'confirm', null, 30);
await shot(A, 'en_trade_waiting.png');
await B.page.click('#trwin [data-a="confirm"]');
const doneOn = (P) => until(P.page, () => !__g.trade.state && !!__g.trade.last && !document.querySelector('#trwin'), null, 60);
ok('e. done on both pages, windows closed', await doneOn(A) && await doneOn(B));
await sleep(1500);
const after = { A: { ...(await held(A)), ...(await A.page.evaluate(() => ({ rev: __g.online.rev, held: __g.online.held, stale: __g.online.stale })) ) }, B: { ...(await held(B)), ...(await B.page.evaluate(() => ({ rev: __g.online.rev, held: __g.online.held, stale: __g.online.stale }))) } };
const sv = { A: S.chars.get(ID.A), B: S.chars.get(ID.B) };
ok('e. A\'s hero: -2 draughts, +3 nectars, one sword fewer, one pair of boots more', after.A.potion_hp === before.A.potion_hp - 2 && after.A.potion_mp === (before.A.potion_mp || 0) + 3 && after.A.spare === before.A.spare - 1 && after.A.boots === before.A.boots + 1, { before: before.A, after: after.A });
ok('e. B\'s hero: +2 draughts, -3 nectars, one sword more, one pair of boots fewer', after.B.potion_hp === before.B.potion_hp + 2 && after.B.potion_mp === before.B.potion_mp - 3 && after.B.spare === before.B.spare + 1 && after.B.boots === before.B.boots - 1, { before: before.B, after: after.B });
ok('e. purses: A 430, B 570 (server and pages)', sv.A.drachma === 430 && sv.B.drachma === 570 && after.A.drachma === 430 && after.B.drachma === 570, { sA: sv.A.drachma, sB: sv.B.drachma, pA: after.A.drachma, pB: after.B.drachma });
const cnt = (h, k, id) => !h ? 0 : k === 'i' ? (h.items?.[id] || 0) : ((k === 'w' ? h.weapons : h.gearOwned) || []).includes(id) ? 1 + ((h.spare || {})[id] || 0) : 0;
ok('e. the server\'s saved worlds are the pages\' (the trade in them)', ['A', 'B'].every((n) => cnt(sv[n].world.hero, 'i', 'potion_hp') === after[n].potion_hp && cnt(sv[n].world.hero, 'i', 'potion_mp') === after[n].potion_mp && cnt(sv[n].world.hero, 'w', kitA.spare) === after[n].spare && cnt(sv[n].world.hero, 'g', kitA.boots) === after[n].boots));
ok('e. both pages save on: not held, not stale, their rev the server\'s', !after.A.held && !after.B.held && !after.A.stale && !after.B.stale && after.A.rev === sv.A.rev && after.B.rev === sv.B.rev && sv.A.rev > revs0.A, { after: [after.A.rev, after.B.rev], server: [sv.A.rev, sv.B.rev] });
ok('e. one trade made on the server (the double click sent one)', [...S.trades.values()].filter((t) => t.state === 'done').length === 1);
await shot(A, 'en_trade_done.png');

// ======================================================== f. the same confirm again moves nothing
const T1 = [...S.trades.values()].find((t) => t.state === 'done');
const snap = () => JSON.stringify([S.chars.get(ID.A), S.chars.get(ID.B)]);
const s0 = snap();
const again = await A.page.evaluate(async ({ id, other, mine, theirs }) => { try { return await __rt.rpc('trade_confirm', { p_char: __rt.meId(), p_trade: id, p_with: other, p_mine: mine, p_theirs: theirs, p_rev: 1 }); } catch (e) { return { err: e.code }; } }, { id: T1.id, other: ID.B, mine: T1.result.a, theirs: T1.result.b });
ok('f. a second confirm of the done trade: "done" again, nothing moved', again?.state === 'done' && snap() === s0, again);
const hp0 = await A.page.evaluate(() => __g.hero.count('potion_hp'));
ok('f. the page remembers the trade it made (it is not applied again)', await A.page.evaluate((id) => __g.trade.applied.has(id), T1.id) && (await A.page.evaluate(() => __g.hero.count('potion_hp'))) === hp0);

// ======================================================== g. cancel by walking away
await ask(); await B.page.click('.trcard button[data-a="yes"]');
await until(A.page, () => !!document.querySelector('#trwin'), null, 30);
await bagClick(A, 'i', 'potion_hp');
await seesOffer(B, { d: 0, i: [['i', 'potion_hp', 1]] });
const s1 = snap();
await A.page.evaluate(() => __g.teleport(__g.player.pos.x + 40, __g.player.pos.z));
ok('g. A walks away: called off on both, windows closed', await until(A.page, () => !__g.trade.state && !document.querySelector('#trwin'), null, 30) && await until(B.page, () => !__g.trade.state && !document.querySelector('#trwin'), null, 30));
ok('g. nothing moved', snap() === s1);
await A.page.evaluate(() => __g.teleport(__g.player.pos.x - 40, __g.player.pos.z));
await until(A.page, (id) => { const p = __rt.players().get(id); return p && Math.hypot(p.x - __g.player.pos.x, p.z - __g.player.pos.z) < 8; }, ID.B, 60);
await until(B.page, (id) => { const p = __rt.players().get(id); return p && Math.hypot(p.x - __g.player.pos.x, p.z - __g.player.pos.z) < 8; }, ID.A, 60);

// ======================================================== h. B's page closes mid-trade (A has confirmed, B not yet)
const count = (h, k, id) => !h ? 0 : k === 'i' ? (h.items?.[id] || 0) : ((k === 'w' ? h.weapons : h.gearOwned) || []).includes(id) ? 1 + ((h.spare || {})[id] || 0) : 0;
await ask(); await B.page.click('.trcard button[data-a="yes"]');
await until(A.page, () => !!document.querySelector('#trwin'), null, 30); await until(B.page, () => !!document.querySelector('#trwin'), null, 30);
await bagClick(A, 'i', 'potion_mp'); await bagClick(B, 'i', 'potion_hp');
await seesOffer(B, { d: 0, i: [['i', 'potion_mp', 1]] }); await seesOffer(A, { d: 0, i: [['i', 'potion_hp', 1]] });
await A.page.click('#trwin [data-a="lock"]'); await B.page.click('#trwin [data-a="lock"]'); await bothLocked(A); await bothLocked(B);
await A.page.click('#trwin [data-a="confirm"]');
await until(A.page, () => __g.trade.state?.phase === 'confirm' && !!__g.online.held, null, 30);
const s2 = snap(), aHp2 = await A.page.evaluate(() => __g.hero.count('potion_mp'));
// B's page closes (presence gone, channels gone; its last save as the window goes is the keepalive one)
const Bctx = B.ctx; await B.page.close({ runBeforeUnload: false }).catch(() => {}); gone('B');
ok('h. A sees B gone: the trade called off, A\'s saves run again', await until(A.page, () => !__g.trade.state && !__g.online.held, null, 120));
const hT = [...S.trades.values()].find((t) => t.state !== 'done' && t.a === ID.A);
ok('h. the server called it off, nothing moved (A\'s purse, items, B\'s world)', hT?.state === 'cancelled' && S.chars.get(ID.A).drachma === JSON.parse(s2)[0].drachma && JSON.stringify(S.chars.get(ID.B).world.hero.items) === JSON.stringify(JSON.parse(s2)[1].world.hero.items) && (await A.page.evaluate(() => __g.hero.count('potion_mp'))) === aHp2, hT);
await A.page.evaluate(() => __g.online.save(__g.onlineRecord(), { now: true }));
ok('h. A saves on (not stale)', await A.page.evaluate(() => !__g.online.stale) && S.chars.get(ID.A).rev > JSON.parse(s2)[0].rev);
await Bctx.close().catch(() => {});

// ======================================================== i. B's page closes right after the server made the trade
const B2 = await open('B', '&dx=48&dz=12', 'he'); await ready(B2.page);
await B2.page.evaluate(async ({ id, name, look, rev }) => {
  const g = __g, Pl = await import('/js/online/play.js'), C = await import('/js/online/client.js');
  g.godmode = true; g.spawner && (g.spawner.update = () => {});
  g.onlineChar = { id, name, drachma: 570, body: look.body }; g.hero.items.drachma = 570; g.hero.items.potion_hp = 4;
  g.online = Pl.onlineSession(g, C.online, { id, rev, appearance: look }, { toast: (x) => g.ui.toast(x, 7000), lang: () => 'en' });
  await g.online.save(g.onlineRecord(), { now: true });
}, { id: ID.B, name: NAME.B, look: LOOK.B, rev: S.chars.get(ID.B).rev });
await Promise.all([sees(A, ID.B), sees(B2, ID.A)]);
await until(A.page, (id) => { const p = __rt.players().get(id); return p && Math.hypot(p.x - __g.player.pos.x, p.z - __g.player.pos.z) < 8; }, ID.B, 60);
const Bx = { ...B2, name: 'B' };
await openMenu(A, ID.B); await A.page.click('#rt-pmenu button[data-a="trade"]');
await until(B2.page, () => !!document.querySelector('.trcard'), null, 30); await B2.page.click('.trcard button[data-a="yes"]');
await until(A.page, () => !!document.querySelector('#trwin'), null, 30); await until(B2.page, () => !!document.querySelector('#trwin'), null, 30);
await bagClick(A, 'i', 'potion_mp'); await bagClick(Bx, 'i', 'potion_hp'); await bagClick(Bx, 'i', 'potion_hp');
await B2.page.fill('#trwin input[name="trdrachma"]', '70'); await B2.page.press('#trwin input[name="trdrachma"]', 'Tab');
await seesOffer(A, { d: 70, i: [['i', 'potion_hp', 2]] }); await seesOffer(B2, { d: 0, i: [['i', 'potion_mp', 1]] });
await A.page.click('#trwin [data-a="lock"]'); await B2.page.click('#trwin [data-a="lock"]'); await bothLocked(A); await bothLocked(B2);
const tot0 = { hp: (await A.page.evaluate(() => __g.hero.count('potion_hp'))) + count(S.chars.get(ID.B).world.hero, 'i', 'potion_hp'), mp: (await A.page.evaluate(() => __g.hero.count('potion_mp'))) + count(S.chars.get(ID.B).world.hero, 'i', 'potion_mp'), d: S.chars.get(ID.A).drachma + S.chars.get(ID.B).drachma };
await A.page.click('#trwin [data-a="confirm"]');
await until(A.page, () => __g.trade.state?.phase === 'confirm', null, 30);
await sleep(800);
// the server makes the trade on B's confirm, and B's page is gone before its answer comes back
onCommit = (name, r) => { if (name === 'B') { gone('B'); B2.page.close({ runBeforeUnload: false }).catch(() => {}); return new Promise(() => {}); } return r; };
await B2.page.click('#trwin [data-a="confirm"]').catch(() => {});
ok('i. A gets the trade (from the server) although B\'s page went', await until(A.page, () => !__g.trade.state && !!__g.trade.last && __g.trade.applied.size >= 2, null, 90), await A.page.evaluate(() => ({ st: __g.trade.state?.phase, n: __g.trade.applied.size })));
await sleep(1500);
const aEnd = await A.page.evaluate(() => ({ hp: __g.hero.count('potion_hp'), mp: __g.hero.count('potion_mp'), d: __g.hero.count('drachma'), held: __g.online.held, stale: __g.online.stale }));
const bW = S.chars.get(ID.B).world.hero;
ok('i. B\'s saved world has the trade (its next load is right)', count(bW, 'i', 'potion_mp') >= 1 && S.chars.get(ID.B).drachma === 570 - 70, { mp: count(bW, 'i', 'potion_mp'), d: S.chars.get(ID.B).drachma });
const tot1 = { hp: aEnd.hp + count(bW, 'i', 'potion_hp'), mp: aEnd.mp + count(bW, 'i', 'potion_mp'), d: S.chars.get(ID.A).drachma + S.chars.get(ID.B).drachma };
ok('i. nothing made twice, nothing lost: draughts, nectars and drachmas counted once over the two', tot1.hp === tot0.hp && tot1.mp === tot0.mp && tot1.d === tot0.d && aEnd.d === S.chars.get(ID.A).drachma, { tot0, tot1, aEnd });
ok('i. A saves on (its rev the server\'s)', !aEnd.held && !aEnd.stale && (await A.page.evaluate(() => __g.online.rev)) === S.chars.get(ID.A).rev);

// ======================================================== j.
ok('j. no page errors', !A.errors.length && !B.errors.length && !B2.errors.length, [...A.errors, ...B.errors, ...B2.errors].slice(0, 2));
await A.ctx.close().catch(() => {}); await B2.ctx.close().catch(() => {});
await browser.close(); server.close();
console.log(`ONLINE TRADE: ${pass} passed, ${fail} failed  (${Math.round((Date.now() - t0) / 1000)} s)`);
process.exit(fail ? 1 : 0);
