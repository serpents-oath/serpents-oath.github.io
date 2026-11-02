// Main-thread cost per frame while walking (cores, Roy 29.10: "the game is too heavy for players' PCs, can we split the
// work across the CPU cores?"): boots the game headless at a place, walks her for N seconds (Athens: a loop through the
// streets; road: along the road out of Athens; Elaia: round the harbour town; online: the online start), and reports
//   frames     every requestAnimationFrame callback timed: median / p90 per-frame JS, the hitches (> 50 ms), and the long
//              tasks outside the frame (towns built in idle time, workers' results coming back)
//   profile    Chrome's sampling CPU profile over the same walk, split by what the time went to: game logic, scene and
//              matrix updates, render submission (three.js), building (chunks, towns, rigs, shader compiles), GC
//   PORT=9792 node tools/frameprof.mjs athens [seconds]      ROOT=<another checkout> to measure that one; X=<extra query>
//   WALK=0 stands still (the steady per-frame cost, no streaming); TOP=1 also prints the heaviest functions (self and total)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(process.env.ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const PORT = +(process.env.PORT || 9792);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer(async (req, res) => { const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)); try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); } });
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
const BASE = 'play=1&nohow=1&nosave=1&gfx=high&god=1&lang=en&fullres';
const SCENES = { onelaia: `${BASE}&lvl=40&mode=online&story=ch2&place=elaia&hour=15`, athens: `${BASE}&lvl=20&story=ch1&done=c1_card&place=athenai&hour=16`, road: `${BASE}&lvl=20&story=ch1&done=c1_card&place=athenai&hour=11&dx=260&dz=40`, elaia: `${BASE}&lvl=5&story=ch1&place=elaia&hour=15`, online: `${BASE}&lvl=5&mode=online` };
const name = process.argv[2] || 'athens', secs = +(process.argv[3] || 30);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 720) } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
// every frame callback timed (the game's loop is the only rAF user in play), and the long tasks
await ctx.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window); window.__ft = []; window.__lt = [];
  window.requestAnimationFrame = (cb) => cb.name !== 'loop' ? raf(cb) : raf((t) => { const t0 = performance.now(); try { cb(t); } finally { if (window.__ftOn) window.__ft.push(performance.now() - t0); } });
  try { new PerformanceObserver((l) => { if (window.__ftOn) for (const e of l.getEntries()) window.__lt.push(e.duration); }).observe({ type: 'longtask' }); } catch {}
});
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)));
const t0 = Date.now();
await page.goto(`http://127.0.0.1:${PORT}/index.html?${SCENES[name]}${process.env.X || ''}`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
await page.waitForTimeout(8000);
await page.evaluate(async () => { const rb = await import('/js/rigbatch.js'), t0 = performance.now(); while (rb.rigBatchStats().watching && performance.now() - t0 < 90000) await new Promise((res) => setTimeout(res, 500)); });
// PRE=<js>: an async function body run in the page first (e.g. put on the Seraph set, walk into a cave; WALK=0 to stand); onelaia: online at Elaia, level 40
if (process.env.PRE) { const r = await page.evaluate(`(async () => { ${process.env.PRE} })()`); console.log('   PRE ->', JSON.stringify(r)); await page.waitForTimeout(4000); }
// SETTLE=1: first wait (up to 4 min) for the town to be done building its people and looks (folk.js bakes one look at a
// time, poi.js one villager at a time) and, where freeze.js is there, for its watch to end, so the profile is the steady cost of the place, not its first minute
if (process.env.SETTLE) await page.evaluate(async () => { const F = await import('/js/folk.js'), t0 = performance.now(); let last = -1, same = 0; while (performance.now() - t0 < 240000 && same < 6) { await new Promise((r) => setTimeout(r, 1000)); const n = F.folkStats().baked + 1000 * (__g.poi?.queue?.length || 0); if (n === last) same++; else { same = 0; last = n; } } const Z = __g.world?.freezer; while (Z && performance.now() - t0 < 300000 && Z.recs.some((r) => !r.frozen)) await new Promise((r) => setTimeout(r, 500)); });
// the walk: her position moved on a path at a steady real-time pace (software GL draws a few frames a second, so game
// time crawls; real time keeps the streaming load what a player at that pace would cause)
if (process.env.WALK !== '0') await page.evaluate(async (name) => {
  const T = await import('/js/terrain.js'), g = __g, P = g.player, W = g.world, x0 = P.pos.x, z0 = P.pos.z, t0 = performance.now();
  let path;
  if (name === 'road') { // the road she stands by, from its nearest point onwards
    let best = null; for (const r of T.roads) for (let i = 0; i < r.pts.length; i++) { const d = Math.hypot(r.pts[i][0] - x0, r.pts[i][1] - z0); if (!best || d < best.d) best = { r, i, d }; }
    const pts = best.r.pts.slice(best.i); if (pts.length < 2) pts.unshift(...best.r.pts.slice(0, best.i).reverse());
    path = (s) => { let a = s; for (let i = 0; i < pts.length - 1; i++) { const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); if (a <= L) return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * a / L, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * a / L]; a -= L; } const q = pts[pts.length - 1]; return [q[0], q[1]]; };
  } else { const pl = T.PLACES[name === 'athens' ? 'athenai' : 'elaia'], cx = name === 'online' ? x0 : pl.x, cz = name === 'online' ? z0 : pl.z, rr = name === 'online' ? 30 : pl.r * .45; path = (s) => [cx + Math.cos(s / rr) * rr, cz + Math.sin(s / rr) * rr]; }
  const speed = name === 'road' ? 7 : 4;
  g.updaters.push({ fn: () => { if (window.__walkOff) return false; const s = (performance.now() - t0) / 1000 * speed, [x, z] = path(s), dx = x - P.pos.x, dz = z - P.pos.z; P.pos.x = x; P.pos.z = z; W.resolve?.(P.pos, P.radius); P.snapGround?.(); if (dx || dz) P.facing = Math.atan2(dx, dz); } });
}, name);
await page.waitForTimeout(3000);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
await page.evaluate(() => { window.__ftOn = true; window.__p0 = new Set(__g.R.renderer.info.programs.map((p) => p.id)); });
await cdp.send('Profiler.start');
if (process.env.ALLOC) { await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }); }
await page.waitForTimeout(secs * 1000);
const { profile } = await cdp.send('Profiler.stop');
if (process.env.ALLOC) { // ALLOC=1: what allocates (the garbage the collector then spends its time on), by function, self
  const { profile: hp } = await cdp.send('HeapProfiler.stopSampling'), A = new Map(); let tot = 0;
  (function walk(n) { const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`; const b = n.selfSize || 0; tot += b; A.set(k, (A.get(k) || 0) + b); for (const c of n.children || []) walk(c); })(hp.head);
  console.log(`-- allocations sampled (everything allocated in the window, collected or not): ${(tot / 1e6).toFixed(1)} MB`);
  for (const [k, b] of [...A].sort((x, y) => y[1] - x[1]).slice(0, 25)) console.log(`${(b / tot * 100).toFixed(1).padStart(5)}%  ${k}`);
}
const fr = await page.evaluate(() => { window.__ftOn = false; window.__walkOff = true; return { ft: __ft, lt: __lt, calls: __g.R.renderer.info.render.calls, progs: __g.R.renderer.info.programs.filter((p) => !__p0.has(p.id)).map((p) => p.name) }; });
// --- frames
const ft = fr.ft.slice().sort((a, b) => a - b), q = (p) => ft[Math.min(ft.length - 1, Math.floor(ft.length * p))] || 0;
const hitches = fr.ft.filter((v) => v > 50), sum = fr.ft.reduce((a, b) => a + b, 0);
console.log(`== ${name} (${ROOT === path.resolve(path.join(path.dirname(fileURLToPath(import.meta.url)), '..')) ? 'this checkout' : ROOT}) start ${((Date.now() - t0) / 1000) | 0}s, ${secs}s walked`);
console.log(`   frames ${ft.length}: per-frame JS median ${q(.5).toFixed(1)} ms, p90 ${q(.9).toFixed(1)} ms, max ${q(1).toFixed(0)} ms; hitches > 50 ms: ${hitches.length} (${hitches.map((v) => v | 0).sort((a, b) => b - a).slice(0, 8).join(' ')}); frames total ${(sum / 1000).toFixed(1)} s`);
console.log(`   shader programs compiled during the walk: ${fr.progs.length} (${[...new Set(fr.progs)].slice(0, 12).join(', ')})`);
console.log(`   long tasks: ${fr.lt.length} (${fr.lt.map((v) => v | 0).sort((a, b) => b - a).slice(0, 8).join(' ')})`);
// --- profile, by category: the first rule that matches the sample's stack (leaf upwards for GC, root downwards otherwise)
const byId = new Map(profile.nodes.map((n) => [n.id, n])), parent = new Map();
for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
const file = (n) => n.callFrame.url.split('/').pop(), fn = (n) => n.callFrame.functionName;
const BUILD = [ // hitch work: building what streams in, compiling shaders
  (n) => file(n) === 'chunks.js' && /^(build|plant|tall|decorate|stairs|vegGeometry|grandoakParts)$/.test(fn(n)),
  (n) => /^(updateFeatures|preload|buildTown|build[A-Z]\w*|make[A-Z]\w*)$/.test(fn(n)) && /^(overworld|poi|citykit|folk|interiors|props|fences|isle|farland|farisles|chunkworker)\.js$/.test(file(n)),
  (n) => /^(getProgram|compile|initMaterial|setProgram)$/.test(fn(n)) && /three/.test(file(n)) && false,
  (n) => /^(WebGLProgram|fetchAttributeLocations|getShaderInfoLog|getProgramInfoLog)$/.test(fn(n)),
  (n) => file(n) === 'chunks.js' && fn(n) === 'ensure',
];
const cat = new Map();
const catOf = (id) => {
  if (cat.has(id)) return cat.get(id);
  const n = byId.get(id), f = fn(n);
  let c;
  if (f === '(garbage collector)') c = 'gc'; else if (f === '(idle)') c = 'idle'; else if (f === '(program)') c = 'program (native, outside JS)';
  else {
    const stack = []; for (let x = id; x; x = parent.get(x)) stack.push(byId.get(x));
    if (stack.some((s) => /^(getProgramParameter|getShaderParameter|compileShader|linkProgram|getUniforms)$/.test(fn(s)))) c = 'hitch: new shader program first used (link wait + GPU sync)';
    else if (stack.some((s) => /^(makeVillager|bakeLook|spawn)$/.test(fn(s)) && /^(cast|folk|poi|citykit)\.js$/.test(file(s)))) c = 'hitch: townsfolk built';
    else if (stack.some((s) => BUILD.some((r) => r(s)))) c = 'hitch: chunks / towns built';
    else if (stack.some((s) => file(s) === 'audio.js' || file(s) === 'sound.js')) c = 'audio synthesis (JS)';
    else if (stack.some((s) => file(s) === 'pxart.js')) c = 'textures painted (pxart)';
    else if (stack.some((s) => /^(updateMatrixWorld|updateWorldMatrix|updateMatrix)$/.test(fn(s)))) c = 'scene / matrix updates';
    else if (stack.some((s) => (file(s) === 'render.js' && fn(s) === 'render') || /^(renderBufferDirect|renderObject|renderObjects|projectObject|renderScene)$/.test(fn(s)))) c = 'render submission (three.js)';
    else if (stack.some((s) => file(s) === 'main.js' && fn(s) === 'loop')) c = 'game logic';
    else c = 'other JS (timers, events, idle callbacks)';
  }
  cat.set(id, c); return c;
};
const dt = profile.timeDeltas, samples = profile.samples, C = new Map(); let total = 0;
for (let i = 0; i < samples.length; i++) { const us = dt[i] || 0, c = catOf(samples[i]); C.set(c, (C.get(c) || 0) + us); total += us; }
const busy = total - (C.get('idle') || 0), frames = Math.max(1, ft.length);
console.log(`   profile ${(total / 1e6).toFixed(1)} s, busy ${(busy / 1e6).toFixed(1)} s; per frame (ms) and share of busy time:`);
for (const [k, us] of [...C].sort((a, b) => b[1] - a[1])) if (k !== 'idle') console.log(`     ${(us / 1000 / frames).toFixed(2).padStart(7)} ms  ${(us / busy * 100).toFixed(1).padStart(5)}%  ${k}`);
{ // streaming work on the main thread, whole walk: the chunks' terrain sums (worker-able), their meshes, the far land
  const W = { 'chunk terrain sums (compute/plant)': (s) => file(s) === 'chunks.js' && /^(build|compute|plant|tall|decorate|vegGeometry|grandoakParts)$/.test(fn(s)), 'chunk meshes made (make)': (s) => file(s) === 'chunks.js' && fn(s) === 'make', 'far land sampled (farland compute)': (s) => file(s) === 'farland.js' && /^(compute|update)$/.test(fn(s)) };
  const sum = {}; for (const k in W) sum[k] = 0;
  const memo = new Map(); const hit = (id) => { if (memo.has(id)) return memo.get(id); let r = null; for (let x = id; x && !r; x = parent.get(x)) { const s = byId.get(x); for (const k in W) if (W[k](s)) { r = k; break; } } memo.set(id, r); return r; };
  for (let i = 0; i < samples.length; i++) { const k = hit(samples[i]); if (k) sum[k] += dt[i] || 0; }
  console.log('   streaming work on the main thread over the walk: ' + Object.entries(sum).map(([k, us]) => `${k} ${(us / 1000).toFixed(0)} ms`).join(', '));
}
if (process.env.TOP) {
  const key = (n) => `${fn(n) || '(anon)'} ${file(n)}:${n.callFrame.lineNumber + 1}`, S = new Map(), Tt = new Map();
  for (let i = 0; i < samples.length; i++) { const id = samples[i], us = dt[i] || 0, n = byId.get(id); if (fn(n) === '(idle)') continue; S.set(key(n), (S.get(key(n)) || 0) + us); const seen = new Set(); for (let x = id; x; x = parent.get(x)) { const k = key(byId.get(x)); if (seen.has(k)) continue; seen.add(k); Tt.set(k, (Tt.get(k) || 0) + us); } }
  const fmt = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, +(process.env.TOP) > 1 ? +process.env.TOP : 30).map(([k, us]) => `${(us / busy * 100).toFixed(1).padStart(5)}%  ${k}`).join('\n');
  console.log(`-- self\n${fmt(S)}\n-- total\n${fmt(Tt)}`);
}
if (process.env.CALLERS) { // CALLERS=heightAt,hypot: who calls these (three frames up), by time
  for (const name of process.env.CALLERS.split(',')) {
    const C2 = new Map(); let tot = 0;
    for (let i = 0; i < samples.length; i++) { for (let x = samples[i]; x; x = parent.get(x)) { const n = byId.get(x); if (fn(n) !== name) continue; const up = []; for (let y = parent.get(x), k = 0; y && k < 3; y = parent.get(y), k++) up.push(`${fn(byId.get(y)) || '(anon)'}:${file(byId.get(y))}:${byId.get(y).callFrame.lineNumber + 1}`); const key = up.join(' < '); C2.set(key, (C2.get(key) || 0) + (dt[i] || 0)); tot += dt[i] || 0; break; } }
    console.log(`-- callers of ${name} (${(tot / busy * 100).toFixed(1)}% of busy)`); for (const [k, us] of [...C2].sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(`${(us / tot * 100).toFixed(1).padStart(5)}%  ${k}`);
  }
}
await browser.close(); srv.close();
