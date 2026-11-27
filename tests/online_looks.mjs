// BETA ONLINE: how things look (Roy 27.10, fixes area "looks"):
//   1. "In the village you start in, put the statue in the middle of the village, and show people praying to it": the statue
//      stands at the start hamlet's middle (poi.js H.plaza), with villagers kneeling round it, turned to it, praying (moving)
//   2. "The axe in the game points up instead of down (with the sharp part)" and his reference picture (a small knight): a
//      one-handed sword or axe is held low in the right hand, across the front of the body, forward and up at ~33 degrees,
//      standing and walking, out of a fight and in one; the axe's edge turned down (campaign and online: models.js carryV)
//   3. "In character creation, if you choose the axe, it mirrors its look on its own": the creator's rest pose
//      (selectposes.js) keeps the axe's bit on one side, frame after frame
//   4. "In the INVENTORY, don't show me my character LIVE; a picture is enough": online, the satchel's figure is drawn once
//      when it opens and again only when her gear changes (online/stillpic.js), never while she walks
//   5. "You also can't see other people's ITEMS": B sees A wearing A's gear (presence: ids, checked against the catalogue);
//      ids that are not real pieces of their slot are left off; (Roy 29.10) the creator's three outfits (white, leather,
//      dark cloth) show on B as on A, an older client's battle dress as the look's own outfit
//   6. a food draught (eatfood.js) is eaten on the others' screens: the food in A's hand on B; a flask draught keeps the flask
// Two game pages (A and B) over the stand-in for Supabase Realtime of tests/online_sync.mjs.
//   PORT=9681 node tests/online_looks.mjs      (serves this folder itself on PORT)
//   SHOTS=<folder>  where the pictures go (default: the scratchpad's looks folder)
// Prints one line per check and "ONLINE LOOKS: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9681);
const OUT = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/looks/test';
await mkdir(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
const own = await new Promise((r) => { server.once('error', () => r(false)); server.listen(PORT, () => r(true)); });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

// ---------------------------------------------------------------- the stand-in server
const ID = { A: '00000000-0000-4000-8000-00000000000a', B: '00000000-0000-4000-8000-00000000000b' };
const NAME = { A: 'Alkmene', B: 'Bias' };
const pages = {}; // name -> page
const joined = new Map(); // topic -> Set(name)
const presence = new Map(); // topic -> Map(key -> meta)
const keys = {}; // character id -> pubkey
const counts = { bc: 0, st: 0, mk: 0, track: 0, actions: 0 };
const hidePres = new Set(); // 'B<-A': B is not told of A's presence
let failWho = {};
const queues = {}; // name -> the promise chain of its deliveries (in order)
const deliver = (name, msg) => { const p = pages[name]; if (!p) return; queues[name] = (queues[name] || Promise.resolve()).then(() => p.evaluate((m) => window.__busIn?.(m), msg).catch(() => {})); };
const syncPres = (topic) => {
  const P = presence.get(topic) || new Map();
  for (const n of joined.get(topic) || []) {
    const state = {}; for (const [k, meta] of P) { const who = Object.keys(ID).find((x) => ID[x] === k); if (hidePres.has(n + '<-' + who)) continue; state[k] = [meta]; }
    deliver(n, { t: 'sync', topic, state });
  }
};
function bus(name, m) {
  const set = (t) => { let s = joined.get(t); if (!s) joined.set(t, (s = new Set())); return s; };
  if (m.t === 'join') { set(m.topic).add(name); if (m.topic === 'world') syncPres('world'); }
  else if (m.t === 'leave') { set(m.topic).delete(name); const P = presence.get(m.topic); if (P?.delete(ID[name])) syncPres(m.topic); }
  else if (m.t === 'drop') { for (const s of joined.values()) s.delete(name); for (const [t, P] of presence) if (P.delete(ID[name])) syncPres(t); }
  else if (m.t === 'track') { counts.track++; let P = presence.get(m.topic); if (!P) presence.set(m.topic, (P = new Map())); P.set(m.key, m.meta); syncPres(m.topic); }
  else if (m.t === 'bc') {
    counts.bc++; if (m.event === 'st') counts.st++; if (m.event === 'mk') counts.mk++;
    try { if (m.event === 'st' && JSON.parse(m.payload.d).e) counts.actions++; } catch { /* */ }
    for (const n of joined.get(m.topic) || []) if (n !== name) deliver(n, { t: 'bc', topic: m.topic, event: m.event, payload: m.payload });
  }
}
function rpc(name, fn, a) {
  if (fn === 'rt_hello') { keys[a.p_character] = a.p_key; return { name: NAME[name], level: 40, appearance: {}, now: Date.now() }; }
  if (fn === 'rt_who') {
    if (failWho[name] > 0) { failWho[name]--; throw new Error('NETWORK'); }
    return (a.p_ids || []).filter((i) => keys[i]).map((i) => ({ character_id: i, name: NAME[Object.keys(ID).find((x) => ID[x] === i)], level: 40, appearance: {}, pubkey: keys[i] }));
  }
  if (fn === 'rt_guilds') return [];
  return null;
}

// the page side: the client and the Realtime library stood in for, before the game's modules run
const STUB = ({ me, name }) => {
  if (!/^https?:$/.test(location.protocol)) return; // (the blank page before the game's)
  window.__olsync = { me };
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
    // the socket drops: the server forgets my presence and channels; the channels close and are NOT rejoined by the library
    drop() { this.down = true; for (const c of this.chans) { c.st = 'closed'; c.cb?.('CLOSED'); } bus({ t: 'drop' }); }
  }
  window.__busIn = (m) => { for (const c of window.__sock?.chans || []) if (c.topic === m.topic) c.in(m); };
  (async () => {
    const C = await import('/js/online/client.js'), R = await import('/js/online/realtime.js');
    Object.assign(C.online, { configured: () => true, signedIn: () => true, accessToken: async () => 'tok',
      select: async () => [{ id: me, name }], rpc: (fn, a) => window.__rpc(fn, a || {}) });
    R.RT.vendor = async () => ({ default: { RealtimeClient: FakeRC } });
    R.RT.rejoin = 3000; R.RT.heal = 1000; // (quicker than live, so the test does not wait minutes)
  })();
};

