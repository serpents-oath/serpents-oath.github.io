// The four master villages (js/online/mastervil.js: warrior B, archer C, rogue B, mage A) against a plain town (Elaia): GPU work per frame
// by what the scene holds. Roy: "in the WARRIORS' village the FPS also drops sharply" (the rogue village had it before: rogue_village_perf.mjs).
// Headless means software GL: draw calls, triangles, counts of lights / shadow casters / sprites / points are exact and comparable; milliseconds
// only relative (same machine, same page) and never a GPU number. Asserts budgets for the four villages and prints the whole table.
//   PORT=9801 node tests/village_perf.mjs          (BUDGET=0 only measures)
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';
const JOBS = (process.env.JOBS || 'warrior,archer,rogue,mage').split(',');
const PORT = +(process.env.PORT || 9801);
const srv = await serve(process.env.TREE || ROOT, PORT), browser = await browserUp();

// what one spot costs: run in the page. Every number is read from the scene / renderer, none is guessed.
const probe = () => {
  window.__probe = async (x, z, rootName) => {
    const T = await import('/js/three.module.min.js');
    const g = __g, R = g.R, rd = R.renderer, info = rd.info;
    if (x != null) { await g.teleport(x, z); await __fr(150); } else await __fr(60);
    const out = {}, cam = R.camera;
    const frame = (n) => { info.autoReset = false; let c = 0, t = 0, ms = 0; for (let i = 0; i < n; i++) { info.reset(); const t0 = performance.now(); R.render(g.scene); ms += performance.now() - t0; c += info.render.calls; t += info.render.triangles; } info.autoReset = true; return [Math.round(c / n), Math.round(t / n), +(ms / n).toFixed(2)]; };
    const sm = rd.shadowMap, on = sm.enabled;
    [out.calls, out.tris, out.renderMs] = frame(6);              // the whole frame (view + sun shadow pass + post)
    sm.enabled = false; [out.callsNoShadow, out.trisNoShadow] = frame(4); sm.enabled = on; // without the sun's shadow pass
    out.shadowCalls = out.calls - out.callsNoShadow;
    out.geometries = info.memory.geometries; out.textures = info.memory.textures;
    // census of what is really drawn this frame (three calls onBeforeRender for a view draw and onBeforeShadow for a shadow-map draw)
    const root = rootName ? g.scene.getObjectByName(rootName) : null, inRoot = new Set(); if (root) root.traverse((o) => inRoot.add(o));
    const all = []; let lights = 0, point = 0, shadowLights = 0, casters = 0, castersVroot = 0, fires = 0;
    const vis = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    g.scene.traverse((o) => { if (o.isLight) { lights++; if (o.isPointLight) point++; if (o.castShadow) shadowLights++; } if (o.isMesh || o.isSprite || o.isPoints || o.isLine) { all.push(o); if (o.isMesh && o.castShadow && vis(o)) { casters++; if (inRoot.has(o)) castersVroot++; } } });
    const rows = []; for (const o of all) { o.__ob = o.onBeforeRender; o.__os = o.onBeforeShadow; o.onBeforeRender = function () { rows.push([0, this]); }; o.onBeforeShadow = function () { rows.push([1, this]); }; }
    R.render(g.scene);
    for (const o of all) { o.onBeforeRender = o.__ob; o.onBeforeShadow = o.__os; delete o.__ob; delete o.__os; }
    const tri = (o) => { const gg = o.geometry; if (!gg) return 2; const n = gg.index ? gg.index.count / 3 : gg.attributes.position.count / 3; return (o.isInstancedMesh ? o.count : 1) * n; };
    const D = { view: { village: 0, other: 0 }, shadow: { village: 0, other: 0 }, villageTris: { view: 0, shadow: 0 }, otherTris: { view: 0, shadow: 0 } }, cat = {}, vm = new Set(), vg = new Set();
    for (const [sh, o] of rows) {
      const w = sh ? 'shadow' : 'view', R0 = inRoot.has(o), m = (Array.isArray(o.material) ? o.material : [o.material]).filter(Boolean);
      D[w][R0 ? 'village' : 'other']++; D[R0 ? 'villageTris' : 'otherTris'][w] += Math.round(tri(o));
      if (R0 && !sh) { const k = o.isSprite ? 'sprite' : o.isPoints ? 'points' : o.isSkinnedMesh ? 'skinned' : o.userData.outline || o.material.isShaderMaterial ? 'outline/decal' : m.some((q) => q.transparent) ? 'transparent' : o.userData.baked ? 'baked' : 'loose'; cat[k] = (cat[k] || 0) + 1; m.forEach((q) => vm.add(q)); vg.add(o.geometry); }
    }
    Object.assign(out, { lights, pointLights: point, shadowLights, castersVisible: casters, castersVillage: castersVroot, drawn: D, villageViewCat: cat, villageMats: vm.size, villageGeos: vg.size });
    // per-frame CPU of the game's updaters, one at a time (20 calls each), the dear ones named
    const ups = g.updaters || [], per = [];
    for (const u of ups) { const t0 = performance.now(); for (let i = 0; i < 20; i++) { try { u.fn(1 / 60, g.tick / 60); } catch {} } per.push([(u.fn.name || (u.fn + '')).replace(/\s+/g, ' ').slice(0, 70), (performance.now() - t0) / 20]); }
    per.sort((a, b) => b[1] - a[1]); out.updatersMs = +per.reduce((a, b) => a + b[1], 0).toFixed(2); out.updatersTop = per.slice(0, 3).map((p) => [p[0], +p[1].toFixed(2)]); out.updaters = ups.length;
    if (rootName) { const hb = g.world.features.find((q) => q.id === 'jobhall_' + rootName.replace('mastervil_', '')); const b = hb && hb.built; if (b && b.update) { const t0 = performance.now(); for (let i = 0; i < 100; i++) b.update(1 / 60, i / 60); out.villageUpdMs = +((performance.now() - t0) / 100).toFixed(3); } }
    return out;
  };
};
const fmt = (n, m) => `${n.padEnd(7)} calls ${m.calls} (shadow pass ${m.shadowCalls}) tris ${m.tris} | village draws view ${m.drawn.view.village} shadow ${m.drawn.shadow.village}, tris view ${m.drawn.villageTris.view} shadow ${m.drawn.villageTris.shadow} | village casters ${m.castersVillage} | geos ${m.geometries} tex ${m.textures} | village update ${m.villageUpdMs ?? '-'} ms | renderCPU ${m.renderMs} ms`;
// budgets: set from the measurements of this branch (docs/village-perf.md) with room for the crowd's and the software GL's noise; master had warrior 340 calls / 199 village draws / 603 casters / 113k shadow tris
const BUD = { calls: { warrior: 345, archer: 330, rogue: 300, mage: 270 }, view: { warrior: 190, archer: 150, rogue: 160, mage: 115 }, shadow: { warrior: 60, archer: 35, rogue: 35, mage: 30 },
  casters: { warrior: 300, archer: 130, rogue: 130, mage: 100 }, shTris: { warrior: 80000, archer: 55000, rogue: 60000, mage: 35000 } };

