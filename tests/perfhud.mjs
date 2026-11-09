// The F3 performance overlay (js/perfhud.js; 02.11, "a friend with an RTX 5070 Ti gets ~70 FPS: screen, CPU or GPU?"),
// in the real game in headless Chromium:
//   1. off by default: no panel, nothing measured
//   2. F3 shows it; within a second and a half every field is filled: FPS, frame time and 1% low, refresh rate, frame
//      limit, CPU (update / render), GPU (ms or n/a), the verdict, draw calls / triangles / meshes, geometries / textures /
//      programs, monsters, the grid, the GPU's name; laid out left to right in every language
//   3. the verdict's rules (display / cap / CPU / GPU / submit) and the GPU name parsing, as plain functions
//   4. Copy puts the one-line summary on the clipboard
//   5. F3 hides it again; the frame rate limit shows (cap 60)
//   6. "Report a bug" in the campaign's pause menu: the report (queued, no server here) carries perf and gpuName
//   7. online play: F3 shows it too, with no page errors
//   PORT=12830 node tests/perfhud.mjs     PSHOT=<dir> the one English screenshot (default /mnt/project-files/serpents-oath/perf; 0: none)
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { ROOT, serve, browserUp, openGame, ok, tally, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 12830);
const PSHOT = process.env.PSHOT ?? '/mnt/project-files/serpents-oath/perf';
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const frames = (page, n = 3) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const quiet = (page) => page.evaluate(() => { const g = __g; if (g.spawner) g.spawner.update = () => {}; g.godmode = true; document.querySelector('#mounthelp [data-a=go]')?.click(); });
const panel = (page) => page.evaluate(() => {
  const el = document.getElementById('perfhud'); if (!el) return null;
  const r = el.getBoundingClientRect(), q = (k) => el.querySelector(`[data-k="${k}"]`)?.textContent || '';
  return { shown: !el.hidden && r.width > 0, x: r.x, y: r.y, w: r.width, h: r.height, dir: getComputedStyle(el).direction, fps: q('fps'), v: q('v'), ft: q('ft'), hz: q('hz'), cpu: q('cpu'), gpu: q('gpu'), dc: q('dc'), mem: q('mem'), ents: q('ents'), grid: q('grid'), gpun: q('gpun'), copy: el.querySelector('.ph-copy')?.textContent };
});
// filled: a number in the FPS field (a loaded test machine draws a frame or two a second)
const filled = (page, re = /^\d+(\.\d)?$/) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('#perfhud [data-k=fps]')?.textContent || '') && !/Measuring|מודדים/.test(document.querySelector('#perfhud [data-k=v]')?.textContent || ''), re.source, { timeout: 60000 }).catch(() => {});
const state = (page) => page.evaluate(async () => (await import('/js/perfhud.js')).perfState());
const section = async (name, fn) => { try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 600)); } };

