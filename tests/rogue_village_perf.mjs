// The rogue master's village (mastervil.js rogue B, the thieves' quarter) must cost no more than the other villages (Roy: ~20 FPS there):
// draw calls per frame, point lights, shadow casters of the village, glow sprites / mist points hidden while the camera is far,
// per-frame cost of the village updater. Headless (software GL): calls / counts are reliable, ms only as a coarse bound.
//   PORT=9797 node tests/rogue_village_perf.mjs      (SHOT=<png> also saves the standard view of the village)
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';
import { writeFile } from 'node:fs/promises';
const PORT = +(process.env.PORT || 9797);
const srv = await serve(process.env.TREE || ROOT, PORT), browser = await browserUp();
try {
  const { page, errors } = await openGame(browser, PORT, { lvl: 155, w: 640, h: 360, label: 'roguperf' });
  await page.evaluate(() => { window.__fr = (n) => new Promise((r) => { const t0 = __g.tick || 0; const f = () => ((__g.tick || 0) - t0 >= n ? r() : requestAnimationFrame(f)); f(); }); });
  const M = {};
  for (const job of ['warrior', 'archer', 'rogue', 'mage']) {
    M[job] = await page.evaluate(async (job) => {
      const g = __g, h = g.masterVils[job].hall, R = g.R, rd = R.renderer, info = rd.info, out = {};
      await g.teleport(h.x + 3, h.z + 3); await __fr(120);
      info.autoReset = false; let c = 0; for (let i = 0; i < 6; i++) { info.reset(); R.render(g.scene); c += info.render.calls; } info.autoReset = true; out.calls = Math.round(c / 6);
      const root = g.scene.getObjectByName('mastervil_' + h.id); let sh = 0, sp = 0, pts = 0, ptsN = 0; const pl = []; g.scene.traverse((o) => { if (o.isPointLight) pl.push(o); });
      root.traverse((o) => { if (o.isMesh && o.castShadow) sh++; if (o.isSprite) sp++; if (o.isPoints) { pts++; ptsN += o.geometry.attributes.position.count; } });
      Object.assign(out, { shadowCasters: sh, sprites: sp, pointsLayers: pts, pointsN: ptsN, lights: pl.length });
      const b = g.world.features.find((q) => q.id === 'jobhall_' + h.id).built; const t = performance.now(); for (let i = 0; i < 200; i++) b.update(1 / 60, i / 60); out.updMs = (performance.now() - t) / 200;
      if (job === 'rogue') { // far from the village: the glow sprites and points are hidden
        const vis = () => { let s = 0, p = 0; root.traverse((o) => { if (o.isSprite && o.visible) s++; if (o.isPoints && o.visible) p++; }); return [s, p]; };
        out.nearVis = vis(); await g.teleport(h.x + 120, h.z + 40); await __fr(60); out.farVis = vis(); await g.teleport(h.x + 3, h.z + 3); await __fr(60); out.backVis = vis();
      }
      return out;
    }, job);
    console.log(job, JSON.stringify(M[job]));
  }
  const R = M.rogue, others = ['warrior', 'archer', 'mage'].map((j) => M[j]), mx = (k) => Math.max(...others.map((o) => o[k]));
  ok('rogue draw calls no more than the heaviest other village', R.calls <= mx('calls'), [R.calls, mx('calls')]);
  ok('rogue point lights the same as the others (the fixed pool of 6)', R.lights === M.warrior.lights, R.lights);
  ok('rogue village shadow casters under 300 and below the warrior village', R.shadowCasters < 300 && R.shadowCasters < M.warrior.shadowCasters, R.shadowCasters);
  ok('rogue glow sprites at most 22, mist / firefly points layers at most 3 and 150 points', R.sprites <= 22 && R.pointsLayers <= 3 && R.pointsN <= 150, [R.sprites, R.pointsLayers, R.pointsN]);
  ok('rogue village updater under 2 ms a frame', R.updMs < 2, R.updMs);
  ok('glow sprites and points shown near, hidden 120 m out (one sprite of the entrance gate is not the quarter), back again on return', R.nearVis[0] > 0 && R.nearVis[1] > 0 && R.farVis[0] <= 1 && R.farVis[1] === 0 && R.backVis[0] === R.nearVis[0] && R.backVis[1] === R.nearVis[1], [R.nearVis, R.farVis, R.backVis]);
  if (process.env.SHOT) { await page.evaluate(async () => { const g = __g, h = g.masterVils.rogue.hall, V = g.masterVils.rogue.view(0); await g.teleport(V.at[0], V.at[1]); await __fr(120); }); await writeFile(process.env.SHOT, await page.screenshot()); }
  ok('no page errors', errors.length === 0, errors.slice(0, 2));
} finally { await browser.close(); srv.close(); const t = tally(); console.log(`${t.pass} pass, ${t.fail} fail`); process.exit(t.fail ? 1 : 0); }
