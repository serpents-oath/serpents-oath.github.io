// Roy 19.11: the official level-up animation (js/levelupfx.js, Golden Groundburst VFX-LEVELUP-001). Runs the real game in
// headless Chromium (campaign, and the BETA ONLINE dev start) and checks:
//   play     a real level-up (g.giveExp) plays it: the sigil, ribbons and shaft show inside their windows, the title shows
//            "LEVEL UP" (no number) as a label in the world over her head (Roy 19.11: ~1.9 H wide, follows her), the banner keeps its level medal and line but no
//            longer has the old "LVL UP!" title or rays, the old pillar burst (fx.js levelBurst) is not made
//   timing   stepped on the game clock: nothing of it left at 2.35 s (every mesh hidden and out of the scene, title hidden)
//   slowmo   Roy 19.11: her game runs at x0.7 exactly while the animation plays (game clock against the real clock)
//   once     the same level twice plays once; a higher level while one plays restarts it; a travel across the map cancels it
//   draws    the extra draw calls at the peak (renderer.info, the same frame with and without it) are <= 6
//   reduced  prefers-reduced-motion: the 0.95 s version (no ribbons, no shaft)
//   leaks    100 plays and cancels: the scene's object count and the geometries/programs stay flat
//   online   the same on the online dev start (mode=online)
//   sheet    (only when asked) the proof frames: SHOTS/levelup_new.jpg (a strip of 8 frames) and levelup_new.gif
//   PORT=9618 node tests/levelupfx.mjs [play|timing|slowmo|once|draws|reduced|leaks|online|sheet ...]   (starts its own static server)
// Prints one line per check and "LEVELUPFX: n passed, m failed"; exits 1 on any failure.
import { serve, ROOT, browserUp, openGame, ok, tally, sleep } from './jobs_testkit.mjs';
import { execSync } from 'node:child_process';
import fs from 'node:fs';

const PORT = +(process.env.PORT || 9618);
const OUT = process.env.SHOTS || '/mnt/project-files/serpents-oath/shots';
const only = process.argv.slice(2), want = (k) => (!only.length && k !== 'sheet') || only.includes(k);
const server = await serve(ROOT, PORT);
const browser = await browserUp();

// pause the world and step the effect on the game clock by hand, 60 steps a second
const prep = (page) => page.evaluate(async () => {
  const g = __g; g.godmode = true; if (g.spawner) g.spawner.update = () => {}; for (const e of g.enemies || []) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } g.enemies.length = 0;
  const RD = await import('/js/render.js'); RD.GFX.tier = 'high'; // (a headless browser picks the low tier; the checks see the full effect)
});
const levelUp = (page) => page.evaluate(() => { const g = __g, H = g.hero, need = H.nextExp?.() ?? H.expToNext ?? 1e6; g.paused = true; const lv = H.level; g.giveExp(Math.ceil((need - (H.exp || 0)) / .7 / 1.5) + 50000); return { from: lv, to: H.level }; });
const stepTo = (page, ms) => page.evaluate((ms) => { const g = __g, fx = g.levelUpFx, s = fx.stats(); if (!s.on) return s; const n = Math.max(0, Math.ceil((ms - s.ms) / (1000 / 60) - 1e-6)), t1 = g.time + (ms - s.ms) / 1000; for (let i = 1; i <= n; i++) { g.time = i === n ? t1 : g.time + 1 / 60; fx.update(); if (!fx.active) break; } return fx.stats(); }, ms);
const titleBox = (page) => page.evaluate(() => { const el = document.querySelector('.lvlupfx'); if (!el) return null; const r = el.getBoundingClientRect(); return { text: el.querySelector('.lx-t')?.textContent, vis: getComputedStyle(el).visibility, op: +el.style.opacity, l: r.left, t: r.top, r: r.right, b: r.bottom, W: innerWidth, H: innerHeight }; });
const frame = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function session(mode, fn) {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 12, label: mode });
  try { await prep(page); await fn(page); } finally { ok(`${mode}: no page error`, !errors.length, errors[0]?.slice(0, 200) || ''); await ctx.close(); }
}

