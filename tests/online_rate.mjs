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
    constructor(topic, opts) { this.topic = topic; this.opts = opts; this.state = {}; }
    on() { return this; }
    subscribe(cb) { setTimeout(() => cb('SUBSCRIBED'), 30); return this; }
    async send({ event, payload }) { sent.push({ t: performance.now(), topic: this.topic, event, n: JSON.stringify(payload).length }); return 'ok'; }
    async track(meta) { sent.push({ t: performance.now(), topic: this.topic, event: 'track', n: JSON.stringify(meta).length }); return 'ok'; }
    presenceState() { return this.state; }
  }
  class RC { async setAuth() {} channel(t, o) { return new Ch(t, o); } removeChannel() {} disconnect() {} isConnected() { return true; } connect() {} }
  (async () => {
    const C = await import('/js/online/client.js'), R = await import('/js/online/realtime.js');
    Object.assign(C.online, { configured: () => true, signedIn: () => true, accessToken: async () => 'tok', select: async () => [{ id: '00000000-0000-4000-8000-00000000000a', name: 'Alkmene' }],
      rpc: async (fn) => (fn === 'rt_hello' ? { name: 'Alkmene', level: 40, appearance: {}, now: Date.now() } : []) });
    R.RT.vendor = async () => ({ default: { RealtimeClient: RC } });
  })();
};
async function open(extra = '') {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  await ctx.addInitScript(STUB);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)));
  await page.goto(`http://127.0.0.1:${PORT}/index.html?play=1&nohow=1&nosave=1&lang=en&lvl=40&mode=online&story=ch2&place=elaia&hour=11&dx=40${extra}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene && window.__rt?.status === 'on' && __rt._debug().joined.some((t) => t.startsWith('zone:')), null, { timeout: 900000, polling: 500 });
  // (no drawing and no world updates from here (g.paused: the realtime layer still runs every frame): software GL takes the main thread for most of a second a frame, and the rates are about real time)
  await page.evaluate(() => { __g.godmode = true; for (const e of __g.enemies) e.dispose?.(); __g.R.render = () => {}; __g.paused = true; });
  await new Promise((r) => setTimeout(r, 8000)); // (what was still being built settles)
  return page;
}
// the other player at (dx, dz) from her, then N seconds of her walking (or standing): st messages a second
const OTHER = 'ffffffff-0000-4000-8000-0000000000b0';
const run = (page, { dx, dz, secs = 8, walk = true }) => page.evaluate(async ({ dx, dz, secs, walk, OTHER }) => {
  const g = __g, rt = __rt, P = g.player;
  rt._test.add({ character_id: OTHER, name: 'Bias', level: 40, x: P.pos.x + dx, z: P.pos.z + dz, hp: 100, maxHp: 100 });
  const t0 = performance.now(); let k = 0;
  const iv = setInterval(() => { if (walk) { k++; P.pos.x += .07 * Math.cos(k / 90); P.pos.z += .07 * Math.sin(k / 90); P.anim.moving = true; } rt._test.add({ character_id: OTHER, x: P.pos.x + dx, z: P.pos.z + dz }); rt.frame(); }, 16);
  await new Promise((r) => setTimeout(r, 1500)); const n0 = __sent.length, t1 = performance.now();
  await new Promise((r) => setTimeout(r, secs * 1000)); clearInterval(iv); if (walk) P.anim.moving = false;
  const st = __sent.slice(n0).filter((m) => m.event === 'st'), dt = (performance.now() - t1) / 1000;
  void t0;
  return { perSec: +(st.length / dt).toFixed(2), bytes: st.length ? Math.round(st.reduce((a, m) => a + m.n, 0) / st.length) : 0 };
}, { dx, dz, secs, walk, OTHER });

const A = await open();
const near = await run(A, { dx: 4, dz: 4.5 });
ok('a. another player 6 m away: the full rate (~5 a second)', near.perSec >= 3.5 && near.perSec <= 5.6, near);
const far = await run(A, { dx: 300, dz: 260 });
ok('b. another player ~400 m away: about one a second', far.perSec >= .7 && far.perSec <= 1.3, far);
const back = await run(A, { dx: 90, dz: 80, secs: 4 });
ok('c. they come to 120 m: the full rate again', back.perSec >= 3.5, back);
const still = await run(A, { dx: 4, dz: 4.5, walk: false, secs: 7 });
ok('d. standing still: the beat (one every 3 s)', still.perSec <= .6, still);
console.log('      f. a position message: ~' + near.bytes + ' bytes of JSON payload (signed: c, d, s)');
const B = await open('&rtnofar');
const farOld = await run(B, { dx: 300, dz: 260 });
ok('e. ?rtnofar: the full rate at 400 m (the old way)', farOld.perSec >= 3.5, farOld);

console.log(`ONLINE RATE: ${pass} passed, ${fail} failed`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