try {
  const { page, errors } = await openGame(browser, PORT, { lvl: 155, w: 640, h: 360, label: 'villperf' });
  await page.evaluate(() => { window.__fr = (n) => new Promise((r) => { const t0 = __g.tick || 0; const f = () => ((__g.tick || 0) - t0 >= n ? r() : requestAnimationFrame(f)); f(); }); });
  await page.evaluate(probe);
  const M = {};
  M.elaia = await page.evaluate(() => __probe(null, null, null));
  console.log('elaia   ', JSON.stringify(M.elaia));
  console.log('   ', fmt('elaia', M.elaia));
  for (const job of JOBS) {
    M[job] = await page.evaluate(async (job) => { const h = __g.masterVils[job].hall; return __probe(h.x + 3, h.z + 3, 'mastervil_' + h.id); }, job);
    console.log(job.padEnd(8), JSON.stringify(M[job]));
    console.log('   ', fmt(job, M[job]));
    M[job].far = await page.evaluate(async (job) => {
      const g = __g, h = g.masterVils[job].hall; const root = g.scene.getObjectByName('mastervil_' + h.id), b = g.world.features.find((q) => q.id === 'jobhall_' + h.id).built;
      const vis = () => { let s = 0, p = 0; root.traverse((o) => { if (o.isSprite && o.visible) s++; if (o.isPoints && o.visible) p++; }); return [s, p]; };
      const ms = () => { const t = performance.now(); for (let i = 0; i < 100; i++) b.update(1 / 60, i / 60); return (performance.now() - t) / 100; };
      const near = vis(), nearMs = ms(); await g.teleport(h.x + 120, h.z + 40); await __fr(60); const far = vis(), farMs = ms();
      await g.teleport(h.x + 3, h.z + 3); await __fr(60); return { near, far, back: vis(), nearMs, farMs };
    }, job);
  }
  if (process.env.BUDGET !== '0') {
    for (const job of JOBS) {
      const m = M[job];
      ok(`${job}: draw calls of the whole frame within budget`, m.calls <= BUD.calls[job], [m.calls, BUD.calls[job]]);
      ok(`${job}: village view draws within budget`, m.drawn.view.village <= BUD.view[job], [m.drawn.view.village, BUD.view[job]]);
      ok(`${job}: village shadow-pass draws within budget`, m.drawn.shadow.village <= BUD.shadow[job], [m.drawn.shadow.village, BUD.shadow[job]]);
      ok(`${job}: village shadow casters within budget (small props cast none)`, m.castersVillage <= BUD.casters[job], [m.castersVillage, BUD.casters[job]]);
      ok(`${job}: village triangles in the shadow pass within budget`, m.drawn.villageTris.shadow <= BUD.shTris[job], [m.drawn.villageTris.shadow, BUD.shTris[job]]);
      ok(`${job}: one sun shadow light, the fixed pool of 6 point lights`, m.shadowLights === 1 && m.pointLights === 6, [m.shadowLights, m.pointLights]);
      // out of sight: the glows and motes are hidden and the village's updater does (almost) nothing; back in sight they return
      const F = m.far;
      ok(`${job}: glow sprites and mote points shown near, hidden 120 m out (the gate's one sprite is not the village), back on return`, F.near[0] > 0 && F.far[0] <= 1 && F.far[1] === 0 && F.back[0] === F.near[0] && F.back[1] === F.near[1], F);
      ok(`${job}: the village updater costs under 0.15 ms 120 m out`, F.farMs < .15, F.farMs);
    }
  }
  ok('no page errors', errors.length === 0, errors.slice(0, 2));
} catch (e) { ok('test ran to the end', false, String(e.stack || e).slice(0, 500)); } finally { await browser.close(); srv.close(); const t = tally(); console.log(`${t.pass} pass, ${t.fail} fail`); process.exit(t.fail ? 1 : 0); }
