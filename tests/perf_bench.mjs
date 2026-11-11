// perf86 (Roy 11.11: "Try to optimize the game, the FPS is still not good enough ... when there's COMBAT the FPS really drops"):
// a repeatable CPU bench of the real game, headless. Headless Chromium draws with SwiftShader (software GL in the GPU process), so
// only main-thread numbers mean anything here: the game loop's own time per frame (update + the render submit), the render submit
// alone, draw calls and triangles (renderer.info over the whole frame, shadow pass included), JS heap allocated per frame (the
// sum of the heap's rises between frames; a GC drop is not counted), style / layout work (CDP Performance metrics), and with
// PROF=1 a CPU profile of the measured window (top functions by self time, the GC share) and a sampled allocation profile.
// Every scene runs on a fixed Math.random seed and a fixed number of frames, so two trees can be compared frame for frame.
//   PORT=9850 node tests/perf_bench.mjs [world city combat oncombat]     (default: world city combat)
//   TREE=<another checkout>  measure that tree instead (e.g. master unpacked: the "before")
//   FRAMES=240 WARM=90       measured frames / warm-up frames;   N=40  monsters in the combat scenes;   PROF=1  profiles
//   JSON=<file>              also write the numbers as JSON
// Scenes: world  = the open road east of Athens, walking (sprint) a fixed loop, chunks streaming in and out
//         city   = Athens at four o'clock, walking its streets
//         combat = an open field, N monsters about her (kept at N: the fallen respawn), she swings and casts every skill on
//                  her bar in turn, god mode: numbers, hit effects, trails, particles, knock-backs, corpses all running
//         oncombat = the same fight in BETA ONLINE (the in-page stand-in server)
import { writeFile } from 'node:fs/promises';
import { serve, ROOT, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9850), FRAMES = +(process.env.FRAMES || 240), WARM = +(process.env.WARM || 90), N = +(process.env.N || 40);
const TREE = process.env.TREE || ROOT, PROF = !!process.env.PROF;
const BASE = 'play=1&nohow=1&nosave=1&gfx=high&fullres&god=1&lang=en&mouse=0';
const SCENES = {
  world: { q: `${BASE}&lvl=20&story=ch1&done=c1_card&place=athenai&hour=11&dx=260&dz=40`, walk: true },
  city: { q: `${BASE}&lvl=20&story=ch1&done=c1_card&place=athenai&hour=16`, walk: true, slow: true },
  combat: { q: `${BASE}&lvl=40&story=ch2&place=larisa&dx=160&dz=160&hour=10`, fight: true },
  oncombat: { q: `${BASE}&lvl=40&mode=online&story=ch2&place=elaia&hour=11&dx=90&dz=60`, fight: true },
};
const pick = process.argv.slice(2).length ? process.argv.slice(2) : ['world', 'city', 'combat'];

