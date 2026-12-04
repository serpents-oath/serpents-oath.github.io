// Roy 29.10: "Need to add an option to throw things on the floor by dragging out of the inventory." (js/toss.js, ui.js tossAsk,
// online/netloot.js). Campaign and BETA ONLINE (two pages on the stand-in Realtime server of tests/online_authority.mjs):
//   campaign: a single card dragged out over the world lies at her feet at once; a stack asks how many; an Epic asks first;
//     quest things, keys are refused (coins: no card, coins171); it waits for her to step away, then comes back to her like any find; it lies
//     TOSS.life s (a monster's drop: 120); a drag inside the satchel (onto her figure, a worn piece back) works as before;
//     two throws at once never make more than she had
//   online: A throws; B sees it at the same place; B can't take it in the owner window, A can at once; after it B picks it up
//     (Roy 29.10: B in A's party takes it inside the window too)
//     and it is gone on A; both reach it at once: exactly one gets it; the save goes out before the drop exists, a failed
//     save keeps it in the satchel; a quest thing is refused
//   PORT=9801 node tests/inv_drop.mjs [campaign|online]     SHOTS=/dir/ saves screenshots (he + en)
// Prints one line per check and "INV DROP: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9801), SHOTS = process.env.SHOTS || '';
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(PORT, r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

// ---------------------------------------------------------------- the stand-in server (as tests/online_sync.mjs)
const ID = { A: '00000000-0000-4000-8000-00000000000a', B: '00000000-0000-4000-8000-00000000000b' };
const NAME = { A: 'Alkmene', B: 'Bias' };
const pages = {}, joined = new Map(), presence = new Map(), keys = {}, queues = {};
const counts = { bc: 0, bytes: 0, ev: {} };
const deliver = (name, msg) => { const p = pages[name]; if (!p) return; queues[name] = (queues[name] || Promise.resolve()).then(() => p.evaluate((m) => window.__busIn?.(m), msg).catch(() => {})); };
const syncPres = (topic) => { const P = presence.get(topic) || new Map(); for (const n of joined.get(topic) || []) { const state = {}; for (const [k, meta] of P) state[k] = [meta]; deliver(n, { t: 'sync', topic, state }); } };
function bus(name, m) {
  const set = (t) => { let s = joined.get(t); if (!s) joined.set(t, (s = new Set())); return s; };
  if (m.t === 'join') { set(m.topic).add(name); if (m.topic === 'world') syncPres('world'); }
  else if (m.t === 'leave') { set(m.topic).delete(name); const P = presence.get(m.topic); if (P?.delete(ID[name])) syncPres(m.topic); }
  else if (m.t === 'drop') { for (const s of joined.values()) s.delete(name); for (const [t, P] of presence) if (P.delete(ID[name])) syncPres(t); }
  else if (m.t === 'track') { let P = presence.get(m.topic); if (!P) presence.set(m.topic, (P = new Map())); P.set(m.key, m.meta); syncPres(m.topic); }
  else if (m.t === 'bc') {
    counts.bc++; counts.ev[m.event] = (counts.ev[m.event] || 0) + 1; const sz = JSON.stringify(m.payload).length; counts.bytes += sz; counts['b_' + m.event] = (counts['b_' + m.event] || 0) + sz;
    for (const n of joined.get(m.topic) || []) if (n !== name) deliver(n, { t: 'bc', topic: m.topic, event: m.event, payload: m.payload });
  }
}
function rpc(name, fn, a) {
  if (fn === 'rt_hello') { keys[a.p_character] = a.p_key; return { name: NAME[name], level: 40, appearance: {}, now: Date.now() }; }
  if (fn === 'rt_who') return (a.p_ids || []).filter((i) => keys[i]).map((i) => ({ character_id: i, name: NAME[Object.keys(ID).find((x) => ID[x] === i)], level: 40, appearance: {}, pubkey: keys[i] }));
  if (fn === 'rt_guilds') return [];
    return null;
}
const STUB = ({ me, name }) => {
  if (!/^https?:$/.test(location.protocol)) return;
  const bus = (m) => window.__bus(m);
  class FakeCh {
    constructor(sock, topic, opts) { this.sock = sock; this.topic = topic; this.opts = opts; this.hs = []; this.state = {}; this.st = 'closed'; }
    on(type, filter, cb) { this.hs.push([type, filter, cb]); return this; }
    subscribe(cb) { this.cb = cb; this.sock.chans.add(this); this.join(); return this; }
    join() { if (this.sock.down) return; bus({ t: 'join', topic: this.topic }); setTimeout(() => { if (this.sock.down || !this.sock.chans.has(this)) return; this.st = 'joined'; this.cb?.('SUBSCRIBED'); }, 40); }
    async send({ event, payload }) { if (this.st !== 'joined' || this.sock.down) return 'error'; bus({ t: 'bc', topic: this.topic, event, payload }); return 'ok'; }
    async track(meta) { if (this.st !== 'joined' || this.sock.down) return 'error'; bus({ t: 'track', topic: this.topic, key: this.opts.config.presence.key, meta }); return 'ok'; }
    presenceState() { return this.state; }
    in(m) {
      if (this.st !== 'joined') return;
      if (m.t === 'bc') for (const [ty, , cb] of this.hs) if (ty === 'broadcast') cb({ event: m.event, payload: m.payload });
      if (m.t === 'sync') { this.state = m.state; for (const [ty, , cb] of this.hs) if (ty === 'presence') cb(); }
    }
  }
  class FakeRC {
    constructor() { this.chans = new Set(); this.down = false; window.__sock = this; }
    async setAuth() {}
    channel(topic, opts) { return new FakeCh(this, topic, opts); }
    removeChannel(c) { this.chans.delete(c); c.st = 'closed'; bus({ t: 'leave', topic: c.topic }); }
    disconnect() { for (const c of [...this.chans]) this.removeChannel(c); }
    isConnected() { return !this.down; }
    connect() { this.down = false; }
  }
  window.__busIn = (m) => { for (const c of window.__sock?.chans || []) if (c.topic === m.topic) c.in(m); };
  (async () => {
    const C = await import('/js/online/client.js'), R = await import('/js/online/realtime.js');
    Object.assign(C.online, { configured: () => true, signedIn: () => true, accessToken: async () => 'tok', select: async () => [{ id: me, name }], rpc: (fn, a) => window.__rpc(fn, a || {}) });
    R.RT.vendor = async () => ({ default: { RealtimeClient: FakeRC } });
    R.RT.rejoin = 3000; R.RT.heal = 1000;
  })();
};
async function open(name, extra, lang = 'en') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  if (ID[name]) { await ctx.exposeBinding('__bus', (src, m) => bus(name, m)); await ctx.exposeBinding('__rpc', async (src, fn, a) => rpc(name, fn, a)); await ctx.addInitScript(STUB, { me: ID[name], name: NAME[name] }); }
  const page = await ctx.newPage(); pages[name] = page;
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', name, String(e.stack || e).slice(0, 400)); });
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /\[online\]/.test(t) && process.env.VERBOSE) console.log(name, m.type(), t.slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=${lang}&lvl=40&story=ch2&place=elaia&hour=11${extra}`, { timeout: 300000 });
  return { name, page, ctx, errors };
}
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 250 }); return true; } catch { return false; } };
const ready = (p) => p.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });


// ---------------------------------------------------------------- helpers
const openTab = (page, tab) => page.evaluate(async (tab) => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  if (!__g.ui.invOpen) __g.ui.invBtn.click();
  for (let i = 0; i < 50 && !document.querySelector('#inventory .tab'); i++) await sleep(100);
  document.querySelector(`#inventory .tab[data-tab="${tab}"]`)?.click(); await sleep(250);
}, tab);
// a real mouse drag: from a card of the satchel to a point (the world beside the satchel, or her figure)
async function drag(page, key, to = 'world') {
  const P = await page.evaluate(({ key, to }) => {
    const b = document.querySelector(`#inventory .bcell[data-k="${CSS.escape(key)}"]`); if (!b) return null;
    b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect();
    let w = null;
    if (to === 'world') { for (const [x, y] of [[90, 380], [140, 560], [1190, 380], [1150, 600], [90, 200], [640, 40]]) { const e = document.elementFromPoint(x, y); if (e && (e.id === 'inventory' || e.tagName === 'CANVAS')) { w = [x, y]; break; } } }
    else { const v = document.querySelector(to); if (v) { const q = v.getBoundingClientRect(); w = [q.x + q.width / 2, q.y + q.height / 2]; } }
    return w && { a: [r.x + r.width / 2, r.y + r.height / 2], w };
  }, { key, to });
  if (!P) return false;
  await page.mouse.move(...P.a); await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(P.a[0] + (P.w[0] - P.a[0]) * i / 8, P.a[1] + (P.w[1] - P.a[1]) * i / 8); await sleep(30); }
  const mid = await page.evaluate(() => { const gh = document.querySelector('.dndghost'); return gh ? { l: gh.dataset.l || '', ok: gh.classList.contains('dropover'), no: gh.classList.contains('dropno') } : null; });
  await page.mouse.up(); await sleep(300);
  return mid || true;
}
const onGround = (page, id) => page.evaluate((id) => __g.pickups.filter((L) => L.id === id && !L.gone && L.root.parent).map((L) => ({ n: L.n, tossed: !!L.tossed, away: L.away || 0, life: L.life || 120, x: L.pos.x, z: L.pos.z, d: Math.hypot(L.pos.x - __g.player.pos.x, L.pos.z - __g.player.pos.z), net: L.net?.i || null, o: L.net?.o || null })), id);
const has = (page, id) => page.evaluate((id) => (__g.hero.items[id] != null ? __g.hero.count(id) : __g.hero.copies(id)), id);
const box = (page) => page.evaluate(() => { const b = document.querySelector('#inventory .itoss'); return b ? { text: b.textContent.replace(/\s+/g, ' ').trim(), range: !!b.querySelector('input[type=range]'), max: +(b.querySelector('input')?.max || 0), dear: !!b.querySelector('.dear') } : null; });
const lastToast = (page) => page.evaluate(() => [...document.querySelectorAll('#notes .note:not(.out) p, #toast:not(.hidden)')].map((x) => x.textContent.trim()).filter(Boolean).pop() || '');
const stepAwayAndBack = (page, back = true) => page.evaluate(async (back) => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), p = __g.player.pos, x0 = p.x, z0 = p.z;
  p.set(x0 + 7, __g.world.ground(x0 + 7, z0), z0); await sleep(1200);
  if (back) { p.set(x0, __g.world.ground(x0, z0), z0); }
}, back);
async function stock(page, extra = {}) {
  return page.evaluate(async (extra) => {
    const D = await import('/js/drops.js'), H = __g.hero;
    for (const k of Object.keys(H.items)) delete H.items[k];
    Object.assign(H.items, { wolf_pelt: 5, potion_hp: 3, honey_jar: 1, bronze_key: 1, drachma: 50, ...extra });
    let n = null, e = null;
    // (ones she does not own yet: a random Normal she already had, e.g. set_argive_sword1 at ch2, made it 2 copies)
    const fresh = (id) => id && !H.copies(id) ? id : null;
    for (let i = 0; i < 200 && (!n || !e); i++) { n ||= fresh(D.dropItem(30, 0, Math.random, { kind: 'weapon' })); e ||= fresh(D.dropItem(30, 1, Math.random, { kind: 'weapon' })); }
    // (Roy 03.12, campgear: the campaign drops no catalog weapon; its own weapons stand in: a rare one as the Normal, an epic one)
    if (__g.campGear) { n = __g.campGear.W.map((d) => d.id).find((id) => fresh(id) && __g.campGear.WBY.get(id).rarity === 'rare'); e = __g.campGear.W.map((d) => d.id).find((id) => fresh(id) && __g.campGear.WBY.get(id).rarity === 'epic'); }
    // (the id as the satchel keeps it: a drop at its own native level is stored without the '@level', e.g.
    // sa_woodsman_bite@29 -> sa_woodsman_bite, so its card, its count and the worn weapon all use the stored id)
    const kept = (id) => { const was = new Set(H.weapons); __g.give(id, 1, true); return [...H.weapons].find((x) => !was.has(x)) || id; };
    n = kept(n); e = kept(e);
    __g.ui.closeInventory?.();
    return { normal: n, epic: e, worn: H.weapon, has: [H.copies(n), H.copies(e)] };
  }, extra);
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name) }); };

