// Roy 10.11 bug C: the world map at MAXIMUM ZOOM OUT shows a believable surround (sea / land continued from the map's border,
// mapsurround.js) behind the picture, turned and zoomed with it; the invisible boundary stays: the pan clamps keep the real map in view,
// no marker or the player's dot lies outside the world, and the minimum zoom is lower than the fit.
//   PORT=9731 SHOTS=/mnt/project-files/serpents-oath/previews node tests/map_surround.mjs [campaign|online]
import { serve, openGame, browserUp, ok, tally, sleep, ROOT } from './jobs_testkit.mjs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
const PORT = +(process.env.PORT || 9731), SHOTS = process.env.SHOTS || '', only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const srv = await serve(ROOT, PORT), browser = await browserUp();
async function run(mode) {
  const { page } = await openGame(browser, PORT, { mode, lvl: 40, w: 1280, h: 720 });
  await page.evaluate(() => { __g.map.startBuilding(); });
  await page.waitForFunction(() => __g.map.done, null, { timeout: 270000, polling: 1000 });
  await page.evaluate(() => { __g.map.open(); });
  await page.waitForFunction(() => document.querySelector('#worldmap .mapview.surr'), null, { timeout: 60000, polling: 500 });
  const out = await page.evaluate(async () => {
    const el = document.querySelector('#worldmap'), M = el._M, view = el.querySelector('.mapview');
    const zout = el.querySelector('.zout'); for (let i = 0; i < 12; i++) zout.click();
    await new Promise((r) => setTimeout(r, 400));
    const fit = M.minS, atMin = M.s, zmin = M.zmin;
    // the pan clamp: try to drag far; the real map must stay fully within reach (its box centred while smaller than the view)
    M.ox += 5000; M.oy += 5000; M.clampView(); M.apply();
    const r = view.getBoundingClientRect();
    const mapBox = el.querySelector('.mimg').getBoundingClientRect();
    const mk = [...el.querySelectorAll('.mapmarks .mk')].map((e) => e._uv).filter(Boolean);
    const pl = M.playerEl?._uv;
    M.ox = 0; M.oy = 0; M.clampView(); M.apply();
    return { fit, atMin, zmin, view: [r.width, r.height], map: [mapBox.left - r.left, mapBox.top - r.top, mapBox.width, mapBox.height], surr: [el.querySelector('.msurr').width, el.querySelector('.msurr').height],
      outside: mk.filter((u) => u[0] < -0.001 || u[0] > 1.001 || u[1] < -0.001 || u[1] > 1.001).length, nm: mk.length, pl };
  });
  ok(`${mode}: the surround canvas exists`, out.surr[0] >= 256 && out.surr[0] === out.surr[1], out.surr);
  ok(`${mode}: max zoom-out is below the fit scale (the surround can be seen)`, out.atMin < out.fit * 0.8 && Math.abs(out.atMin - out.zmin) < 1e-6, { fit: out.fit, atMin: out.atMin });
  ok(`${mode}: the real map stays inside the view and centred at max zoom-out (the boundary holds)`, out.map[0] >= -1 && out.map[1] >= -1 && out.map[0] + out.map[2] <= out.view[0] + 1 && out.map[1] + out.map[3] <= out.view[1] + 1, out.map);
  ok(`${mode}: no marker or player dot outside the world`, out.outside === 0 && out.nm > 5 && (!out.pl || (out.pl[0] >= 0 && out.pl[0] <= 1 && out.pl[1] >= 0 && out.pl[1] <= 1)), out);
  if (SHOTS) { await mkdir(SHOTS, { recursive: true }); await sleep(300); await page.screenshot({ path: path.join(SHOTS, `map-surround-${mode}.png`) }); }
  // zoomed in the surround is not on show (the pan clamp is the map's own)
  const inn = await page.evaluate(async () => { const el = document.querySelector('#worldmap'), M = el._M; M.s = M.minS * 2.5; M.ox = 5000; M.oy = 5000; M.clampView(); M.apply(); const r = el.querySelector('.mapview').getBoundingClientRect(), b = el.querySelector('.mimg').getBoundingClientRect(); return [b.left - r.left, b.top - r.top]; });
  ok(`${mode}: zoomed in, the map edge is held at the view's edge (no dragging into the surround)`, inn[0] <= 1 && inn[1] <= 1, inn);
}
try { if (want('campaign')) await run('campaign'); if (want('online')) await run('online'); } finally { await browser.close(); srv.close(); }
const T = tally(); console.log(`MAP SURROUND: ${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