const { chromium } = await import(process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs');
const srv = await serve(TREE, PORT), browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
const results = {}, T0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s]`, ...a);
for (const name of pick) {
  const S = SCENES[name]; if (!S) { console.log('unknown scene', name); continue; }
  const ctx = await browser.newContext({ viewport: { width: +(process.env.W || 960), height: +(process.env.H || 540) } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  await ctx.addInitScript(() => {
    // a fixed random stream (the same fight every run)
    let s = 0x2545f491; Math.random = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    // every frame of the game's loop timed (the loop is the only rAF callback named loop)
    const raf = window.requestAnimationFrame.bind(window);
    const B = window.__bench = { on: false, rows: [], cur: null, heap: 0 };
    window.requestAnimationFrame = (cb) => cb.name !== 'loop' ? raf(cb) : raf((t) => {
      const t0 = performance.now(); B.cur = { r: 0, calls: 0, tris: 0, sec: {} };
      const info = window.__g?.R?.renderer?.info; if (info) { info.autoReset = false; info.reset(); }
      try { cb(t); } finally {
        if (B.on) {
          const h = performance.memory?.usedJSHeapSize || 0, alloc = B.heap && h > B.heap ? h - B.heap : 0; B.heap = h;
          B.rows.push({ ms: performance.now() - t0, r: B.cur.r, calls: info?.render.calls || 0, tris: info?.render.triangles || 0, alloc, sec: B.cur.sec });
        } else B.heap = performance.memory?.usedJSHeapSize || 0;
      }
    });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', name, String(e.stack || e).slice(0, 300)));
  const cdp = await ctx.newCDPSession(page);
  await page.goto(`http://localhost:${PORT}/index.html?${S.q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  log(name, 'in play'); await sleep(1500);
  // the sections of a frame, timed by wrapping the game's own updaters (none of this changes what they do)
  await page.evaluate(async () => {
    const g = __g, B = __bench, E = await import('/js/entities.js');
    const wrap = (o, k, label) => { if (!o || typeof o[k] !== 'function' || o[k].__b) return; const f = o[k]; const w = function (...a) { const t0 = performance.now(); try { return f.apply(this, a); } finally { const c = B.cur; if (c) c.sec[label] = (c.sec[label] || 0) + performance.now() - t0; } }; w.__b = true; o[k] = w; };
    wrap(g.R, 'render', 'render');
    wrap(E.Enemy.prototype, 'update', 'enemies'); wrap(E.Player.prototype, 'update', 'player'); wrap(E.Ally.prototype, 'update', 'allies');
    wrap(E.Critter.prototype, 'update', 'critters'); wrap(g.roamers, 'update', 'roamers'); wrap(g.knights, 'update', 'knights'); wrap(g.encounters, 'update', 'encounters'); wrap(g.giants, 'update', 'giants');
    wrap(g.world.sky, 'update', 'sky'); wrap(g.world.water, 'update', 'water'); wrap(g.world.farland, 'update', 'farland'); wrap(g.world.skyline, 'update', 'skyline'); wrap(g.world.freezer, 'tick', 'freezer');
    // each built world feature's own per-frame update (towns, sites: overworld.js World.update), wrapped as it is built
    g.updaters.push({ fn: () => { for (const f of g.world.live) if (f.built) wrap(f.built, 'update', 'featureUpd'); } });
    wrap(g.world, 'update', 'world'); wrap(g.world.chunks, 'update', 'chunks'); wrap(g.world, 'updateFeatures', 'features');
    wrap(g.fx, 'update', 'fx'); wrap(g.cfx, 'update', 'cfx'); wrap(g.hitFx, 'update', 'hitfx'); wrap(g.skillFx, 'update', 'skillfx'); wrap(g.fx2d, 'update', 'fx2d');
    wrap(g.proj, 'update', 'proj'); wrap(g.corpses, 'update', 'corpses'); wrap(g.hitReact, 'pre', 'hitreact'); wrap(g.hitReact, 'post', 'hitreact');
    wrap(g.map, 'drawMinimap', 'minimap'); wrap(g.spawner, 'update', 'spawner'); wrap(g.poi, 'update', 'poi'); wrap(g.vehicles, 'update', 'vehicles');
    wrap(g.quests, 'update', 'quests'); wrap(g, 'syncHud', 'hud'); wrap(g, 'rtFrame', 'online');
    // the render submit split: main view (with shadow pass) vs post
    const { renderHooks } = await import('/js/render.js'); let t0 = 0;
    renderHooks.pre.push(() => { t0 = performance.now(); }); renderHooks.post.push(() => { const c = B.cur; if (c) c.sec.view = (c.sec.view || 0) + performance.now() - t0; });
  });
  // what she does each frame
  await page.evaluate(({ S, N }) => {
    const g = __g, P = g.player, B = __bench; g.godmode = true; B.t = 0; B.k = 0;
    if (S.fight) {
      if (g.spawner) g.spawner.update = () => {};
      const kinds = ['wolf', 'boar', 'harpy', 'skeleton', 'satyr', 'cyclops', 'crab', 'scorpion', 'centaur', 'serpent'];
      const o = { x: P.pos.x, z: P.pos.z }; let n = 0;
      const one = () => { const i = n++, a = i * 2.39996, r = 3 + (i % 8) * 1.2; const e = g.spawnEnemy(kinds[i % kinds.length], o.x + Math.sin(a) * r, o.z + Math.cos(a) * r, { level: 34 }); e.wild = true; return e; };
      for (let i = 0; i < N; i++) one();
      // keep N alive; swing (held) and cast each skill on the bar in turn
      g.updaters.push({ fn: (dt) => {
        const live = g.enemies.filter((e) => !e.dead).length; for (let i = live; i < N; i++) one();
        if (g.hero) { g.hero.hp = g.hero.maxHp ?? g.hero.hp; g.hero.mp = g.hero.maxMp ?? g.hero.mp; for (const k in g.hero.cds) g.hero.cds[k] = 0; }
        if ((B.t += dt) > .45) { B.t = 0; try { g.castFromSlot(B.k++ % 6); } catch { /* an empty slot */ } }
      } });
      window.__fightKeys = true;
    }
  }, { S, N });
  if (S.fight) { await page.mouse.move(640, 300); await page.keyboard.down('KeyJ'); }
  // the walk: forward (sprinting in the open), turning on a fixed beat
  let walking = null;
  if (S.walk) {
    await page.keyboard.down('KeyW'); if (!S.slow) await page.keyboard.down('ShiftLeft');
    let i = 0; walking = setInterval(async () => { i++; const k = i % 4 < 2 ? 'KeyA' : 'KeyD'; try { await page.keyboard.down(k); await sleep(350); await page.keyboard.up(k); } catch { /* closed */ } }, 1800);
  }
  const frames = (n) => page.waitForFunction((n) => __bench.rows.length >= n, n, { timeout: 900000, polling: 250 });
  await page.evaluate(() => { __bench.on = true; __bench.rows = []; });
  await frames(WARM); log(name, 'warm');
  await page.evaluate(() => { __bench.rows = []; });
  await cdp.send('Performance.enable');
  const m0 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const tw0 = Date.now(); await frames(FRAMES); const wall = (Date.now() - tw0) / 1000; log(name, 'measured');
  const m1 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const rows = await page.evaluate((n) => __bench.rows.slice(0, n), FRAMES);
  if (walking) clearInterval(walking);
  const st = await page.evaluate(() => ({ mobs: __g.enemies.length, corpses: __g.corpses?.list?.length ?? null, chunks: __g.world.chunks.chunks.size, features: __g.world.live.length, geo: __g.R.renderer.info.memory.geometries, tex: __g.R.renderer.info.memory.textures, prog: __g.R.renderer.info.programs?.length, floats: document.getElementById('floats')?.childElementCount }));
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1), f = (v) => +v.toFixed(2);
  const ms = rows.map((r) => r.ms), secs = {};
  for (const r of rows) for (const k in r.sec) secs[k] = (secs[k] || 0) + r.sec[k];
  for (const k in secs) secs[k] = f(secs[k] / rows.length);
  const d = (k) => (m1[k] || 0) - (m0[k] || 0);
  const out = {
    frames: rows.length, loopMs: f(mean(ms)), p50: f(q(ms, .5)), p95: f(q(ms, .95)), max: f(Math.max(...ms)), update: f(mean(ms) - (secs.render || 0)),
    calls: Math.round(mean(rows.map((r) => r.calls))), tris: Math.round(mean(rows.map((r) => r.tris))), allocKB: f(mean(rows.map((r) => r.alloc)) / 1024),
    styleMs: f(d('RecalcStyleDuration') * 1000 / rows.length), layoutMs: f(d('LayoutDuration') * 1000 / rows.length), layouts: f(d('LayoutCount') / rows.length), styles: f(d('RecalcStyleCount') / rows.length),
    scriptMs: f(d('ScriptDuration') * 1000 / rows.length), fpsHeadless: f(rows.length / wall), sections: secs, state: st,
  };
  results[name] = out;
  console.log(`\n== ${name}  (${TREE === ROOT ? 'this tree' : TREE})`);
  console.log(`loop ${out.loopMs} ms (p50 ${out.p50}, p95 ${out.p95}, max ${out.max})  update ${out.update}  render ${secs.render} (view ${secs.view})  calls ${out.calls} tris ${out.tris}`);
  console.log(`alloc ${out.allocKB} KB/frame  style ${out.styleMs} ms (${out.styles}/f)  layout ${out.layoutMs} ms (${out.layouts}/f)  script ${out.scriptMs} ms/f  headless ${out.fpsHeadless} fps`);
  console.log('sections', JSON.stringify(secs));
  console.log('state', JSON.stringify(st));
  // CENSUS=1: what the draw calls of one frame are (view and shadow pass), by the scene's top-level object they belong to, and
  // how many materials / geometries / objects / programs the game makes per frame (three's id counters)
  if (process.env.CENSUS) {
    const c = await page.evaluate(async () => {
      const T = await import('/js/three.module.min.js'), g = __g, R = g.R;
      const ids = () => ({ mat: new T.MeshBasicMaterial().id, geo: new T.BufferGeometry().id, obj: new T.Object3D().id, prog: R.renderer.info.programs.length, f: __bench.rows.length });
      const a = ids(); await new Promise((r) => setTimeout(r, 4000)); const b = ids(), nf = Math.max(1, b.f - a.f);
      const rate = { frames: nf, matPerFrame: +((b.mat - a.mat - 1) / nf).toFixed(2), geoPerFrame: +((b.geo - a.geo - 1) / nf).toFixed(2), objPerFrame: +((b.obj - a.obj - 1) / nf).toFixed(2), newPrograms: b.prog - a.prog };
      const enemyRoots = new Map(g.enemies.map((e) => [e.rig?.root, 'enemy:' + e.type])); if (g.player?.rig) enemyRoots.set(g.player.rig.root, 'player');
      const top = (o) => { for (let p = o; p; p = p.parent) { if (enemyRoots.has(p)) return enemyRoots.get(p).split(':')[0]; if (p.parent === g.scene || !p.parent) return (p.name || p.type) + (p.userData?.kind ? ':' + p.userData.kind : ''); } return '?'; };
      const all = []; g.scene.traverse((o) => { if (o.isMesh || o.isSprite || o.isPoints || o.isLine) all.push(o); });
      const rows = []; for (const o of all) { o.__ob = o.onBeforeRender; o.__os = o.onBeforeShadow; o.onBeforeRender = function (...x) { rows.push([0, this]); return this.__ob?.apply(this, x); }; o.onBeforeShadow = function (...x) { rows.push([1, this]); return this.__os?.apply(this, x); }; }
      R.render(g.scene);
      for (const o of all) { o.onBeforeRender = o.__ob; o.onBeforeShadow = o.__os; delete o.__ob; delete o.__os; }
      // a view draw wholly past the fog (its bounding sphere's nearest point further from the camera than fog.far): drawn, never seen
      const S = new T.Sphere(), cam = R.camera.position, ff = g.scene.fog?.far ?? Infinity; let past = 0; const pastBy = {};
      for (const [sh, o] of rows) { if (sh || !o.geometry) continue; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.isInstancedMesh && !o.boundingSphere) o.computeBoundingSphere?.(); S.copy(o.isInstancedMesh && o.boundingSphere ? o.boundingSphere : o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); if (S.distanceToPoint(cam) > ff) { past++; const k = top(o); pastBy[k] = (pastBy[k] || 0) + 1; } }
      const by = {}; for (const [sh, o] of rows) { const k = (sh ? 'shadow ' : 'view ') + top(o); by[k] = (by[k] || 0) + 1; }
      return { rate, draws: rows.length, fogFar: ff, pastFog: past, pastBy: Object.entries(pastBy).sort((x, y) => y[1] - x[1]).slice(0, 10), by: Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 25) };
    });
    console.log('census', JSON.stringify(c.rate), 'draws', c.draws, 'fog.far', c.fogFar, 'drawn wholly past the fog', c.pastFog, JSON.stringify(c.pastBy)); for (const [k, n] of c.by) console.log(`  ${String(n).padStart(5)}  ${k}`);
    out.census = c;
  }
  if (process.env.EVAL) console.log('eval', JSON.stringify(await page.evaluate(`(async () => { ${process.env.EVAL} })()`)));
  let prof = null;
  if (PROF) {
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
    await cdp.send('HeapProfiler.enable');
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }).catch(() => cdp.send('HeapProfiler.startSampling', { samplingInterval: 8192 }));
    await page.evaluate(() => { __bench.rows = []; }); await frames(Math.min(FRAMES, +(process.env.PFRAMES || 60)));
    const { profile } = await cdp.send('Profiler.stop'); const heap = (await cdp.send('HeapProfiler.stopSampling')).profile;
    // self time by function (name file:line)
    const self = new Map(), byId = new Map(profile.nodes.map((n) => [n.id, n])), dts = profile.timeDeltas; let tot = 0;
    const cnt = new Map(); for (let i = 0; i < profile.samples.length; i++) { cnt.set(profile.samples[i], (cnt.get(profile.samples[i]) || 0) + (dts[i] || 0)); tot += dts[i] || 0; }
    for (const [id, us] of cnt) { const n = byId.get(id), f = n.callFrame, key = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`; self.set(key, (self.get(key) || 0) + us); }
    const top = [...self].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, us]) => [k, +(us / tot * 100).toFixed(1)]);
    const alloc = new Map(); let atot = 0;
    const walk = (n) => { const f = n.callFrame, key = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`; if (n.selfSize) { alloc.set(key, (alloc.get(key) || 0) + n.selfSize); atot += n.selfSize; } for (const c of n.children || []) walk(c); };
    walk(heap.head);
    const pf = await page.evaluate(() => __bench.rows.length);
    prof = { top, gcPct: top.find(([k]) => k.startsWith('(garbage collector)'))?.[1] ?? 0, allocKBperFrame: +(atot / 1024 / pf).toFixed(1), allocTop: [...alloc].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, b]) => [k, +(b / 1024 / pf).toFixed(1)]) };
  }
  out.prof = prof;
  if (prof) { console.log(`profile: GC ${prof.gcPct}%  sampled alloc ${prof.allocKBperFrame} KB/frame`); for (const [k, p] of prof.top) console.log(`  ${String(p).padStart(5)}%  ${k}`); console.log('alloc top (KB/frame):'); for (const [k, b] of prof.allocTop) console.log(`  ${String(b).padStart(7)}  ${k}`); }
  await ctx.close();
}
if (process.env.JSON) await writeFile(process.env.JSON, JSON.stringify(results, null, 1));
await browser.close(); srv.close();