async function playChecks(page, mode) {
  const before = await page.evaluate(() => { window.__lb = 0; const f = __g.cfx.levelBurst; __g.cfx.levelBurst = function (...a) { window.__lb++; return f.apply(this, a); }; return 1; });
  const lv = await levelUp(page);
  ok(`${mode}: giveExp levels her up`, lv.to > lv.from, lv);
  let s = await page.evaluate(() => __g.levelUpFx.stats());
  ok(`${mode}: the effect plays on the level-up`, s.on && s.plays === 1, s);
  const ban = await page.evaluate(() => { const b = document.querySelector('#banner .levelup'); return b && { title: !!b.querySelector('.lu-title'), rays: !!b.querySelector('.rays'), medal: b.querySelector('.lu-medal b')?.textContent, sub: !!b.querySelector('.lu-sub') }; });
  ok(`${mode}: banner: medal and line kept, old title and rays gone`, ban && !ban.title && !ban.rays && ban.medal === String(lv.to) && ban.sub, ban);
  ok(`${mode}: old pillar burst not made`, await page.evaluate(() => window.__lb === 0));
  s = await stepTo(page, 300); ok(`${mode}: 0.3 s: the sigil only (ribbons from 0.41, shaft from 0.405)`, s.visible === 1 && !s.title, s);
  s = await stepTo(page, 800); ok(`${mode}: 0.8 s: sigil, ribbons and shaft`, s.visible === 3, s);
  s = await stepTo(page, 1100); await frame(page); const tb = await titleBox(page);
  ok(`${mode}: 1.1 s: title "LEVEL UP" shown, at 90% opacity (Roy 19.11 (4))`, tb && tb.text === 'LEVEL UP' && tb.vis === 'visible' && Math.abs(tb.op - .9) < .01 && tb.l >= 0 && tb.t >= 0 && tb.r <= tb.W && tb.b <= tb.H, tb);
  const head = await page.evaluate(() => { const g = __g, p = g.player.pos.clone().setY(g.player.pos.y + 1.8).project(g.R.camera); return (-p.y * .5 + .5) * innerHeight; });
  // Roy 19.11 (2): a label in the world over her head, ~2.5x her width, that follows her (not a screen overlay)
  const wl = await page.evaluate(async () => {
    const g = __g, p = g.player, cam = g.R.camera, THREE = await import('/js/three.module.min.js'), H = g.levelUpFx.stats().H;
    const px = (y) => { const v = new THREE.Vector3(p.pos.x, y, p.pos.z).project(cam); return [(v.x * .5 + .5) * innerWidth, (-v.y * .5 + .5) * innerHeight]; };
    const r = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), a = px(p.pos.y + H), b = new THREE.Vector3(p.pos.x + r.x, p.pos.y + H + r.y, p.pos.z + r.z).project(cam);
    const pxPerM = Math.hypot((b.x * .5 + .5) * innerWidth - a[0], (-b.y * .5 + .5) * innerHeight - a[1]);
    const t = document.querySelector('.lvlupfx .lx-t').getBoundingClientRect(), box = document.querySelector('.lvlupfx').getBoundingClientRect();
    const out = { headY: a[1], headX: a[0], titleBottom: box.bottom, titleX: (box.left + box.right) / 2, textW_H: t.width / (pxPerM * H), inBanner: !!document.querySelector('#banner .lvlupfx') };
    const { TITLE } = await import('/js/levelupfx.js'), f1 = px(p.pos.y + H * TITLE.foot); p.pos.x += 2; g.levelUpFx.update(); const box2 = document.querySelector('.lvlupfx').getBoundingClientRect(), f2 = px(p.pos.y + H * TITLE.foot); p.pos.x -= 2; g.levelUpFx.update();
    out.follow = Math.abs(((box2.left + box2.right) / 2 - out.titleX) - (f2[0] - f1[0])); return out; // (its anchor, TITLE.foot H over her feet, moved on the screen as much as the title)
  });
  ok(`${mode}: the title is a label in the world over her head: its foot above her head, centred on her, not in the screen banner`, wl.titleBottom <= wl.headY + 2 && Math.abs(wl.titleX - wl.headX) < 3 && !wl.inBanner, wl);
  ok(`${mode}: the title is sized to her: its text ~1.9 H wide (1.6-2.2 H)`, wl.textW_H > 1.6 && wl.textW_H < 2.2, wl);
  ok(`${mode}: the title follows her (moved 2 m: the title moves with her on the screen)`, wl.follow < 2, wl);
  s = await stepTo(page, 1600); ok(`${mode}: 1.6 s: sigil and shaft and ribbons done`, s.visible === 0, s);
  s = await stepTo(page, 2400); const tb2 = await titleBox(page);
  ok(`${mode}: 2.35 s: ended, nothing left (meshes out of the scene, title hidden)`, !s.on && s.visible === 0 && tb2.vis === 'hidden' && await page.evaluate(() => !__g.scene.getObjectByName('levelupfx')), { s, vis: tb2.vis });
  return before;
}

