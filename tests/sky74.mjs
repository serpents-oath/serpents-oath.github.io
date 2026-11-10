// Round 74 (Roy): "the moon is not good, it's on the screen; I meant atmosphere and lighting. The stars shouldn't be seen
// in the normal view either, only on the big ship if you happen to sail at night."
//   PORT=9700 node tests/sky74.mjs      (own static servers on PORT (branch) and PORT+1 (master), one Chromium)
// Master = merge-base with master, unpacked once into the scratchpad (deleted at the end unless KEEP_MASTER=1).
// Checks, on the branch and the same steps on master (to show each check can fail):
// - land at midnight: no star layer over the game camera (sky.js uStarK 0, nightsky.js draws nothing, the top of the screen
//   is the same with the layer forced off); a low camera pointed straight at the moon sees no disc (bright pixels round the
//   moon's direction) and no dome stars;
// - the light is master's: sun / moon light colour, strength, direction, shadow, hemisphere, fog, water light and every sky
//   uniform but uStarK are identical to master at 0, 3, 5.4, 12, 19.6 h; the night frame is not black;
// - aboard the ferry at night: the stars fade in (uStarK -> ~1), the layer draws over the game camera, the dome shows stars
//   to a low camera; still no moon disc; leaving the ship fades them out (part-way, then 0); aboard at noon: none;
// - daytime: identical light values, no stars;
// - no page errors. Pictures (SHOTS): land at night, ship at night.
import { execSync } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { serve, browserUp, openGame, shot, ok, tally, ROOT, sleep, SHOTS, masterTree } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9700);
const base = execSync(`git -C "${ROOT}" merge-base HEAD master`).toString().trim();
const MDIR = `/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/sky74_master_${base.slice(0, 8)}`;
await masterTree(base, MDIR);
const srvB = await serve(ROOT, PORT), srvM = await serve(MDIR, PORT + 1), br = await browserUp();

// ---------------------------------------------------------------- page helpers (run inside the game)
const HELPERS = () => {
  const g = __g, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const setH = (h) => { const s = g.world.sky; s.frozen = true; s.hour = h; s.apply(); };
  const f5 = (v) => +v.toFixed(5);
  const ser = (v) => (typeof v === 'number' ? f5(v) : v?.isColor ? v.getHexString() : v?.toArray ? v.toArray().map(f5) : v);
  window.__sky74 = {
    setH,
    // the light at an hour (sky.apply only; nothing time- or camera-driven)
    async light(h) {
      const D = await import('/js/skydome.js'), s = g.world.sky; setH(h);
      const skip = new Set(['uSkyT', 'uWind', 'uCloudK', 'uPathA', 'uPathF']);
      return { night: s.night, sunI: f5(s.sun.intensity), sunC: s.sun.color.getHexString(), dir: ser(s.dir), shadow: f5(s.sun.shadow.intensity),
        hemiI: f5(s.hemi.intensity), hemiC: s.hemi.color.getHexString(), ground: s.hemi.groundColor.getHexString(), fog: s.fogColor.getHexString(), water: s.waterLight.getHexString(),
        U: Object.fromEntries(Object.entries(D.SKY_U).filter(([k]) => !skip.has(k)).map(([k, u]) => [k, ser(u.value)])) };
    },
    // a frame from the game camera, the loop held: the top strip with the night layer vs forced off, and the middle's mean luma
    async frame() {
      const N = (await import('/js/nightsky.js')).NIGHT, R = g.R, gl = R.renderer.getContext();
      g.paused = true; await wait(300);
      const grab = () => { R.render(R.scene); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return { b, w, h }; };
      const count = () => { R.renderer.info.autoReset = false; R.renderer.info.reset(); R.render(R.scene); const c = R.renderer.info.render.calls; R.renderer.info.autoReset = true; return c; };
      const a = grab(), on = N.on; N.off = true; const o = grab(); const cOff = count(); N.off = false; const cOn = count();
      let top = 0, lum = 0, n = 0; const { w, h } = a;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, fy = y / h, fx = x / w;
        if (fy > .75 && Math.abs(a.b[i] - o.b[i]) + Math.abs(a.b[i + 1] - o.b[i + 1]) + Math.abs(a.b[i + 2] - o.b[i + 2]) >= 12) top++;
        if (fy > .3 && fy < .6 && fx > .3 && fx < .7) { lum += a.b[i] * .3 + a.b[i + 1] * .55 + a.b[i + 2] * .15; n++; }
      }
      g.paused = false;
      return { on, top, lum: lum / n, cOff, cOn };
    },
    // a low camera at her head looking along dir (default: straight at the moon); stars off or as they are; clouds off.
    // Returns bright pixels in the middle box (the moon's disc / halo) and pixels the stars change (vs uStarK 0)
    async look(at = 'moon') {
      const D = await import('/js/skydome.js'), U = D.SKY_U, R = g.R, cam = R.camera, gl = R.renderer.getContext(), s = g.world.sky;
      g.paused = true; await wait(300);
      const P = cam.position.clone(), Q = cam.quaternion.clone(), p = g.player.pos, ck = U.uCloudK.value, sk = U.uStarK.value;
      const v = at === 'moon' ? U.uMoonV.value.clone() : new THREE_V(.3, .75, -.55).normalize();
      cam.position.set(p.x, p.y + 3, p.z); cam.lookAt(p.x + v.x * 100, p.y + 3 + v.y * 100, p.z + v.z * 100); cam.updateMatrixWorld();
      const grab = () => { s.dome.visible = true; R.render(R.scene); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return { b, w, h }; };
      U.uCloudK.value = 0;
      const a = grab(); U.uStarK.value = 0; const o = grab(); U.uStarK.value = sk;
      const { w, h } = a; let bright = 0, stars = 0; const L = (b, i) => b[i] * .3 + b[i + 1] * .55 + b[i + 2] * .15;
      // the sky's own luma in the box (median of the starless frame), then pixels much brighter than it
      const box = []; for (let y = h * .38 | 0; y < h * .62; y++) for (let x = w * .4 | 0; x < w * .6; x++) box.push(L(o.b, (y * w + x) * 4));
      const med = box.slice().sort((x, y) => x - y)[box.length >> 1];
      for (let y = h * .38 | 0; y < h * .62; y++) for (let x = w * .4 | 0; x < w * .6; x++) if (L(o.b, (y * w + x) * 4) > med + 40) bright++;
      for (let i = 0; i < a.b.length; i += 4) if (Math.abs(a.b[i] - o.b[i]) + Math.abs(a.b[i + 1] - o.b[i + 1]) + Math.abs(a.b[i + 2] - o.b[i + 2]) >= 24) stars++;
      U.uCloudK.value = ck; cam.position.copy(P); cam.quaternion.copy(Q); cam.updateMatrixWorld(); g.paused = false;
      return { bright, stars, med, starK: sk, moonK: U.uMoonK.value };
    },
  };
  const THREE_V = g.player.pos.constructor;
};

