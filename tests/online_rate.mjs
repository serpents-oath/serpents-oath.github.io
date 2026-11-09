// BETA ONLINE perf (perf-online 05.11): how often my position goes out on the zone channel (js/online/realtime.js tick).
// One game page, the REAL realtime layer over a stand-in Realtime socket (every send counted, nothing goes anywhere) and
// one other player shown in this tab only (rt._test: its place known, as from its own signed positions). She walks; the
// frames of the realtime layer are driven at ~60 a second (software GL draws a few a second), so the rates are real time.
//   a. the other player 6 m away: the full rate (RT.hz, 5 a second)
//   b. the other player 400 m away (in my zone or one beside it): one a second (RT.far / RT.farEvery)
//   c. the other player comes to 120 m: the full rate again at once
//   d. still: the beat (one every RT.beat ms), wherever they are
//   e. ?rtnofar: the full rate at 400 m too (the old way)
//   f. the message itself: its size (printed)
//   h. (perf audit 07.11) a crowd: 8 others near -> RT.budget (70 msg/s a zone) lowers my rate to RT.hzMin (2 a second);
//      5 others -> ~2.3; with RT.budget = Infinity (the old way) 5 a second whatever the crowd
//   g. the world channel's presence list (30 signed players): each sync verifies only the entries that changed since the
//      last (before: every entry, every sync), and the list is the same
//   PORT=9625 node tests/online_rate.mjs        (serves this folder itself on PORT)
// Prints one line per check and "ONLINE RATE: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(process.env.ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const PORT = +(process.env.PORT || 9625);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname), f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