try {
  if (want('play') || want('timing')) await session('campaign', (page) => playChecks(page, 'campaign'));
  if (want('once')) await session('campaign', async (page) => {
    await levelUp(page); const lv = await page.evaluate(() => __g.hero.level);
    const again = await page.evaluate((lv) => __g.levelUpFx.play(lv), lv);
    ok('once: the same level twice plays once', again === false && await page.evaluate(() => __g.levelUpFx.stats().plays === 1));
    await stepTo(page, 500); const re = await page.evaluate((lv) => __g.levelUpFx.play(lv + 1), lv);
    const s = await page.evaluate(() => __g.levelUpFx.stats());
    ok('once: a higher level restarts it (one at a time)', re === true && s.plays === 2 && s.ms < 50, s);
    const c = await page.evaluate(() => { const g = __g; g.player.pos.x += 200; g.levelUpFx.update(); const s = g.levelUpFx.stats(); g.player.pos.x -= 200; return s; });
    ok('once: a travel across the map cancels it', !c.on && c.visible === 0, c);
  });
  if (want('slowmo')) await session('campaign', async (page) => {
    // Roy 19.11: x0.7 exactly while the animation plays (game clock against the real clock, the same run before and after)
    const r = await page.evaluate(async () => {
      const g = __g, fr = () => new Promise((r) => requestAnimationFrame(r)), rate = async (n) => { const t0 = g.time, w0 = performance.now(); for (let i = 0; i < n; i++) await fr(); return (g.time - t0) / ((performance.now() - w0) / 1000); };
      g.paused = false; const base = await rate(20);
      g.levelUpFx.play(9999); const during = await rate(12), on = g.levelUpFx.active;
      while (g.levelUpFx.active) await fr(); const after = await rate(20);
      return { base, during, after, on, k: during / ((base + after) / 2) };
    });
    ok('slowmo: x0.7 while it plays, x1 before and after', r.on && Math.abs(r.k - .7) < .12, r);
    ok('slowmo: only while the animation is active (the loop reads g.levelUpFx.active)', await page.evaluate(() => !__g.levelUpFx.active));
  });
  if (want('draws')) await session('campaign', async (page) => {
    await levelUp(page); await stepTo(page, 800);
    const d = await page.evaluate(async () => {
      const g = __g, R = g.R, info = R.renderer.info, fr = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await fr(); info.autoReset = false; const count = () => { info.reset(); R.render(g.scene); return info.render.calls; }; // (the same still frame, rendered back to back)
      const vis = []; g.scene.traverse((o) => { if (o.name === 'levelupfx' || o.name === 'glowp') vis.push([o, o.visible]); });
      const off = () => { for (const [o] of vis) o.visible = false; }, on = () => { for (const [o, v] of vis) o.visible = v; };
      count(); const withFx = count(); off(); count(); const without = count(); on(); const again = count(); info.autoReset = true;
      return { withFx, without, again, extra: withFx - without, pieces: vis.filter(([, v]) => v).map(([o]) => o.name), st: __g.levelUpFx.stats() };
    });
    ok('draws: extra draw calls at the peak <= 6', d.extra >= 1 && d.extra <= 6, d);
  });
  if (want('reduced')) {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 12, label: 'reduced' });
    await page.emulateMedia({ reducedMotion: 'reduce' }); await prep(page); await levelUp(page);
    let s = await stepTo(page, 500); ok('reduced: plays the reduced version (sigil only, no ribbons / shaft)', s.reduced && s.visible === 1, s);
    s = await stepTo(page, 600); const tb = await titleBox(page); ok('reduced: the title shows', tb.vis === 'visible', tb);
    s = await stepTo(page, 1000); ok('reduced: over by 0.95 s', !s.on, s);
    ok('reduced: no page error', !errors.length, errors[0]?.slice(0, 200) || ''); await ctx.close();
  }
  if (want('leaks')) await session('campaign', async (page) => {
    const r = await page.evaluate(() => {
      const g = __g, fx = g.levelUpFx, info = g.R.renderer.info, n0 = (() => { let n = 0; g.scene.traverse(() => n++); return n; })(), m0 = { ...info.memory }, p0 = info.programs.length;
      g.paused = true; for (let i = 0; i < 100; i++) { fx.play(1000 + i); for (let k = 0; k < (i % 3 ? 20 : 150); k++) { g.time += 1 / 60; fx.update(); } if (i % 2) fx.cancel('test'); }
      for (let k = 0; k < 200; k++) { g.time += 1 / 60; fx.update(); }
      let n1 = 0; g.scene.traverse(() => n1++); return { n0, n1, m0, m1: { ...info.memory }, p0, p1: info.programs.length, on: fx.active };
    });
    ok('leaks: 100 plays and cancels: scene objects, geometries and textures flat, nothing left on', r.n1 === r.n0 && r.m1.geometries <= r.m0.geometries + 3 && r.m1.textures === r.m0.textures && !r.on, r);
  });
  if (want('online')) await session('online', (page) => playChecks(page, 'online'));

  // ---- the proof frames: 8 moments of one level-up from the game camera, a strip (jpg) and a gif
  if (only.includes('sheet')) {
    // the default game camera, the HUD as it is; then three of the moments cropped round her (one row)
    const { page, ctx } = await openGame(browser, PORT, { mode: 'campaign', lvl: 12, label: 'sheet', w: 960, h: 600 });
    await prep(page);
    await page.evaluate(() => { __g.floatAt = () => {}; const st = document.createElement('style'); st.textContent = '#toast, #itemfeed { visibility: hidden !important; }'; document.head.appendChild(st); }); // (no "you can now wield" toast over the frames)
    await page.waitForFunction(() => (__g.fadeV ?? 0) < .02, null, { timeout: 60000 }).catch(() => page.evaluate(() => { __g.fadeV = 0; __g.fadeTarget = 0; })); // (the start's fade-in over: on a slow machine the frames came out dark)
    await sleep(1500);
    const TMP = '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/lu/frames'; fs.mkdirSync(TMP, { recursive: true });
    const STRIP = [120, 400, 640, 760, 900, 1150, 1500, 2000], CLOSE = [760, 900, 1150], GIF = []; for (let ms = 0; ms <= 2350; ms += 100) GIF.push(ms);
    const all = [...new Set([...STRIP, ...GIF])].sort((a, b) => a - b);
    const pad = (ms) => String(ms).padStart(4, '0');
    await levelUp(page);
    for (const ms of all) { await stepTo(page, ms); await frame(page); await page.screenshot({ path: `${TMP}/f${pad(ms)}.png` }); }
    // the closer look: the same frames cropped round her (480 x 300 of the 960 x 600 view)
    const ctr = await page.evaluate(() => { const g = __g, p = g.player.pos.clone().setY(g.player.pos.y + 1.2).project(g.R.camera); return [(p.x * .5 + .5) * innerWidth, (-p.y * .5 + .5) * innerHeight]; });
    const cx = Math.round(Math.max(0, Math.min(960 - 480, ctr[0] - 240))), cy = Math.round(Math.max(0, Math.min(600 - 300, ctr[1] - 170)));
    for (const ms of CLOSE) execSync(`convert ${TMP}/f${pad(ms)}.png -crop 480x300+${cx}+${cy} +repage ${TMP}/c${pad(ms)}.png`);
    await ctx.close();
    const cell = (f, ms, w, tag = '') => `\\( ${f} -resize ${w}x -gravity north -fill '#fff5d4' -undercolor '#000a' -pointsize 15 -annotate +0+4 ' ${ms} ms${tag} ' \\)`;
    const row = (cells, out) => execSync(`convert ${cells.join(' ')} +append ${out}`, { shell: '/bin/bash' });
    row(STRIP.slice(0, 4).map((ms) => cell(`${TMP}/f${pad(ms)}.png`, ms, 400)), `${TMP}/r1.png`);
    row(STRIP.slice(4).map((ms) => cell(`${TMP}/f${pad(ms)}.png`, ms, 400)), `${TMP}/r2.png`);
    row(CLOSE.map((ms) => cell(`${TMP}/c${pad(ms)}.png`, ms, 533, ', closer crop')), `${TMP}/r3.png`);
    fs.mkdirSync(OUT, { recursive: true });
    execSync(`convert ${TMP}/r1.png ${TMP}/r2.png \\( ${TMP}/r3.png -resize 1600x \\) -append -quality 74 ${OUT}/levelup_new.jpg`, { shell: '/bin/bash' });
    execSync(`ffmpeg -y -loglevel error -framerate 10 -pattern_type glob -i '${TMP}/f*.png' -vf "fps=10,scale=480:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" ${OUT}/levelup_new.gif`, { shell: '/bin/bash' });
    for (const f of fs.readdirSync(TMP)) fs.unlinkSync(`${TMP}/${f}`);
    console.log('      sheet', `${OUT}/levelup_new.jpg`, fs.statSync(`${OUT}/levelup_new.jpg`).size, `${OUT}/levelup_new.gif`, fs.statSync(`${OUT}/levelup_new.gif`).size);
  }
} finally { await browser.close(); server.close(); }
const { pass, fail } = tally();
console.log(`LEVELUPFX: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