async function run(port, label) {
  const { page, ctx, errors } = await openGame(br, port, { mode: 'campaign', lvl: 5, q: '&story=ch4&sealife=0&rain=0&place=', w: 960, h: 540, label });
  await page.evaluate(HELPERS);
  await page.evaluate(async () => { await __g.teleport(470, 330); const g = __g; if (g.spawner) g.spawner.update = () => {}; for (const e of g.enemies) e.dispose?.(); g.enemies.length = 0; await new Promise((r) => setTimeout(r, 2500)); });
  const out = { light: {} };
  for (const h of [0, 3, 5.4, 12, 19.6]) out.light[h] = await page.evaluate((h) => __sky74.light(h), h);
  await page.evaluate(() => __sky74.setH(0)); await sleep(3500);
  out.landNight = await page.evaluate(() => __sky74.frame());
  out.landMoon = await page.evaluate(() => __sky74.look('moon'));
  out.landUp = await page.evaluate(() => __sky74.look('up'));
  if (label === 'branch') await shot(page, 'sky74_land_night.png');
  // aboard the ferry at midnight (no Kraken)
  out.boarded = await page.evaluate(async () => { __sky74.setH(0); return __g.ferry.board('elaia', null, { kraken: false }); });
  await sleep(1200);
  out.shipEarly = await page.evaluate(async () => (await import('/js/skydome.js')).SKY_U.uStarK.value);
  await page.evaluate(() => new Promise((r) => { const w = () => (!__g.ferry.busy && !__g.cutscene ? r() : setTimeout(w, 200)); w(); }));
  // (the headless page runs at a few frames a second and the game clamps a frame's dt, so the fade takes longer here)
  out.shipWait = await page.evaluate(async () => { const U = (await import('/js/skydome.js')).SKY_U, N = (await import('/js/nightsky.js')).NIGHT, t0 = performance.now(); __g.ferry.look?.end?.(); while (performance.now() - t0 < 90000 && !(U.uStarK.value > .97 && N.k > .9)) await new Promise((r) => setTimeout(r, 250)); return [U.uStarK.value, N.k, (performance.now() - t0) / 1000]; });
  out.shipNight = await page.evaluate(() => __sky74.frame());
  out.shipStarK = await page.evaluate(async () => ({ k: (await import('/js/skydome.js')).SKY_U.uStarK.value, realm: __g.world.realm?.kind, night: __g.world.sky.night }));
  out.shipMoon = await page.evaluate(() => __sky74.look('moon'));
  out.shipUp = await page.evaluate(() => __sky74.look('up'));
  if (label === 'branch') await shot(page, 'sky74_ship_night.png');
  // making port: the stars fade out
  out.fade = await page.evaluate(async () => {
    const U = (await import('/js/skydome.js')).SKY_U, f = __g.ferry, ks = [];
    const p = f.arrive(); const t0 = performance.now();
    while (performance.now() - t0 < 90000 && !(U.uStarK.value === 0 && !__g.world.realm)) { ks.push(+U.uStarK.value.toFixed(3)); await new Promise((r) => setTimeout(r, 150)); }
    await p; return { ks, end: U.uStarK.value, realm: __g.world.realm?.kind ?? null };
  });
  // aboard at noon
  out.shipNoon = await page.evaluate(async () => { __sky74.setH(12); await __g.ferry.board('elaia', null, { kraken: false }); await new Promise((r) => setTimeout(r, 4000)); const k = (await import('/js/skydome.js')).SKY_U.uStarK.value; await __g.ferry.arrive(); return k; });
  out.errors = errors.slice(0, 3);
  await ctx.close();
  return out;
}

