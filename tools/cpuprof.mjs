// CPU profile of the running game (Chrome's sampling profiler) for a few seconds at one place: the heaviest functions by
// self time and by total time.   PORT=9391 node tools/cpuprof.mjs road [seconds]
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9391);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer(async (req, res) => { const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)); try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); } });
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
const BASE = 'play=1&nohow=1&nosave=1&gfx=high&god=1&lang=en&fullres';
const SCENES = { athens: `${BASE}&lvl=20&story=ch1&done=c1_card&place=athenai&hour=16`, road: `${BASE}&lvl=20&story=ch1&done=c1_card&place=athenai&hour=11&dx=260&dz=40`, elaia: `${BASE}&lvl=5&story=ch1&place=elaia&hour=15` };
const name = process.argv[2] || 'road', secs = +(process.argv[3] || 6);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`http://127.0.0.1:${PORT}/index.html?${SCENES[name]}${process.env.X || ''}`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 400000 });
await page.waitForTimeout(8000);
if (process.env.WALK) await page.evaluate(() => { __g.input && (__g.input.keys = __g.input.keys || {}); window.__walk = setInterval(() => { const p = __g.player; p.facing = (p.facing || 0) + .01; p.moveBy(Math.sin(p.facing) * .08, Math.cos(p.facing) * .08); }, 16); });
const progs0 = await page.evaluate(() => { window.__p0 = new Set(__g.R.renderer.info.programs.map((p) => p.id)); return __g.R.renderer.info.programs.length; });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
await page.waitForTimeout(secs * 1000);
const { profile } = await cdp.send('Profiler.stop');
console.log('programs', progs0, '->', await page.evaluate(() => __g.R.renderer.info.programs.length));
console.log(await page.evaluate(() => __g.R.renderer.info.programs.filter((p) => !__p0.has(p.id)).map((p) => p.name + ' | ' + p.cacheKey.split(',').map((v, i) => v && v !== 'false' ? i + ':' + v.slice(0, 20) : '').filter(Boolean).join(' ')).join('\n')));
const byId = new Map(profile.nodes.map((n) => [n.id, n])), self = new Map(), parent = new Map();
for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
const dt = profile.timeDeltas, samples = profile.samples, cnt = new Map();
for (let i = 0; i < samples.length; i++) cnt.set(samples[i], (cnt.get(samples[i]) || 0) + (dt[i] || 0));
const key = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
const S = new Map(), T = new Map(); let total = 0;
for (const [id, us] of cnt) {
  total += us; const n = byId.get(id); S.set(key(n), (S.get(key(n)) || 0) + us);
  const seen = new Set(); for (let x = id; x; x = parent.get(x)) { const k = key(byId.get(x)); if (seen.has(k)) continue; seen.add(k); T.set(k, (T.get(k) || 0) + us); }
}
const fmt = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, +(process.env.N || 30)).map(([k, us]) => `${(us / total * 100).toFixed(1).padStart(5)}%  ${k}`).join('\n');
console.log(`== ${name}: ${(total / 1e6).toFixed(1)} s sampled\n-- self\n${fmt(S)}\n-- total\n${fmt(T)}`);
await browser.close(); srv.close();