await section('campaign', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 12, lang: 'en', label: 'campaign' });
  page.setDefaultTimeout(120000);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://localhost:${PORT}` });
  await quiet(page); await frames(page, 5);
  const s0 = await state(page), p0 = await panel(page);
  ok('1. off by default: no panel, nothing measured', !p0?.shown && !s0.on && !s0.armed && !s0.snap, JSON.stringify({ p0, s0: { ...s0, snap: !!s0.snap } }));

  await page.keyboard.press('F3'); await filled(page); await sleep(300);
  const P = await panel(page);
  ok('2. F3 shows the panel', P?.shown, JSON.stringify(P));
  ok('2. FPS is a number', /^\d+(\.\d)?$/.test(P.fps) && +P.fps > 0, P.fps);
  ok('2. frame time and 1% low in ms', /frame \d+\.\d ms 1% low \d+\.\d/.test(P.ft), P.ft);
  ok('2. refresh rate (or ?) and the limit', /refresh (\d+ Hz (screen|meas\.)|\? Hz).*vsync on cap off/.test(P.hz), P.hz);
  ok('2. CPU split into update and render', /CPU \d+\.\d update \d+\.\d render \d+\.\d/.test(P.cpu), P.cpu);
  ok('2. GPU time or n/a', /GPU (\d+\.\d ms|n\/a|…)/.test(P.gpu), P.gpu);
  ok('2. a verdict word', /^(Display-limited|Cap-limited|CPU-bound|GPU-bound|CPU-bound\? \(submit\)|Unclear)$/.test(P.v), P.v);
  ok('2. draw calls, triangles, meshes in view', /draws [1-9]\d* tris \d+(\.\d+)?[kM]? meshes [1-9]\d*/.test(P.dc), P.dc);
  ok('2. geometries, textures, programs', /geo [1-9]\d* tex \d+ prog [1-9]\d*/.test(P.mem), P.mem);
  ok('2. monsters (and players online)', /mobs \d+/.test(P.ents), P.ents);
  ok('2. grid and quality', /grid \d+x\d+ gfx \S+/.test(P.grid), P.grid);
  ok('2. the GPU name with ANGLE\'s backend', P.gpun.length > 3 && /SwiftShader|ANGLE|Vulkan|OpenGL/.test(P.gpun), P.gpun);
  ok('2. small, left to right, clear of the minimap (top right) and the player frame (top left)', P.w <= 350 && P.h <= 230 && P.dir === 'ltr' && P.x < 40 && P.y > 150, JSON.stringify({ x: P.x, y: P.y, w: P.w, h: P.h }));
  const hud = await page.evaluate(() => {
    const el = document.getElementById('perfhud'), a = el.getBoundingClientRect(), big = innerWidth * innerHeight * .25, hit = [];
    for (const e of document.querySelectorAll('#hud *, #ui > *:not(#perfhud)')) {
      if (e === el || el.contains(e) || e.contains(el)) continue;
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      if (!r.width || !r.height || r.width * r.height > big || cs.visibility === 'hidden' || +cs.opacity < .05 || e.closest('.hidden,[hidden]')) continue;
      if (r.right > a.left && r.left < a.right && r.bottom > a.top && r.top < a.bottom) hit.push(e.id || e.className || e.tagName);
    }
    return [...new Set(hit)].slice(0, 8);
  });
  ok('2. overlaps none of the HUD\'s blocks', hud.length === 0, hud.join(','));

  // 3. the rules
  const R = await page.evaluate(async () => {
    const { verdict, gpuInfo } = await import('/js/perfhud.js');
    const G = gpuInfo('ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 Ti (0x00002C05) Direct3D11 vs_5_0 ps_5_0, D3D11)'), I = gpuInfo('ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)');
    return {
      display: verdict({ fps: 143.6, ft: 6.96, cpu: 4, gpu: 3, hz: 144 }), display60: verdict({ fps: 60, ft: 16.7, cpu: 3, gpu: 2, hz: 60 }),
      cap: verdict({ fps: 60, ft: 16.7, cpu: 3, gpu: 2, hz: 144, cap: 60 }),
      cpu: verdict({ fps: 72, ft: 13.9, cpu: 8.4, gpu: 3.1, hz: 144 }), gpu: verdict({ fps: 72, ft: 13.9, cpu: 3.5, gpu: 11, hz: 144 }),
      submit: verdict({ fps: 72, ft: 13.9, cpu: 3, gpu: 2, hz: 144 }), unknown: verdict({ fps: 70, ft: 14.3, cpu: 3, gpu: null, hz: 144 }),
      novsync: verdict({ fps: 230, ft: 4.35, cpu: 3.9, gpu: 2, hz: 120, vsync: false }),
      nohzCpu: verdict({ fps: 70, ft: 14.3, cpu: 12, gpu: null, hz: null }), wait: verdict({ fps: 0, ft: 0, cpu: 0 }),
      G, I,
    };
  });
  ok('3. at the screen\'s rate: Display-limited (144 and 60 Hz)', R.display === 'display' && R.display60 === 'display', JSON.stringify(R));
  ok('3. at the frame limit below the screen: Cap-limited', R.cap === 'cap');
  ok('3. 72 FPS on 144 Hz, CPU over the 6.9 ms interval: CPU-bound', R.cpu === 'cpu');
  ok('3. 72 FPS on 144 Hz, GPU over the interval: GPU-bound', R.gpu === 'gpu');
  ok('3. neither over it, GPU low: CPU-bound? (submit); no GPU timer: Unclear', R.submit === 'cpu?' && R.unknown === 'unclear');
  ok('3. V-Sync off, 230 FPS on 120 Hz: not Display-limited but CPU-bound', R.novsync === 'cpu', R.novsync);
  ok('3. no refresh rate: CPU near the frame time is CPU-bound; nothing measured yet: wait', R.nohzCpu === 'cpu' && R.wait === 'wait');
  ok('3. GPU name: "NVIDIA GeForce RTX 5070 Ti", ANGLE D3D11, not integrated', R.G.name === 'NVIDIA GeForce RTX 5070 Ti' && R.G.d3d11 && R.G.angle && !R.G.igpu, JSON.stringify(R.G));
  ok('3. an Intel UHD is flagged as integrated', R.I.igpu && R.I.name === 'Intel(R) UHD Graphics 620', JSON.stringify(R.I));

  // 4. Copy
  await page.click('#perfhud .ph-copy'); await sleep(200);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch((e) => 'ERR ' + e));
  const copied = (await panel(page)).copy;
  ok('4. Copy: the one-line summary on the clipboard, the button says Copied', /^SO perf: \d+(\.\d)? fps \| ft \d+\.\d ms, 1% \d+\.\d \| .*\| cap off \| CPU \d+\.\d \(update .* render .*\) \| GPU .* \| draws \d+/.test(clip) && !clip.includes('\n') && /^(Copied|Copy)$/.test(copied), clip.slice(0, 240) + ' / ' + copied);
  ok('4. a click on Copy is not a click on the world', await page.evaluate(() => !__g.player?.attacking), '');

  if (PSHOT && PSHOT !== '0') { try { await mkdir(PSHOT, { recursive: true }); await sleep(600); await page.screenshot({ path: path.join(PSHOT, 'perf_overlay_en.png') }); console.log('      shot perf_overlay_en.png'); } catch (e) { console.log('      (no shot', String(e.message || e).slice(0, 100) + ')'); } }

  // 5. F3 hides it; the frame limit shows
  await page.keyboard.press('F3'); await frames(page, 3);
  const s1 = await state(page), p1 = await panel(page);
  ok('5. F3 again hides it and stops measuring', !p1.shown && !s1.on, JSON.stringify({ shown: p1.shown, on: s1.on }));
  await page.evaluate(async () => { (await import('/js/prefs.js')).setPref('fpsCap', 60); });
  await page.keyboard.press('F3'); await page.waitForFunction(() => /cap 60/.test(document.querySelector('#perfhud [data-k=hz]')?.textContent || ''), null, { timeout: 60000 }).catch(() => {});
  const p2 = await panel(page);
  ok('5. with a limit of 60 the panel says cap 60', /cap 60/.test(p2.hz) && p2.shown, p2.hz);
  await page.evaluate(async () => { (await import('/js/prefs.js')).setPref('fpsCap', 0); });
  await page.keyboard.press('F3'); await frames(page, 2);

  // 6. Report a bug carries the snapshot (overlay off: the report arms the measuring)
  await page.evaluate(() => { localStorage.removeItem('so-bug-queue'); });
  await page.keyboard.press('Escape'); await page.waitForSelector('#pause [data-a=bug]', { state: 'attached' });
  ok('8. in a browser (no launcher) there is no V-Sync setting', await page.evaluate(() => document.querySelectorAll('#pause [data-a=vsync]').length === 0));
  await page.evaluate(() => document.querySelector('#pause [data-a=bug]').click());
  await page.waitForSelector('#bugrep textarea'); await sleep(1500);
  ok('6. the report arms the measuring with the overlay off', await page.evaluate(async () => { const s = (await import('/js/perfhud.js')).perfState(); return !s.on && s.armed; }));
  for (let i = 0; i < 120 && await page.evaluate(async () => (await import('/js/perfhud.js')).perfState().snap?.v || 'wait') === 'wait'; i++) await sleep(500); // (a few frames measured)
  await page.fill('#bugrep textarea', 'The frame rate drops in the city, testing the perf snapshot.');
  await page.keyboard.press('Control+Enter');
  await page.waitForFunction(() => { try { return JSON.parse(localStorage.getItem('so-bug-queue') || '[]').length > 0 || !!document.querySelector('#bugrep .bugdone:not([hidden])'); } catch { return false; } }, null, { timeout: 30000 });
  await sleep(300);
  const sent = await page.evaluate(() => JSON.parse(localStorage.getItem('so-bug-queue') || '[]').at(-1)?.p_context || null);
  ok('6. the report\'s context has perf (fps, frame / CPU / GPU ms, refresh, draws, verdict) within 120 characters', sent && /^\d+(\.\d)?fps ft\d+\.\d\/\d+\.\d cpu\d+\.\d\(u\d+\.\d r\d+\.\d\) gpu(\d+\.\d|-) (\d+Hz[sm]|\?Hz) cap\d+ dc\d+ tri\S+ \S+/.test(sent.perf) && sent.perf.length <= 120, JSON.stringify(sent));
  ok('6. and the GPU name, beside the old fields (fps, gfx, area, pos)', sent && sent.gpuName?.length > 3 && 'gfx' in sent && 'pos' in sent && 'area' in sent, JSON.stringify(sent));
  ok('campaign: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
  await ctx.close();
});

