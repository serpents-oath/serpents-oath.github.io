// perf158 (Roy 14.11: "the way the character looks in the inventory PREVIEW right now, that is how the game should look"; "the FPS
// only gets worse ... especially in the MASTER villages and in COMBAT"), in the real game, headless:
//   1. HIRES: the view is drawn at the screen's own device pixels (render.js), 4x MSAA on high, 2x on medium; low keeps the old
//      grid (2 device px a game px); ?hires=0 the old grid on every tier; a big screen is capped at 8.4 megapixels
//   2. the sun's shadow map is drawn every second frame (?opt145=0: every frame); a resized map is drawn at once
//   3. F3: the screen (size, dpr, hires, AA, on the GPU row) and the shading row (shaded MP, view Nx, shadow MP, pass), the worst frame,
//      and the Copy line carries them
//   4. rayfast.js gives three's own answer: in a master village, random rays camera -> round V against every see-through
//      candidate mesh, rayHitsMesh against raycaster.intersectObject
//   5. hover: the mouse over a monster still turns the cursor to the sword (hover.js's precheck lets it through), off it not
//   PORT=9859 node tests/perf158_hires.mjs        SHOTS=<dir>: the before/after pictures (default: none)
import { ok, tally, serve, browserUp, openGame, ROOT, sleep } from './jobs_testkit.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const PORT = +(process.env.PORT || 9859), SHOTS = process.env.SHOTS || '';
const srv = await serve(ROOT, PORT), browser = await browserUp();
const fr = (page, n) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const grid = (page) => page.evaluate(() => { const R = __g.R; return { w: R.w, h: R.h, samples: R.samples, cell: R.cell, rt: R.rt.samples, scr: R.screen, olw: R.post.uniforms.olw.value }; });
try {
  // 1. the grid on each tier
  {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 12, w: 480, h: 270, q: '&gfx=high', label: 'high' });
    const G = await grid(page);
    ok('1. high: drawn at the screen\'s device pixels (480x270), 4x MSAA', G.w === 480 && G.h === 270 && G.samples === 4 && G.rt === 4 && G.cell === 2, G); // (cell: drawn px per old game pixel)
    ok('1. the outline lines keep the preview\'s width (.9 css px, at least 1 px)', G.olw === 1, G);
    const med = await page.evaluate(async () => { const { setGfx } = await import('/js/render.js'); setGfx('medium'); const R = __g.R; const o = { w: R.w, h: R.h, s: R.samples }; setGfx('low'); const l = { w: R.w, h: R.h, s: R.samples }; setGfx('high'); return { o, l }; });
    ok('1. medium: screen pixels, 2x MSAA', med.o.w === 480 && med.o.h === 270 && med.o.s === 2, med.o);
    ok('1. low: the old grid (2 device px a game px), no MSAA', med.l.w === 240 && med.l.h === 160 && med.l.s === 0, med.l);
    await page.evaluate(async () => { localStorage.removeItem('so_gfx'); });
    // 2. the shadow map every second frame
    const sh = await page.evaluate(async () => { const R = __g.R, a = R.shadowDrawn, f = R.frames; await new Promise((r) => { let k = 0; const s = () => (++k >= 20 ? r() : requestAnimationFrame(s)); requestAnimationFrame(s); }); return { drawn: R.shadowDrawn - a, frames: R.frames - f }; });
    ok('2. the sun\'s shadow map is drawn every second frame', sh.frames >= 18 && Math.abs(sh.drawn - sh.frames / 2) <= 1.5, sh);
    const rs = await page.evaluate(async () => { const s = __g.world.sky.sun.shadow, R = __g.R, a = R.shadowDrawn; s.mapSize.set(1024, 1024); s.map?.dispose(); s.map = null; R.render(__g.scene); const b = R.shadowDrawn; s.mapSize.set(2048, 2048); s.map?.dispose(); s.map = null; R.render(__g.scene); return { first: b - a, second: R.shadowDrawn - b, size: s.map?.width }; });
    ok('2. a map made anew (resized) is drawn in that very frame', rs.first === 1 && rs.second === 1 && rs.size === 2048, rs);
    // 3. F3
    await page.evaluate(() => document.querySelector('#mounthelp [data-a=go]')?.click());
    await page.keyboard.press('F3');
    await page.waitForFunction(() => /MP/.test(document.querySelector('#perfhud [data-k=shade]')?.textContent || '') && +(document.querySelector('#perfhud [data-k=fps]')?.textContent) > 0, null, { timeout: 120000 });
    await sleep(1500);
    const P = await page.evaluate(async () => { const q = (k) => document.querySelector(`#perfhud [data-k="${k}"]`)?.textContent || ''; return { scr: q('gpu'), shade: q('shade'), ft: q('ft'), line: (await import('/js/perfhud.js')).perfLine() }; });
    ok('3. the GPU row carries the screen: size, dpr, hires on, AA4', /screen 480x270 dpr 1 hires on AA4$/.test(P.scr), P.scr);
    ok('3. the shading row: shaded X MP view Nx shadow Y MP pass P', /^shaded \d+\.\d\d MP view \d+\.\d\dx shadow \d+\.\d\d MP pass \d+\.\d$/.test(P.shade), P.shade);
    const m = /shaded ([\d.]+) MP view ([\d.]+)x shadow ([\d.]+) MP pass ([\d.]+)/.exec(P.shade) || [];
    ok('3. the numbers add up: view 2x (the scene and the post pass at screen size), the 2048² map every 2nd frame (~2.1 MP; 1.4-2.8 over the few frames a second has here), 2.3-2.7 passes', Math.abs(+m[2] - 2) < .05 && +m[3] >= 1.39 && +m[3] <= 2.81 && Math.abs(+m[1] - (+m[2] * .1296 + +m[3])) < .1 && +m[4] >= 2.3 && +m[4] <= 2.75, m.slice(1));
    ok('3. frame time with the worst frame', /frame \d+\.\d ms 1% low \d+\.\d worst \d+\.\d/.test(P.ft), P.ft);
    ok('3. the Copy line carries the screen and the shading', /screen 480x270 dpr 1 hires on AA4 \| shaded [\d.]+ MP, view [\d.]+x, shadow [\d.]+ MP, pass [\d.]+/.test(P.line) && /1% [\d.]+ \| worst [\d.]+/.test(P.line), P.line.slice(0, 400));
    if (SHOTS) { await mkdir(SHOTS, { recursive: true }); await writeFile(path.join(SHOTS, 'perf158_readout.png'), await page.screenshot({ clip: { x: 0, y: 60, width: 480, height: 210 } })); }
    ok('1-3. no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 12, w: 480, h: 270, q: '&gfx=high&hires=0', label: 'hires0' });
    const G = await grid(page);
    ok('1. ?hires=0: the old grid (240x160 at 480x270), no MSAA', G.w === 240 && G.h === 160 && G.samples === 0, G);
    const sh = await page.evaluate(async () => { const R = __g.R, a = R.shadowDrawn, f = R.frames; await new Promise((r) => { let k = 0; const s = () => (++k >= 10 ? r() : requestAnimationFrame(s)); requestAnimationFrame(s); }); return { drawn: R.shadowDrawn - a, frames: R.frames - f }; });
    ok('2. (?hires=0 keeps the shadow map every second frame)', Math.abs(sh.drawn - sh.frames / 2) <= 1.5, sh);
    ok('1. no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 12, w: 480, h: 270, q: '&gfx=high&opt145=0', label: 'opt0' });
    const sh = await page.evaluate(async () => { const R = __g.R, a = R.shadowDrawn, f = R.frames; await new Promise((r) => { let k = 0; const s = () => (++k >= 10 ? r() : requestAnimationFrame(s)); requestAnimationFrame(s); }); return { drawn: R.shadowDrawn - a, frames: R.frames - f }; });
    ok('2. ?opt145=0: the shadow map every frame', sh.drawn === sh.frames && sh.frames >= 9, sh);
    // the cap: a 2560x1440 window at dpr 2 (14.7 MP) is drawn at <= 8.4 MP, its shape kept
    const cap = await page.evaluate(() => { const R = __g.R, keep = ['devicePixelRatio', 'innerWidth', 'innerHeight'].map((k) => [k, Object.getOwnPropertyDescriptor(window, k)]); Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => 2 }); Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => 2560 }); Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => 1440 }); R.resize(); const o = { w: R.w, h: R.h, scr: R.screen }; for (const [k, d] of keep) { if (d) Object.defineProperty(window, k, d); else delete window[k]; } R.resize(); return o; });
    ok('1. a 5120x2880 screen is drawn at most 8.4 MP, same shape', cap.w * cap.h <= 8.4e6 && cap.w * cap.h > 8.3e6 && Math.abs(cap.w / cap.h - 16 / 9) < .01 && cap.scr[0] === 5120, cap);
    // 5. the sword over a monster (a monster of the campaign's own list, risen at once), and none with the mouse off it:
    // hover.js's own look (a hover of its own on this page, its tick as the main loop calls it)
    const hv = await page.evaluate(async () => {
      const g = __g, T = await import('/js/three.module.min.js'), { createHover } = await import('/js/hover.js'); if (g.spawner) g.spawner.update = () => {}; g.townPeace = false;
      const P = g.player.pos, e = g.spawnEnemy('wolf', P.x + 2.5, P.z + 1.5, { level: 12, spawnFx: false }); e.wild = true;
      for (let i = 0; i < 20; i++) await new Promise((r) => requestAnimationFrame(r));
      const look = (mx, my) => { const H = createHover(g, document.createElement('canvas'), { mouseMoved: true, mx, my }); H.tick(g.R.camera, true, true); return H.state; };
      e.rig.root.updateMatrixWorld(true); const v = e.rig.root.getWorldPosition(new T.Vector3()); v.y += .6; v.project(g.R.camera);
      const on = look((v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight), off = look(5, 5); e.dispose?.(); return { on, off, inList: g.enemies.includes(e) };
    });
    ok('5. hover: the sword over a monster, none off it', hv.on === 'foe' && hv.off === '', hv);
    ok('2. no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  // 4: in a master village (online)
  {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 155, w: 480, h: 270, q: '&gfx=high', label: 'vil' });
    const r = await page.evaluate(async () => {
      const g = __g, v = g.masterVils.warrior, T = await import('/js/three.module.min.js'), { rayHitsMesh } = await import('/js/rayfast.js');
      await g.teleport(v.hall.x + 3, v.hall.z + 3); for (let i = 0; i < 90; i++) await new Promise((r) => requestAnimationFrame(r));
      const ms = []; g.scene.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && o.geometry?.attributes?.position && o.visible) { const P = g.player.pos; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const s = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld); if (s.center.distanceTo(P) - s.radius < 40) ms.push(o); } });
      let seed = 3; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const rc = new T.Raycaster(), cam = g.R.camera.position, P = g.player.pos; let n = 0, bad = 0, hits = 0, big = 0, t3 = 0, tf = 0;
      for (const o of ms) { const tri = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; if (tri >= 256) big++; }
      for (let k = 0; k < 120; k++) {
        const to = new T.Vector3(P.x + (R() - .5) * 30, P.y + R() * 3, P.z + (R() - .5) * 30), from = R() < .5 ? cam.clone() : new T.Vector3(P.x + (R() - .5) * 60, P.y + 2 + R() * 30, P.z + (R() - .5) * 60);
        const d = to.clone().sub(from), L = d.length(); rc.set(from, d.normalize()); rc.near = 0; rc.far = L - .12;
        for (const o of ms) { let a = performance.now(); const A = rc.intersectObject(o, false).length > 0; t3 += performance.now() - a; a = performance.now(); const B = rayHitsMesh(rc, o); tf += performance.now() - a; n++; if (A) hits++; if (A !== B) bad++; }
      }
      return { meshes: ms.length, big, n, hits, bad, t3: Math.round(t3), tf: Math.round(tf) };
    });
    ok('4. rayfast: the same answer as three for every ray against every mesh near V in the village', r.n > 1000 && r.hits > 20 && r.bad === 0, r);
    ok('4. rayfast: faster than three there', r.tf * 3 < r.t3, r);
    if (SHOTS) {
      const shot = async (q) => { const o = await openGame(browser, PORT, { mode: 'online', lvl: 155, w: 640, h: 360, q: '&gfx=high' + q, label: 'shot' }); await o.page.evaluate(async () => { const g = __g, v = g.masterVils.warrior; if (g.spawner) g.spawner.update = () => {}; document.querySelector('#mounthelp [data-a=go]')?.click(); await g.teleport(v.hall.x + 3, v.hall.z + 6); for (let i = 0; i < 120; i++) await new Promise((r) => requestAnimationFrame(r)); }); const b = await o.page.screenshot({ type: 'jpeg', quality: 82 }); await o.ctx.close(); return b; };
      await mkdir(SHOTS, { recursive: true });
      await writeFile(path.join(SHOTS, 'perf158_hires0.jpg'), await shot('&hires=0')); await writeFile(path.join(SHOTS, 'perf158_hires.jpg'), await shot(''));
    }
    ok('4. no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
} catch (e) { ok('ran to the end', false, String(e.stack || e).slice(0, 500)); }
await browser.close(); srv.close();
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
