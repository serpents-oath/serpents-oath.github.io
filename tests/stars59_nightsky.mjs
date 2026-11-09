// Round 59: the night sky over the normal top-down game camera (js/nightsky.js): stars and the moon on a screen layer.
//   PORT=9660 node tests/stars59_nightsky.mjs      (own static server, one Chromium)
// Checks: at midnight the layer draws (full strength) and the top of the screen is brighter round the moon than with the
// layer off; at noon it does not draw; at dusk it is part-way; a realm / interior without open sky (sky.override, no dome)
// hides it; a cutscene fades it out; it costs one draw call (noon vs midnight, the same frame otherwise); the moon moves
// across with the hour; no page errors. Pictures: midnight and dusk from the normal camera (+ zoomed crops).
import { serve, browserUp, openGame, shot, ok, tally, ROOT, sleep, SHOTS } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9660);
const srv = await serve(ROOT, PORT), br = await browserUp();
const { page, errors } = await openGame(br, PORT, { mode: 'campaign', lvl: 5, q: '&story=ch4&sealife=0&rain=0&place=', w: 960, h: 540 });
await page.evaluate(async () => { await __g.teleport(470, 330); await new Promise((r) => setTimeout(r, 2500)); });
const setH = (h) => page.evaluate((h) => { const s = __g.world.sky; s.frozen = true; s.hour = h; s.apply(); }, h);
const state = () => page.evaluate(async () => { const N = (await import('/js/nightsky.js')).NIGHT; return { on: N.on, k: N.k, calls: N.calls }; });
await setH(0); await sleep(3500);
const mid = await state();
ok('midnight: the layer draws at full strength', mid.on && mid.k > .9, mid);
// pixels: the frame with the layer vs without, same hour (rendered by hand, the loop paused)
const px = await page.evaluate(async () => {
  const N = (await import('/js/nightsky.js')).NIGHT, g = __g, R = g.R, gl = R.renderer.getContext();
  g.paused = true; await new Promise((r) => setTimeout(r, 300));
  const grab = () => { R.render(R.scene); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return { b, w, h }; };
  const count = () => { R.renderer.info.autoReset = false; R.renderer.info.reset(); R.render(R.scene); const c = R.renderer.info.render.calls; R.renderer.info.autoReset = true; return c; };
  const a = grab(); N.off = true; const o = grab(); const cOff = count(); N.off = false; const cOn = count();
  // the top quarter vs the middle (where she stands): how many pixels the layer changed
  let top = 0, midd = 0; const { w, h } = a;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, d = Math.abs(a.b[i] - o.b[i]) + Math.abs(a.b[i + 1] - o.b[i + 1]) + Math.abs(a.b[i + 2] - o.b[i + 2]); if (d < 12) continue; const fy = y / h, fx = x / w; if (fy > .75) top++; else if (fy > .35 && fy < .6 && fx > .4 && fx < .6) midd++; }
  g.paused = false;
  return { top, midd, w, h, cOff, cOn };
});
ok('midnight: the top of the screen shows the sky layer (hundreds of changed pixels)', px.top > 300, px);
ok('midnight: the middle round her is left alone', px.midd < 20, px.midd);
ok('one extra draw call at most', px.cOn - px.cOff <= 1 && px.cOn - px.cOff >= 0, [px.cOff, px.cOn]);
await shot(page, 'stars59_midnight.png');
await setH(12); await sleep(2500);
const noon = await state();
ok('noon: nothing drawn', !noon.on && noon.k < .01, noon);
await setH(19.9); await sleep(3000);
const dusk = await state();
ok('dusk 19:54: the stars are coming out (part strength)', dusk.on && dusk.k > .05 && dusk.k < .9, dusk);
await shot(page, 'stars59_dusk.png');
await setH(5.5); await sleep(3000);
const dawn = await state();
ok('dawn 05:30: fading out (part strength)', dawn.k > 0 && dawn.k < .7, dawn);
// a realm without open sky (an interior, a cave: sky.override with no dome)
await setH(0); const realm = await page.evaluate(async () => { const s = __g.world.sky; s.override = { night: 1, lamps: true }; await new Promise((r) => setTimeout(r, 2500)); const N = (await import('/js/nightsky.js')).NIGHT; const r = { on: N.on, k: N.k }; s.override = null; return r; });
ok('a realm with no open sky: hidden', !realm.on, realm);
const cut = await page.evaluate(async () => { const g = __g, N0 = await import('/js/nightsky.js'); g.cutscene = true; const t0 = N0.NIGHT.calls; await new Promise((r) => { const w = () => (N0.NIGHT.k < .05 || N0.NIGHT.calls - t0 > 40 ? r() : setTimeout(w, 200)); setTimeout(w, 1500); }); const N = (await import('/js/nightsky.js')).NIGHT; const r = { on: N.on, k: N.k }; g.cutscene = false; return r; });
ok('a cutscene fades it out', cut.k < .1, cut);
// the moon moves with the hour (east to west): its screen x at 21:00 vs 03:00
await sleep(4000); // (fade back in after the cutscene)
const mx = await page.evaluate(async () => { const s = __g.world.sky, U = [], N = (await import('/js/nightsky.js')).NIGHT; for (const h of [21, 3]) { s.hour = h; s.apply(); const c = N.calls; await new Promise((r) => { const w = () => (N.calls > c + 1 ? r() : setTimeout(w, 100)); w(); }); U.push(N.mx); } return U; });
ok('the moon crosses from east (right) to west (left) with the hour', mx[0] > mx[1] + .1, mx);
ok('no page errors', errors.length === 0, errors.slice(0, 2));
console.log('shots in', SHOTS);
await br.close(); srv.close();
const t = tally(); console.log(`\n${t.pass} pass, ${t.fail} fail`); process.exit(t.fail ? 1 : 0);