await section('online', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 30, lang: 'he', label: 'online' });
  page.setDefaultTimeout(120000);
  await quiet(page);
  await page.keyboard.press('F3'); await filled(page); await sleep(300);
  const P = await panel(page);
  ok('7. online (Hebrew): F3 shows the panel, filled, left to right', P?.shown && +P.fps > 0 && /draws [1-9]/.test(P.dc) && P.dir === 'ltr' && P.x < 40, JSON.stringify(P));
  ok('7. Hebrew: the button and the verdict translated, numbers as in English', P.copy === 'העתקה' && /[֐-׿]|CPU|GPU/.test(P.v) && /CPU \d+\.\d update/.test(P.cpu), P.copy + ' / ' + P.v);
  await page.keyboard.press('F3'); await frames(page, 2);
  ok('7. online: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
  await ctx.close();
});

// 8. in the launcher (its soShell stood in): the screen's rate, V-Sync off this run, the setting in Settings > Display
await section('launcher', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.addInitScript(() => {
    window.__vs = [];
    window.soShell = { launcher: true, lang: 'en', mode: 'campaign', version: 'test', session: null, storeSession: () => {}, setFullScreen: async () => {}, isFullScreen: async () => false, onFullScreen: () => {},
      displayHz: async () => 120, vsync: { on: false, want: false }, setVsync: async (v) => { window.__vs.push(v); return { on: false, want: !!v }; } };
  });
  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR launcher', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=campaign&lvl=12&story=ch2&place=elaia&hour=11`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await quiet(page);
  await page.keyboard.press('F3'); await filled(page);
  await page.waitForFunction(() => /120 Hz screen/.test(document.querySelector('#perfhud [data-k=hz]')?.textContent || ''), null, { timeout: 30000 }).catch(() => {});
  const P = await panel(page);
  ok('8. the launcher\'s screen rate and V-Sync OFF on the panel', /refresh 120 Hz screen.* vsync OFF/.test(P.hz), P.hz);
  await page.keyboard.press('F3');
  await page.keyboard.press('Escape'); await page.waitForSelector('#pause [data-a=vsync]', { state: 'attached' });
  const b0 = await page.evaluate(() => { const b = document.querySelector('#pause [data-a=vsync]'), n = document.querySelector('#pause [data-a=vsyncnote]'); return { text: b.textContent, prev: b.previousElementSibling?.dataset.a || b.previousElementSibling?.className, note: n.hidden ? '' : n.textContent }; });
  ok('8. Settings > Display: "Unlimited (no V-Sync)" next to the frame limit, with the tearing note', b0.text === 'Unlimited (no V-Sync)' && /fpsbox/.test(b0.prev) && /* (Roy 05.11: the frame limit is the FPS box now, fpsopts.js) */ /tear/.test(b0.note), JSON.stringify(b0));
  await page.evaluate(() => document.querySelector('#pause [data-a=vsync]').click()); await sleep(200);
  const b1 = await page.evaluate(() => { const b = document.querySelector('#pause [data-a=vsync]'), n = document.querySelector('#pause [data-a=vsyncnote]'); return { text: b.textContent, note: n.hidden ? '' : n.textContent, sent: window.__vs }; });
  ok('8. a click: "V-Sync: On", saved in the launcher, "Applies after restarting the game"', b1.text === 'V-Sync: On' && b1.sent.join() === 'true' && /Applies after restarting the game/.test(b1.note), JSON.stringify(b1));
  ok('8. no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
  await ctx.close();
});
await browser.close(); srv.close();
const { pass, fail } = tally();
console.log(`PERF HUD: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