async function open(name, extra) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.exposeBinding('__bus', (src, m) => bus(name, m));
  await ctx.exposeBinding('__rpc', async (src, fn, a) => { try { return rpc(name, fn, a); } catch (e) { throw e; } });
  await ctx.addInitScript(STUB, { me: ID[name], name: NAME[name] });
  const page = await ctx.newPage(); pages[name] = page;
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', name, String(e.stack || e).slice(0, 300)); });
  page.on('console', (m) => { const t = m.text(); if (/\[online\]/.test(t) && process.env.VERBOSE) console.log(name, t.slice(0, 200)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=40&story=ch2&place=elaia&hour=11${extra}`, { timeout: 300000 });
  return { name, page, ctx, errors };
}
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 250 }); return true; } catch { return false; } };
const ready = (p) => p.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });

const shot = async (P, f, clip) => { await P.page.evaluate(() => { document.getElementById('ui').style.visibility = 'hidden'; }); await sleep(400); await P.page.screenshot({ path: path.join(OUT, f), timeout: 120000, ...(clip ? { clip } : {}) }).catch((e) => console.log('      (no screenshot', String(e).slice(0, 80) + ')')); await P.page.evaluate(() => { document.getElementById('ui').style.visibility = ''; }); };
// a square round her (or a figure) on the screen
const around = (P, fn, arg, half = 150) => P.page.evaluate(([src, arg, half]) => { const f = eval(src), o = f(arg), g = __g, v = o.clone(); v.y += .9; v.project(g.R.camera); const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; return { x: Math.max(0, Math.min(innerWidth - 2 * half, x - half)), y: Math.max(0, Math.min(innerHeight - 2 * half, y - half)), width: 2 * half, height: 2 * half }; }, [fn.toString(), arg, half]);

const t0 = Date.now();
const [A, B] = await Promise.all([open('A', '&mode=online&dx=45&dz=10'), open('B', '&mode=online&dx=49&dz=12')]);
await Promise.all([ready(A.page), ready(B.page)]);
console.log(`      both in the world after ${Math.round((Date.now() - t0) / 1000)} s`);
for (const P of [A, B]) await P.page.evaluate(() => { __g.godmode = true; if (__g.spawner) __g.spawner.lull = 1e9; });

// ======================================================== 1. the statue in the middle of the village, and its worshippers
await until(A.page, () => !!__g.statue, null, 120);
const V = await A.page.evaluate(async () => {
  const g = __g, st = g.statue, a = st.at, H = g.poiHamlets.find((h) => h.id === a.hamlet), T = await import('/js/terrain.js');
  const W = st.worshippers || [];
  const ws = W.map((w) => { const r = w.rig.root, d = Math.hypot(r.position.x - a.x, r.position.z - a.z), face = Math.atan2(a.x - r.position.x, a.z - r.position.z), off = Math.atan2(Math.sin(face - r.rotation.y), Math.cos(face - r.rotation.y));
    return { d: +d.toFixed(2), off: +off.toFixed(2), hip: +w.rig.hip.position.y.toFixed(2), knee: +(w.rig.kneeL?.rotation.x || 0).toFixed(2), dy: +(r.position.y - g.world.ground(r.position.x, r.position.z)).toFixed(3), inScene: r.parent === g.scene }; });
  const lotGap = Math.min(...H.lots.map((l) => Math.hypot(l.x - a.x, l.z - a.z) - (l.rad || 1)));
  const h0 = T.heightAt(a.x, a.z); let lo = h0, hi = h0; for (let k = 0; k < 8; k++) { const h = T.heightAt(a.x + Math.cos(k * .785) * 3, a.z + Math.sin(k * .785) * 3); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  const wet = g.world.depthAt ? g.world.depthAt(a.x, a.z) : 0;
  const cols = [...new Set([...g.world.collide.map.values()].flat())].filter((c) => c.kind === 'worshipper').length;
  return { mid: Math.hypot(a.x - H.cx, a.z - H.cz), plaza: !!H.plaza, start: H.start, lotGap, road: T.roadAt(a.x, a.z), slope: hi - lo, wet, ws, cols, well: H.lots.some((l) => l.type === 'well') };
});
ok('1. the statue stands in the middle of the start hamlet (its green)', V.start && V.plaza && V.mid < .5, { mid: V.mid });
ok('1. on dry, flat ground, clear of the houses and the road', V.lotGap > 1.4 && V.road > 4 && V.slope < .5 && !(V.wet > 0), { lotGap: +V.lotGap.toFixed(1), road: +V.road.toFixed(1), slope: +V.slope.toFixed(2), wet: V.wet });
ok('1. the hamlet keeps its well (round the green)', V.well);
ok('1. villagers kneel round it, turned to it, on the ground', V.ws.length >= 3 && V.ws.every((w) => w.inScene && w.d > 1.6 && w.d < 3.2 && Math.abs(w.off) < .2 && w.hip < .7 && Math.abs(w.dy) < .05), V.ws);
ok('1. each worshipper is solid', V.cols === V.ws.length, V.cols);
// near them: they pray (arms and bowed body move) while she stands by
await A.page.evaluate(async () => { const g = __g, a = g.statue.at; await g.teleport(a.x + Math.sin(a.ry) * 4.2, a.z + Math.cos(a.ry) * 4.2); g.cam.yaw = g.cam.yawCur = Math.PI / 4; g.cam.zoom = .55; g.cam.pitch = .55; g.player.facing = Math.atan2(a.x - g.player.pos.x, a.z - g.player.pos.z); g.snapCam?.(); });
const pray = await A.page.evaluate(async () => {
  const W = __g.statue.worshippers, snap = () => W.map((w) => [w.rig.armL.rotation.x, w.rig.armR.rotation.x, w.rig.torso.rotation.x, w.rig.head.rotation.x]);
  const s0 = snap(), t0 = __g.time; let moved = 0, n = 0;
  while (__g.time - t0 < 3 && n < 120) { await new Promise((r) => setTimeout(r, 100)); n++; }
  const s1 = snap(); for (let i = 0; i < s0.length; i++) for (let k = 0; k < 4; k++) moved += Math.abs(s1[i][k] - s0[i][k]);
  const up = W.some((w) => w.rig.armL.rotation.x < -1); // (one of them has the palms raised to the sky now)
  return { moved: +moved.toFixed(3), dt: +(__g.time - t0).toFixed(2), up };
});
ok('1. they pray: arms and bodies move over a few seconds near her', pray.moved > .02, pray);
await sleep(1500);
await shot(A, 'village_statue.png');

// ======================================================== 2. the sword or axe held low, across the body (Roy's reference)
const SPOT = await A.page.evaluate(async () => { const T = await import('/js/terrain.js'), MS = await import('/js/online/mobspots.js'); const e = T.PLACES.elaia; const all = MS.allSpots().filter((q) => Math.hypot(q.x - e.x, q.z - e.z) > 700 && Math.hypot(q.x - e.x, q.z - e.z) < 1400); const q = all[Math.floor(all.length / 2)]; return { x: q.x + 55, z: q.z + 10 }; });
await A.page.evaluate(async ({ x, z }) => {
  const g = __g; await g.teleport(x, z); for (const e of g.enemies) if (e.wild) e.dispose();
  (await import('/js/online/axe.js')).registerStarterAxe(); window.__T = await import('/js/three.module.min.js');
  const H = g.hero; for (const k of Object.keys(H.gear)) if (k !== 'body') H.gear[k] = null; g.player.wearGear();
  if (!H.weapons.includes('village_axe')) H.weapons.push('village_axe'); g.player.equip('village_axe');
  // the weapon's line and its bit in her own frame (+x her left... as the rig has it: read against her right hand's side)
  window.__hold = (r) => {
    r = r || g.player.rig; const W = r.weaponR; r.root.updateWorldMatrix(true, true);
    const inv = new __T.Matrix4().copy(r.root.matrixWorld).invert(), m = W.matrixWorld;
    const z = new __T.Vector3(0, 0, 1).transformDirection(m).transformDirection(inv), x = new __T.Vector3(1, 0, 0).transformDirection(m).transformDirection(inv);
    const hand = new __T.Vector3().setFromMatrixPosition(r.handR.matrixWorld).applyMatrix4(inv), hip = new __T.Vector3().setFromMatrixPosition((r.hip || r.torso).matrixWorld).applyMatrix4(inv);
    return { up: +(Math.asin(z.y) * 180 / Math.PI).toFixed(1), fwd: +z.z.toFixed(2), across: +(Math.sign(hand.x) * -z.x).toFixed(2), bitY: +x.y.toFixed(2), handY: +(hand.y - hip.y).toFixed(2), handSide: +hand.x.toFixed(2) };
  };
}, SPOT);
await A.page.evaluate(() => { const c = __g.cam; c.pitch = .12; c.zoom = .3; c.yaw = c.yawCur = __g.player.facing + 1.1; __g.fightAt = -99; window.__t2 = __g.time; });
await sleep(4000); await until(A.page, () => __g.time - __t2 > 1.2, null, 150); // (the hold eases in over frames: on a crowded machine 4 s were one or two of them)
const holdOk = (h) => h.up > 22 && h.up < 45 && h.fwd > .45 && h.across > .2 && Math.abs(h.handY) < .3;
let h = await A.page.evaluate(() => __hold());
ok('2. the axe out of a fight: low in the hand, across her front, forward and up ~33 deg', holdOk(h), h);
ok('2. the axe\'s edge is turned down (not up)', h.bitY < -.3, h);
await shot(A, 'axe_in_hand.png', await around(A, () => __g.player.pos, null, 130));
await A.page.evaluate(() => { window.__fi = setInterval(() => { __g.fightAt = __g.time; }, 50); });
await sleep(3000);
h = await A.page.evaluate(() => __hold());
ok('2. in a fight, between blows: held the same way', holdOk(h) && h.bitY < -.3, h);
await shot(A, 'axe_in_hand_fight.png', await around(A, () => __g.player.pos, null, 130));
await A.page.evaluate(() => { clearInterval(__fi); __g.fightAt = -99; });
// walking: still low and across
await A.page.keyboard.down('KeyW'); await sleep(1800);
h = await A.page.evaluate(() => __hold()); await A.page.keyboard.up('KeyW');
ok('2. walking: held the same way', holdOk(h), h);
// the campaign's own heroine (the same models.js code): a sword, the same hold
const camp = await A.page.evaluate(async () => {
  const M = await import('/js/models.js'), Wp = await import('/js/weapons.js'), r = M.makeV();
  M.equipWeapon(r, Wp.makeWeapon('village_blade'), 'blade');
  for (let i = 0; i < 90; i++) M.animateRig(r, 1 / 60, { moving: false, calm: true });
  const a = __hold(r);
  for (let i = 0; i < 90; i++) M.animateRig(r, 1 / 60, { moving: false, calm: false });
  return { calm: a, fight: __hold(r) };
});
ok('2. the campaign heroine\'s sword: the same hold, calm and in a fight', holdOk(camp.calm) && holdOk(camp.fight), camp);
// a blow still swings (the hold gives way to the fighting poses)
const blow = await A.page.evaluate(async () => { const M = await import('/js/models.js'), Wp = await import('/js/weapons.js'), r = M.makeV(); M.equipWeapon(r, Wp.makeWeapon('village_blade'), 'blade');
  for (let i = 0; i < 60; i++) M.animateRig(r, 1 / 60, { moving: false, calm: false }); const a = __hold(r);
  // the angle the blade's line turns through over the blow (in her frame)
  const dir = () => { r.root.updateWorldMatrix(true, true); const inv = new __T.Matrix4().copy(r.root.matrixWorld).invert(); return new __T.Vector3(0, 0, 1).transformDirection(r.weaponR.matrixWorld).transformDirection(inv); };
  let prev = dir(), turn = 0; for (let i = 0; i < 40; i++) { M.animateRig(r, 1 / 60, { moving: false, calm: false, attackT: i / 40, combo: 0 }); const d = dir(); turn += prev.angleTo(d); prev = d; }
  return { rest: a.up, turn: Math.round(turn * 180 / Math.PI) }; });
ok('2. a blow still swings the weapon through its arc', blow.turn > 90, blow);

// ======================================================== 3. the creator's axe never flips
const cr = await A.page.evaluate(async () => {
  const { makeHero } = await import('/js/online/heroes.js'), { VAL_LOOK } = await import('/js/online/appearance.js'), { rest } = await import('/js/online/selectposes.js');
  const r = makeHero({ ...VAL_LOOK, weapon: 'axe' }), bits = [];
  for (let i = 0; i < 400; i++) { rest(r, 3); r.root.updateWorldMatrix(true, true); const inv = new __T.Matrix4().copy(r.root.matrixWorld).invert(); const b = new __T.Vector3(1, 0, 0).transformDirection(r.weaponR.matrixWorld).transformDirection(inv); bits.push([b.x, b.z]); }
  const sx = bits.map((b) => Math.sign(b[0])), flips = sx.filter((s, i) => i && s !== sx[i - 1]).length;
  return { flips, minZ: +Math.min(...bits.map((b) => b[1])).toFixed(2), weapon: r.weaponId };
});
ok('3. the creator\'s axe keeps its bit on one side, frame after frame (400 breaths)', cr.weapon === 'village_axe' && cr.flips === 0 && cr.minZ > .5, cr);

// ======================================================== 4. the satchel shows a still picture
await A.page.mouse.click(480, 60).catch(() => {});
await A.page.keyboard.press('KeyI');
// (on a crowded machine a frame can take 10 s or more: the satchel opens and draws its picture on a frame)
await until(A.page, () => __g.ui.invOpen && __g.ui.previewOpen(), null, 120);
await until(A.page, async () => { const m = await import('/js/online/stillpic.js'); return m.stillState().draws > 0; }, null, 120);
await sleep(1500);
const sp = () => A.page.evaluate(async () => { const m = await import('/js/online/stillpic.js'), s = m.stillState(); let live = false; __g.player.rig.root.traverse((o) => { if (o.layers.isEnabled(2)) live = true; }); return { draws: s.draws, live, gear: (() => { const ids = []; s.rig?.root.traverse((o) => { if (/^gear:/.test(o.name)) ids.push(o.name.slice(5)); }); return ids; })() }; });
const s0 = await sp();
await A.page.evaluate(() => { const p = __g.player; window.__walk = setInterval(() => { p.pos.x += .05; }, 50); }); // (she moves under it)
await sleep(3000);
const s1 = await sp();
ok('4. open: drawn once, and not again while time passes and she moves', s0.draws >= 1 && s1.draws === s0.draws && !s1.live, { s0, s1 });
const headId = await A.page.evaluate(async () => { clearInterval(__walk); const W = await import('/js/weapons.js'); const id = Object.keys(W.GEAR).find((k) => W.GEAR[k].slot === 'head'); __g.hero.gear.head = id; __g.player.wearGear(); return id; });
await sleep(2500);
const s2 = await sp();
ok('4. her gear changes: drawn again, once, wearing it', s2.draws === s1.draws + 1 && s2.gear.includes(headId), { s2, headId });
await A.page.keyboard.press('Escape'); await sleep(500);

// ======================================================== 5. the others' gear
await A.page.evaluate(({ x, z }) => __g.teleport(x, z), SPOT); await B.page.evaluate(({ x, z }) => __g.teleport(x + 3.5, z + 3), SPOT);
const sees = await until(B.page, (id) => !!(window.__rt?.players?.().get(id) && __rt.playerEntity(id)), ID.A, 240);
ok('5. B sees A', sees);
const GE = await A.page.evaluate(async () => {
  const W = await import('/js/weapons.js'), pick = (slot, f = () => true) => Object.keys(W.GEAR).find((k) => W.GEAR[k].slot === slot && f(W.GEAR[k]));
  const gear = { head: pick('head'), body: pick('body', (G) => !G.outfit), feet: pick('feet'), back: pick('back'), shield: pick('shield') };
  const H = __g.hero; Object.assign(H.gear, gear); __g.player.wearGear(); __g.player.equip('village_axe');
  return gear;
});
const worn = (want) => B.page.evaluate(([id, want]) => { const a = __rt.layer.avatars.get(id); if (!a) return null; const ids = []; a.rig.root.traverse((o) => { if (/^gear:/.test(o.name)) ids.push(o.name.slice(5)); }); return { worn: a.worn || {}, ids, weapon: a.weapon, dress: a.rig.dressKind, match: Object.entries(want).every(([k, v]) => (a.worn || {})[k] === v) }; }, [ID.A, want]);
await until(B.page, ([id, want]) => { const a = __rt.layer.avatars.get(id); return !!a && Object.entries(want).every(([k, v]) => (a.worn || {})[k] === v); }, [ID.A, GE], 120);
let w = await worn(GE);
ok('5. B sees A in A\'s gear: head, body, feet, back and shield, each on its model', w?.match && ['head', 'body', 'feet', 'back'].every((k) => w.ids.includes(GE[k])), { w, GE });
ok('5. ... and A\'s weapon', w?.weapon === 'village_axe', w?.weapon);
const sent = await A.page.evaluate(() => __rt._test.mine().gear);
ok('5. A sends ids only (a small object of strings)', sent && Object.values(sent).every((v) => typeof v === 'string') && JSON.stringify(sent).length < 400, sent);
await B.page.evaluate((id) => { const a = __rt.layer.avatars.get(id), c = __g.cam; const p = a.rig.root.position; __g.player.facing = Math.atan2(p.x - __g.player.pos.x, p.z - __g.player.pos.z); c.pitch = .2; c.zoom = .4; c.yaw = c.yawCur = a.rig.root.rotation.y + .5; }, ID.A);
await sleep(3000);
await shot(B, 'remote_player_gear.png', await around(B, (id) => __rt.layer.avatars.get(id).rig.root.position, ID.A, 170));
// taking a piece off: gone from B's view of A as well
await A.page.evaluate(() => { __g.hero.gear.head = null; __g.player.wearGear(); });
const off = await until(B.page, (id) => { const a = __rt.layer.avatars.get(id); return !!a && !a.worn?.head; }, ID.A, 90);
w = await worn({}); ok('5. A takes the helmet off: B sees it gone', off && !w.ids.includes(GE.head), w);
// Roy 29.10: the creator's three outfits (white, light-brown leather, dark cloth): what A wears, B sees, toned as A's is
const DRESS = {};
// the colour a material shows: its texture's mean (times its colour), or its colour (the white dress's first part: its bodice)
const TONE_JS = `(m) => { if (!m) return null; const c = m.color || { r: 1, g: 1, b: 1 }, im = m.map?.image; let t = [1, 1, 1];
  if (im?.width) { const k = document.createElement('canvas'); k.width = im.width; k.height = im.height; const x = k.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, k.width, k.height).data; let n = 0; t = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 8) { n++; t[0] += d[i]; t[1] += d[i + 1]; t[2] += d[i + 2]; } t = t.map((v) => v / Math.max(1, n) / 255); }
  return [c.r * t[0], c.g * t[1], c.b * t[2]].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); }`;
for (const [id, kind] of [['val_dress', 'home'], ['leather_chiton', 'leather'], ['dark_chiton', 'dark']]) {
  const mine = await A.page.evaluate(([id, T]) => { const tone = eval(T); __g.hero.gear.body = id; __g.player.wearGear(); const r = __g.player.rig; return { kind: r.dressKind, col: tone(r.homeParts.find((o) => o.isMesh)?.material) }; }, [id, TONE_JS]);
  const got = await until(B.page, ([cid, kind]) => __rt.layer.avatars.get(cid)?.rig.dressKind === kind, [ID.A, kind], 90);
  const theirs = await B.page.evaluate(([cid, T]) => { const tone = eval(T), a = __rt.layer.avatars.get(cid), r = a.rig; return { kind: r.dressKind, body: a.worn?.body, col: tone(r.homeParts.find((o) => o.isMesh)?.material), shown: r.homeParts.every((o) => o.visible) && r.warParts.filter((o) => !/^gearSock/.test(o.name || '')).every((o) => !o.visible) }; }, [ID.A, TONE_JS]);
  DRESS[kind] = { mine, theirs };
  ok(`5. A in the ${kind} outfit (${id}): B sees it, the same as A's own`, got && mine.kind === kind && theirs.kind === kind && theirs.body === id && theirs.shown && theirs.col === mine.col, { mine, theirs });
}
ok('5. ... the three look different (the white, the leather and the dark cloth: not one colour)', new Set(Object.values(DRESS).map((d) => d.theirs.col)).size === 3, DRESS);
// an older client's battle dress (no creation outfit now): the look's own outfit in its place (Val's look here: the white one)
await A.page.evaluate(() => __rt.setMyState({ gear: { body: 'battle_dress' }, dress: null }));
const legacy = await until(B.page, (cid) => __rt.layer.avatars.get(cid)?.worn?.body === 'val_dress', ID.A, 60);
ok('5. a battle dress sent by an older client: B shows the look\'s own outfit instead', legacy, await worn({}));
// what is not a real piece of its slot is left off (a made-up id, a helmet sent as the body)
await A.page.evaluate((GE) => __rt.setMyState({ gear: { head: 'no_such_thing<script>', body: GE.head, feet: 42, back: GE.back } }), GE);
const bad = await until(B.page, ([id, back]) => { const a = __rt.layer.avatars.get(id); return !!a && a.worn?.back === back && !a.worn?.feet && !a.worn?.body; }, [ID.A, GE.back], 30);
w = await worn({}); ok('5. ids that are not real pieces of their slot are left off', bad && !w.worn.head && !w.worn.body && !w.worn.feet && w.worn.back === GE.back, w);

