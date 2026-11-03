// Performance probe: opens the real game headless at a few places and reports, per place, what one frame costs:
// draw calls, triangles (main pass and shadow pass), visible meshes, shadow casters, and the CPU time of the world update
// and of the render call, plus the heaviest geometries (triangles x copies drawn).
//   PORT=9241 node tools/perf.mjs [scene ...]       scenes: athens road forest elaia online (default: all)
//   OUT=<folder>  a screenshot per scene; W=1280 H=720 the view
//   ABATLAS=1  the same frame with and without rigbatch's atlas (PNGs in OUT, and the pixels that differ beyond the noise
//   of two identical frames); CAM='<js>' runs first (e.g. window.__abCam = [1.6, 1.6, 2.2]: the camera close to Val)
//   CONSOLE=1  the page's console errors and warnings
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(process.env.ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..')); // ROOT=<another checkout> to measure that one
const PORT = +(process.env.PORT || 9241), W = +(process.env.W || 1280), H = +(process.env.H || 720);
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/perf';
await mkdir(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => { srv.once('error', () => r(false)); srv.listen(PORT, '127.0.0.1', () => r(true)); });
const BASE = 'play=1&nohow=1&nosave=1&gfx=high&god=1&lang=en&fullres';
const SCENES = {
  athens: `${BASE}&lvl=20&story=ch1&done=c1_card&place=athenai&hour=16`,
  road: `${BASE}&lvl=20&story=ch1&done=c1_card&place=athenai&hour=11&dx=260&dz=40`,
  forest: `${BASE}&lvl=30&story=ch2&place=larisa&dx=160&dz=160&hour=10`,
  elaia: `${BASE}&lvl=5&story=ch1&place=elaia&hour=15`,
  online: `${BASE}&lvl=5&mode=online`,
  onelaia: `${BASE}&lvl=40&mode=online&story=ch2&place=elaia&hour=15`,
  cave: `${BASE}&lvl=20&story=ch1&done=c1_card&place=elaia&hour=15`,
  onmobs: `${BASE}&lvl=40&mode=online&story=ch2&place=elaia&hour=15`,
  manymobs: `${BASE}&lvl=40&mode=online&story=ch2&place=elaia&hour=15`, // 120 online monsters round her (N=<count>): the busy field of a 2x DENSITY world
};
// a scene's first step after the start (cave: into cave1, the way tests/cave_rope.mjs goes in)
const PRE = {
  // online Elaia with ten monsters of ten kinds in view (a fight in a busy town)
  onmobs: `const P = __g.player.pos; __g.godmode = true; const k = ['wolf', 'boar', 'harpy', 'skeleton', 'satyr', 'cyclops', 'crab', 'scorpion', 'centaur', 'serpent']; k.forEach((t, i) => { const a = i / k.length * Math.PI * 2; __g.spawnEnemy(t, P.x - 6 + Math.cos(a) * 5, P.z - 6 + Math.sin(a) * 5, { level: 1 }); }); return __g.enemies.length;`,
  manymobs: `const g = __g, P = g.player.pos, n = ${+(process.env.N || 120)}, k = ['obFieldRat', 'obBilly', 'obGoose', 'obOliveBoar', 'obOliveCrow']; g.godmode = true; for (let i = 0; i < n; i++) { const a = i * 2.39996, r = 5 + Math.sqrt(i) * 4, e = g.spawnEnemy(k[i % 5], P.x + Math.sin(a) * r, P.z + Math.cos(a) * r, { spawnFx: false }); e.wild = true; } return g.enemies.length;`,
  cave: `const c = __g.caves.find((q) => q.id === 'cave1'); await __g.interiors.enterCave(c); const t0 = performance.now(); while ((__g.world.realm?.id !== 'interior:cave:cave1' || __g.interiors.busy) && performance.now() - t0 < 120000) await new Promise((r) => setTimeout(r, 300)); return __g.world.realm?.id;`,
};
const pick = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCENES);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const name of pick) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  // every frame of the game's loop timed (the loop is the only rAF user in play): update = the loop's time less the render's
  await ctx.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window); window.__ft = { on: false, loop: [] };
    window.requestAnimationFrame = (cb) => cb.name !== 'loop' ? raf(cb) : raf((t) => { const t0 = performance.now(); try { cb(t); } finally { if (window.__ft.on) window.__ft.loop.push(performance.now() - t0); } });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 200)));
  if (process.env.CONSOLE) page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', m.type(), m.text().slice(0, 400)); });
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/index.html?${SCENES[name]}${process.env.X || ""}`);
  try { await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 400000 }); }
  catch (e) { console.log(name, 'did not start'); await ctx.close(); continue; }
  await page.waitForTimeout(8000); // chunks stream in
  // (29.10) and every character's rig batch is past its first frames (rigbatch.js WATCH): until then a rig draws part by
  // part, ~830 more calls for Val alone. In software GL a frame can take a second, so on a busy machine the old fixed wait
  // sampled that window now and then (Athens 1040 / road 1043 on one run, 533 / 136 on the next, the same code)
  const waited = await page.evaluate(async () => { const rb = await import('/js/rigbatch.js'), t0 = performance.now(); while (rb.rigBatchStats().watching && performance.now() - t0 < 90000) await new Promise((res) => setTimeout(res, 500)); return ((performance.now() - t0) / 1000).toFixed(0); });
  await page.evaluate((s) => { window.__SECS = s; }, +(process.env.SECS || 10));
  const pre = process.env.PRE || PRE[name];
  if (pre) { console.log('   PRE ->', JSON.stringify(await page.evaluate(`(async () => { ${pre} })()`))); await page.waitForTimeout(6000); await page.evaluate(async () => { const rb = await import('/js/rigbatch.js'), t0 = performance.now(); while (rb.rigBatchStats().watching && performance.now() - t0 < 90000) await new Promise((res) => setTimeout(res, 500)); }); }
  if (process.env.SETTLE) await page.evaluate(async () => { let last = -1, same = 0; const t0 = performance.now(); while (same < 4 && performance.now() - t0 < 180000) { await new Promise((r) => setTimeout(r, 1000)); const n = (__g.R.renderer.info.programs?.length || 0) + 1000 * (__g.poi?.queue?.length || 0); if (n === last) same++; else { same = 0; last = n; } } const Z = __g.world?.freezer; while (Z && performance.now() - t0 < 300000 && Z.recs.some((r) => !r.frozen)) await new Promise((r) => setTimeout(r, 500)); });
  const r = await page.evaluate(async () => {
    const g = __g, R = g.R, ren = R.renderer, info = ren.info;
    // time the world update and the render; the draw calls and triangles of every render call over the window (info reset
    // before each one), reported as the median frame with the range (a single read could take one frame's or two frames' sum)
    const T = { upd: 0, ren: 0, n: 0, calls: [], tris: [] };
    const wu = g.world.update.bind(g.world); g.world.update = (...a) => { const t = performance.now(); const v = wu(...a); T.upd += performance.now() - t; return v; };
    // the draw calls split by pass: the main view draws into R.rt, the shadow pass into the light's shadow map
    let sh = 0; T.sh = []; T.rens = []; const rbd = ren.renderBufferDirect; ren.renderBufferDirect = function (...a) { if (ren.getRenderTarget() !== R.rt) sh++; return rbd.apply(this, a); };
    const rr = R.render; R.render = (s) => { info.autoReset = false; info.reset(); sh = 0; const t = performance.now(); try { rr(s); } finally { const d = performance.now() - t; T.ren += d; T.rens.push(d); T.n++; T.calls.push(info.render.calls); T.tris.push(info.render.triangles); T.sh.push(sh); info.autoReset = true; } };
    window.__ft.loop.length = 0; window.__ft.on = true;
    await new Promise((res) => setTimeout(res, +(window.__SECS || 6) * 1000));
    window.__ft.on = false; g.world.update = wu; R.render = rr; ren.renderBufferDirect = rbd;
    const frames = Math.max(1, T.n), med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1] || 0;
    const loopMed = med(window.__ft.loop), renMed = med(T.rens), shadow = med(T.sh);
    // the render call alone, back to back (no game frame between): the least of 15, which a busy machine disturbs least
    const bench = []; for (let i = 0; i < 15; i++) { const t = performance.now(); R.render(g.scene); bench.push(performance.now() - t); }
    const renMin = Math.min(...bench), loopMin = Math.min(...window.__ft.loop);
    const calls = med(T.calls), tris = med(T.tris), cmin = Math.min(...T.calls), cmax = Math.max(...T.calls);
    // the scene as the renderer draws it: the rig batches swapped in (render.js renderHooks), so a batched character
    // counts as its merged meshes, not as the hundreds of parts it is built from
    const { renderHooks } = await import('/js/render.js'); for (const f of renderHooks.pre) f(R);
    try {
    // what is in the scene: visible meshes, casters, by geometry
    let meshes = 0, casters = 0, inst = 0, outlines = 0; const geo = new Map();
    const cam = R.camera; cam.updateMatrixWorld(); const fr = new (cam.constructor.prototype.constructor === undefined ? Object : Object)();
    g.scene.traverseVisible((o) => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      meshes++; if (o.castShadow) casters++; if (o.userData.outline) outlines++;
      const gg = o.geometry; if (!gg) return;
      const t = (gg.index ? gg.index.count : gg.attributes.position.count) / 3, n = o.isInstancedMesh ? o.count : 1; if (o.isInstancedMesh) inst++;
      const k = (o.name || o.parent?.name || '') + '|' + gg.type + '|' + Math.round(t);
      const e = geo.get(k) || { k, tris: 0, n: 0, shadow: 0 }; e.tris += t * n; e.n += n; if (o.castShadow) e.shadow += t * n; geo.set(k, e);
    });
    // in view (the camera's frustum): meshes per owner, the nearest ancestor with a name (or a chunk / scene child index)
    const F = new (await import('/js/three.module.min.js')).Frustum(), M = new (await import('/js/three.module.min.js')).Matrix4();
    M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); F.setFromProjectionMatrix(M);
    const own = new Map(); let inview = 0, inviewOl = 0;
    g.scene.traverseVisible((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (o.frustumCulled !== false) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (!F.intersectsObject(o)) return; }
      inview++; if (o.userData.outline) { inviewOl++; return; }
      let a = o, key = '';
      while (a && a.parent && a.parent !== g.scene) { if (!key && a.name) key = a.name; a = a.parent; }
      key = (a?.name || a?.type || '?') + ' > ' + (key || o.material?.type || '');
      const e = own.get(key) || { key, n: 0 }; e.n++; own.set(key, e);
    });
    const owners = [...own.values()].sort((x, y) => y.n - x.n).slice(0, 16).map((e) => `${e.n}  ${e.key}`);
    const top = [...geo.values()].sort((a, b) => b.tris - a.tris).slice(0, 14).map((e) => `${(e.tris / 1000).toFixed(0)}k tris  x${e.n}  ${e.k}${e.shadow ? '  (casts)' : ''}`);
    const sm = g.world.sky?.sun?.shadow?.mapSize?.x;
    return { renMin: renMin.toFixed(1), loopMin: loopMin.toFixed(1), loopMed: loopMed.toFixed(1), renMed: renMed.toFixed(1), updMed: (loopMed - renMed).toFixed(1), shadow, inview, inviewOl, owners, calls, cmin, cmax, tris, frames, upd: (T.upd / frames).toFixed(1), ren: (T.ren / frames).toFixed(1), meshes, casters, inst, outlines, geos: ren.info.memory.geometries, tex: ren.info.memory.textures, progs: ren.info.programs?.length, sm, rw: R.w, rh: R.h, top };
    } finally { for (const f of renderHooks.post) f(R); }
  });
  if (process.env.OWNERS) console.log('   owners', JSON.stringify(await page.evaluate(async () => (await import('/tools/perf-probe.js')).drawOwners(__g))));
  if (process.env.VAL) for (const f of (process.env.VAL === '1' ? ['valDraws', 'rbStats', 'why', 'rbST'] : process.env.VAL.split(','))) console.log('   ' + f, JSON.stringify(await page.evaluate(async (f) => (await import('/tools/perf-probe.js'))[f](__g), f)));
  if (process.env.PROBE) { console.log('   probe', JSON.stringify(await page.evaluate(async () => (await import('/tools/perf-probe.js')).probe(__g)))); console.log('   rigs', JSON.stringify(await page.evaluate(async () => (await import('/tools/perf-probe.js')).rigs(__g)))); console.log('   merge', JSON.stringify(await page.evaluate(async () => (await import('/tools/perf-probe.js')).mergeable(__g)))); console.log('   batch', JSON.stringify(await page.evaluate(async () => (await import('/tools/perf-probe.js')).rbStats()))); console.log('   why', JSON.stringify(await page.evaluate(async () => (await import('/tools/perf-probe.js')).why(__g)))); console.log('   ST', JSON.stringify(await page.evaluate(async () => (await import('/tools/perf-probe.js')).rbST()))); console.log('   hookCost', JSON.stringify(await page.evaluate(async () => (await import('/tools/perf-probe.js')).hookCost(__g)))); console.log('   ST2', JSON.stringify(await page.evaluate(async () => (await import('/tools/perf-probe.js')).rbST()))); console.log('   valDraws', JSON.stringify(await page.evaluate(async () => (await import('/tools/perf-probe.js')).valDraws(__g)))); }
  if (process.env.AB) {
    const [a, b] = await page.evaluate(async () => (await import('/tools/perf-probe.js')).abFrame(__g));
    const fs = await import('node:fs');
    fs.writeFileSync(path.join(OUT, `${name}-batch.png`), Buffer.from(a.split(',')[1], 'base64'));
    fs.writeFileSync(path.join(OUT, `${name}-nobatch.png`), Buffer.from(b.split(',')[1], 'base64'));
  }
  if (process.env.ABATLAS) {
    const fs = await import('node:fs');
    if (process.env.CAM) console.log('   CAM ->', JSON.stringify(await page.evaluate(`(async () => { ${process.env.CAM} })()`)));
    const r = await page.evaluate(async () => (await import('/tools/perf-probe.js')).abAtlas(__g));
    console.log(`   atlas A/B ${r.size.join('x')}: two identical frames differ in ${r.noise[0]} px (max ${r.noise[1]}); atlas vs no atlas ${r.atlasVsNoAtlas[0]} px (max ${r.atlasVsNoAtlas[1]}); atlas rebuilt ${r.atlasAgain[0]} px (max ${r.atlasAgain[1]}); beyond the noise ${r.real} px ${JSON.stringify(r.realAt)}`);
    for (const [k, u] of [['atlas', r.a], ['noatlas', r.b], ['atlasdiff', r.d]]) fs.writeFileSync(path.join(OUT, `${name}${process.env.TAG || ''}-${k}.png`), Buffer.from(u.split(',')[1], 'base64'));
  }
  await page.screenshot({ path: path.join(OUT, `${name}.jpg`), quality: 80, timeout: 120000 }).catch(() => console.log("   (no screenshot: the page was too slow)"));
  console.log(`\n== ${name} (start ${((Date.now() - t0) / 1000) | 0}s) grid ${r.rw}x${r.rh}, shadow map ${r.sm}`);
  console.log(`   draw calls ${r.calls} (median of ${r.frames} frames, ${r.cmin}..${r.cmax}; rigs batched after ${waited} s more), triangles ${(r.tris / 1e6).toFixed(2)}M (incl. shadow pass), visible meshes ${r.meshes} (instanced ${r.inst}, outline hulls ${r.outlines}), casters ${r.casters}`);
  console.log(`   CPU per frame: world.update ${r.upd} ms, render ${r.ren} ms (swiftshader: render includes software rasterising)`);
  console.log(`   median frame: loop ${r.loopMed} ms = update ${r.updMed} + render ${r.renMed}; shadow-pass draws ${r.shadow} of ${r.calls}`);
  console.log(`ROW ${name} | calls ${r.calls} (shadow ${r.shadow}) | programs ${r.progs} | tris ${(r.tris / 1e6).toFixed(2)}M | render ${r.renMed} ms (min ${r.renMin}) | update ${r.updMed} ms | loop min ${r.loopMin} | frames ${r.frames}`);
  console.log(`   geometries ${r.geos}, textures ${r.tex}, programs ${r.progs}`);
  for (const l of r.top) console.log('   ' + l);
  console.log(`   in view: ${r.inview} meshes (${r.inviewOl} outline hulls); by owner:`);
  for (const l of r.owners) console.log('     ' + l);
  await ctx.close();
}
await browser.close(); srv.close();
