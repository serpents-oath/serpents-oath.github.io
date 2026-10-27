// The coffee statue in the online starting hamlet (Roy 27.10, js/online/statue.js). Real game in headless Chromium:
//   1. online: the statue stands (version 1 by default) beside the spawn's road near its hamlet, on the ground, facing the
//      follow camera, clear of the hamlet's houses, trees and villagers and off the road; one baked mesh for the stone
//   2. all five versions (?statue=1..5 and placeStatue's option) build without errors: the right materials and marks,
//      the marks move and face the camera, nothing allocated per frame (the same matrices object every frame)
//   3. the plinth is solid: she cannot stand in it or walk through it
//   4. the URL picks the version: ?statue=4 boots the gilded one
//   5. the campaign: no statue, no mesh, no collider, and statue.js is never even loaded
//   6. no page errors anywhere
//   PORT=9233 node tests/statue.mjs     (serves this folder on PORT itself unless something already does)
//   SHOTS=<folder>  where the screenshots go (default: the scratchpad's statue folder)
// Prints one line per check and "STATUE: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9233);
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/statue/test';
await mkdir(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
const own = await new Promise((r) => { srv.once('error', () => r(false)); srv.listen(PORT, '127.0.0.1', () => r(true)); });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

// the spawn of a new online character (play.js onlineSpawn: the road beside the hamlet nearest Elaia), found once
let SPAWN = null;
async function boot(mode, extra = '') {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  const at = SPAWN ? `&x=${SPAWN.x}&z=${SPAWN.z}` : '&place=elaia';
  await page.goto(`http://localhost:${PORT}/index.html?play=1&nohow=1&nosave=1&lvl=5&story=ch2&lang=en&gfx=low&hour=11${at}&mode=${mode}${extra}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 300000 });
  if (mode === 'online') await page.waitForFunction(() => !!__g.statue, null, { timeout: 60000 }).catch(() => {});
  await sleep(1500);
  await page.evaluate(() => { const g = __g; if (g.spawner) g.spawner.lull = 1e9; for (const e of g.enemies) { e.hp = 0; e.dead = true; e.dispose?.(); } g.enemies = g.enemies.filter((e) => !e.dead); g.godmode = true; });
  return { ctx, page, errors };
}

// ------------------------------------------------------------------ online
{
  // first where the spawn is (any online boot knows it), then a boot right there
  let { ctx, page, errors } = await boot('online');
  SPAWN = await page.evaluate(async () => { const T = await import('/js/terrain.js'), P = await import('/js/online/play.js'); const a = P.onlineSpawn(__g, T); return { x: +a.x.toFixed(2), z: +a.z.toFixed(2), hamlet: a.hamlet }; });
  ok('the online spawn is a hamlet near Elaia', !!SPAWN.hamlet, JSON.stringify(SPAWN));
  const early = await page.evaluate(() => ({ has: !!__g.statue, at: __g.statue?.at }));
  ok('online: the statue is placed even far from the spawn (the world is laid out)', early.has, JSON.stringify(early.at));
  await ctx.close();
  ({ ctx, page, errors } = await boot('online'));

  const S = await page.evaluate(async () => {
    const g = __g, st = g.statue, T = await import('/js/terrain.js'), M = await import('/js/online/statue.js');
    const H = g.poiHamlets.find((h) => h.id === st.at.hamlet), a = st.at, P = g.player.pos;
    let meshes = 0, baked = 0; st.root.traverse((o) => { if (o.isMesh) { meshes++; if (o.userData.baked) baked++; } });
    const lotGap = Math.min(...H.lots.map((l) => Math.hypot(l.x - a.x, l.z - a.z) - (l.rad || 1)));
    const treeGap = Math.min(...H.trees.map((t) => Math.hypot(t.x - a.x, t.z - a.z)));
    const idleGap = Math.min(...H.crowd.idle.map((t) => Math.hypot(t.x - a.x, t.z - a.z)));
    const inScene = g.scene.children.includes(st.root), named = !!g.scene.getObjectByName('coffeeStatue');
    return {
      option: st.option, def: M.STATUE_DEFAULT, hamlet: a.hamlet, fromSpawn: Math.hypot(a.x - P.x, a.z - P.z), fromHamlet: Math.hypot(a.x - H.cx, a.z - H.cz),
      lotGap, treeGap, idleGap, road: T.roadAt(a.x, a.z), dy: st.root.position.y - g.world.ground(a.x, a.z), ry: a.ry,
      meshes, baked, marks: st.marks.length, inScene, named, collider: !!st.collider && st.collider.kind === 'statue',
    };
  });
  ok('online: the statue stands in the scene (version 1 by default)', S.inScene && S.named && S.option === 1 && S.def === 1, `option ${S.option}`);
  ok('online: it stands by the spawn, toward its hamlet', S.hamlet === SPAWN.hamlet && S.fromSpawn > 4 && S.fromSpawn < 14 && S.fromHamlet < 30, `${S.fromSpawn.toFixed(1)} m from the spawn, ${S.fromHamlet.toFixed(1)} m from the hamlet's middle`);
  ok('online: clear of the houses, trees, villagers and the road', S.lotGap > 1.4 && S.treeGap > 2.5 && S.idleGap > 2.4 && S.road > 4, `lots ${S.lotGap.toFixed(1)} trees ${S.treeGap.toFixed(1)} idle ${S.idleGap.toFixed(1)} road ${S.road.toFixed(1)}`);
  ok('online: on the ground', Math.abs(S.dy) < .05, `dy ${S.dy.toFixed(3)}`);
  ok('online: it faces the follow camera (within 30 deg)', Math.abs(Math.atan2(Math.sin(S.ry - Math.PI / 4), Math.cos(S.ry - Math.PI / 4))) < .53, `ry ${S.ry.toFixed(2)}`);
  ok('online: the stone is one baked mesh, the marks instanced', S.baked === 1 && S.marks === 2 && S.meshes === 3, `meshes ${S.meshes}, baked ${S.baked}, marks ${S.marks}`);
  ok('online: the plinth is a collider', S.collider);

  // every version builds; marks move, face the camera, and the same buffers are written every frame
  const V = await page.evaluate(async () => {
    const M = await import('/js/online/statue.js'), g = __g, out = [], cam = g.R.camera;
    for (const n of M.STATUE_OPTIONS) {
      const st = M.buildStatue(n);
      let meshes = 0, baked = 0, tris = 0, water = 0;
      st.root.traverse((o) => { if (!o.isMesh) return; meshes++; if (o.userData.baked) baked++; const gg = o.geometry; tris += (gg.index ? gg.index.count : gg.attributes.position.count) / 3; if (o.material?.customProgramCacheKey?.()?.startsWith?.('fountain')) water++; });
      let moved = 0, same = true, faces = 1;
      if (st.marks.length) {
        const im = st.marks[0], arr = im.instanceMatrix.array; st.update(.1, 1, cam); const a0 = Float32Array.from(arr);
        st.update(.1, 2.5, cam); same = im.instanceMatrix.array === arr;
        for (let i = 0; i < arr.length; i++) moved = Math.max(moved, Math.abs(arr[i] - a0[i]));
        // the first mark's facing (its +z) against the direction to the camera, in the statue's frame
        const m = new (cam.matrix.constructor)(); im.getMatrixAt(0, m); const z = { x: m.elements[8], y: m.elements[9], z: m.elements[10] }, L = Math.hypot(z.x, z.y, z.z);
        const cz = { x: cam.matrixWorld.elements[8], y: cam.matrixWorld.elements[9], z: cam.matrixWorld.elements[10] };
        faces = (z.x * cz.x + z.y * cz.y + z.z * cz.z) / L; // (the statue built here is not turned: its frame is the world's)
      }
      out.push({ n: st.option, meshes, baked, tris: Math.round(tris), marks: st.marks.length, moved, same, faces, water, h: st.height });
      st.root.traverse((o) => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); });
    }
    return out;
  });
  for (const v of V) {
    const marksOk = v.n === 2 ? v.marks === 0 : v.marks >= 1 && v.moved > .001 && v.same && v.faces > .99;
    ok(`version ${v.n} builds`, v.baked === 1 && v.tris > 500 && v.tris < 20000 && marksOk && (v.n === 5 ? v.water >= 1 : v.water === 0), JSON.stringify(v));
  }

  // swapping the placed one through all five, in place (and back to 1)
  const sw = await page.evaluate(async () => {
    const M = await import('/js/online/statue.js'), g = __g, n0 = g.updaters.length, k0 = [...g.world.collide.map.values()].flat().filter((c) => c.kind === 'statue').length;
    const r = [];
    for (const n of [2, 3, 4, 5, 1]) { g.statue.dispose(); const st = M.placeStatue(g, { option: n }); r.push(st.option); }
    await new Promise((res) => setTimeout(res, 600));
    const k1 = [...new Set([...g.world.collide.map.values()].flat())].filter((c) => c.kind === 'statue').length;
    return { r, k0, k1, n0, n1: g.updaters.length, inScene: g.scene.children.filter((o) => o.name === 'coffeeStatue').length };
  });
  ok('placing another version replaces the first (one statue, one collider)', sw.r.join() === '2,3,4,5,1' && sw.k1 === 1 && sw.inScene === 1 && sw.n1 <= sw.n0 + 1, JSON.stringify(sw));

  // the plinth is solid: a point inside is pushed out; walking at it from the road stops at its face
  const C = await page.evaluate(() => {
    const g = __g, st = g.statue, a = st.at, col = g.world.collide;
    const inside = col.blocked(a.x, a.z, .4), corner = col.blocked(a.x + Math.cos(a.ry) * .6 + Math.sin(a.ry) * .6, a.z - Math.sin(a.ry) * .6 + Math.cos(a.ry) * .6, .3);
    const p = g.player; p.pos.x = a.x + 3.5; p.pos.z = a.z + .2; // beside it, then the walk toward its middle
    const dir = Math.atan2(a.x - p.pos.x, a.z - p.pos.z);
    // a stride at a time toward its middle, each pushed out as the game pushes her (collide.js resolve)
    let x = p.pos.x, z = p.pos.z, minD = 99;
    for (let i = 0; i < 120; i++) { const q = { x: x + Math.sin(dir) * .08, z: z + Math.cos(dir) * .08 }; col.resolve(q, .4); x = q.x; z = q.z; minD = Math.min(minD, Math.hypot(x - a.x, z - a.z)); }
    return { inside, corner, minD };
  });
  ok('the plinth is solid: no standing in it', C.inside && C.corner);
  ok('the plinth is solid: a walk at it stops at its face', C.minD > .8 && C.minD < 1.4, `closest ${C.minD.toFixed(2)} m from its middle`);
  // and with the real movement: from the south-east (the camera's side) she holds Up, which walks her straight at it on the
  // screen, for two seconds of game time; she stops at its face and never stands inside
  await page.evaluate(() => { const g = __g, a = g.statue.at, p = g.player; g.cam.yaw = g.cam.yawCur = Math.PI / 4; p.pos.x = a.x + 2.2; p.pos.z = a.z + 2.2; g.snapCam?.(); });
  await page.mouse.click(480, 100).catch(() => {}); // (focus the page; a click is a blow, harmless here)
  await page.keyboard.down('KeyW');
  const W = await page.evaluate(async () => {
    const g = __g, a = g.statue.at, p = g.player, t0 = g.time, x0 = p.pos.x, z0 = p.pos.z; let minD = 99;
    while (g.time - t0 < 2) { await new Promise((r) => setTimeout(r, 40)); minD = Math.min(minD, Math.hypot(p.pos.x - a.x, p.pos.z - a.z)); }
    return { minD, moved: Math.hypot(p.pos.x - x0, p.pos.z - z0) };
  });
  await page.keyboard.up('KeyW');
  ok('walking at it she stops at the plinth, never inside', W.minD > .8 && W.moved > 1, `closest ${W.minD.toFixed(2)} m, walked ${W.moved.toFixed(2)} m`);

  // a play-camera view from the spawn and a close-up, to look at
  await page.evaluate((s) => { const g = __g; g.player.pos.x = s.x; g.player.pos.z = s.z; g.cam.focus = null; g.snapCam?.(); }, SPAWN);
  await sleep(2500);
  await page.screenshot({ path: `${SHOTS}/online-play.png` });
  ok('online: no page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await ctx.close();
}

// ------------------------------------------------------------------ ?statue=4 picks the gilded version
{
  const { ctx, page, errors } = await boot('online', '&statue=4');
  const o = await page.evaluate(() => ({ option: __g.statue?.option, gold: __g.statue?.marks[0]?.material?.type }));
  ok('?statue=4 boots the gilded version', o.option === 4 && o.gold === 'MeshToonMaterial', JSON.stringify(o));
  ok('?statue=4: no page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await ctx.close();
}

// ------------------------------------------------------------------ the campaign: nothing at all
{
  const { ctx, page, errors } = await boot('campaign', '&statue=1');
  await sleep(1500);
  const c = await page.evaluate(() => {
    const g = __g, cols = [...new Set([...g.world.collide.map.values()].flat())];
    return {
      statue: g.statue === undefined, named: !g.scene.getObjectByName('coffeeStatue'), col: !cols.some((k) => k.kind === 'statue'),
      loaded: performance.getEntriesByType('resource').some((r) => /online\/statue\.js/.test(r.name)),
    };
  });
  ok('campaign: no statue, no mesh, no collider', c.statue && c.named && c.col, JSON.stringify(c));
  ok('campaign: statue.js is never loaded', !c.loaded);
  ok('campaign: no page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await ctx.close();
}

await browser.close();
if (own) srv.close();
console.log(`STATUE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