// ======================================================== 6. a food draught is eaten on the others' screens too (Roy 27.11)
// A uses a draught; B catches the act as it comes in (its eat record from the id A sends: eatfood.js), holds it on a moment
// (on this machine one frame can be longer than the whole drink) and reads A's figure: the food or the flask in the hand.
for (const [item, food] of [['potion_hp', true], ['potion_hp8', false]]) {
  let got = false, usedA = false;
  for (let tries = 0; tries < 3 && !got; tries++) { // (B drops an act it takes more than 1.5 s to get to: avatars.js; this machine can be that slow)
    await B.page.evaluate((id) => { window.__eatSeen = null; clearInterval(window.__eatI); window.__eatI = setInterval(() => { const a = __rt.layer.avatars.get(id); if (a?.act?.k === 'd' && !window.__eatSeen) { window.__eatSeen = { eat: a.act.eat?.id || null }; a.act.t0 = performance.now(); a.act.dur = 60; } }, 5); }, ID.A);
    await A.page.evaluate(async (item) => { const g = __g, H = g.hero, p = g.player; for (let i = 0; i < 100 && p.drinkT >= 0; i++) await new Promise((r) => setTimeout(r, 50)); for (const k of Object.keys(H.items)) if (/^potion_/.test(k)) delete H.items[k]; H.items[item] = 1; H.hp = 1; g.ui.onPotion(0); }, item);
    usedA = await A.page.evaluate(async (item) => { for (let i = 0; i < 40 && __g.hero.items[item]; i++) await new Promise((r) => setTimeout(r, 50)); return !__g.hero.items[item]; }, item);
    got = await until(B.page, () => !!window.__eatSeen, null, 25);
  }
  if (got) await until(B.page, (id) => { const r = __rt.layer.avatars.get(id)?.rig; return !!(r?.food?.visible || r?.flask?.visible); }, ID.A, 60);
  const seen = await B.page.evaluate((id) => { clearInterval(window.__eatI); const a = __rt.layer.avatars.get(id), r = a?.rig, out = { ...window.__eatSeen, food: !!r?.food?.visible, flask: !!r?.flask?.visible }; if (a) a.act = null; return out; }, ID.A);
  ok(`6. A ${food ? 'eats' : 'drinks'} ${item}: B sees ${food ? 'the food at her mouth, not the flask' : 'the flask, not food'}`, usedA && got && (food ? seen.eat === item && seen.food && !seen.flask : seen.eat === null && seen.flask && !seen.food), { usedA, ...seen });
}

ok('no page errors', !A.errors.length && !B.errors.length, [...A.errors, ...B.errors].slice(0, 2).map((e) => e.slice(0, 200)));
await A.ctx.close(); await B.ctx.close();
await browser.close(); if (own) server.close();
console.log(`ONLINE LOOKS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