// ======================================================== the campaign
if (want('campaign')) {
  const C = await open('C', '&dx=45&dz=10&hour=11&story=ch2');
  await ready(C.page); await sleep(1500);
  await C.page.evaluate(() => { __g.godmode = true; });
  const S = await stock(C.page);
  ok('campaign: stocked (a Normal and an Epic weapon, a stack, quest things, coins)', S.normal && S.epic && S.has.every((x) => x === 1), S);

  // a drag inside the satchel still wears a weapon (onto her figure) and takes it off (the slot back into the bag)
  // (her figure is the satchel's side panel, shown only once its toggle is on (ui.js setSide; off by default): opened for this
  // drag and closed again after, so the drags over the world below see the satchel as before)
  await openTab(C.page, 'weapons');
  await C.page.evaluate(async () => { __g.ui.setInvSide(true); for (let i = 0; i < 50 && !document.querySelector('#previewwin .pvview'); i++) await new Promise((r) => setTimeout(r, 100)); });
  const fig = await drag(C.page, 'weapon:' + S.normal, '#previewwin .pvview');
  const worn = await C.page.evaluate(() => __g.hero.weapon);
  ok('campaign: drag onto her figure still wears it', !!fig && worn === S.normal, { worn, want: S.normal, figure: !!fig });
  await C.page.evaluate(() => __g.ui.setInvSide(false));
  await C.page.evaluate(async (id) => { const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); __g.player.equip(id); __g.ui.refreshInventory(__g.invData()); await sleep(200); }, S.worn);
  ok('campaign: ... and back (the old weapon worn again)', (await C.page.evaluate(() => __g.hero.weapon)) === S.worn);

  // a single Normal weapon: out over the world, gone from the satchel at once, at her feet
  await openTab(C.page, 'weapons');
  const g0 = await drag(C.page, 'weapon:' + S.normal);
  const w1 = await onGround(C.page, S.normal);
  ok('campaign: the ghost says "Drop on the ground" over the world', g0?.ok && /Drop on the ground/.test(g0.l), g0);
  ok('campaign: a Normal weapon dragged out lies at her feet, not in the satchel', (await has(C.page, S.normal)) === 0 && w1.length === 1 && w1[0].d < 2.6 && w1[0].tossed && !(await box(C.page)), w1);
  await shot(C.page, 'en_campaign_dropped.png');
  await sleep(2500);
  ok('campaign: it does not fly back while she stands there', (await onGround(C.page, S.normal)).length === 1 && (await has(C.page, S.normal)) === 0);
  await C.page.evaluate(() => __g.ui.closeInventory());
  await stepAwayAndBack(C.page);
  const back = await C.page.waitForFunction((id) => __g.hero.copies(id) === 1, S.normal, { timeout: 30000, polling: 200 }).then(() => true, () => false);
  ok('campaign: she steps away and back: she picks it up again (one copy)', back && (await onGround(C.page, S.normal)).length === 0, { has: await has(C.page, S.normal) });

  // a stack: how many (all at first), 2 of 5
  await openTab(C.page, 'items');
  await drag(C.page, 'item:wolf_pelt');
  const B1 = await box(C.page);
  ok('campaign: a stack asks how many (a range up to 5, all at first)', B1?.range && B1.max === 5, B1);
  await shot(C.page, 'en_campaign_howmany.png');
  await C.page.evaluate(() => { const r = document.querySelector('#inventory .itoss input'); r.value = '2'; r.dispatchEvent(new Event('input')); document.querySelector('#inventory .itoss .drop').click(); });
  await sleep(400);
  const pel = await onGround(C.page, 'wolf_pelt');
  ok('campaign: 2 of 5 thrown: 3 left, one find of 2 on the ground', (await has(C.page, 'wolf_pelt')) === 3 && pel.length === 1 && pel[0].n === 2, { left: await has(C.page, 'wolf_pelt'), pel });

  // an Epic: asked first; Keep keeps it
  await openTab(C.page, 'weapons');
  await drag(C.page, 'weapon:' + S.epic);
  const B2 = await box(C.page);
  ok('campaign: an Epic asks first (no range, a word on its worth)', B2 && !B2.range && B2.dear && /Epic item/.test(B2.text), B2);
  await shot(C.page, 'en_campaign_epic.png');
  await C.page.evaluate(() => document.querySelector('#inventory .itoss .keep').click()); await sleep(300);
  ok('campaign: Keep: the Epic stays', (await has(C.page, S.epic)) === 1 && (await onGround(C.page, S.epic)).length === 0);
  await drag(C.page, 'weapon:' + S.epic);
  await C.page.evaluate(() => document.querySelector('#inventory .itoss .drop').click()); await sleep(400);
  ok('campaign: Drop: the Epic lies on the ground', (await has(C.page, S.epic)) === 0 && (await onGround(C.page, S.epic)).length === 1);

  // refused: quest things, keys (and the ghost says so). coins171 (Roy 14.11): the drachmas are no square any more (thrown from
  // the purse's coin: tests/coins171.mjs), so there is no coin card to drag
  await openTab(C.page, 'items');
  const ref = {};
  for (const id of ['honey_jar', 'bronze_key']) { const gm = await drag(C.page, 'item:' + id); ref[id] = { ghost: gm?.no, toast: await lastToast(C.page), have: await has(C.page, id), ground: (await onGround(C.page, id)).length }; }
  ok('campaign: a quest thing and a key are refused (red ghost, a toast, kept)', Object.values(ref).every((r) => r.ghost && r.have > 0 && r.ground === 0) && /Quest item/.test(ref.honey_jar.toast), ref);
  const wornT = await C.page.evaluate((id) => { const w0 = __g.hero.weapon; __g.player.equip(id); const r = __g.toss.tossBlock(id); __g.player.equip(w0); return r; }, S.normal);
  ok('campaign: what she wears can\'t be thrown (tossBlock)', wornT === 'worn', wornT);

  // its life: TOSS.life (300 s) for a thrown one, a monster's 120 s unchanged; not in the save
  const life = await C.page.evaluate(async (id) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), L = __g.pickups.find((x) => x.id === id);
    __g.dropLoot('wool', 1, __g.player.pos.x + 30, __g.player.pos.z); const M = __g.pickups[__g.pickups.length - 1];
    const r = { tossLife: L.life, monsterLife: M.life || 120 };
    L.t = 299.9; for (let i = 0; i < 60 && __g.pickups.includes(L); i++) await sleep(250); r.goneAfter = !__g.pickups.includes(L) && !L.root.parent;
    M.root.removeFromParent(); __g.pickups.splice(__g.pickups.indexOf(M), 1);
    return r;
  }, S.epic);
  ok('campaign: a thrown find lies 300 s (a monster\'s 120 s), then it is gone', life.tossLife === 300 && life.monsterLife === 120 && life.goneAfter, life);

  // two throws at once: never more than she had
  const dbl = await C.page.evaluate(async () => {
    const before = __g.hero.count('potion_hp'), k0 = __g.pickups.filter((L) => L.id === 'potion_hp').reduce((a, L) => a + L.n, 0);
    const r = await Promise.all([__g.toss.toss('potion_hp', 3), __g.toss.toss('potion_hp', 3)]);
    const after = __g.hero.count('potion_hp'), k1 = __g.pickups.filter((L) => L.id === 'potion_hp').reduce((a, L) => a + L.n, 0) - k0;
    return { before, after, ground: k1, r };
  });
  ok('campaign: two throws at once: the satchel and the ground still hold exactly what she had', dbl.after + dbl.ground === dbl.before, dbl);
  // Roy 29.10: the Weapons tab full (48 copies): a weapon given stays on the ground by her; a monster's weapon drop is not picked up
  const wf = await C.page.evaluate(async (S) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), g = __g, H = g.hero, Sat = g.satchel, p = g.player.pos;
    const dk = H.devKit, kept = H.weapons.filter((id) => id !== H.weapon && id !== S.epic).map((id) => [id, H.copies(id)]); H.devKit = false; for (const [id] of kept) H.loseCopies(id, 99); // (the lvl= start's armoury has no limit, main.js devKit: a player's satchel here, the hand's weapon and the Epic)
    const spare0 = H.spare[S.worn] | 0; H.addSpare(S.worn, 48); const full = Sat.used(H, 'weapons') >= Sat.cap(H, 'weapons');
    const c0 = H.copies(S.epic), k0 = g.pickups.length; g.give(S.epic, 1); await sleep(100);
    const given = { kept: H.copies(S.epic) === c0, lies: g.pickups.slice(k0).some((L) => L.id === S.epic) };
    const k1 = g.pickups.length; g.dropLoot(S.epic, 1, p.x + .2, p.z, true); const L = g.pickups[k1]; if (L) { L.t = 2; L.away = 0; L.pos.x = p.x + .2; L.pos.z = p.z; }
    await sleep(1200); const walked = { stays: !!L && g.pickups.includes(L), kept: H.copies(S.epic) === c0 };
    H.spare[S.worn] = spare0; if (!spare0) delete H.spare[S.worn]; // (room again: she takes it)
    if (L) { L.pos.x = p.x + .2; L.pos.z = p.z; } await sleep(1500);
    const after = { taken: !!L && !g.pickups.includes(L), copies: H.copies(S.epic) };
    for (const q of g.pickups.filter((x) => x.id === S.epic)) q.root.removeFromParent(); g.pickups = g.pickups.filter((x) => x.id !== S.epic);
    while (H.copies(S.epic) > c0) H.loseCopies(S.epic, 1);
    for (const [id, n] of kept) { H.addWeapon(id); if (n > 1) H.addSpare(id, n - 1); } H.devKit = dk;
    return { full, given, walked, after, c0 };
  }, S);
  ok('campaign: (Roy 29.10) the Weapons tab full: a weapon given stays on the ground by her (not in the satchel)', wf.full && wf.given.kept && wf.given.lies, wf);
  ok('campaign: (Roy 29.10) a weapon dropped at her feet with the tab full is not picked up; with room again it is', wf.walked.stays && wf.walked.kept && wf.after.taken && wf.after.copies === wf.c0 + 1, wf);

  // Hebrew: the picker in the game's own words
  await C.page.evaluate(() => __g.ui.closeInventory());
  const Hh = await open('H', '&dx=45&dz=10&hour=11&story=ch2', 'he');
  await ready(Hh.page); await sleep(1500);
  await stock(Hh.page); await openTab(Hh.page, 'items'); await drag(Hh.page, 'item:wolf_pelt');
  const BH = await box(Hh.page);
  ok('campaign (he): the picker speaks Hebrew', BH && /כמה לזרוק/.test(BH.text), BH);
  await shot(Hh.page, 'he_campaign_howmany.png');
  await Hh.page.evaluate(() => document.querySelector('#inventory .itoss .keep').click());
  ok('campaign: no page errors', !C.errors.length && !Hh.errors.length, [...C.errors, ...Hh.errors].slice(0, 3));
  await C.ctx.close(); await Hh.ctx.close();
}

