// cores (Roy 29.10: "can we split the work across the CPU cores?"): the chunk worker (js/chunkworker.js, js/chunkpool.js)
// makes the chunks bit for bit as the page does. Boots the game (campaign at Athens, BETA ONLINE at Elaia with the job
// halls' biome hook), then for chunks of every sort (the walled city's ground, fields, a village, roads, rivers, the coast,
// the grove's forest online) works out each one both here (chunks.js chunkData) and in the game's own worker, and compares
// every number: heights, water, biomes, grass, colours, the terrain's attributes, every instance's frame and tint, the
// colliders and the grand oaks. Then walks her along a road and checks the streamed chunks came from the worker and stand
// where the page would have put them, and that ?noworker builds them here as before.
// The far land (farland.js), sampled in the worker too, is compared the same way.
//   PORT=9793 node tests/chunk_worker.mjs [campaign|online|walk|noworker]   (a static server serving this folder on PORT)
// Prints one line per check and "CHUNK WORKER: n passed, m failed"; exits 1 on a failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9793);
const modes = process.argv.slice(2), want = (k) => !modes.length || modes.includes(k);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function boot(q) {
  const ctx = await browser.newContext({ viewport: { width: 480, height: 270 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => { page.errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  page.on('console', (m) => { if (/\[chunks\]/.test(m.text())) console.log('  console:', m.text().slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&hour=11&gfx=high${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  return page;
}
// every chunk of the list worked out here and in the worker, compared number for number
async function compare(page, label, pts) {
  const r = await page.evaluate(async (pts) => {
    const C = await import('/js/chunks.js'), T = await import('/js/terrain.js'), g = __g, M = g.world.chunks, P = M.pool;
    if (!P?.ok) return { err: 'no worker', bad: T.journal.bad };
    P.sync();
    const ask = (i, j) => new Promise((res, rej) => {
      const tag = 'test:' + i + ',' + j, on = (e) => { if (e.data.t === 'error') { P.w.removeEventListener('message', on); rej(new Error(e.data.msg)); } if (e.data.tag !== tag) return; P.w.removeEventListener('message', on); res(e.data.D); };
      P.w.addEventListener('message', on); P.w.postMessage({ t: 'build', i, j, tag });
    });
    const same = (a, b) => { if (!a || !b || a.length !== b.length || a.constructor !== b.constructor) return false; const x = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), y = new Uint8Array(b.buffer, b.byteOffset, b.byteLength); for (let k = 0; k < x.length; k++) if (x[k] !== y[k]) return false; return true; };
    const out = [];
    for (const [x, z] of pts) {
      const i = Math.floor(x / 64), j = Math.floor(z / 64), W = await ask(i, j), H = C.chunkData(i, j, M), diff = [];
      for (const k of ['H', 'W', 'Bm', 'GW', 'GC', 'pos', 'nor', 'mat', 'edge', 'pave', 'mapc']) if (!same(W[k], H[k])) diff.push(k);
      if (JSON.stringify(W.colliders) !== JSON.stringify(H.colliders)) diff.push('colliders');
      if (JSON.stringify(W.oaks) !== JSON.stringify(H.oaks)) diff.push('oaks');
      if (W.inst.map((e) => e.kind).join() !== H.inst.map((e) => e.kind).join()) diff.push('kinds');
      else W.inst.forEach((e, n) => { if (!same(e.mats, H.inst[n].mats)) diff.push('frames:' + e.kind); if (!same(e.cols, H.inst[n].cols)) diff.push('tints:' + e.kind); });
      const biomes = new Set(H.Bm), field = (() => { for (let a = 0; a < 64; a += 8) for (let b = 0; b < 64; b += 8) if (T.fieldAt(i * 64 + a, j * 64 + b)) return true; return false; })();
      const town = (() => { for (let a = 0; a < 64; a += 8) for (let b = 0; b < 64; b += 8) if (T.townGroundAt(i * 64 + a, j * 64 + b) > 0) return true; return false; })();
      out.push({ at: [i, j], diff, n: H.inst.reduce((s, e) => s + e.mats.length / 16, 0), col: H.colliders.length, kinds: H.inst.length, biomes: [...biomes], water: H.W.some((w) => w > -999), field, town, road: T.roadAt(i * 64 + 32, j * 64 + 32) < 40 });
    }
    return { out, journal: T.journal.list.length };
  }, pts);
  if (r.err) { ok(`${label}: the worker is on`, false, r); return; }
  for (const c of r.out) ok(`${label}: chunk ${c.at} the same in the worker (${c.n} plants in ${c.kinds} kinds, ${c.col} colliders, biomes ${c.biomes}${c.water ? ', water' : ''}${c.field ? ', fields' : ''}${c.town ? ', town ground' : ''}${c.road ? ', road' : ''})`, c.diff.length === 0, c.diff.length ? c.diff : '');
  const cover = (k) => r.out.some((c) => c[k]);
  ok(`${label}: the chunks compared take in water, fields, town ground and roads`, cover('water') && cover('field') && cover('town') && cover('road'), { water: cover('water'), field: cover('field'), town: cover('town'), road: cover('road') });
}
// spots round a place: its centre, inside the walls, its fields and the road and river country round it
const around = (page, ids, extra = []) => page.evaluate(async ([ids, extra]) => {
  const T = await import('/js/terrain.js'), pts = [];
  for (const id of ids) { const p = T.PLACES[id]; if (!p) continue; pts.push([p.x, p.z], [p.x + p.r * .6, p.z - p.r * .3], [p.x - p.r * 1.6, p.z + p.r * 1.2], [p.x + p.r * 2.4, p.z + p.r * 1.9]); }
  // the nearest river and a road bend
  const r = T.RIVERS_LIST.find((q) => !q.canal); if (r) { const q = r.pts[Math.floor(r.pts.length / 2)]; pts.push([q[0], q[1]]); }
  const rd = T.roads[2] || T.roads[0]; if (rd) { const q = rd.pts[Math.floor(rd.pts.length / 3)]; pts.push([q[0], q[1]]); }
  return pts.concat(extra);
}, [ids, extra]);

if (want('campaign')) {
  const page = await boot('&lvl=20&story=ch1&done=c1_card&place=athenai');
  await compare(page, 'campaign', await around(page, ['athenai', 'elaia', 'piraeus', 'larisa']));
  // the far land (farland.js): sampled in the worker; the same as sampling it here
  const fl = await page.evaluate(async () => {
    const { FarLand } = await import('/js/farland.js'), T = await import('/js/terrain.js'), F = __g.world.farland, t0 = performance.now();
    while (!F.done && performance.now() - t0 < 300000) await new Promise((r) => setTimeout(r, 500));
    if (!F.done) return { err: 'far land not done' };
    const H = new FarLand(null); H.compute(Infinity);
    const same = (a, b) => { const x = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), y = new Uint8Array(b.buffer, b.byteOffset, b.byteLength); if (x.length !== y.length) return false; for (let k = 0; k < x.length; k++) if (x[k] !== y[k]) return false; return true; };
    return { viaWorker: !!F.asked && !F.lo, pos: same(F.pos, H.pos), col: same(F.col, H.col), journal: T.journal.list.length };
  });
  ok('campaign: the far land was sampled in the worker, bit for bit as here', !fl.err && fl.viaWorker && fl.pos && fl.col, fl);
  ok('campaign: no page errors', !page.errors.length, page.errors.slice(0, 2));
  await page.context().close();
}
if (want('online')) {
  const page = await boot('&mode=online&lvl=40&story=ch2&place=elaia');
  const grove = await page.evaluate(async () => { for (let k = 0; k < 60 && !__g.jobPlaces; k++) await new Promise((r) => setTimeout(r, 500)); const T = await import('/js/terrain.js'); return T.journal.list.some((e) => e[0] === 'hook'); });
  ok('online: the job halls\' biome hook is in the journal (the worker makes the same one)', grove);
  const halls = await page.evaluate(async () => { const T = await import('/js/terrain.js'), h = T.journal.list.find((e) => e[0] === 'hook'); if (!h) return []; const s = h[1].spec; return [[s.G.x, s.G.z], [s.G.x + 120, s.G.z + 40], [s.M.x, s.M.z], [s.HK.x, s.HK.z], [s.DN.x, s.DN.z]]; });
  await compare(page, 'online', await around(page, ['elaia', 'athenai'], halls));
  ok('online: no page errors', !page.errors.length, page.errors.slice(0, 2));
  await page.context().close();
}
if (want('walk')) {
  // along the road out of Athens: the chunks streamed in come from the worker, and each is what the page would make
  const page = await boot('&lvl=20&story=ch1&done=c1_card&place=athenai&dx=260&dz=40');
  const r = await page.evaluate(async () => {
    const C = await import('/js/chunks.js'), T = await import('/js/terrain.js'), g = __g, P = g.player, M = g.world.chunks, pool = M.pool;
    let best = null; for (const r of T.roads) for (let i = 0; i < r.pts.length; i++) { const d = Math.hypot(r.pts[i][0] - P.pos.x, r.pts[i][1] - P.pos.z); if (!best || d < best.d) best = { r, i, d }; }
    const pts = best.r.pts.slice(best.i).concat(best.r.pts.slice(0, best.i).reverse()), before = new Set(M.chunks.keys()), s0 = { ...pool.stats };
    const t0 = performance.now(); let k = 0, s = 0;
    while (performance.now() - t0 < 60000 && s < 520) { // 520 m at a gallop's pace
      await new Promise((res) => requestAnimationFrame(res));
      s += 3; let a = s, x = pts[0][0], z = pts[0][1];
      for (let i = 0; i < pts.length - 1; i++) { const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); if (a <= L) { x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * a / L; z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * a / L; break; } a -= L; }
      P.pos.x = x; P.pos.z = z; P.snapGround?.(); k++;
    }
    // every chunk standing now that came in during the walk, against the page's own build of it
    const same = (a, b) => { const x = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), y = new Uint8Array(b.buffer, b.byteOffset, b.byteLength); if (x.length !== y.length) return false; for (let q = 0; q < x.length; q++) if (x[q] !== y[q]) return false; return true; };
    let n = 0, diff = [];
    for (const [key, ch] of M.chunks) {
      if (before.has(key)) continue; n++;
      const H = C.chunkData(ch.ci, ch.cj, M);
      for (const k of ['H', 'GC', 'GW', 'W', 'Bm']) if (!same(ch[k], H[k])) diff.push([ch.ci, ch.cj, k]);
      const cols = (L) => JSON.stringify(L.map(({ type, x, z, r, kind }) => [type, x, z, r, kind])); // (the collide grid adds its own fields to each)
      if (cols(ch.colliders) !== cols(H.colliders)) diff.push([ch.ci, ch.cj, 'colliders']);
      const ims = ch.group.children.filter((o) => o.isInstancedMesh);
      // Roy 07.11 world upgrade (js/wvu/trees.js): a kind's instances may stand in several meshes (local cousins split out
      // per chunk); the plants are the same, so join a kind's meshes back and compare the frames and tints as sets
      const upg = !!window.__g?.wvu?.treeState, rows = (arr, w) => { const out = []; for (let i = 0; i + w <= arr.length; i += w) out.push(Array.from(arr.subarray(i, i + w)).join(',')); return out.sort().join(';'); };
      const joined = (kind, field, w) => rows(Float32Array.from(ims.filter((im) => im.userData.kind === kind).flatMap((im) => Array.from(im[field].array.subarray(0, im.count * w)))), w);
      const plantsOK = upg
        ? H.inst.every((e) => joined(e.kind, 'instanceMatrix', 16) === rows(e.mats, 16) && joined(e.kind, 'instanceColor', 3) === rows(e.cols, 3)) && new Set(ims.map((im) => im.userData.kind)).size === H.inst.length
        : ims.length === H.inst.length && !ims.some((im, q) => im.userData.kind !== H.inst[q].kind || !same(im.instanceMatrix.array, H.inst[q].mats) || !same(im.instanceColor.array, H.inst[q].cols));
      if (!plantsOK) diff.push([ch.ci, ch.cj, 'plants']);
    }
    const st = pool.stats;
    return { frames: k, walked: s, n, diff, used: st.used - s0.used, sync: st.sync - s0.sync, stale: st.stale - s0.stale, asked: st.asked - s0.asked, ms: (st.ms / Math.max(1, st.used)).toFixed(1) };
  });
  ok(`walk: chunks streamed in along ${r.walked} m of road (${r.frames} frames)`, r.n >= 4, r);
  ok('walk: most of them were worked out in the worker', r.used >= r.n * .6, { used: r.used, builtHere: r.sync, stale: r.stale, asked: r.asked, workerMsPerChunk: r.ms });
  ok('walk: every one stands as the page would have built it (ground, colliders, every plant)', r.diff.length === 0, r.diff.slice(0, 6));
  ok('walk: no page errors', !page.errors.length, page.errors.slice(0, 2));
  await page.context().close();
}
if (want('noworker')) {
  const page = await boot('&lvl=20&story=ch1&done=c1_card&place=athenai&dx=260&dz=40&noworker');
  const r = await page.evaluate(() => ({ ok: !!__g.world.chunks.pool?.ok, chunks: __g.world.chunks.chunks.size }));
  ok('noworker: no worker, the chunks built here as before', !r.ok && r.chunks > 8, r);
  ok('noworker: no page errors', !page.errors.length, page.errors.slice(0, 2));
  await page.context().close();
}
await browser.close();
console.log(`CHUNK WORKER: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
