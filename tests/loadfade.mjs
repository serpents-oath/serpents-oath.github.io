// Roy 19.11 ("rather not see a loading screen; I prefer FADE OUT + FADE IN"): entering the world from the home screen fades
// it out to black (no loading screen), the world loads under the black veil, a long load shows only a small green serpent
// chasing its own tail in the bottom-right corner (Roy 19.11), and once the world's first frame is drawn the veil lifts and the game fades in from black. Headless Chromium:
//   campaign  New Game on a fresh home screen: the veil fades in over the home screen (the home still under it), no old
//             loading box, the serpent after 2.5 s (spinning on the compositor: transform/opacity only, infinite), the veil gone when play starts with the view still black (fadeV), the fade
//             in is the game's fade over 0.6 s (set as the veil lifts). SHEET=<path.jpg> also writes a sheet: five frames,
//             then a close-up of the corner and of the serpent at four rotation phases.
//   devstart  a dev start past the prologue (?play=1&story=ch2, no home screen): the veil is black at once and lifts the same way,
//             the fade in 0.6 s
//   PORT=9483 node tests/loadfade.mjs [campaign|devstart]     (serves this folder itself on PORT)
// Prints one line per check and "LOADFADE: n passed, m failed"; exits 1 on any failure.
import { serve, ROOT, ok, tally, sleep } from './jobs_testkit.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
const PW = process.env.PW_CORE || '/opt/node-tools/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9483);
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const server = await serve(ROOT, PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

// watches the veil from before the page's scripts: its opacity, the old box, the serpent, and the game's fade, on every frame
const PROBE = () => {
  const L = window.__lf = { box: false, firstVeil: null, black: null, hintOn: null, playAt: null, veilAtPlay: null, fadeAtReveal: null, revealAt: null, fadeDone: null, titleUnder: false, veilAtTitleGone: null, gRevealT: null, gFadeT: null };
  // (a MutationObserver sees the veil and the home screen come and go at once, even on a machine too busy to draw)
  addEventListener('DOMContentLoaded', () => {
    let hadTitle = false;
    new MutationObserver(() => {
      const v = document.getElementById('loading'), ti = document.getElementById('title'), now = performance.now();
      if (ti) hadTitle = true;
      if (v && L.firstVeil == null) { L.firstVeil = now; L.titleUnder = !!ti; if (+getComputedStyle(v).opacity >= .999) L.black = now; v.addEventListener('transitionend', () => { L.black ??= performance.now(); }); }
      if (v && v.querySelector('.ld-box')) L.box = true;
      if (hadTitle && !ti && L.veilAtTitleGone == null && L.firstVeil != null) L.veilAtTitleGone = v ? +getComputedStyle(v).opacity : 0;
      if (!v && L.firstVeil != null && L.revealAt == null) { L.revealAt = now; L.fadeAtReveal = window.__g?.fadeV; L.gRevealT = window.__g?.time; queueMicrotask(() => { L.fadeSecs = +(1 / window.__g.fadeSpeed).toFixed(2); L.fadeTo = window.__g.fadeTarget; }); }
    }).observe(document.body, { childList: true, subtree: true });
  });
  const tick = () => {
    const g = window.__g, v = document.getElementById('loading'), now = performance.now();
    if (v) {
      if (L.black == null && L.firstVeil != null && +getComputedStyle(v).opacity >= .999) L.black = now;
      const d = v.querySelector('.ld-snake');
      if (d && +getComputedStyle(d).opacity > .05 && L.hintOn == null) {
        L.hintOn = now; const b = d.parentElement.getBoundingClientRect(); // (its box, not the turning ring's: a turned square's bounds grow)
        L.snake = { w: Math.round(b.width), h: Math.round(b.height), right: Math.round(innerWidth - b.right), bottom: Math.round(innerHeight - b.bottom), html: d.outerHTML,
          anims: d.getAnimations().map((a) => ({ name: a.animationName, iter: a.effect.getTiming().iterations, state: a.playState, props: [...new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k).filter((x) => !['offset', 'easing', 'composite', 'computedOffset'].includes(x))))] })) };
      }
    }
    if (g?.state === 'play' && L.playAt == null) { L.playAt = now; L.veilAtPlay = !!v; }
    if (L.revealAt != null && L.fadeDone == null && g?.fadeV < .02) { L.fadeDone = now; L.gFadeT = g.time; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

async function open(q) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.addInitScript(PROBE);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e.stack || e).slice(0, 300)));
  await page.goto(`http://localhost:${PORT}/index.html?${q}`, { timeout: 300000 });
  return { ctx, page };
}
const result = (page) => page.evaluate(() => { const L = __lf, r = (x) => (x == null ? null : Math.round(x)); return { ...L, toBlack: r(L.black - L.firstVeil), hintAfter: r(L.hintOn - L.firstVeil), loadMs: r(L.revealAt - L.black), fadeIn: r(L.fadeDone - L.revealAt), fadeSecs: L.fadeSecs, fadeTo: L.fadeTo, fadeInGame: L.gFadeT != null && L.gRevealT != null ? +(L.gFadeT - L.gRevealT).toFixed(2) : null, firstVeil: r(L.firstVeil) }; });