// ======================================================== BETA ONLINE: two players
if (want('online')) {
  const t0 = Date.now();
  const [A, B] = await Promise.all([open('A', '&mode=online&dx=45&dz=10&hour=11&story=ch2'), open('B', '&mode=online&dx=48&dz=12&hour=11&story=ch2')]);
  await Promise.all([ready(A.page), ready(B.page)]);
  console.log(`      both in the world after ${Math.round((Date.now() - t0) / 1000)} s`);
  for (const P of [A, B]) await P.page.evaluate(() => { __g.godmode = true; });
  const sees = (P, other) => until(P.page, (id) => !!(window.__rt?.players?.().get(id) && __g.netAuth?.on?.() && __rt.layer?.loot), other, 300);
  ok('online: both see each other', (await Promise.all([sees(A, ID.B), sees(B, ID.A)])).every(Boolean));
  for (const P of [A, B]) await P.page.evaluate(() => { __rt.layer.loot.LOOT.own = 6; }); // (the owner window, short for the test)
  const SA = await stock(A.page);
  await stock(B.page, { wolf_pelt: 0 });
  // the save goes out before the drop exists (a stand-in save that counts what lies on the ground then)
  await A.page.evaluate(() => { window.__saves = []; __g.noSave = false; __g.online = { rev: 1, async save(rec, o) { __saves.push({ now: !!o?.now, pelts: __g.hero.count('wolf_pelt'), ground: __g.pickups.filter((L) => L.id === 'wolf_pelt').length }); await new Promise((r) => setTimeout(r, 300)); this.rev++; } }; });
  await openTab(A.page, 'items');
  await drag(A.page, 'item:wolf_pelt');
  await A.page.evaluate(() => { const r = document.querySelector('#inventory .itoss input'); r.value = '1'; r.dispatchEvent(new Event('input')); document.querySelector('#inventory .itoss .drop').click(); });
  await until(A.page, () => __g.pickups.some((L) => L.id === 'wolf_pelt' && L.net), null, 10);
  const sv = await A.page.evaluate(() => __saves.slice());
  const a1 = await onGround(A.page, 'wolf_pelt');
  ok('online: A throws one pelt: the save went out first (now), with 4 pelts and nothing on the ground', !!sv.find((x) => x.now) && sv.find((x) => x.now).pelts === 4 && sv.find((x) => x.now).ground === 0, sv);
  ok('online: ... then it lies at her feet, a shared drop (A\'s)', a1.length === 1 && a1[0].net && a1[0].o === ID.A && a1[0].n === 1, a1);
  await shot(A.page, 'en_online_dropped.png');
  const seen = await until(B.page, (i) => __g.pickups.some((L) => L.net?.i === i), a1[0]?.net, 20);
  const b1 = await onGround(B.page, 'wolf_pelt');
  ok('online: B sees it at the same place', seen && b1.length === 1 && Math.hypot(b1[0].x - a1[0].x, b1[0].z - a1[0].z) < .4, { a: a1[0], b: b1[0] });
  await shot(B.page, 'en_online_seen_by_b.png');
  // B on top of it in A's window: not hers
  await B.page.evaluate(({ x, z }) => { __g.player.pos.set(x, __g.world.ground(x, z), z); }, a1[0]);
  await sleep(1500);
  ok('online: B can\'t take it in the owner window', (await has(B.page, 'wolf_pelt')) === 0 && (await onGround(B.page, 'wolf_pelt')).length === 1);
  const gotB = await until(B.page, () => __g.hero.count('wolf_pelt') === 1, null, 120);
  const goneA = await until(A.page, () => !__g.pickups.some((L) => L.id === 'wolf_pelt' && L.root.parent), null, 60);
  ok('online: after the window B picks it up, and it is gone on A', gotB && goneA, { b: await has(B.page, 'wolf_pelt'), a: (await onGround(A.page, 'wolf_pelt')).length, sa: await A.page.evaluate(() => __rt.layer.loot.stats), sb: await B.page.evaluate(() => __rt.layer.loot.stats) });
  // her own: hers at once (steps away and back inside the window: a long one here, the pages are slow; B well away)
  await B.page.evaluate(() => { const p = __g.player.pos; p.set(p.x + 25, __g.world.ground(p.x + 25, p.z), p.z); });
  for (const P of [A, B]) await P.page.evaluate(() => { __rt.layer.loot.LOOT.own = 600; });
  await A.page.evaluate(() => __g.toss.toss('potion_hp', 1));
  await A.page.evaluate(() => __g.ui.closeInventory());
  await stepAwayAndBack(A.page);
  const mine = await until(A.page, () => __g.hero.count('potion_hp') === 3, null, 180);
  for (const P of [A, B]) await P.page.evaluate(() => { __rt.layer.loot.LOOT.own = 6; }); // (two software-GL pages: game time runs far slower than the clock)
  if (process.env.DBG) console.log('DBG', JSON.stringify(await A.page.evaluate(() => ({ p: [__g.player.pos.x, __g.player.pos.z], L: __g.pickups.filter((L) => L.id === 'potion_hp').map((L) => ({ x: L.pos.x, z: L.pos.z, away: L.away, t: L.t, net: L.net, par: !!L.root.parent })), paused: __g.paused, state: __g.state }))));
  ok('online: her own throw: she picks it back up at once (in the window)', mine, { has: await has(A.page, 'potion_hp') });
  // both on it at once after the window: exactly one gets it
  const p0 = await Promise.all([has(A.page, 'potion_hp'), has(B.page, 'potion_hp')]);
  const ids0 = (await onGround(A.page, 'potion_hp')).map((d) => d.net);
  await A.page.evaluate(() => __g.toss.toss('potion_hp', 1));
  const d2 = (await onGround(A.page, 'potion_hp')).find((d) => !ids0.includes(d.net));
  await until(B.page, (i) => __g.pickups.some((L) => L.net?.i === i), d2?.net, 20);
  await B.page.evaluate(({ x, z }) => { __g.player.pos.set(x + 6, __g.world.ground(x + 6, z), z); }, d2);
  await A.page.evaluate(({ x, z }) => { __g.player.pos.set(x + 6, __g.world.ground(x + 6, z), z); }, d2);
  await sleep(7000); // (the owner window passes, both away)
  // both step onto it in the same moment, each find already old enough to come to hand
  await Promise.all([A, B].map((P) => P.page.evaluate(({ x, z, net }) => { const L = __g.pickups.find((q) => q.net?.i === net); if (L) { L.t = Math.max(L.t, 1); L.away = 0; } __g.player.pos.set(x, __g.world.ground(x, z), z); }, d2)));
  await Promise.all([A, B].map((P) => until(P.page, (net) => !__g.pickups.some((q) => q.net?.i === net && q.root.parent), d2?.net, 60)));
  await sleep(3000);
  const p1 = await Promise.all([has(A.page, 'potion_hp'), has(B.page, 'potion_hp')]);
  const g2 = await Promise.all([A, B].map((P) => P.page.evaluate((net) => __g.pickups.filter((q) => q.net?.i === net && q.root.parent).length, d2?.net)));
  ok('online: both reach it at once: exactly one of them gets it (no copy)', (p1[0] - p0[0] + 1) + (p1[1] - p0[1]) === 1 && g2.every((x) => x === 0), { before: p0, after: p1, ground: g2 });
  // Roy 29.10: "the dropper AND their party members can pick it up" in the window: A and B in one party, a long window; B takes it at once
  for (const P of [A, B]) await P.page.evaluate(() => { __rt.layer.loot.LOOT.own = 600; const f = __rt.__ms0 || (__rt.__ms0 = __rt.myState); __rt.myState = () => ({ ...f(), party_id: 'party-test' }); });
  const pp0 = await has(B.page, 'potion_hp'), ids1 = (await onGround(A.page, 'potion_hp')).map((d) => d.net);
  await A.page.evaluate(() => __g.toss.toss('potion_hp', 1));
  const d3 = (await onGround(A.page, 'potion_hp')).find((d) => !ids1.includes(d.net));
  await A.page.evaluate(({ x, z }) => { __g.player.pos.set(x + 8, __g.world.ground(x + 8, z), z); }, d3);
  const seen3 = await until(B.page, (i) => __g.pickups.some((L) => L.net?.i === i && L.net.pt === 'party-test'), d3?.net, 20);
  await B.page.evaluate(({ x, z, net }) => { const L = __g.pickups.find((q) => q.net?.i === net); if (L) { L.t = Math.max(L.t, 1); } __g.player.pos.set(x, __g.world.ground(x, z), z); }, d3);
  const gotP = await until(B.page, (n) => __g.hero.count('potion_hp') === n + 1, pp0, 60);
  ok('online: a party member (B, A\'s party) picks up A\'s throw inside the owner window', seen3 && gotP, { seen3, b: await has(B.page, 'potion_hp'), pp0, d3 });
  // Roy 29.10: B's Items tab full: A's throw (a pelt) lies there and B, standing on it, does not take it; with room again B does
  await B.page.evaluate(() => { __g.hero.devKit = false; __g.hero.items.wolf_pelt = 9999 * 48; }); // (devKit: the lvl= start's no-limit armoury, off: a player's satchel)
  const ids4 = (await onGround(A.page, 'wolf_pelt')).map((d) => d.net);
  await A.page.evaluate(() => __g.toss.toss('wolf_pelt', 1));
  const d4 = (await onGround(A.page, 'wolf_pelt')).find((d) => !ids4.includes(d.net));
  await A.page.evaluate(({ x, z }) => { __g.player.pos.set(x + 8, __g.world.ground(x + 8, z), z); }, d4);
  const seen4 = await until(B.page, (i) => __g.pickups.some((L) => L.net?.i === i), d4?.net, 20);
  await B.page.evaluate(({ x, z, net }) => { const L = __g.pickups.find((q) => q.net?.i === net); if (L) L.t = Math.max(L.t, 1); __g.player.pos.set(x, __g.world.ground(x, z), z); }, d4);
  await sleep(4000);
  const full4 = await B.page.evaluate((net) => ({ n: __g.hero.count('wolf_pelt'), lies: __g.pickups.some((q) => q.net?.i === net && q.root.parent) }), d4?.net);
  await B.page.evaluate(({ x, z }) => { __g.hero.items.wolf_pelt = 5; __g.hero.devKit = true; __g.player.pos.set(x, __g.world.ground(x, z), z); }, d4);
  const took4 = await until(B.page, () => __g.hero.count('wolf_pelt') === 6, null, 60);
  ok('online: (Roy 29.10) B\'s Items tab full: A\'s throw stays on the ground under B; with room again B takes it', seen4 && full4.n === 9999 * 48 && full4.lies && took4, { seen4, full4, took4 });
  for (const P of [A, B]) await P.page.evaluate(() => { __rt.myState = __rt.__ms0; __rt.layer.loot.LOOT.own = 6; });
  // a failed save: nothing is made, it stays in the satchel
  const fl = await A.page.evaluate(async () => { __g.online = { rev: 5, async save() {} }; const n0 = __g.hero.count('potion_hp'), k0 = __g.pickups.length; const r = await __g.toss.toss('potion_hp', 1); return { r, kept: __g.hero.count('potion_hp') === n0, made: __g.pickups.length - k0 }; });
  ok('online: a save that fails: no drop, the item stays in the satchel', fl.r === false && fl.kept && fl.made === 0, fl);
  const qA = await A.page.evaluate(async () => ({ q: await __g.toss.toss('honey_jar', 1), have: __g.hero.count('honey_jar') }));
  ok('online: a quest thing is never thrown', qA.q === false && qA.have === 1, qA);
  ok('online: no page errors', !A.errors.length && !B.errors.length, [...A.errors, ...B.errors].slice(0, 3));
}

console.log(`INV DROP: ${pass} passed, ${fail} failed`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
