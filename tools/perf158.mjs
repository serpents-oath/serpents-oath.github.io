// perf158 (Roy 14.11: "the FPS only gets worse from moment to moment ... 15-20 FPS in all kinds of places, especially in the MASTER
// villages and in COMBAT"): the repeatable probe used before and after every change of the perf158 pass.
// Headless Chromium draws with SwiftShader (software GL), so FPS here is never Roy's. What transfers is measured:
//   loop      the game loop's own JS per frame (mean / p95 / max), split update vs render submit, and per system (wrapped updaters)
//   draws     draw calls and triangles of the whole frame (view + sun shadow pass + post), the view / shadow split of one frame
//   pixels    the drawn grid, MSAA samples, megapixels shaded per frame (view + post + shadow map on the frames it is drawn)
//   scene     shadow casters (in the sun's box), point/spot lights live, skinned meshes, sprites/points, visible meshes,
//             materials and programs, geometries / textures (renderer.info.memory)
//   alloc     JS heap allocated per frame (the heap's rises), style / layout work per frame, DOM nodes and listeners (CDP)
// Scenes (all BETA ONLINE, the in-page stand-in server, a fixed Math.random):
//   vil_warrior vil_archer vil_rogue vil_mage   a master's village, standing at its hall (js/online/mastervil.js)
//   city        Athens (online), standing in the agora at four o'clock
//   fight15     an open field by Elaia, 15 monsters round her (x400 HP: they hold out), basic blows held and a skill every .45 s
//   churn15     the same, plain HP: they fall and new ones spawn at once (every new rig built and batched)
//   pq          the first party quest (rootbound), its hall awake
//   soak        SOAK=<minutes>: zone changes, fights, the villages, the PQ in turn; every count at the start and the end
//               (scene objects, geometries, textures, programs, DOM nodes, listeners, heap after GC, entity lists) = leaks
//   PORT=9858 node tools/perf158.mjs [scene ...]        (default: vil_warrior fight15)
//   TREE=<checkout>  measure that tree;  FRAMES=120 WARM=60;  W=640 H=360;  X='&hires=0' more query;  JSON=<file>;  PROF=1|cpu|heap top functions
import { writeFile, readdir, readFile } from 'node:fs/promises';
import { serve, ROOT, sleep } from '../tests/jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9858), FRAMES = +(process.env.FRAMES || 120), WARM = +(process.env.WARM || 60);
const TREE = process.env.TREE || ROOT, PROF = !!process.env.PROF, X = process.env.X || '';
const BASE = `play=1&nohow=1&nosave=1&gfx=${process.env.GFX || 'high'}&fullres&god=1&lang=en&mouse=0&mode=online${X}`;
const SCENES = {
  vil_warrior: { q: `${BASE}&lvl=155&story=ch2&place=elaia&hour=15`, vil: 'warrior' },
  vil_archer: { q: `${BASE}&lvl=155&story=ch2&place=elaia&hour=15`, vil: 'archer' },
  vil_rogue: { q: `${BASE}&lvl=155&story=ch2&place=elaia&hour=15`, vil: 'rogue' },
  vil_mage: { q: `${BASE}&lvl=155&story=ch2&place=elaia&hour=15`, vil: 'mage' },
  city: { q: `${BASE}&lvl=20&story=ch2&place=athenai&hour=16` },
  crowd: { q: `${BASE.replace('gfx=high', 'gfx=' + (process.env.GFX || 'medium'))}&lvl=20&story=ch2&place=athenai&hour=16`, crowd: true }, // anim168: other players in Athens (CROWD=0,50,100,200 RING=90 REP=2)
  fight15: { q: `${BASE}&lvl=40&story=ch2&place=elaia&hour=11&dx=90&dz=60`, fight: 15 }, // (the 15 hold out: x400 HP, a long fight)
  churn15: { q: `${BASE}&lvl=40&story=ch2&place=elaia&hour=11&dx=90&dz=60`, fight: 15, churn: true }, // (they fall and new ones come at once)
  pq: { q: `${BASE}&lvl=25&story=ch2&place=elaia&hour=11`, pq: 'rootbound' },
  soak: { q: `${BASE}&lvl=155&story=ch2&place=elaia&hour=11`, soak: true },
  // perf164: the hitches (frames over 50 ms): new monster kinds, every skill's first cast, the windows, a town and a master
  // village entered; each event's frames, its worst and the functions of its slow frames (CPU profile per event)
  spikes: { q: `${BASE}&lvl=155&story=ch2&place=elaia&hour=11&dx=90&dz=60`, spikes: true },
  // perfmd166: Roy's calm spot (his benchmark 14.11: the monster field by a master village, online, standing still)
  field: { q: `${BASE}&lvl=155&story=ch2&place=elaia&hour=17`, at: [714, -427], wait: +(process.env.FIELDWAIT || 100) }, // (wait: the spawner fills the field, as in his 90 s)
  herd: { q: `${BASE}&lvl=155&story=ch2&place=elaia&hour=17`, at: [714, -427], herd: 12 }, // (the field with 12 animals in view: what his camera can hold)
  field155: { q: `${BASE}&lvl=155&story=ch2&place=elaia&hour=11&dx=90&dz=60` }, // (the spikes' start alone: for EVAL looks)
  // anim168 (Roy 14.11: 20-25 ms CPU in the monster field by a master village, ONLINE, roy_1411_quiet.txt at 714,-427): his spot,
  // standing still with the field's own monsters about (gfx medium, as his), and a fight there (8 of the field's kinds held)
  field168: { q: `${BASE.replace('gfx=high', 'gfx=medium')}&lvl=155&story=ch2&x=714&z=-427&hour=17` },
  fight168: { q: `${BASE.replace('gfx=high', 'gfx=medium')}&lvl=155&story=ch2&x=714&z=-427&hour=14`, lure: true }, // (she walks into the field's nearest pack and fights it: they hold out, x400 HP)
  // logic167 (Roy 14.11, roy_1411_quiet.txt): the monster field outside the mage's master village, standing still at (714,-427);
  // with MINI=1 only a floor is drawn (the owner benchmark's test I): what is left is the non-render floor of a frame
  field167: { q: `${BASE}&lvl=155&story=ch2&x=714&z=-427&hour=17`, quiet: true }, // (quiet: Chiron's arrival talk for a dev hero with no job is clicked through, Roy's hero has a job)
};
let pick = process.argv.slice(2).length ? process.argv.slice(2) : ['vil_warrior', 'fight15'];
// perf164: AB=<other checkout> measures each scene on this tree (A) and that one (B) in turn, REP times (A B, B A, A B ...),
// so both meet the same load on a shared machine; the summary gives each side's median
const AB = process.env.AB || '', REP = +(process.env.REP || 2);
// perfmd166: XA / XB = more query on the A / B side only (AB=<this same tree> XB='&opt166=0': one tree, a flag on and off)
const XA = process.env.XA || '', XB = process.env.XB || '';
if (AB) { const x = []; for (let r = 0; r < REP; r++) for (const n of pick) x.push(...(r % 2 ? [n + '@B', n + '@A'] : [n + '@A', n + '@B'])); pick = x; }
const { chromium } = await import(process.env.PW_CORE || '/opt/node-tools/node_modules/playwright-core/index.mjs');
const srv = await serve(TREE, PORT), srvB = AB ? await serve(AB, PORT + 1) : null, browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
// the CPU time (not wall time: other work on the machine does not count) of every renderer main thread (CrRendererMain), ms
const HZ = 100;
async function rendererCpu() {
  // (only this probe's own browser: renderers descended from this node process; their main thread is the one whose id is the pid)
  const out = new Map(), ppid = new Map(), pids = (await readdir('/proc').catch(() => [])).filter((p) => /^\d+$/.test(p));
  for (const pid of pids) { try { ppid.set(pid, (await readFile(`/proc/${pid}/stat`, 'utf8')).split(') ')[1].split(' ')[1]); } catch { /* gone */ } }
  const mine = (pid) => { for (let p = pid, k = 0; p && p !== '0' && k < 12; p = ppid.get(p), k++) if (+p === process.pid) return true; return false; };
  for (const pid of pids) {
    if (!mine(pid)) continue;
    let cmd = ''; try { cmd = await readFile(`/proc/${pid}/cmdline`, 'utf8'); } catch { continue; }
    if (!cmd.includes('--type=renderer')) continue;
    try { const f = (await readFile(`/proc/${pid}/task/${pid}/stat`, 'utf8')).split(') ')[1].split(' '); out.set(pid, (+f[11] + +f[12]) * 1000 / HZ); } catch { /* gone */ }
  }
  return out;
}
const cpuDelta = (a, b) => { let best = 0; for (const [k, v] of b) best = Math.max(best, v - (a.get(k) || 0)); return best; };
const results = {}, T0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s]`, ...a);

// the counts a leak shows in (run in the page)
const COUNTS = async () => {
  const g = __g, R = g.R, m = R.renderer.info.memory; let obj = 0, mesh = 0, lights = 0, sprites = 0;
  g.scene.traverse((o) => { obj++; if (o.isMesh) mesh++; if (o.isLight) lights++; if (o.isSprite) sprites++; });
  const len = (a) => (a ? (a.length ?? a.size ?? 0) : null);
  return { obj, mesh, lights, sprites, geo: m.geometries, tex: m.textures, prog: R.renderer.info.programs?.length ?? 0, dom: document.getElementsByTagName('*').length,
    enemies: len(g.enemies), updaters: len(g.updaters), waiters: len(g.waiters), interact: len(g.interactables), corpses: len(g.corpses?.list), floats: document.getElementById('floats')?.childElementCount ?? null,
    heapMB: +((performance.memory?.usedJSHeapSize || 0) / 1048576).toFixed(1) };
};

for (const name of pick) {
  const S = SCENES[name.split('@')[0]], PT = name.endsWith('@B') ? PORT + 1 : PORT; if (!S) { console.log('unknown scene', name); continue; }
  const ctx = await browser.newContext({ viewport: { width: +(process.env.W || 640), height: +(process.env.H || 360) } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  await ctx.addInitScript(() => {
    let s = 0x2545f491; Math.random = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const raf = window.requestAnimationFrame.bind(window);
    { // logic167: live intervals and pending timeouts (TIMELINE counts them)
      const T = window.__tm = { iv: new Set(), to: new Set(), toFired: 0 }, si = window.setInterval, ci = window.clearInterval, st = window.setTimeout, ct = window.clearTimeout;
      window.setInterval = function (...a) { const id = si.apply(this, a); T.iv.add(id); return id; }; window.clearInterval = function (id) { T.iv.delete(id); return ci.call(this, id); };
      window.setTimeout = function (f, ...a) { let id = 0; const w = typeof f === 'function' ? function (...x) { T.to.delete(id); T.toFired++; return f.apply(this, x); } : f; id = st.call(this, w, ...a); T.to.add(id); return id; };
      window.clearTimeout = function (id) { T.to.delete(id); return ct.call(this, id); };
    }
    const B = window.__bench = { on: false, rows: [], cur: null, heap: 0 };
    window.requestAnimationFrame = (cb) => cb.name !== 'loop' ? raf(cb) : raf((t) => {
      const t0 = performance.now(); B.cur = { sec: {} };
      const info = window.__g?.R?.renderer?.info; if (info) { info.autoReset = false; info.reset(); }
      try { cb(t); } finally {
        if (B.on) {
          const h = performance.memory?.usedJSHeapSize || 0, alloc = B.heap && h > B.heap ? h - B.heap : 0; B.heap = h;
          B.rows.push({ ms: performance.now() - t0, calls: info?.render.calls || 0, tris: info?.render.triangles || 0, alloc, sec: B.cur.sec });
        } else B.heap = performance.memory?.usedJSHeapSize || 0;
      }
    });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', name, String(e.stack || e).slice(0, 300)));
  const cdp = await ctx.newCDPSession(page);
  await page.goto(`http://localhost:${PT}/index.html?${S.q}${name.endsWith('@B') ? XB : name.endsWith('@A') ? XA : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  log(name, 'in play'); await sleep(1500);
  if (S.quiet) for (let i = 0; i < 120; i++) { // logic167: no talk running (its camera shot would be measured, not the field)
    if (await page.evaluate(() => { const g = __g; return !g.cutscene && !(g.ui.speaker && g.ui.speaker !== 'none') && !g.ui.talking && !!g.flags.jp?.chironMet; })) break;
    await page.keyboard.press('Enter'); await sleep(500);
  }
  // logic167: MINI=1 draws a floor and a light instead of the world (perfbench.js test I): the rest of the frame runs as ever
  if (process.env.MINI) await page.evaluate(async () => {
    const THREE = await import('/js/three.module.min.js'), g = __g, mini = new THREE.Scene(); mini.background = new THREE.Color('#9ccae2');
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshLambertMaterial({ color: '#7a8a55' })); floor.rotation.x = -Math.PI / 2; floor.position.set(g.player.pos.x, g.player.pos.y || 0, g.player.pos.z);
    mini.add(floor, new THREE.HemisphereLight('#ffffff', '#555555', 2)); const r0 = g.R.render; g.R.render = (s) => r0(s === g.scene ? mini : s);
  });
  await page.evaluate(() => { const g = __g; g.godmode = true; document.querySelector('#mounthelp [data-a=go]')?.click(); window.__fr = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }); });
  // sections of a frame: the game's own updaters wrapped (what they do is unchanged)
  await page.evaluate(async () => {
    const g = __g, B = __bench, E = await import('/js/entities.js');
    const wrap = (o, k, label) => { if (!o || typeof o[k] !== 'function' || o[k].__b) return; const f = o[k]; const w = function (...a) { const t0 = performance.now(); try { return f.apply(this, a); } finally { const c = B.cur; if (c) c.sec[label] = (c.sec[label] || 0) + performance.now() - t0; } }; w.__b = true; o[k] = w; };
    wrap(g.R, 'render', 'render');
    wrap(E.Enemy.prototype, 'update', 'enemies'); wrap(E.Player.prototype, 'update', 'player'); if (E.Ally) wrap(E.Ally.prototype, 'update', 'allies');
    wrap(g.roamers, 'update', 'roamers'); wrap(g.world.sky, 'update', 'sky'); wrap(g.world.water, 'update', 'water');
    g.updaters.push({ fn: () => { for (const f of g.world.live) if (f.built) wrap(f.built, 'update', 'featureUpd'); } });
    wrap(g.world, 'update', 'world'); wrap(g.world.chunks, 'update', 'chunks');
    wrap(g.fx, 'update', 'fx'); wrap(g.cfx, 'update', 'cfx'); wrap(g.hitFx, 'update', 'hitfx'); wrap(g.skillFx, 'update', 'skillfx'); wrap(g.fx2d, 'update', 'fx2d');
    wrap(g.proj, 'update', 'proj'); wrap(g.corpses, 'update', 'corpses'); wrap(g.map, 'drawMinimap', 'minimap'); wrap(g.poi, 'update', 'poi');
    wrap(g, 'syncHud', 'hud'); wrap(g, 'rtFrame', 'online');
    const { renderHooks } = await import('/js/render.js'); let t0 = 0;
    renderHooks.pre.unshift(() => { t0 = performance.now(); }); renderHooks.pre.push(() => { const c = B.cur; if (c) c.sec.preHooks = (c.sec.preHooks || 0) + performance.now() - t0; t0 = performance.now(); });
    renderHooks.post.unshift(() => { const c = B.cur; if (c) c.sec.draw = (c.sec.draw || 0) + performance.now() - t0; });
  });
  if (S.at) { await page.evaluate(async ([x, z]) => { await __g.teleport(x, z); await __fr(60); }, S.at); if (S.wait) { await sleep(S.wait * 1000); log(name, `waited ${S.wait} s`); } }
  if (S.herd) await page.evaluate(async (N) => { const g = __g, { Animal } = await import('/js/spawner.js'), P = g.player.pos, K = ['sheep', 'goat', 'sheep', 'chicken', 'goat', 'sheep'];
    for (let i = 0; i < N; i++) { const a = (i / N - .5) * 2.2, r = 5.5 + (i % 3) * 2; g.critters.push(new Animal(g, K[i % K.length], P.x + Math.sin(a) * r, P.z + 3 + Math.cos(a) * r * .6)); } await __fr(90); }, S.herd);
  if (S.vil) {
    const ok = await page.evaluate(async (job) => { const g = __g, v = g.masterVils?.[job]; if (!v) return false; await g.teleport(v.hall.x + 3, v.hall.z + 3); await __fr(150); return true; }, S.vil);
    if (!ok) { console.log('no village', S.vil); await ctx.close(); continue; }
  }
  if (S.fight) {
    await page.evaluate(([N, TOUGH, K]) => {
      const g = __g, P = g.player, B = __bench; B.t = 0; B.k = 0;
      if (g.spawner) g.spawner.update = () => {};
      const kinds = K || ['wolf', 'boar', 'harpy', 'skeleton', 'satyr', 'cyclops', 'crab', 'scorpion', 'centaur', 'serpent'];
      const o = { x: P.pos.x, z: P.pos.z }; let n = 0;
      const one = () => { const i = n++, a = i * 2.39996, r = 3 + (i % 8) * 1.2; const e = g.spawnEnemy(kinds[i % kinds.length], o.x + Math.sin(a) * r, o.z + Math.cos(a) * r, { level: 34 }); e.wild = true; if (TOUGH) { e.maxHp *= 400; e.hp = e.maxHp; } return e; };
      for (let i = 0; i < N; i++) one();
      g.updaters.push({ fn: (dt) => {
        const live = g.enemies.filter((e) => !e.dead).length; for (let i = live; i < N; i++) one();
        if (g.hero) { g.hero.hp = g.hero.maxHp ?? g.hero.hp; g.hero.mp = g.hero.maxMp ?? g.hero.mp; for (const k in g.hero.cds) g.hero.cds[k] = 0; g.hero.gcd = 0; }
        if ((B.t += dt) > .45) { B.t = 0; try { g.castFromSlot(B.k++ % 6); } catch { /* an empty slot */ } }
      } });
    }, [S.fight, !S.churn, S.kinds || null]);
    await page.mouse.move(+(process.env.W || 640) / 2, +(process.env.H || 360) * .42); await page.keyboard.down('KeyJ');
  }
  if (S.lure) { // anim168: the field's own monsters (online, as the stand-in server spawned them), the nearest pack fought where it stands
    const n = await page.evaluate(async () => {
      const g = __g, P = g.player.pos, B = __bench; B.t = 0; B.k = 0; if (g.spawner) g.spawner.update = () => {};
      const live = g.enemies.filter((e) => !e.dead).sort((a, b) => Math.hypot(a.pos.x - P.x, a.pos.z - P.z) - Math.hypot(b.pos.x - P.x, b.pos.z - P.z));
      const e0 = live[0]; if (!e0) return 0; await g.teleport(e0.pos.x + 2.5, e0.pos.z + 2.5); await __fr(5);
      const Q = g.player.pos, pack = g.enemies.filter((e) => !e.dead && Math.hypot(e.pos.x - Q.x, e.pos.z - Q.z) < 18); for (const e of pack) { e.maxHp *= 400; e.hp = e.maxHp; }
      g.updaters.push({ fn: (dt) => {
        if (g.hero) { g.hero.hp = g.hero.maxHp ?? g.hero.hp; g.hero.mp = g.hero.maxMp ?? g.hero.mp; for (const k in g.hero.cds) g.hero.cds[k] = 0; g.hero.gcd = 0; }
        if ((B.t += dt) > .45) { B.t = 0; try { g.castFromSlot(B.k++ % 6); } catch { /* an empty slot */ } }
      } });
      return pack.length;
    });
    log(name, 'pack', n);
    await page.mouse.move(+(process.env.W || 640) / 2, +(process.env.H || 360) * .42); await page.keyboard.down('KeyJ');
  }
  if (S.pq) {
    const st = await page.evaluate(async (id) => {
      const g = __g; if (g.spawner) g.spawner.update = () => {};
      const d = (await import('/js/online/dungeons/data.js')).DUNGEONS.find((x) => x.id === id), { PLACES } = await import('/js/terrain.js'), P = PLACES[d.near];
      await g.teleport(P.x + 30, P.z + 30);
      for (let i = 0; i < 600 && !g.dungeons.lobbies.list.find((L) => L.d.id === id)?.rig; i++) await __fr(1);
      const L = g.dungeons.lobbies.list.find((x) => x.d.id === id), C = g.dungeons.lobbies.circleOf(L); await g.teleport(C.x, C.z); await __fr(30);
      L.it.onUse(); return true;
    }, S.pq);
    await page.waitForSelector('#dg-info [data-a=enter]', { timeout: 60000 }); await page.click('#dg-info [data-a=enter]');
    await page.waitForFunction(() => __g.world.realm?.kind === 'dungeon' && __g.dungeons.run && !__g.cutscene, null, { timeout: 300000 });
    await page.evaluate(async () => { const r = __g.dungeons.run, s = r.spotOf(1); await __g.teleport(s.x, s.z - 2); });
    await page.waitForFunction(() => __g.enemies.some((e) => e.dgRun === __g.dungeons.run.id && !e.dead), null, { timeout: 120000 }).catch(() => {});
    // pq172: PQWAVES=1 the glade's worst case: all five of its waves out at once (its clock set 41 s back), every monster of the
    // run x400 HP so they hold out (a tree without waves: only the last part)
    if (process.env.PQWAVES) {
      const n = await page.evaluate(async () => {
        const g = __g, run = g.dungeons.run, pq = run.pq; if (pq?.S?.wv?.gr_glade != null) { pq.S.wv.gr_glade -= 41; }
        for (let i = 0; i < 240; i++) { await __fr(1); for (const e of g.enemies) if (!e.dead && e.dgRun === run.id && !e._x400) { e._x400 = 1; e.maxHp *= 400; e.hp = e.maxHp; } }
        return g.enemies.filter((e) => !e.dead && e.dgRun === run.id).length;
      });
      log(name, 'pq monsters alive', n);
    }
    await page.mouse.move(+(process.env.W || 640) / 2, +(process.env.H || 360) * .42); await page.keyboard.down('KeyJ');
    void st;
  }
  if (S.spikes) {
    const EV = [
      ['new kinds', `const g = __g, P = g.player.pos; ['shade', 'boneHoplite', 'erinys', 'lampad', 'gryphon', 'triton'].forEach((k, i) => { const e = g.spawnEnemy(k, P.x + 6 + i * 2, P.z + 6, { level: 60 }); if (e) { e.wild = true; e.maxHp *= 400; e.hp = e.maxHp; } });`],
      ...[0, 1, 2, 4, 5, 3].map((k) => [`skill ${k}`, `const g = __g; if (g.hero) { g.hero.mp = g.hero.maxMp ?? g.hero.mp; for (const c in g.hero.cds) g.hero.cds[c] = 0; g.hero.gcd = 0; } try { g.castFromSlot(${k}); } catch (e) { return String(e); }`]),
      ['inventory', ``, 'KeyI'],
      ['inventory shut', ``, 'KeyI'],
      ['skills window', ``, 'KeyK'],
      ['skills shut', ``, 'KeyK'],
      ['map', ``, 'KeyM'],
      ['map shut', ``, 'KeyM'],
      ['enter athens', `const g = __g, { PLACES } = await import('/js/terrain.js'), P = PLACES.athenai; for (const e of g.enemies) if (!e.dead) e.damage?.(1e12, g.player.pos, {}); await g.teleport(P.x + 4, P.z + 4);`],
      ['enter a master village', `const g = __g, v = Object.values(g.masterVils || {})[0]; if (v) await g.teleport(v.hall.x + 3, v.hall.z + 3);`],
      ['enter elaia', `const g = __g, { PLACES } = await import('/js/terrain.js'), P = PLACES.elaia; await g.teleport(P.x + 4, P.z + 4);`],
    ];
    await page.evaluate(() => { if (__g.spawner) __g.spawner.update = () => {}; __bench.on = true; });
    const PF = +(process.env.SPF || 150); results[name] = {};
    console.log(`\n== spikes (${PF} frames after each event; frames over 50 ms)`);
    for (const [label, code, key] of EV) {
      await page.evaluate(() => { __bench.rows = []; });
      await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start');
      const t0 = Date.now();
      if (key) await page.keyboard.press(key);
      const r = code ? await page.evaluate(`(async () => { ${code} })()`).catch((e) => String(e)) : null;
      await page.waitForFunction((n) => __bench.rows.length >= n, PF, { timeout: 900000, polling: 250 });
      const { profile } = await cdp.send('Profiler.stop');
      const rows = await page.evaluate(() => __bench.rows.map((x) => +x.ms.toFixed(1)));
      const slow = rows.filter((x) => x > 50), worst = Math.max(...rows);
      // the functions of the slow frames: self time over the whole window (the slow frames dominate it)
      const byId = new Map(profile.nodes.map((n) => [n.id, n])), self = new Map(), keyOf = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
      const par = new Map(); for (const n of profile.nodes) for (const c of n.children || []) par.set(c, n.id);
      const game = (n) => /\/js\//.test(n.callFrame.url) && !/three\./.test(n.callFrame.url);
      for (let i = 0; i < profile.samples.length; i++) { const n = byId.get(profile.samples[i]); let k = keyOf(n); if (k.startsWith('(idle)')) continue; if (!game(n)) { for (let p = par.get(n.id); p; p = par.get(p)) { const q = byId.get(p); if (game(q)) { k = keyOf(q) + ' > ' + k; break; } } } self.set(k, (self.get(k) || 0) + (profile.timeDeltas[i] || 0)); }
      const top = [...self].sort((a, b) => b[1] - a[1]).slice(0, +(process.env.STOP || 6)).map(([k, us]) => `${(us / 1000).toFixed(0)}ms ${k}`);
      results[name][label] = { worst, over50: slow.length, sum50: +slow.reduce((a, b) => a + b, 0).toFixed(0), wall: Date.now() - t0, top };
      console.log(`  ${label.padEnd(24)} worst ${worst.toFixed(0).padStart(5)} ms  over 50: ${String(slow.length).padStart(3)} (${slow.slice(0, 8).join(' ')})${r && typeof r === 'string' ? '  ' + r.slice(0, 80) : ''}`);
      for (const t of top) console.log(`      ${t}`);
    }
    await ctx.close(); continue;
  }
  if (S.soak) {
    // the soak: SOAK minutes of zone changes and fights; every count before and after (a GC first, both times)
    const mins = +(process.env.SOAK || 4);
    await cdp.send('HeapProfiler.enable');
    // (perf164: SETTLE=<frames> first: rigs taken out of the scene let go of their merged copies only after 600 frames)
    const counts = async () => { if (+process.env.SETTLE) await page.evaluate((n) => __fr(n), +process.env.SETTLE); await cdp.send('HeapProfiler.collectGarbage'); await sleep(300); const c = await page.evaluate(COUNTS); const pm = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value])); return { ...c, nodes: pm.Nodes, listeners: pm.JSEventListeners, docs: pm.Documents }; };
    const legs = async () => page.evaluate(async () => {
      const g = __g, { PLACES } = await import('/js/terrain.js');
      const fight = async (n) => { const P = g.player.pos; for (let i = 0; i < n; i++) { const a = i * 2.4; const e = g.spawnEnemy(['wolf', 'boar', 'harpy', 'skeleton', 'satyr'][i % 5], P.x + Math.sin(a) * 4, P.z + Math.cos(a) * 4, { level: 30 }); e.wild = true; }
        for (let k = 0; k < 8; k++) { try { g.castFromSlot(k % 6); } catch { /* */ } if (g.hero) { g.hero.mp = g.hero.maxMp ?? g.hero.mp; for (const c in g.hero.cds) g.hero.cds[c] = 0; g.hero.gcd = 0; } await __fr(8); }
        for (const e of [...g.enemies]) if (!e.dead) e.damage?.(1e9, g.player.pos, {}); await __fr(40); };
      for (const job of Object.keys(g.masterVils || {}).slice(0, +(window.__soakVils ?? 4))) { const v = g.masterVils[job]; await g.teleport(v.hall.x + 3, v.hall.z + 3); await __fr(40); await fight(8); }
      for (const p of ['athenai', 'elaia', 'korinthos'].slice(0, +(window.__soakTowns ?? 3))) { const P = PLACES[p]; await g.teleport(P.x + 4, P.z + 4); await __fr(40); await fight(10); }
    });
    await page.evaluate(([v, t]) => { window.__soakVils = v; window.__soakTowns = t; }, [+(process.env.SOAKV || 4), +(process.env.SOAKT || 3)]);
    if (process.env.PQSOAK !== '0') await page.evaluate(() => { if (__g.spawner) __g.spawner.update = () => {}; });
    await legs(); // (one round first: what is built once and kept is not a leak)
    if (process.env.LEAK) await page.evaluate(async () => { // LEAK=1: every geometry / texture the renderer takes up from here on, with where it was made
      const THREE = await import('/js/three.module.min.js'), L = window.__leak = new Map(), stack = () => (new Error().stack || '').split('\n').slice(2).filter((l) => /\/js\//.test(l) && !/three\.|perf158/.test(l)).slice(0, 4).map((l) => l.replace(/.*\/js\//, '').replace(/\)$/, '')).join(' < ');
      // (perf164: a texture's maker is caught where three's constructor sets its source; a bone texture names its rig)
      const TP = THREE.Texture.prototype; Object.defineProperty(TP, 'source', { configurable: true, get() { return this.__src; }, set(v) { if (!this.__st) this.__st = stack(); this.__src = v; } });
      const cbt = THREE.Skeleton.prototype.computeBoneTexture; THREE.Skeleton.prototype.computeBoneTexture = function () { const r = cbt.call(this); let a = this.bones[0]; while (a?.parent && !a.userData?.rb) a = a.parent; if (this.boneTexture) this.boneTexture.__st = 'bones of ' + (a?.name || a?.type || '?') + ' ' + (a?.parent ? 'attached' : 'detached'); return r; };
      const sa = THREE.BufferGeometry.prototype.setAttribute; THREE.BufferGeometry.prototype.setAttribute = function (n, a) { if (!this.__st) this.__st = stack(); return sa.call(this, n, a); };
      const ae = THREE.EventDispatcher.prototype.addEventListener;
      THREE.EventDispatcher.prototype.addEventListener = function (type, fn) {
        if (type === 'dispose' && (this.isBufferGeometry || this.isTexture) && !L.has(this)) { L.set(this, this.isTexture ? 'tex ' + (this.name || this.image?.constructor?.name || '?') + ' ' + (this.image?.width || '') + 'x' + (this.image?.height || '') + ' @ ' + (this.__st || stack()) : 'geo ' + (this.__st || '? @ ' + stack())); ae.call(this, 'dispose', () => L.delete(this)); }
        return ae.call(this, type, fn);
      };
    });
    const c0 = await counts(), t0 = Date.now(); let rounds = 0;
    const diff = (a, b) => Object.keys(b).filter((k) => a[k] !== b[k]).map((k) => `${k} ${a[k]}->${b[k]}`).join('  ');
    let c1 = c0;
    log('soak start', JSON.stringify(c0));
    while (Date.now() - t0 < mins * 60000 && rounds < +(process.env.ROUNDS || 1e9)) { await legs(); rounds++; c1 = await counts(); log('soak round', rounds, diff(c0, c1)); }
    results[name] = { rounds, start: c0, end: c1 };
    if (process.env.LEAK) console.log('leak (taken up, not disposed, not in the scene):\n' + await page.evaluate(() => {
      const live = new Set(); __g.scene.traverse((o) => { if (o.geometry) live.add(o.geometry); for (const m of [].concat(o.material || [])) for (const k in m) if (m[k]?.isTexture) live.add(m[k]); });
      const by = new Map(); for (const [o, w] of window.__leak) if (!live.has(o)) by.set(w, (by.get(w) || 0) + 1);
      return [...by].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([w, n]) => `  ${String(n).padStart(5)}  ${w}`).join('\n');
    }));
    console.log(`\n== soak  ${rounds} rounds in ${mins} min`);
    for (const k of Object.keys(c1)) if (c0[k] !== c1[k]) console.log(`  ${k.padEnd(10)} ${String(c0[k]).padStart(8)} -> ${c1[k]}`);
    await ctx.close(); continue;
  }
  const frames = (n) => page.waitForFunction((n) => __bench.rows.length >= n, n, { timeout: 900000, polling: 250 });
  if (+process.env.TIMELINE) {
    // logic167: TIMELINE=<seconds> standing there: every STEP (10) s the main-thread CPU per frame, the loop's sections and the
    // counts (scene nodes, monsters, updaters, waiters, intervals, timeouts, DOM nodes, listeners, heap): what grows with time
    const STEP = +(process.env.STEP || 10); await cdp.send('Performance.enable');
    await page.evaluate(() => { __bench.on = true; __bench.rows = []; });
    const tl = []; let c0 = await rendererCpu(), n0 = 0;
    for (let t = STEP; t <= +process.env.TIMELINE; t += STEP) {
      await sleep(STEP * 1000);
      const c1 = await rendererCpu(), pm = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
      const r = await page.evaluate(() => { const B = __bench, rows = B.rows; B.rows = []; const sec = {}; let ms = 0, al = 0;
        for (const x of rows) { ms += x.ms; al += x.alloc; for (const k in x.sec) sec[k] = (sec[k] || 0) + x.sec[k]; }
        for (const k in sec) sec[k] = +(sec[k] / rows.length).toFixed(2);
        const g = __g; let obj = 0, vis = 0; g.scene.traverse((o) => { obj++; }); g.scene.traverseVisible(() => vis++);
        return { n: rows.length, loop: +(ms / rows.length).toFixed(2), allocKB: +(al / rows.length / 1024).toFixed(1), sec, obj, vis, enemies: g.enemies.length, live: g.enemies.filter((e) => !e.dead).length, critters: (g.critters || []).length,
          updaters: g.updaters.length, waiters: g.waiters.length, iv: __tm.iv.size, to: __tm.to.size, toFired: __tm.toFired, floats: document.getElementById('floats')?.childElementCount ?? null,
          pos: [+g.player.pos.x.toFixed(1), +g.player.pos.z.toFixed(1)], heapMB: +((performance.memory?.usedJSHeapSize || 0) / 1048576).toFixed(1) }; });
      const n1 = r.n; void n0; const cpu = +(cpuDelta(c0, c1) / Math.max(1, n1)).toFixed(2); c0 = c1;
      tl.push({ t, cpu, ...r, dom: pm.Nodes, listeners: pm.JSEventListeners });
      if (process.env.GC) { // GC=1: after each step a full GC, then the DOM nodes and heap that are really kept
        await cdp.send('HeapProfiler.collectGarbage'); const q = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
        log(`   after GC: dom ${q.Nodes} heap ${(q.JSHeapUsedSize / 1048576).toFixed(1)} MB docs ${q.Documents} frames ${q.Frames}`); c0 = await rendererCpu(); await page.evaluate(() => { __bench.rows = []; });
      }
      log(`t=${t}s cpu ${cpu} ms/f loop ${r.loop} (${r.n} f) alloc ${r.allocKB} KB/f | obj ${r.obj} vis ${r.vis} mon ${r.live}/${r.enemies} upd ${r.updaters} wait ${r.waiters} iv ${r.iv} to ${r.to} (fired ${r.toFired}) dom ${pm.Nodes} lst ${pm.JSEventListeners} heap ${r.heapMB} pos ${r.pos}`);
      log('   sections', JSON.stringify(r.sec));
    }
    results[name] = { timeline: tl };
    if (process.env.EVAL) console.log('eval', JSON.stringify(await page.evaluate(`(async () => { ${process.env.EVAL} })()`)));
    await ctx.close(); continue;
  }
  await page.evaluate(() => { __bench.on = true; __bench.rows = []; });
  await frames(WARM); log(name, 'warm');
  if (+process.env.TOGGLE) {
    // logic167: TOGGLE=<n> one page, the opt167 savings on and off in turn n times (STEP s each, default 4): both sides meet the
    // same scene and the same load, which a shared machine's A/B between two pages cannot promise; medians of each side
    const STEP = +(process.env.STEP || 4), on = [], off = [];
    for (let i = 0; i < 2 * +process.env.TOGGLE; i++) {
      const want = i % 2 === 0; await page.evaluate(async (w) => { (await import('/js/opt167.js')).OPT167.on = w; }, want);
      await sleep(600); const c0 = await rendererCpu(), n0 = await page.evaluate(() => __bench.rows.length);
      await sleep(STEP * 1000); const c1 = await rendererCpu(), n1 = await page.evaluate(() => __bench.rows.length);
      (want ? on : off).push(+(cpuDelta(c0, c1) / Math.max(1, n1 - n0)).toFixed(2));
    }
    await page.evaluate(async () => { (await import('/js/opt167.js')).OPT167.on = true; });
    const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
    console.log(`\n== ${name} toggle opt167: on ${med(on)} vs off ${med(off)} ms/frame CPU (on ${on.join('/')} | off ${off.join('/')})`);
    results[name] = { on, off }; await ctx.close(); continue;
  }
  if (S.crowd) {
    // anim168 (Roy 14.11: a Steam release, ~2000 players; "single-digit FPS when many players stand in one place"): other players
    // on the real online layer (tools/crowd-probe.js: rt._test, each with its own look, worn gear and weapon, five positions a
    // second, a third standing, the rest walking or running in rings, name tags as in the game), N = CROWD (default 0,50,100,200),
    // in rings round her: near (within 26 m) and far (RING=90 m). Each N in turn, REP rounds interleaved in one page (the same
    // load for every N). Per frame: renderer main-thread CPU (thread time), and in-page exact times of the parts: the players'
    // update (their interpolation, animation of the full figures, the baked figures' placing), their name tags, rigbatch's
    // hook (sync of merged rigs), the render call; draws (main / shadow / the players' share)
    const NS = (process.env.CROWD || '0,50,100,200').split(',').map(Number), REPS = +(process.env.REP || 2), CF = +(process.env.CFR || 40), SETTLE = +(process.env.CSETTLE || 50);
    await page.evaluate(async () => { const C = window.__C = await import('/tools/crowd-probe.js'); await C.instrument(__g); window.__RB = await import('/js/rigbatch.js'); window.__AV = await import('/js/online/avatars.js'); });
    const rows = []; let r0 = null;
    for (const ring of (process.env.RINGS || '0,90').split(',').map(Number)) {
      for (let rep = 0; rep < REPS; rep++) for (const N of (rep % 2 ? [...NS].reverse() : NS)) for (const pk of (process.env.PARKAB || process.env.ABFLAG ? (rep % 2 ? [false, true] : [true, false]) : [null])) { // (PARKAB=1: each N with avatars.js PARK168 + rigbatch.js WATCH168 on and off, same page)
        if (pk !== null) await page.evaluate(async ([on, fl]) => { if (fl === 'ALL166') { const AL = await import('/js/online/avlod.js'); for (const k of ['PATCH', 'CLOTH', 'KIDS', 'DATAT']) __RB[k].on = on; AL.AVBATCH.on = on; __RB.setRigAtlas(true); } else if (fl) __RB[fl].on = on; else { __AV.PARK168.on = on; __RB.WATCH168.on = on; } }, [pk, process.env.ABFLAG || '']); // (perfmd166: ABFLAG=PATCH, rigbatch.js's PATCH on and off the same way) // (the players' full rigs parked, and a learnt kind's short watch)
        await page.evaluate(async ([n, ring]) => { await __C.crowd(__g, 0); await __C.crowd(__g, n, { radius: 26, ring, moving: true, gear: true }); await __fr(1); }, [N, ring]);
        // (settled: every look baked (avlod.js: one a fifth of a second, a full rig stands in until then), then SETTLE frames)
        r0 = await page.evaluate(async (k) => { const L = globalThis.__rt?.layer?.avatars?.lod; let f = 0; const t = performance.now(); while (L && L.queue.size && f < 1500) { await __fr(5); f += 5; } await __fr(k); return { bakeFrames: f, bakeS: +((performance.now() - t) / 1000).toFixed(1) }; }, SETTLE);
        const c0 = await rendererCpu(); const s0 = await page.evaluate(() => { __C.timingStart(); return { sync: __RB.ST.syncMs, build: __RB.ST.buildMs, f: __bench.rows.length, up: __AV.AVST.up, down: __AV.AVST.down, upMs: __AV.AVST.upMs, reb: __RB.REBUILDS.n }; });
        await page.evaluate((k) => __fr(k), CF);
        const c1 = await rendererCpu();
        const r = await page.evaluate(async (s0) => { const parts = __C.timingStop(), f = __bench.rows.length - s0.f || 1, calls = Math.round(__bench.rows.slice(s0.f).reduce((t, x) => t + x.calls, 0) / f), st = __C.stats(__g), d = await __C.draws(__g);
          return { parts, sync: +((__RB.ST.syncMs - s0.sync) / f).toFixed(2), build: +((__RB.ST.buildMs - s0.build) / f).toFixed(2), calls, churn: { up: __AV.AVST.up - s0.up, down: __AV.AVST.down - s0.down, upMs: +((__AV.AVST.upMs - s0.upMs) / f).toFixed(2), rebuilds: __RB.REBUILDS.n - s0.reb }, rebBy: Object.entries(__RB.REBUILDS.by).sort((x, y) => y[1][0] - x[1][0]).slice(0, 5).map(([k, v]) => `${k} x${v[0]} ${v[1].toFixed(0)}ms ${v[2]}`), f, players: __g.__crowdAv?.() ?? null, tags: st.tags, draws: d }; }, s0);
        r.cpu = +(cpuDelta(c0, c1) / r.f).toFixed(2); r.N = N; r.ring = (ring || 'near') + (pk === null ? '' : (pk ? '+' : '-') + (process.env.ABFLAG || 'park').toLowerCase()); Object.assign(r, r0); r.lod = await page.evaluate(() => globalThis.__rt?.layer?.avatars?.lod?.stats?.() ?? null); rows.push(r);
        log(name, `crowd ${N} ${r.ring} cpu ${r.cpu} ms/frame sync ${r.sync} build ${r.build} churn ${JSON.stringify(r.churn)}/${r.f}f calls/frame ${r.calls} draws ${r.draws.total} (players ${r.draws.avMain}+${r.draws.avShadow}) tags ${r.tags} baked after ${r.bakeFrames} frames (${r.bakeS} s) lod ${JSON.stringify(r.lod)} ${JSON.stringify(r.parts)}${process.env.REBBY ? ' rebuilds (cumulative) ' + JSON.stringify(r.rebBy) : ''}`);
      }
    }
    await page.evaluate(() => __C.crowd(__g, 0));
    const by = {}; for (const r of rows) { const k = r.ring + '|' + r.N; (by[k] ||= []).push(r); }
    const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
    console.log(`\n== ${name} crowd (ms/frame; renderer thread CPU and in-page parts; medians of ${REPS})`);
    const out = {};
    for (const [k, rs] of Object.entries(by)) {
      const keys = new Set(rs.flatMap((r) => Object.keys(r.parts))), parts = Object.fromEntries([...keys].map((q) => [q, med(rs.map((r) => r.parts[q] || 0))]));
      out[k] = { cpu: med(rs.map((r) => r.cpu)), calls: med(rs.map((r) => r.calls)), sync: med(rs.map((r) => r.sync)), build: med(rs.map((r) => r.build)), parts, draws: rs[0].draws, tags: rs[0].tags, players: rs[0].players, churn: rs.map((r) => r.churn) };
      console.log(k.padEnd(10), JSON.stringify(out[k]));
    }
    for (const ring of new Set(rows.map((r) => String(r.ring)))) {
      const z = out[ring + '|0']; if (!z) continue;
      for (const N of NS.filter(Boolean)) { const o = out[ring + '|' + N]; if (o) console.log(`marginal ${ring} N=${N}: ${((o.cpu - z.cpu) / N).toFixed(3)} ms CPU per player, ${((o.calls - z.calls) / N).toFixed(2)} draw calls per player (mean of the frames)`); }
    }
    results[name] = { crowd: out }; await ctx.close(); continue;
  }
  await page.evaluate(() => { __bench.rows = []; if (window.__ph) { __ph.sum = {}; __ph.n = 0; } });
  await cdp.send('Performance.enable');
  const m0 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const c0 = await rendererCpu(), n0 = await page.evaluate(() => __bench.rows.length);
  const pool0 = await page.evaluate(async () => ({ ...(await import('/js/rigbatch.js')).RBPOOL })); // (perfmd166 (iii): the rig pools' joins over the window)
  await frames(FRAMES); const c1 = await rendererCpu(), n1 = await page.evaluate(() => __bench.rows.length); log(name, 'measured');
  { const p1 = await page.evaluate(async () => ({ ...(await import('/js/rigbatch.js')).RBPOOL })), nf = Math.max(1, n1 - n0), d = (k) => (p1[k] || 0) - (pool0[k] || 0);
    console.log(`pool ${name}: joins ${(d('joins') / nf).toFixed(2)}/frame, join ${(d('joinMs') / nf).toFixed(3)} ms/frame, verts ${Math.round(d('verts') / nf)}/frame, leaves ${(d('leaves') / nf).toFixed(2)}/frame`); }
  const cpuMs = +(cpuDelta(c0, c1) / Math.max(1, n1 - n0)).toFixed(1);
  const m1 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const rows = await page.evaluate((n) => __bench.rows.slice(0, n), FRAMES);
  // one frame's census: view vs shadow draws, by owner; shadow casters, lights, skinned meshes, programs
  // perfmd166: FXSTAT=1 over 60 frames: shader compiles, texture uploads and fxrun.js's counts (where a slow GPU side comes from)
  if (process.env.FXSTAT) {
    const st = await page.evaluate(async () => {
      const g = __g, gl = g.R.renderer.getContext(), FX = await import('/js/fxrun.js'), c = { compile: 0, texSub: 0, texSubB: 0, texImg: 0, texStor: 0, bufData: 0, bufSub: 0, bufSubB: 0 };
      const wrap = (k, f) => { const o = gl[k]; gl[k] = function (...a) { f(a); return o.apply(this, a); }; return () => { gl[k] = o; }; };
      const un = [wrap('compileShader', () => c.compile++), wrap('texSubImage2D', (a) => { c.texSub++; const d = a[a.length - 1]; if (d?.byteLength) c.texSubB += a[4] * a[5] * 16; }), wrap('texImage2D', () => c.texImg++), wrap('texStorage2D', () => c.texStor++), wrap('bufferData', () => c.bufData++), wrap('bufferSubData', (a) => { c.bufSub++; c.bufSubB += a[2]?.byteLength || 0; })];
      const s0 = { ...FX.FXRUN }, t0 = performance.now();
      await new Promise((res) => { let k = 0; const f = () => (++k >= 60 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      for (const u of un) u();
      const s1 = FX.FXRUN; return { ms: (performance.now() - t0) / 60, ...c, runs: s1.runs - s0.runs, held: s1.held - s0.held, saved: s1.saved - s0.saved, late: s1.late - s0.late, slots: FX.fxrunStats().slots };
    });
    console.log('fxstat (60 frames)', JSON.stringify(st));
  }
  // perfmd166: FXWHY=1 one frame (the world held): each main-view draw three asks for, held by fxrun.js (its key) or why not,
  // and the runs consecutive keys make; by owner path. What is left to batch in the grove
  if (process.env.FXWHY) {
    const w = await page.evaluate(async () => {
      const g = __g, R = g.R, ren = R.renderer, gl = ren.getContext(), FX = await import('/js/fxrun.js');
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      const p0 = g.paused; g.paused = true; await fr(3);
      const top = (o) => { let a = o; while (a.parent && a.parent !== g.scene) a = a.parent; return a.name || a.type; };
      const rows = []; let inS = false; const SM = ren.shadowMap, smr = SM.render; SM.render = function () { inS = true; try { return smr.apply(this, arguments); } finally { inS = false; } };
      const rbd = ren.renderBufferDirect; ren.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) { if (!inS && cam === R.camera) { const k = FX.fxKey(obj, mat, geo, grp); rows.push({ k, why: k ? '' : FX.FXWHY.r, path: top(obj) + ' > ' + (obj.name || '') + ':' + obj.type + ':' + (geo.type || '') + ':' + (mat.type || '') + (mat.transparent ? ':T' : ':O') + ':ro' + obj.renderOrder }); } return rbd.apply(this, arguments); };
      let dc = 0; const un = []; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = gl[k]; gl[k] = function () { if (!inS) dc++; return o.apply(this, arguments); }; un.push(() => { gl[k] = o; }); }
      const au = SM.autoUpdate; SM.autoUpdate = true; const s0 = { ...FX.FXRUN };
      try { R.render(g.scene); } finally { SM.autoUpdate = au; ren.renderBufferDirect = rbd; SM.render = smr; for (const u of un) u(); g.paused = p0; }
      const runs = []; for (const r of rows) { const last = runs[runs.length - 1]; if (r.k && last && last.k === r.k) last.n++; else runs.push({ k: r.k, n: 1, path: r.path, why: r.why }); }
      const by = {}; for (const r of rows) { const kk = (r.k ? 'held ' : 'no(' + r.why + ') ') + r.path; by[kk] = (by[kk] || 0) + 1; }
      const singles = {}; for (const r of runs) if (r.k && r.n === 1) singles[r.path] = (singles[r.path] || 0) + 1;
      return { asked: rows.length, held: rows.filter((r) => r.k).length, runs: runs.filter((r) => r.k && r.n > 1).length, singles: runs.filter((r) => r.k && r.n === 1).length, glMain: dc, saved: FX.FXRUN.saved - s0.saved,
        by: Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 40), singlesBy: Object.entries(singles).sort((x, y) => y[1] - x[1]).slice(0, 15), seq: runs.map((r) => (r.k ? 'H' + r.n : '-')).join(' ') };
    });
    console.log('fxwhy', JSON.stringify({ asked: w.asked, held: w.held, runs: w.runs, singles: w.singles, glMain: w.glMain, saved: w.saved }));
    for (const [k, n] of w.by) console.log('  ' + n + '  ' + k); console.log('  singles:'); for (const [k, n] of w.singlesBy) console.log('    ' + n + '  ' + k); console.log('  seq ' + w.seq);
  }
  // perfmd166: FLAGAB=<FXRUN, a shadowmerge.js or rigbatch.js flag> interleaved in the same fight: FLAGABN pairs (default 4) of 40-frame blocks,
  // on and off in turn (the order flipped every pair); per block the GL draw calls a frame (drawElements/drawArrays and their
  // instanced and multi forms, counted at the GL), R.render's wall time and the frame interval
  if (process.env.FLAGAB) {
    const ab = await page.evaluate(async ([fl, N, SET]) => { // (SET: frames to settle after a switch, FLAGABSETTLE; a realm's shadow merge waits ~90)
      const g = __g, R = g.R, gl = R.renderer.getContext(), RB = await import('/js/rigbatch.js'), FX = await import('/js/fxrun.js'), SM = await import('/js/shadowmerge.js');
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      const setF = (on) => { for (const f of fl.split(',')) (f === 'FXRUN' ? FX.FXRUN : SM[f] || RB[f]).on = on; }; // (REALMSH, POOL: shadowmerge.js)
      let dc = 0; const un = []; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = gl[k]; gl[k] = function () { dc++; return o.apply(this, arguments); }; un.push(() => { gl[k] = o; }); }
      let rt = 0; const rr = R.render; R.render = function () { const t = performance.now(); try { return rr.apply(this, arguments); } finally { rt += performance.now() - t; } };
      const blk = async (on) => { setF(on); await fr(SET); dc = 0; rt = 0; const t0 = performance.now(), F = 40; await fr(F); return { on, calls: +(dc / F).toFixed(1), render: +(rt / F).toFixed(2), frame: +((performance.now() - t0) / F).toFixed(2) }; };
      const out = []; try { for (let i = 0; i < N; i++) { const first = i % 2 === 0; out.push(await blk(first)); out.push(await blk(!first)); } } finally { for (const u of un) u(); R.render = rr; setF(true); }
      const med = (on, k) => { const v = out.filter((o) => o.on === on).map((o) => o[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
      return { out, on: { calls: med(true, 'calls'), render: med(true, 'render'), frame: med(true, 'frame') }, off: { calls: med(false, 'calls'), render: med(false, 'render'), frame: med(false, 'frame') } };
    }, [process.env.FLAGAB, +(process.env.FLAGABN || 4), +(process.env.FLAGABSETTLE || 8)]);
    console.log(`flagab ${process.env.FLAGAB} medians on ${JSON.stringify(ab.on)} off ${JSON.stringify(ab.off)}`); for (const o of ab.out) console.log('  ' + JSON.stringify(o));
  }
  // perfmd166: CENSUSAB=<rigbatch.js flag>[,...] (e.g. RBPOOL, or FXRUN for js/fxrun.js) one frame's draws with the flag on, off and on again, the same page,
  // each after 20 frames to settle, the world held (g.paused) for the three counts: all draws, and the monsters' alone
  if (process.env.CENSUSAB) {
    const ab = await page.evaluate(async (fl) => {
      const g = __g, R = g.R, ren = R.renderer, RB = await import('/js/rigbatch.js'), fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      const mons = new Set(g.enemies.filter((e) => !e.dead).map((e) => e.rig?.root).filter(Boolean));
      const mine = (o) => { if (o.userData.rbPool) return true; for (let a = o; a; a = a.parent) if (mons.has(a)) return true; return false; };
      const count = () => { let v = 0, sh = 0, mv = 0, ms = 0, inS = false; const SM = ren.shadowMap, smr = SM.render; SM.render = function () { inS = true; try { return smr.apply(this, arguments); } finally { inS = false; } }; const rbd = ren.renderBufferDirect; ren.renderBufferDirect = function (cam, sc, geo, mat, obj) { const S = inS; if (S) sh++; else v++; if (mine(obj)) { if (S) ms++; else mv++; } return rbd.apply(this, arguments); }; const au = ren.shadowMap.autoUpdate; ren.shadowMap.autoUpdate = true; try { R.render(g.scene); } finally { ren.shadowMap.autoUpdate = au; ren.renderBufferDirect = rbd; SM.render = smr; } return { all: v + sh, view: v, shadow: sh, mons: mv + ms, monsView: mv, monsShadow: ms }; };
      const out = []; const p0 = g.paused;
      const FX = await import('/js/fxrun.js'), setF = (on) => { for (const f of fl.split(',')) (f === 'FXRUN' ? FX.FXRUN : RB[f]).on = on; };
      for (const on of [true, false, true]) { g.paused = false; setF(on); await fr(20); g.paused = true; await fr(2); out.push({ on, ...count(), pool: { ...RB.RBPOOL } }); }
      g.paused = p0; return { monsters: mons.size, out };
    }, process.env.CENSUSAB);
    console.log(`censusab ${process.env.CENSUSAB} monsters ${ab.monsters}`); for (const o of ab.out) console.log('  ' + JSON.stringify(o));
  }
  const census = await page.evaluate(async (CENSUS2) => {
    const T = await import('/js/three.module.min.js'), g = __g, R = g.R, ren = R.renderer;
    const all = []; g.scene.traverse((o) => { if (o.isMesh || o.isSprite || o.isPoints || o.isLine) all.push(o); });
    const rows = []; for (const o of all) { o.__ob = o.onBeforeRender; o.__os = o.onBeforeShadow; o.onBeforeRender = function (...x) { rows.push([0, this]); return this.__ob?.apply(this, x); }; o.onBeforeShadow = function (...x) { rows.push([1, this]); return this.__os?.apply(this, x); }; }
    const sm = ren.shadowMap, au = sm.autoUpdate; sm.autoUpdate = true; // (one frame with the shadow pass in it)
    try { R.render(g.scene); } finally { sm.autoUpdate = au; for (const o of all) { o.onBeforeRender = o.__ob; o.onBeforeShadow = o.__os; delete o.__ob; delete o.__os; } }
    const enemyRoots = new Map(g.enemies.map((e) => [e.rig?.root, 'enemy'])); if (g.player?.rig) enemyRoots.set(g.player.rig.root, 'player');
    const top = (o) => { for (let p = o; p; p = p.parent) { if (enemyRoots.has(p)) return enemyRoots.get(p); if (p.parent === g.scene || !p.parent) return (p.name || p.type).replace(/_\d+$/, '') + (p.userData?.kind ? ':' + p.userData.kind : ''); } return '?'; };
    const by = {}; let view = 0, shadow = 0; const mats = new Set(), skinned = new Set(), shCasters = new Set();
    for (const [sh, o] of rows) { if (sh) { shadow++; shCasters.add(o); } else { view++; const m = o.material; (Array.isArray(m) ? m : [m]).forEach((x) => x && mats.add(x)); if (o.isSkinnedMesh) skinned.add(o); } const k = (sh ? 'S ' : 'V ') + top(o); by[k] = (by[k] || 0) + 1; }
    let pl = 0, plOn = 0, spot = 0; g.scene.traverseVisible((o) => { if (o.isPointLight) { pl++; if (o.intensity > 0) plOn++; } if (o.isSpotLight) spot++; });
    const sun = g.world.sky?.sun;
    return { view, shadow, mats: mats.size, skinned: skinned.size, shadowCasters: shCasters.size, pointLights: pl, pointLightsOn: plOn, spot, programs: ren.info.programs?.length ?? 0,
      geo: ren.info.memory.geometries, tex: ren.info.memory.textures, grid: `${R.w}x${R.h}`, samples: R.samples || 0, shadowMap: sun ? sun.shadow.mapSize.x : 0,
      every: (await import('/js/render.js')).SHADOW_EVERY ?? 1, drawnPx: R.w * R.h,
      by: Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 16),
      // (perfmd166: CENSUS2=1 the same draws by path: up to three named ancestors, the object's name and its kind)
      by2: CENSUS2 ? (() => { const b2 = {}; for (const [sh, o] of rows) { const n = []; for (let a = o.parent; a && a !== g.scene && n.length < 3; a = a.parent) if (a.name) n.push(a.name); const k = (sh ? 'S ' : 'V ') + top(o) + ' | ' + n.reverse().join('/') + ' > ' + (o.name || '') + ':' + (o.geometry?.type || '') + ':' + (!o.parent ? 'none' : o.parent === g.scene ? 'top' : o.parent.type + o.parent.children.length) + ':' + Object.keys(o.userData).slice(0, 3).join('+') + ':' + (o.material?.color?.getHexString?.() || '') + ':' + (o.isInstancedMesh ? 'inst' : o.isBatchedMesh ? 'batch' : o.isSkinnedMesh ? 'skin' : o.type) + ':' + (Array.isArray(o.material) ? 'multi' : o.material?.type || ''); b2[k] = (b2[k] || 0) + 1; } return Object.entries(b2).sort((x, y) => y[1] - x[1]).slice(0, 60); })() : null };
  }, !!process.env.CENSUS2);
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1), f = (v) => +v.toFixed(2);
  const ms = rows.map((r) => r.ms), secs = {};
  for (const r of rows) for (const k in r.sec) secs[k] = (secs[k] || 0) + r.sec[k];
  for (const k in secs) secs[k] = f(secs[k] / rows.length);
  const d = (k) => (m1[k] || 0) - (m0[k] || 0);
  const shadedMP = (2 * census.drawnPx + (census.shadowMap ** 2) / census.every) / 1e6;
  const out = {
    frames: rows.length, cpuMs, loopMs: f(mean(ms)), p95: f(q(ms, .95)), max: f(Math.max(...ms)), update: f(mean(ms) - (secs.render || 0)), render: secs.render,
    calls: Math.round(mean(rows.map((r) => r.calls))), tris: Math.round(mean(rows.map((r) => r.tris))), allocKB: f(mean(rows.map((r) => r.alloc)) / 1024),
    styleMs: f(d('RecalcStyleDuration') * 1000 / rows.length), layoutMs: f(d('LayoutDuration') * 1000 / rows.length), layouts: f(d('LayoutCount') / rows.length),
    nodes: m1.Nodes, listeners: m1.JSEventListeners, shadedMP: f(shadedMP), sections: secs, census,
  };
  { let k = name; for (let i = 2; results[k]; i++) k = name + '#' + i; results[k] = out; }
  console.log(`\n== ${name}  (${name.endsWith('@B') ? AB : TREE === ROOT ? 'this tree' : TREE})`);
  console.log(`main-thread CPU ${cpuMs} ms/frame (thread CPU time, not wall)`);
  console.log(`loop ${out.loopMs} ms (p95 ${out.p95}, max ${out.max})  update ${out.update}  render ${out.render}  | calls ${out.calls} (one frame: view ${census.view} + shadow ${census.shadow})  tris ${out.tris}`);
  console.log(`pixels grid ${census.grid} AA${census.samples}, shadow ${census.shadowMap}^2 every ${census.every}: ${out.shadedMP} MP/frame | casters ${census.shadowCasters} lights ${census.pointLights} (${census.pointLightsOn} on) spot ${census.spot} skinned ${census.skinned} mats ${census.mats} prog ${census.programs} geo ${census.geo} tex ${census.tex}`);
  console.log(`alloc ${out.allocKB} KB/frame  style ${out.styleMs} ms  layout ${out.layoutMs} ms (${out.layouts}/f)  DOM ${out.nodes} nodes ${out.listeners} listeners`);
  console.log('sections', JSON.stringify(secs));
  // logic167: a tree whose main.js marks the loop's phases (window.__ph, see the logic167 ledger entry): ms per frame (wall)
  const ph = await page.evaluate(() => (window.__ph ? Object.fromEntries(Object.entries(__ph.sum).map(([k, v]) => [k, +(v / Math.max(1, __ph.n)).toFixed(3)])) : null));
  if (ph) { out.phases = ph; console.log('phases', JSON.stringify(ph), 'sum', Object.values(ph).reduce((a, b) => a + b, 0).toFixed(2)); }
  console.log('draws by owner', census.by.map(([k, n]) => `${k}:${n}`).join('  '));
  if (census.by2) for (const [k, n] of census.by2) console.log(`  ${n}\t${k}`);
  if (PROF) {
    // perf164: PROF=cpu (CPU profile only), PROF=heap (allocation sampling only), PROF=1 both (the heap sampler slows the frame
    // a lot, so the CPU numbers of PROF=1 are inflated). Self time in ms per frame of busy (not idle) time; three.js time also
    // charged to the nearest game function that called it ("via")
    const doCpu = PROF !== 'heap' && process.env.PROF !== 'heap', doHeap = process.env.PROF !== 'cpu';
    if (doCpu) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: +(process.env.PINT || 200) }); await cdp.send('Profiler.start'); }
    if (doHeap) { await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }); }
    await page.evaluate(() => { __bench.rows = []; }); await frames(+(process.env.PFRAMES || 60));
    const profile = doCpu ? (await cdp.send('Profiler.stop')).profile : null, heap = doHeap ? (await cdp.send('HeapProfiler.stopSampling')).profile : null, pf = await page.evaluate(() => __bench.rows.length);
    if (heap) { const al = new Map(); let at = 0; const wk = (n, path) => { const fr = n.callFrame, k = `${fr.functionName || '(anon)'} ${fr.url.split('/').pop()}:${fr.lineNumber + 1}`, p2 = /\/js\//.test(fr.url) && !/three\./.test(fr.url) ? k : path; if (n.selfSize) { al.set(p2 + ' <- ' + k, (al.get(p2 + ' <- ' + k) || 0) + n.selfSize); at += n.selfSize; } for (const c of n.children || []) wk(c, p2); }; wk(heap.head, '?');
      out.allocSampledKB = +(at / 1024 / pf).toFixed(1);
      console.log(`alloc sampled ${(at / 1024 / pf).toFixed(1)} KB/frame, by (nearest game function <- allocating function):`); for (const [k, b] of [...al].sort((a, b) => b[1] - a[1]).slice(0, +(process.env.ATOP || 25))) console.log(`  ${(b / 1024 / pf).toFixed(1).padStart(7)}  ${k}`); }
    if (profile && process.env.PSAVE) await writeFile(`${process.env.PSAVE}.${name}.cpuprofile`, JSON.stringify({ ...profile, frames: pf })); // (PSAVE=<path>: the raw profile, for tools/perf164_tree.mjs or DevTools)
    if (profile) {
      const self = new Map(), byId = new Map(profile.nodes.map((n) => [n.id, n])), dts = profile.timeDeltas; let tot = 0; const cnt = new Map();
      for (let i = 0; i < profile.samples.length; i++) { cnt.set(profile.samples[i], (cnt.get(profile.samples[i]) || 0) + (dts[i] || 0)); tot += dts[i] || 0; }
      const keyOf = (n) => { const fr = n.callFrame; return `${fr.functionName || '(anon)'} ${fr.url.split('/').pop()}:${fr.lineNumber + 1}`; };
      for (const [id, us] of cnt) { const k = keyOf(byId.get(id)); self.set(k, (self.get(k) || 0) + us); }
      const idle = self.get('(idle) :0') || 0, gcT = self.get('(garbage collector) :0') || 0, perF = (us) => (us / 1000 / pf).toFixed(2).padStart(6);
      out.busyMs = +((tot - idle) / 1000 / pf).toFixed(2); out.gcMs = +(gcT / 1000 / pf).toFixed(2);
      console.log(`busy (profile, not idle) ${out.busyMs} ms/frame, GC ${out.gcMs} ms/frame over ${pf} frames`);
      const topF = [...self].filter(([k]) => k !== '(idle) :0').sort((a, b) => b[1] - a[1]).slice(0, +(process.env.TOP || 25));
      out.top = topF.map(([k, us]) => [k, +(us / 1000 / pf).toFixed(2)]);
      console.log('profile (self ms/frame):'); for (const [k, us] of topF) console.log(`  ${perF(us)}  ${k}`);
      // self time of three.js / native code charged to the nearest game function above it
      const via = new Map(), kids = new Map(profile.nodes.map((n) => [n.id, n.children || []]));
      const game = (n) => /\/js\//.test(n.callFrame.url) && !/three\./.test(n.callFrame.url);
      const walkV = (id, owner) => { const n = byId.get(id), own = game(n) ? keyOf(n) : owner; const t = cnt.get(id) || 0; if (t && !game(n) && own) { const k = own + '  >  ' + keyOf(n); via.set(k, (via.get(k) || 0) + t); } for (const c of kids.get(id)) walkV(c, own); };
      walkV(profile.nodes[0].id, null);
      console.log('three/native self time by nearest game caller (ms/frame):'); for (const [k, us] of [...via].sort((a, b) => b[1] - a[1]).slice(0, +(process.env.TOP || 25))) console.log(`  ${perF(us)}  ${k}`);
      // inclusive time of the game's own functions (a function on the stack twice counts once)
      const inc = new Map();
      const walk = (id, onStack) => { const n = byId.get(id), k = keyOf(n), own = !onStack.has(k) && game(n); let t = cnt.get(id) || 0; const st = own ? new Set(onStack).add(k) : onStack; for (const c of kids.get(id)) t += walk(c, st); if (own) inc.set(k, (inc.get(k) || 0) + t); return t; };
      walk(profile.nodes[0].id, new Set());
      console.log('inclusive (game code, ms/frame):'); for (const [k, us] of [...inc].sort((a, b) => b[1] - a[1]).slice(0, +(process.env.TOP || 25))) console.log(`  ${perF(us)}  ${k}`);
    }
  }
  if (process.env.TRACE) {
    // perf164: TRACE=1 a Chrome trace of PFRAMES frames (no sampling overhead): the renderer main thread's time by event
    // (self time: a child's time taken off its parent), ms per frame. Shows what the CPU profile calls "(program)" (style,
    // layout, paint, GPU command flushes, the compositor's commit)
    const evs = []; cdp.on('Tracing.dataCollected', (d) => { for (const e of d.value) evs.push(e); });
    const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
    await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8', 'blink', 'gpu', 'cc', 'toplevel'], excludedCategories: ['*'] } });
    await page.evaluate(() => { __bench.rows = []; }); await frames(+(process.env.PFRAMES || 60)); const tf = await page.evaluate(() => __bench.rows.length);
    await cdp.send('Tracing.end'); await done;
    const main = evs.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain' && evs.some((x) => x.pid === e.pid && x.name === 'FunctionCall'));
    const mine = evs.filter((e) => main && e.pid === main.pid && e.tid === main.tid && (e.ph === 'X' || e.ph === 'B' || e.ph === 'E'));
    // complete events into intervals (B/E paired per thread)
    const iv = [], st = []; for (const e of mine.sort((a, b) => a.ts - b.ts)) { if (e.ph === 'X') iv.push({ n: e.name, s: e.ts, e: e.ts + (e.dur || 0) }); else if (e.ph === 'B') st.push(e); else { const b = st.pop(); if (b) iv.push({ n: b.name, s: b.ts, e: e.ts }); } }
    iv.sort((a, b) => a.s - b.s || b.e - a.e); const selfT = new Map(), stack = [];
    for (const x of iv) { while (stack.length && stack[stack.length - 1].e <= x.s) stack.pop(); const p = stack[stack.length - 1]; if (p) p.kid = (p.kid || 0) + Math.min(x.e, p.e) - x.s; stack.push(x); }
    let all = 0; for (const x of iv) { const v = Math.max(0, x.e - x.s - (x.kid || 0)); selfT.set(x.n, (selfT.get(x.n) || 0) + v); }
    for (const x of iv) if (!iv.some) all += 0;
    const top = [...selfT].sort((a, b) => b[1] - a[1]).slice(0, +(process.env.TOP || 25)); let sum = 0; for (const [, v] of selfT) sum += v;
    console.log(`trace: main thread self time by event over ${tf} frames (sum ${(sum / 1000 / tf).toFixed(2)} ms/frame):`);
    for (const [k, v] of top) console.log(`  ${(v / 1000 / tf).toFixed(2).padStart(6)}  ${k}`);
    out.trace = Object.fromEntries(top.map(([k, v]) => [k, +(v / 1000 / tf).toFixed(2)]));
  }
  if (process.env.EVAL) console.log('eval', JSON.stringify(await page.evaluate(`(async () => { ${process.env.EVAL} })()`)));
  await ctx.close();
}
if (AB) { // the medians, A (this tree) against B
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : NaN; };
  console.log('\n== A/B medians (A: this tree, B: ' + AB + ')');
  for (const n of [...new Set(pick.map((x) => x.split('@')[0]))]) {
    const row = (v) => { const r = Object.entries(results).filter(([k]) => k.startsWith(n + '@' + v + '#') || k === n + '@' + v).map(([, x]) => x); return { cpu: med(r.map((x) => x.cpuMs)), calls: med(r.map((x) => x.calls)), alloc: med(r.map((x) => x.allocKB)), max: med(r.map((x) => x.max)), n: r.length, all: r.map((x) => x.cpuMs).join('/') }; };
    const a = row('A'), b = row('B');
    console.log(`  ${n.padEnd(12)} cpu ${a.cpu} vs ${b.cpu} ms (${a.all} | ${b.all})  calls ${a.calls} vs ${b.calls}  alloc ${a.alloc} vs ${b.alloc} KB  worst ${a.max} vs ${b.max}`);
  }
}
if (process.env.JSON) await writeFile(process.env.JSON, JSON.stringify(results, null, 1));
await browser.close(); srv.close(); srvB?.close();
