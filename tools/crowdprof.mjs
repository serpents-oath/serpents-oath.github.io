// What a crowd of other players costs (Roy 31.10: "70-90 FPS in the city on a very strong PC; with more people the game
// will just crash"). Boots the game headless at a place, lets it settle, then for each crowd size (tools/crowd-probe.js:
// other players on the real online layer, walking, five positions a second each) measures over SECS seconds:
//   frames    the game loop's own main-thread time per frame (every rAF callback timed), median / mean / p90
//   by part   Chrome's sampling CPU profile split by what main.js loop() called (inclusive), the online layer's parts
//             inside g.rtFrame, and the time outside the loop (GC, timers, events, style/layout)
//   frame     draw calls, triangles, shader programs, geometries, textures, meshes, shadow casters, DOM nodes, JS heap
//   PORT=9811 node tools/crowdprof.mjs athens|elaia|online [0,20,50,100]   W=1920 H=1080  SECS=12  ROOT=<checkout>
//   CHURN=<rounds>: afterwards players come and go (a different crowd each round) and the heap / geometries / textures /
//   DOM are read after each round (leaks); RES=2560x1440: also the draw numbers at that size
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.resolve(process.env.ROOT || HERE);
const PORT = +(process.env.PORT || 9811), SECS = +(process.env.SECS || 12);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
// (the probe is always this checkout's, so ROOT=<an older checkout> measures that one with the same crowd)
const srv = http.createServer(async (req, res) => { const u = decodeURIComponent(new URL(req.url, 'http://x').pathname); const p = u === '/tools/crowd-probe.js' ? path.join(HERE, u) : path.join(ROOT, u); try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); } });
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
const BASE = 'play=1&nohow=1&nosave=1&gfx=high&god=1&lang=en&fullres';
const SCENES = { athens: `${BASE}&lvl=20&story=ch1&done=c1_card&place=athenai&hour=16`, elaia: `${BASE}&lvl=5&story=ch1&place=elaia&hour=15`, online: `${BASE}&lvl=20&mode=online&story=ch2&place=elaia&hour=15`, onlineath: `${BASE}&lvl=20&mode=online&place=athenai&hour=16` };
const name = process.argv[2] || 'online', sizes = (process.argv[3] || '0,20,50,100').split(',').map(Number);
const W = +(process.env.W || 1920), H = +(process.env.H || 1080);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
await ctx.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window); window.__ft = []; window.__ftOn = false;
  window.requestAnimationFrame = (cb) => cb.name !== 'loop' ? raf(cb) : raf((t) => { const t0 = performance.now(); try { cb(t); } finally { if (window.__ftOn) window.__ft.push(performance.now() - t0); } });
});
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)));
const t0 = Date.now();
await page.goto(`http://127.0.0.1:${PORT}/index.html?${SCENES[name]}${process.env.X || ''}`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
// settle: the town's people and looks built (folk.js, poi.js), the characters' merged parts (rigbatch.js)
await page.evaluate(async () => {
  const F = await import('/js/folk.js'), rb = await import('/js/rigbatch.js'), t0 = performance.now(); let last = -1, same = 0;
  while (performance.now() - t0 < 240000 && same < 5) { await new Promise((r) => setTimeout(r, 1000)); const n = F.folkStats().baked + 1000 * (__g.poi?.queue?.length || 0) + 1e6 * (rb.rigBatchStats().watching ? 1 : 0) + (__g.R.renderer.info.programs?.length || 0) * 1e7; if (n === last) same++; else { same = 0; last = n; } }
  __g.spawner && (__g.spawner.update = () => {}); // (no wild monsters wandering in: the same scene each round)
});
console.log(`== ${name} ${W}x${H} (${ROOT === HERE ? 'this checkout' : ROOT}) ready in ${((Date.now() - t0) / 1000) | 0}s`);
const cdp = await ctx.newCDPSession(page);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
await cdp.send('HeapProfiler.enable');
const gc = () => cdp.send('HeapProfiler.collectGarbage');
await page.evaluate(() => import('/tools/crowd-probe.js').then((P) => { window.__P = P; }));
const rows = [];

async function measure(label) {
  // warm: every figure built and drawn once (its shaders compiled) before the clock starts
  // (and every shown rig merged by rigbatch.js: one still watched is drawn part by part, hundreds of draws)
  await page.evaluate(async () => { const rb = await import('/js/rigbatch.js'), t0 = performance.now(); while (rb.rigBatchStats().watching && performance.now() - t0 < 240000) await new Promise((r) => setTimeout(r, 1000)); });
  await page.evaluate(async () => { let last = -1, same = 0; const t0 = performance.now(); while (same < 4 && performance.now() - t0 < 180000) { await new Promise((r) => setTimeout(r, 1000)); const n = (__g.R.renderer.info.programs?.length || 0) + 1000 * (__rt?.layer?.avatars?.shown?.().length || 0); if (n === last) same++; else { same = 0; last = n; } } });
  await gc();
  const heap0 = await page.evaluate(() => performance.memory.usedJSHeapSize);
  await page.evaluate(async () => { await __P.instrument(__g); __P.timingStart(); window.__ft = []; window.__ftOn = true; });
  await cdp.send('Profiler.start');
  const w0 = Date.now();
  await page.waitForTimeout(SECS * 1000);
  const { profile } = await cdp.send('Profiler.stop');
  const wall = (Date.now() - w0) / 1000;
  const ft = await page.evaluate(() => { window.__ftOn = false; return __ft; });
  const tm = await page.evaluate(() => __P.timingStop());
  const dr = await page.evaluate(() => __P.draws(__g));
  const st = await page.evaluate(() => { const s = __P.stats(__g); s.shown = __rt?.layer?.avatars?.shown?.().length ?? 0; s.lod = __rt?.layer?.avatars?.lod?.stats?.() ?? null; s.farFigures = __rt?.layer?.avatars?.shown?.().filter((a) => a.lod > 0).length ?? 0; s.listed = __rt?.players?.().size ?? 0; return s; });
  Object.assign(st, { calls: dr.total, mainCalls: dr.main, shadowCalls: dr.shadow, avCalls: dr.avMain + dr.avShadow, tris: dr.tris });
  await gc(); st.heapMB = +((await page.evaluate(() => performance.memory.usedJSHeapSize)) / 1e6).toFixed(1);
  // --- profile split by what loop() called
  const byId = new Map(profile.nodes.map((n) => [n.id, n])), parent = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const fn = (n) => n.callFrame.functionName || '(anon)', file = (n) => n.callFrame.url.split('/').pop();
  const memo = new Map();
  const keyOf = (id) => {
    if (memo.has(id)) return memo.get(id);
    const leaf = byId.get(id), lf = fn(leaf); let k;
    if (lf === '(idle)') k = null; else if (lf === '(garbage collector)') k = 'GC';
    else {
      const stack = []; for (let x = id; x; x = parent.get(x)) stack.push(byId.get(x)); stack.reverse();
      const li = stack.findIndex((s) => fn(s) === 'loop' && file(s) === 'main.js');
      if (li < 0) k = lf === '(program)' ? 'outside loop: native (style, layout, paint, GL)' : 'outside loop: JS (timers, events, idle builds)';
      else {
        const c = stack[li + 1];
        if (!c) k = 'loop: self';
        else {
          k = `loop > ${fn(c)} ${file(c)}`;
          if (fn(c) === 'g.rtFrame') { const c2 = stack[li + 2]; k = c2 ? `loop > rtFrame > ${fn(c2)} ${file(c2)}` : 'loop > rtFrame self'; }
          if (fn(c) === 'R.render' || fn(c) === 'render') { if (stack.some((s) => /^(getProgramParameter|getShaderParameter|compileShader|linkProgram)$/.test(fn(s)))) k = 'loop > render: shader compile wait'; else if (lf === '(program)') k = 'loop > render: native GL'; }
        }
      }
    }
    memo.set(id, k); return k;
  };
  const C = new Map(); let busy = 0;
  for (let i = 0; i < profile.samples.length; i++) { const k = keyOf(profile.samples[i]), us = profile.timeDeltas[i] || 0; if (!k) continue; C.set(k, (C.get(k) || 0) + us); busy += us; }
  const f = ft.slice().sort((a, b) => a - b), q = (p) => f[Math.min(f.length - 1, Math.floor(f.length * p))] || 0, mean = f.reduce((a, b) => a + b, 0) / Math.max(1, f.length);
  const n = Math.max(1, f.length);
  const parts = Object.fromEntries([...C].sort((a, b) => b[1] - a[1]).map(([k, us]) => [k, +(us / 1000 / n).toFixed(2)]));
  const row = { label, frames: f.length, fps: +(f.length / wall).toFixed(2), median: +q(.5).toFixed(1), mean: +mean.toFixed(1), p90: +q(.9).toFixed(1), busyPerFrame: +(busy / 1000 / n).toFixed(1), ...st, heapGrowMB: +((st.heapMB * 1e6 - heap0) / 1e6).toFixed(1), timed: tm, parts };
  rows.push(row);
  console.log(`-- ${label}: ${row.frames} frames (${row.fps}/s); loop median ${row.median} ms, mean ${row.mean}, p90 ${row.p90}; main thread busy ${row.busyPerFrame} ms/frame`);
  console.log(`   draws ${st.calls} (main ${st.mainCalls}, shadow ${st.shadowCalls}; other players ${st.avCalls})  tris ${st.tris}  programs ${st.programs}  geo ${st.geometries}  tex ${st.textures}  meshes ${st.meshes} (visible ${st.visible}, casters ${st.casters})  objs ${st.objs}  lights ${st.lights}/${st.shadowLights} shadow ${st.shadowMap}  rt ${st.rt}  dom ${st.dom} tags ${st.tags}  heap ${st.heapMB} MB  shown ${st.shown}/${st.listed} (baked figures ${st.farFigures})`);
  console.log('   timed (ms/frame): ' + Object.entries(tm).map(([k, v]) => `${k} ${v}`).join(', '));
  for (const [k, ms] of Object.entries(parts).slice(0, +(process.env.TOPN || 22))) console.log(`     ${ms.toFixed(2).padStart(8)} ms  ${k}`);
  return row;
}

for (const N of sizes) {
  await page.evaluate((N) => __P.crowd(__g, N), N);
  await measure(`${name} + ${N} players`);
}
if (process.env.RES) {
  const [w2, h2] = process.env.RES.split('x').map(Number);
  await page.setViewportSize({ width: w2, height: h2 }); await page.waitForTimeout(3000);
  await measure(`${name} + ${sizes[sizes.length - 1]} players @ ${w2}x${h2}`);
}
if (process.env.CHURN) {
  // players come and go: each round a new crowd of 40 (new ids, new looks) replaces the last, so built rigs are dropped
  console.log('-- churn (heap after GC, geometries, textures, programs, DOM, scene objects)');
  await page.evaluate(() => __P.crowd(__g, 0));
  for (let r = 0; r < +process.env.CHURN; r++) {
    await page.evaluate(async (r) => {
      const { rt } = await import('/js/online/realtime.js');
      for (const id of [...rt.players().keys()]) if (id.startsWith('churn-')) rt._test.remove(id);
      const A = await import('/js/online/appearance.js'), P = __g.player.pos;
      for (let i = 0; i < 40; i++) { const body = A.BODIES[(i + r) % 2]; rt._test.add({ character_id: `churn-${r}-${i}`, name: 'C' + i, level: 5, appearance: { body, hair: A.HAIRS[body][i % 3], hair_color: A.HAIR_COLORS[(i + r) % 6], skin: A.SKINS[i % 4], eyes: 'round', eye_color: 'blue', outfit: A.OUTFITS[body][(i + r) % 3], weapon: A.WEAPONS[i % 3] }, x: P.x + Math.cos(i) * 12, z: P.z + Math.sin(i) * 12, hp: 50, maxHp: 50 }); }
    }, r);
    await page.waitForTimeout(6000);
    await gc();
    const s = await page.evaluate(() => { const s = __P.stats(__g); return { heapMB: +(performance.memory.usedJSHeapSize / 1e6).toFixed(1), geo: s.geometries, tex: s.textures, prog: s.programs, dom: s.dom, objs: s.objs, shown: __rt.layer.avatars.shown().length, kept: __rt.layer.avatars.avatars.size }; });
    console.log(`   round ${r + 1}: ${JSON.stringify(s)}`);
    rows.push({ label: `churn ${r + 1}`, ...s });
  }
}
if (process.env.OUT) { const { writeFile } = await import('node:fs/promises'); await writeFile(process.env.OUT, JSON.stringify(rows, null, 1)); }
await browser.close(); srv.close();