const B = await run(PORT, 'branch');
const M = await run(PORT + 1, 'master');
const brief = (o) => JSON.stringify(o).slice(0, 300);
console.log('branch landNight', brief(B.landNight), 'landMoon', brief(B.landMoon), 'landUp', brief(B.landUp));
console.log('master landNight', brief(M.landNight), 'landMoon', brief(M.landMoon), 'landUp', brief(M.landUp));
console.log('branch ship', brief(B.shipNight), brief(B.shipStarK), 'moon', brief(B.shipMoon), 'up', brief(B.shipUp));
console.log('master ship', brief(M.shipNight), brief(M.shipStarK), 'moon', brief(M.shipMoon), 'up', brief(M.shipUp));
console.log('shipWait', B.shipWait, 'fade', brief(B.fade), 'shipEarly', B.shipEarly, 'shipNoon', B.shipNoon);

// land at night
ok('land midnight: no star layer over the game camera (uStarK 0, nothing drawn, top strip unchanged)', B.light[0].U.uStarK === 0 && !B.landNight.on && B.landNight.top === 0 && B.landNight.cOn === B.landNight.cOff, [B.light[0].U.uStarK, B.landNight.on, B.landNight.top]);
ok('  (master drew stars and the moon there)', M.landNight.on && M.landNight.top > 300, M.landNight.top);
ok('land midnight, a low camera at the moon: no disc / halo (bright pixels in the middle box)', B.landMoon.bright < 5, B.landMoon);
ok('  (master: the disc is there)', M.landMoon.bright > 30, M.landMoon.bright);
ok('land midnight, a low camera up at the sky: no stars in the dome', B.landUp.stars === 0, B.landUp.stars);
ok('  (master: stars)', M.landUp.stars > 20, M.landUp.stars);
// light = master's
for (const h of Object.keys(B.light)) {
  const b = B.light[h], m = M.light[h], diff = [];
  for (const k of Object.keys(m)) if (k !== 'U' && JSON.stringify(b[k]) !== JSON.stringify(m[k])) diff.push(k);
  for (const k of Object.keys(m.U)) if (k !== 'uStarK' && JSON.stringify(b.U[k]) !== JSON.stringify(m.U[k])) diff.push(k);
  ok(`${h} h: lighting and every sky value but the stars are master's`, diff.length === 0 && Object.keys(b.U).length === Object.keys(m.U).length, diff);
}
ok('noon: no stars on either', B.light[12].U.uStarK === 0 && M.light[12].U.uStarK === 0);
// (no frame-brightness comparison with master: two page loads stream different chunks (draw calls 246 vs 1068 in one run),
// so a luma check measured the scene, not the light; the light values above are compared exactly instead)
ok('midnight: the night is lit (not black: middle luma > 25)', B.landNight.lum > 25, B.landNight.lum);
// the ship
ok('boarded the ferry at midnight', B.boarded && B.shipStarK.realm === 'ferry' && B.shipStarK.night > .95, B.shipStarK);
ok('ship: the stars came in gradually (part-way just after boarding)', B.shipEarly > 0 && B.shipEarly < .97, B.shipEarly);
ok('ship midnight: stars at full strength', B.shipStarK.k > .95, B.shipStarK.k);
ok('ship midnight: the star layer draws over the game camera (top strip changed, one draw call)', B.shipNight.on && B.shipNight.top > 300 && B.shipNight.cOn - B.shipNight.cOff === 1, B.shipNight);
ok('ship midnight, a low camera up: the dome shows stars', B.shipUp.stars > 20, B.shipUp.stars);
ok('ship midnight, a low camera at the moon: still no disc', B.shipMoon.bright < 5, B.shipMoon);
ok('  (master: the disc on the ship)', M.shipMoon.bright > 30, M.shipMoon.bright);
ok('ship midnight: the deck is lit (middle luma > 25)', B.shipNight.lum > 25, B.shipNight.lum);
const mids = B.fade.ks.filter((k) => k > .05 && k < .9);
ok('making port: the stars fade out (part-way values on the way), then 0 on land', B.fade.realm === null && B.fade.end === 0 && mids.length >= 1 && B.fade.ks[0] > .9, B.fade);
ok('ship at noon: no stars', B.shipNoon === 0, B.shipNoon);
ok('no page errors (branch)', B.errors.length === 0, B.errors);
ok('no page errors (master)', M.errors.length === 0, M.errors);
console.log('shots in', SHOTS);
await br.close(); srvB.close(); srvM.close();
if (!process.env.KEEP_MASTER) await rm(MDIR, { recursive: true, force: true });
const t = tally(); console.log(`\n${t.pass} pass, ${t.fail} fail`); process.exit(t.fail ? 1 : 0);