// the page side: the client and the Realtime library stood in for (as tests/online_sync.mjs), every send kept
const STUB = () => {
  if (!/^https?:$/.test(location.protocol)) return;
  const sent = window.__sent = [];
  class Ch {
    constructor(topic, opts) { this.topic = topic; this.opts = opts; this.state = {}; this.hs = []; (window.__chs ||= []).push(this); }
    on(type, f, cb) { this.hs.push([type, cb]); return this; }
    subscribe(cb) { setTimeout(() => cb('SUBSCRIBED'), 30); return this; }
    async send({ event, payload }) { sent.push({ t: performance.now(), topic: this.topic, event, n: JSON.stringify(payload).length }); return 'ok'; }
    async track(meta) { sent.push({ t: performance.now(), topic: this.topic, event: 'track', n: JSON.stringify(meta).length }); return 'ok'; }
    presenceState() { return this.state; }
  }
  class RC { async setAuth() {} channel(t, o) { return new Ch(t, o); } removeChannel() {} disconnect() {} isConnected() { return true; } connect() {} }
  (async () => {
    const C = await import('/js/online/client.js'), R = await import('/js/online/realtime.js');
    Object.assign(C.online, { configured: () => true, signedIn: () => true, accessToken: async () => 'tok', select: async () => [{ id: '00000000-0000-4000-8000-00000000000a', name: 'Alkmene' }],
      rpc: async (fn, a) => (fn === 'rt_hello' ? { name: 'Alkmene', level: 40, appearance: {}, now: Date.now() } : fn === 'rt_who' ? (a?.p_ids || []).filter((i) => window.__keys?.[i]).map((i) => ({ character_id: i, name: 'P' + i.slice(-3), level: 30, appearance: {}, pubkey: window.__keys[i] })) : []) });
    R.RT.vendor = async () => ({ default: { RealtimeClient: RC } });
  })();
};
async function open(extra = '') {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  await ctx.addInitScript(STUB);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)));
  await page.goto(`http://127.0.0.1:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=40&mode=online&story=ch2&place=elaia&hour=11&dx=40${extra}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene && window.__rt?.status === 'on' && __rt._debug().joined.some((t) => t.startsWith('zone:')), null, { timeout: 900000, polling: 500 });
  // (no drawing and no world updates from here (g.paused: the realtime layer still runs every frame): software GL takes the main thread for most of a second a frame, and the rates are about real time)
  await page.evaluate(() => { __g.godmode = true; for (const e of __g.enemies) e.dispose?.(); __g.R.render = () => {}; __g.paused = true; });
  await new Promise((r) => setTimeout(r, 8000)); // (what was still being built settles)
  return page;
}
// the other player at (dx, dz) from her, then N seconds of her walking (or standing): st messages a second
const OTHER = 'ffffffff-0000-4000-8000-0000000000b0';
const run = (page, { dx, dz, secs = 8, walk = true, n = 1, budget }) => page.evaluate(async ({ dx, dz, secs, walk, OTHER, n, budget }) => {
  const g = __g, rt = __rt, P = g.player;
  if (budget != null) rt.RT.budget = budget;
  for (const id of [...(rt._debug().pres.map((e) => e[0]))]) if (id.startsWith('ffffffff-')) rt._test.remove(id); // (the others of the runs before)
  const others = Array.from({ length: n }, (_, i) => OTHER.slice(0, -2) + String(10 + i));
  for (const id of others) rt._test.add({ character_id: id, name: 'Bias', level: 40, x: P.pos.x + dx, z: P.pos.z + dz, hp: 100, maxHp: 100 });
  const t0 = performance.now(); let k = 0;
  const iv = setInterval(() => { if (walk) { k++; P.pos.x += .07 * Math.cos(k / 90); P.pos.z += .07 * Math.sin(k / 90); P.anim.moving = true; } for (const id of others) rt._test.add({ character_id: id, x: P.pos.x + dx, z: P.pos.z + dz }); rt.frame(); }, 16);
  await new Promise((r) => setTimeout(r, 1500)); const n0 = __sent.length, t1 = performance.now();
  await new Promise((r) => setTimeout(r, secs * 1000)); clearInterval(iv); if (walk) P.anim.moving = false;
  const st = __sent.slice(n0).filter((m) => m.event === 'st'), dt = (performance.now() - t1) / 1000;
  void t0;
  return { perSec: +(st.length / dt).toFixed(2), bytes: st.length ? Math.round(st.reduce((a, m) => a + m.n, 0) / st.length) : 0 };
}, { dx, dz, secs, walk, OTHER, n, budget });

const A = await open();
const near = await run(A, { dx: 4, dz: 4.5 });
ok('a. another player 6 m away: the full rate (~5 a second)', near.perSec >= 3.5 && near.perSec <= 5.6, near);
const far = await run(A, { dx: 300, dz: 260 });
ok('b. another player ~400 m away: about one a second', far.perSec >= .7 && far.perSec <= 1.3, far);
const back = await run(A, { dx: 90, dz: 80, secs: 4 });
ok('c. they come to 120 m: the full rate again', back.perSec >= 3.5, back);
const still = await run(A, { dx: 4, dz: 4.5, walk: false, secs: 7 });
ok('d. standing still: the beat (one every 3 s)', still.perSec <= .6, still);
const crowd8 = await run(A, { dx: 4, dz: 4.5, n: 8 });
ok('h. eight others near: the rate falls to the floor (RT.hzMin, 2 a second)', crowd8.perSec >= 1.4 && crowd8.perSec <= 2.6, crowd8);
const crowd5 = await run(A, { dx: 4, dz: 4.5, n: 5 });
ok('h. five others near: about 2.3 a second (budget 70 / (6 x 5))', crowd5.perSec >= 1.6 && crowd5.perSec <= 3.1, crowd5);
const crowd3 = await run(A, { dx: 4, dz: 4.5, n: 3 });
ok('h. three others near (a party of four): still the full rate', crowd3.perSec >= 3.5 && crowd3.perSec <= 5.6, crowd3);
const crowdOld = await run(A, { dx: 4, dz: 4.5, n: 8, budget: Infinity });
ok('h. eight others near with RT.budget = Infinity (the old way): the full rate', crowdOld.perSec >= 3.5 && crowdOld.perSec <= 5.6, crowdOld);
await A.evaluate(() => { __rt.RT.budget = 70; });
console.log('      f. a position message: ~' + near.bytes + ' bytes of JSON payload (signed: c, d, s)');
// g. presence: 30 signed players on the world channel, the list synced again 10 times (one of them renews each time)
const pres = await A.evaluate(async () => {
  const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', hash: 'SHA-256' }, enc = new TextEncoder();
  const b64u = (u8) => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const rt = __rt, zone = rt.me().zone, world = __chs.find((c) => c.topic === 'world'); window.__keys = {};
  const ps = []; for (let i = 0; i < 30; i++) { const id = 'eeeeeeee-0000-4000-8000-000000000' + String(100 + i); const k = await crypto.subtle.generateKey(ECDSA, false, ['sign', 'verify']); __keys[id] = b64u(new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey))); ps.push({ id, k }); }
  const meta = async (p) => { const d = JSON.stringify({ c: p.id, t: rt.serverNow(), z: zone, sl: { level: 30 } }); return { c: p.id, d, s: b64u(new Uint8Array(await crypto.subtle.sign(SIGN, p.k.privateKey, enc.encode(d)))) }; };
  const state = {}; for (const p of ps) state[p.id] = [await meta(p)];
  const V = crypto.subtle.verify.bind(crypto.subtle); let nv = 0; crypto.subtle.verify = (...a) => { nv++; return V(...a); };
  const sync = async () => { world.state = { ...state }; for (const [ty, cb] of world.hs) if (ty === 'presence') cb(); await new Promise((r) => setTimeout(r, 400)); };
  await sync(); await new Promise((r) => setTimeout(r, 1500)); await sync(); // (the first look asks rt_who for their keys)
  const listed0 = ps.filter((p) => rt.players().has(p.id)).length; nv = 0;
  for (let i = 0; i < 10; i++) { state[ps[i].id] = [await meta(ps[i])]; await sync(); }
  const per = nv / 10, listed = ps.filter((p) => rt.players().has(p.id)).length;
  crypto.subtle.verify = V; for (const p of ps) state[p.id] = []; world.state = {}; for (const [ty, cb] of world.hs) if (ty === 'presence') cb();
  return { listed0, listed, verifiesPerSync: per };
});
ok('g. presence: 30 players listed, each sync verifies only what changed (1 of 30)', pres.listed0 === 30 && pres.listed === 30 && pres.verifiesPerSync <= 2, pres);
const B = await open('&rtnofar');
const farOld = await run(B, { dx: 300, dz: 260 });
ok('e. ?rtnofar: the full rate at 400 m (the old way)', farOld.perSec >= 3.5, farOld);

console.log(`ONLINE RATE: ${pass} passed, ${fail} failed`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