if (want('campaign')) {
  const { ctx, page } = await open('lang=en&nohow=1');
  await page.evaluate(() => localStorage.clear()); await page.reload({ timeout: 300000 });
  await page.waitForSelector('#title [data-a=new]', { timeout: 300000 }); await sleep(2500);
  const frames = [];
  const grab = async (label) => { try { frames.push({ label, b: await page.screenshot({ type: 'jpeg', quality: 80, timeout: 120000 }) }); } catch (e) { console.log('  (no frame', label, ')'); } };
  if (process.env.SHEET) await grab('home screen');
  await page.click('#title [data-a=new]');
  await page.click('.dcard[data-tier=hero]'); await page.click('.dgo'); await page.click('[data-a=dyes]'); // (Roy 03.12: New Game now asks the permanent difficulty first)
  if (process.env.SHEET) { await sleep(170); await grab('fade out'); }
  await page.waitForFunction(() => __lf.hintOn != null || __g.state === 'play', null, { timeout: 600000, polling: 100 });
  if (process.env.SHEET) { await sleep(600); await grab('loading: black, the serpent'); }
  await page.waitForFunction(() => __lf.revealAt != null, null, { timeout: 900000, polling: 50 });
  if (process.env.SHEET) { await page.waitForFunction(() => __g.fadeV < .55, null, { timeout: 600000, polling: 16 }); await grab('fade in'); }
  await page.waitForFunction(() => __lf.fadeDone != null, null, { timeout: 900000, polling: 50 });
  if (process.env.SHEET) { await sleep(400); await grab('the world'); }
  const R = await result(page); console.log('  campaign:', JSON.stringify({ ...R, snake: R.snake && { ...R.snake, html: undefined } }));
  ok('campaign: the veil fades in over the home screen (the home still under it), and the home goes only once it is black', R.titleUnder && R.veilAtTitleGone >= .99, { under: R.titleUnder, atGone: R.veilAtTitleGone });
  ok('campaign: a fade to black (0.4 s; not instant; wall time on a loaded machine can run long)', R.toBlack >= 250 && R.toBlack < 15000, R.toBlack);
  ok('campaign: no loading screen (no box, bar or words)', !R.box);
  ok('campaign: a long load shows the serpent, not before ~2.5 s', R.hintAfter == null ? R.loadMs < 2500 : R.hintAfter >= 2400, R.hintAfter);
  const S = R.snake || {}, spin = (S.anims || []).find((a) => /spin/.test(a.name));
  ok('campaign: the serpent is small, in the bottom-right corner', S.w <= 40 && S.h <= 40 && S.right < 60 && S.bottom < 60, { w: S.w, h: S.h, right: S.right, bottom: S.bottom });
  ok('campaign: it spins forever, animating only transform and opacity (the compositor keeps it turning while the game loads)', !!spin && spin.iter === Infinity && spin.state === 'running' && (S.anims || []).every((a) => a.props.every((x) => x === 'transform' || x === 'opacity')), S.anims);
  ok('campaign: it is crisp pixel art (an SVG of squares, crispEdges), green, with its red tongue', /shape-rendering="crispEdges"/.test(S.html || '') && /#56c051/.test(S.html || '') && /#e8604f/.test(S.html || ''));
  ok('campaign: the veil is gone when play starts, and the view is black then (the fade in starts from black)', R.veilAtPlay === false && R.fadeAtReveal >= .95, { veil: R.veilAtPlay, fade: R.fadeAtReveal });
  // (a new journey: the prologue's opening (opening.js) sets its own fade in, 0.8 s, as it always did over startGame's)
  ok('campaign: the view fades in from black to clear (the prologue\'s own 0.8 s fade on a new journey; wall time here: ' + R.fadeIn + ' ms)', R.fadeTo === 0 && [.6, .8].includes(R.fadeSecs) && R.fadeDone != null, { to: R.fadeTo, secs: R.fadeSecs });
  if (process.env.SHEET && frames.length) {
    const dir = path.join(os.tmpdir(), 'loadfade-' + process.pid); mkdirSync(dir, { recursive: true });
    frames.forEach((f, i) => writeFileSync(path.join(dir, `f${i}.jpg`), f.b));
    // the close-up: the serpent drawn large at four phases of its turn (the same SVG the page showed)
    if (S.html) {
      const cp = await browser.newPage({ viewport: { width: 1040, height: 280 } });
      await cp.setContent(`<body style="margin:0;background:#000;display:flex;gap:40px;padding:30px 40px">${[0, 90, 180, 270].map((r) => `<div style="width:220px;height:220px;transform:rotate(${r}deg)">${S.html.replace(/class="ld-snake"/, 'style="width:100%;height:100%"')}</div>`).join('')}</body>`);
      writeFileSync(path.join(dir, 'close.png'), await cp.screenshot()); await cp.close();
    }
    execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image, ImageDraw
fs = sys.argv[2:]; labels = ${JSON.stringify(frames.map((f) => f.label))}
W = 480; ims = [Image.open(f).convert('RGB').resize((W, W * 9 // 16)) for f in fs]
H = ims[0].height + 28; sheet = Image.new('RGB', (W * len(ims) + 8 * (len(ims) - 1), H), (24, 20, 26))
d = ImageDraw.Draw(sheet)
for i, im in enumerate(ims):
  x = i * (W + 8); sheet.paste(im, (x, 28)); d.text((x + 6, 8), f'{i + 1}. ' + labels[i], fill=(232, 217, 181))
import os
cl = os.path.join(os.path.dirname(fs[0]), 'close.png')
if os.path.exists(cl):
  a = ims[2]; full = Image.open(fs[2]).convert('RGB'); fw, fh = full.size
  corner = full.crop((fw - 200, fh - 120, fw, fh)).resize((600, 360), Image.NEAREST)
  close = Image.open(cl).convert('RGB'); close = close.resize((close.width * 360 // close.height, 360))
  big = Image.new('RGB', (sheet.width, H + 28 + 360 + 8), (24, 20, 26)); big.paste(sheet, (0, 0)); d = ImageDraw.Draw(big)
  d.text((6, H + 12), 'the corner of frame 3, x3', fill=(232, 217, 181)); big.paste(corner, (0, H + 36))
  d.text((620, H + 12), 'the serpent close up, four phases of its turn (clockwise: the head chases the tail)', fill=(232, 217, 181)); big.paste(close, (620, H + 36))
  sheet = big
sheet.save(sys.argv[1], quality=88)
`, process.env.SHEET, ...frames.map((_, i) => path.join(dir, `f${i}.jpg`))]);
    console.log('  sheet', process.env.SHEET);
  }
  await ctx.close();
}
if (want('devstart')) {
  const { ctx, page } = await open('play=1&story=ch2&lang=en&nohow=1&nosave=1'); // (a journey past the prologue: no opening scene sets its own fade)
  await page.waitForFunction(() => window.__lf?.fadeDone != null, null, { timeout: 900000, polling: 100 });
  const R = await result(page); console.log('  devstart:', JSON.stringify({ ...R, snake: R.snake && { ...R.snake, html: undefined } }));
  ok('devstart: black at once (nothing to fade from), no loading box', R.toBlack != null && R.toBlack < 100 && !R.box, R.toBlack);
  ok('devstart: the veil lifts on a black view, then the 0.6 s fade in', R.veilAtPlay === false && R.fadeAtReveal >= .95 && R.fadeTo === 0 && R.fadeSecs === .6, { fade: R.fadeAtReveal, secs: R.fadeSecs });
  await ctx.close();
}

await browser.close(); server.close();
const { pass, fail } = tally();
console.log(`LOADFADE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
