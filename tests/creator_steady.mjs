// BETA ONLINE, the character creator held steady and sharp (Roy 31.10, js/online/creator.js, sanctuary.js heroStage, style.css):
//   1. "it still flickers and blinks every time you click any option": a click on any option (body, hairstyle, hair colour,
//      skin, eyes, eye colour, clothes, weapon, the body back) changes the look in place: the window, the hero's stage and
//      its canvas stay the same elements, the window never fades or slides (its opening played once), every frame drawn
//      round the click (requestAnimationFrame) shows the whole hero (no empty, dark or bright frame); after the warm-up no
//      click compiles a shader (no stall)
//   2. "switch to male and the character and the screen become darker / more red, and it stays": male <-> female toggles
//      leave the harbour, the temple and the hero exactly as they were (colour histogram); with the world clock running
//      (no forced hour), the stage keeps its hour while the creator is open, and catches up on the way back; the hero is
//      lit with the hour's colour cast mostly taken off (at dusk and at night it is not red-dominated)
//   3. "a bit less wide": the window is narrower than before (404 -> 360), nothing in it clipped or scrolled sideways,
//      every row on at most two lines; he / en / es all the same LTR layout
//   4. "sharper, more 4K": the preview's canvas holds the screen's own pixels (css size x stage scale x devicePixelRatio),
//      the hero rendered at twice that (supersampled); the draw time is printed
// No server: the sanctuary is opened with a stand-in client (as tests/creator_looks.mjs does).
//   PORT=9861 node tests/creator_steady.mjs           (SHOTS=<dir> saves pictures)
// Prints one line per check and "CREATOR STEADY: n passed, m failed"; exits 1 on any failure.
import { mkdir } from 'node:fs/promises';
import { serve, browserUp, sleep, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9861), SHOTS = process.env.SHOTS || '';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
if (SHOTS) await mkdir(SHOTS, { recursive: true });

// the sanctuary with a stand-in client, the creator opened. hour: forced, or clock: true for a stand-in world clock whose
// hour the test moves (window.__H)
async function open({ lang = 'en', w = 1920, h = 1080, dpr = 1, hour = 10, clock = false, live = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(180000); // (software GL on a busy machine: a click can wait on a long frame)
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mode=online&lang=${lang}&hour=${hour}&warm=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => document.querySelector('#title'), null, { timeout: 120000 });
  await page.evaluate(async ({ hour, clock, live }) => {
    const S = await import('/js/online/sanctuary.js'), ui = document.getElementById('ui');
    for (const t of [...document.querySelectorAll('#title')]) t.remove();
    window.__H = hour;
    const client = { user: { id: 'u-test', username: 'Tester' }, select: async () => [], rpc: async () => 'AVAILABLE', signOut: async () => {} };
    window.__san = S.openSanctuary(ui, { client, still: !live, ...(clock ? { clock: { synced: true, sync: async () => true, hour: () => window.__H } } : { hour }) });
  }, { hour, clock, live });
  await page.waitForSelector('#title.sanct .splace[data-slot="0"]', { timeout: 60000 });
  for (let i = 0; i < 3 && !(await page.$('#title .cpanel')); i++) { await page.click('#title .splace[data-slot="0"]'); await sleep(300); }
  await page.waitForSelector('#title .cpanel', { timeout: 15000 });
  await sleep(1200);
  return { ctx, page, errors };
}
const warmed = (page) => page.waitForFunction(() => document.querySelector('#title .creator').__warm() === 0, null, { timeout: 900000, polling: 1000 });
// the preview canvas now: the hero's pixels (opaque), their mean colour and a 16-bin luminance histogram
const HERO = `(() => { const c = document.querySelector('#title .cprev'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0; const s = [0, 0, 0], hist = new Array(16).fill(0);
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { n++; s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; hist[Math.min(15, (.299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]) >> 4)]++; }
  const m = s.map((v) => v / Math.max(1, n)); return { n, frac: n / (c.width * c.height), rgb: m.map((v) => +v.toFixed(1)), lum: +(.299 * m[0] + .587 * m[1] + .114 * m[2]).toFixed(1), hist: hist.map((v) => v / Math.max(1, n)) }; })()`;
// the harbour and the temple (their canvases): mean colour and histogram
const STAGE = `(() => { const out = {}; for (const k of ['sea', 'ktemple']) { const c = document.querySelector('#title .' + k), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  const s = [0, 0, 0], hist = new Array(16).fill(0), n = d.length / 4; for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; hist[(.299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]) >> 4]++; }
  out[k] = { rgb: s.map((v) => +(v / n).toFixed(2)), hist: hist.map((v) => v / n) }; } return out; })()`;
const l1 = (a, b) => a.reduce((t, v, i) => t + Math.abs(v - b[i]), 0);
const pick = (page, row, v) => page.click(`#title .chip[data-row=${row}][data-v=${v}]`);

// ======================================================== 1. no flicker: every option, frame by frame
{
  const { ctx, page, errors } = await open({ hour: 10 });
  await warmed(page);
  await sleep(1500);
  const ids = await page.evaluate(() => { const b = document.querySelector('#title .creator'); window.__nodes = [b.querySelector('.cpanel'), b.querySelector('.cstage'), b.querySelector('.cprev'), b.querySelector('.crows')]; return window.__nodes.length; });
  await page.evaluate(`window.__progs = () => document.querySelector('#title .creator').__hs.R.renderer.info.programs.length; window.__p0 = __progs();
    window.__rec = null; (function tick() { requestAnimationFrame(tick); if (!__rec) return; const p = document.querySelector('#title .cpanel'), cs = getComputedStyle(p);
      __rec.push({ ...${HERO}, op: +cs.opacity, tf: cs.transform, anim: p.getAnimations().length }); })();`);
  const CL = [['body', 'm'], ['hair', 'm_curls'], ['hair_color', 'auburn'], ['skin', 'skin_3'], ['eyes', 'narrow'], ['eye_color', 'green'], ['outfit', 'm_dark_chiton'], ['weapon', 'spear'], ['outfit', 'm_leather_chiton'], ['weapon', 'axe'], ['body', 'f'], ['hair', 'f_loose'], ['skin', 'skin_1']];
  for (const [row, v] of CL) {
    const before = await page.evaluate(HERO);
    await page.evaluate(() => { window.__rec = []; });
    await sleep(200);
    const t0 = Date.now(); await pick(page, row, v); const ms = Date.now() - t0;
    await sleep(900); await page.waitForFunction(() => __rec.length >= 6, null, { timeout: 120000 }); // (at least a few frames after it, however slow the machine)
    const rec = await page.evaluate(() => { const r = __rec; window.__rec = null; return r; });
    const after = await page.evaluate(HERO);
    const lo = Math.min(before.lum, after.lum) - 10, hi = Math.max(before.lum, after.lum) + 10, nMin = Math.min(before.n, after.n) * .85;
    const bad = rec.filter((f) => f.n < nMin || f.lum < lo || f.lum > hi);
    const panel = rec.filter((f) => f.op !== 1 || (f.tf !== 'none' && f.tf !== 'matrix(1, 0, 0, 1, 0, 0)') || f.anim);
    ok(`1. ${row} -> ${v}: ${rec.length} frames round the click, the whole hero in each (no empty, dark or bright frame), the window steady (no fade, no slide)`,
      rec.length >= 3 && !bad.length && !panel.length && after.n > 0, { frames: rec.length, lum: [before.lum, after.lum], bad: bad.slice(0, 3).map((f) => [f.n, f.lum]), panel: panel.slice(0, 2).map((f) => [f.op, f.tf, f.anim]), clickMs: ms });
  }
  const same = await page.evaluate(() => { const b = document.querySelector('#title .creator'); const now = [b.querySelector('.cpanel'), b.querySelector('.cstage'), b.querySelector('.cprev'), b.querySelector('.crows')]; return now.every((x, i) => x === __nodes[i] && x.isConnected); });
  ok('1. the window, the hero\'s stage, its canvas and the rows are the same elements after all the clicks (nothing written anew)', ids === 4 && same);
  const progs = await page.evaluate(() => [__p0, __progs()]);
  ok('1. after the warm-up, no click compiled a shader (no stall in the frame of a click)', progs[0] === progs[1], progs);
  const st = await page.evaluate(() => { const b = document.querySelector('#title .creator'); return { a: b.__st.a, sel: [...b.querySelectorAll('.chip.on')].map((c) => c.dataset.row + '=' + c.dataset.v), focus: document.activeElement?.className }; });
  ok('1. the marks follow the look (each row\'s chosen chip is the look\'s), the focus on the row last clicked', st.sel.length === 8 && st.sel.every((s) => { const [k, v] = s.split('='); return st.a[k] === v; }) && /crow/.test(st.focus), st);
  // the keys too: left / right on a row changes it in place
  await page.evaluate(() => document.querySelector('#title .crow[data-row=hair_color]').focus());
  await page.evaluate(() => { window.__rec = []; });
  for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowRight'); await sleep(250); }
  await page.waitForFunction(() => __rec.length >= 4, null, { timeout: 120000 });
  const rk = await page.evaluate(() => { const r = __rec; window.__rec = null; return r; });
  ok('1. the arrow keys on a row: the same, the hero whole in every frame, the window steady', rk.length >= 3 && rk.every((f) => f.n > 0 && f.op === 1 && !f.anim), rk.length);
  ok('1. no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
}

// ======================================================== 2. the male switch leaves no tone behind
for (const hour of [10, 19, 22]) {
  const { ctx, page, errors } = await open({ hour, live: false });
  const s0 = await page.evaluate(STAGE), h0 = await page.evaluate(HERO);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/steady-${hour}-f.png` });
  await pick(page, 'body', 'm'); await sleep(600);
  const hm = await page.evaluate(HERO), sm = await page.evaluate(STAGE);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/steady-${hour}-m.png` });
  for (const b of ['f', 'm', 'f', 'm', 'f']) { await pick(page, 'body', b); await sleep(300); }
  await sleep(600);
  const s1 = await page.evaluate(STAGE), h1 = await page.evaluate(HERO);
  const stageSame = ['sea', 'ktemple'].every((k) => l1(s0[k].rgb, s1[k].rgb) < .5 && l1(s0[k].hist, s1[k].hist) < .01 && l1(s0[k].rgb, sm[k].rgb) < .5);
  ok(`2. ${hour}h: the harbour and the temple are the same before, with the man and after six male <-> female switches`, stageSame, { s0: s0.ktemple.rgb, sm: sm.ktemple.rgb, s1: s1.ktemple.rgb });
  ok(`2. ${hour}h: back to the woman, the hero is as she was (colour and histogram)`, l1(h0.rgb, h1.rgb) < 4 && l1(h0.hist, h1.hist) < .06 && Math.abs(h0.n - h1.n) < h0.n * .02, { h0: h0.rgb, h1: h1.rgb, hist: +l1(h0.hist, h1.hist).toFixed(3) });
  ok(`2. ${hour}h: the hero is lit without the hour's red cast (red at most 1.35x green, both bodies)`, h0.rgb[0] / h0.rgb[1] <= 1.35 && hm.rgb[0] / hm.rgb[1] <= 1.35, { f: h0.rgb, m: hm.rgb });
  ok(`2. ${hour}h: no page errors`, !errors.length, errors.slice(0, 2));
  await ctx.close();
}
{ // the world clock running (no forced hour): the stage holds its hour while creating
  const { ctx, page, errors } = await open({ hour: 16, clock: true, live: true });
  const s0 = await page.evaluate(STAGE), h0 = await page.evaluate(HERO);
  await page.evaluate(() => { window.__H = 19.5; }); // (the world's hour moves on: ~3 game hours in 30 s)
  await pick(page, 'body', 'm'); await sleep(2000); await pick(page, 'body', 'f');
  await sleep(31500);
  const s1 = await page.evaluate(STAGE), h1 = await page.evaluate(HERO);
  ok('2. clock running: 30 s on and the hour 3.5 game hours later, the harbour and the temple keep the creator\'s hour', ['sea', 'ktemple'].every((k) => l1(s0[k].rgb, s1[k].rgb) < 1.5), { s0: s0.ktemple.rgb, s1: s1.ktemple.rgb });
  ok('2. clock running: the hero keeps its light (luminance within 6)', Math.abs(h0.lum - h1.lum) < 6, [h0.lum, h1.lum]);
  await page.keyboard.press('Escape'); await sleep(1500);
  const s2 = await page.evaluate(STAGE);
  ok('2. clock running: back on the select, the hour catches up (the temple at dusk now)', l1(s0.ktemple.rgb, s2.ktemple.rgb) > 3, { s0: s0.ktemple.rgb, s2: s2.ktemple.rgb });
  ok('2. clock running: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
}

// ======================================================== 3. narrower, nothing clipped, one layout in every language
const lay = {};
for (const lang of ['en', 'he', 'es']) {
  const { ctx, page, errors } = await open({ lang, w: 1280, h: 720, live: false });
  for (const b of ['f', 'm']) {
    if (b === 'm') { await pick(page, 'body', 'm'); await sleep(400); }
    const v = await page.evaluate(() => {
      const P = document.querySelector('#title .cpanel'), pr = P.getBoundingClientRect(), k = pr.width / P.offsetWidth;
      const clipped = [...P.querySelectorAll('.clab, .chip, .cnow, .wdesc, .gw-title, .csub, .cbk, .cbtn, .ckeys .hint, .nstat, .fld > span')].filter((e) => e.offsetParent && (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > pr.right + .5 || e.getBoundingClientRect().left < pr.left - .5)).map((e) => e.className + ':' + e.textContent.trim().slice(0, 20));
      const rows = [...P.querySelectorAll('.crow')].map((r) => { const lab = r.querySelector('.clab').getBoundingClientRect(), ch = [...r.querySelectorAll('.chip')].map((c) => c.getBoundingClientRect()); const lines = new Set(ch.map((c) => Math.round(c.top))).size; return { k: r.dataset.row, lines, labLeft: lab.left < ch[0].left }; });
      const body = P.querySelector('.cbody');
      return { w: P.offsetWidth, left: Math.round(pr.left), right: Math.round(pr.right), k, clipped, rows, hscroll: body.scrollWidth > body.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth, dir: getComputedStyle(P).direction, h: P.offsetHeight };
    });
    lay[lang + b] = v;
    ok(`3. ${lang} ${b}: the window is narrower (${v.w} px of the stage, was 404), no text clipped or out of it, no sideways scroll`, v.w <= 365 && v.w >= 330 && !v.clipped.length && !v.hscroll, { w: v.w, clipped: v.clipped, hscroll: v.hscroll });
    ok(`3. ${lang} ${b}: every row on at most two lines, its name on the left (LTR in every language), shorter than the screen`, v.rows.every((r) => r.lines <= 2 && r.labLeft) && v.dir === 'ltr' && v.h < 720 - 40, v.rows.filter((r) => r.lines > 2 || !r.labLeft));
  }
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/steady-panel-${lang}.png` });
  ok(`3. ${lang}: no page errors`, !errors.length, errors.slice(0, 2));
  await ctx.close();
}
ok('3. the window stands in the same place in he, en and es', ['he', 'es'].every((l) => lay[l + 'f'].left === lay.enf.left && lay[l + 'f'].right === lay.enf.right), Object.fromEntries(Object.entries(lay).map(([k, v]) => [k, [v.left, v.right]])));

// ======================================================== 4. sharper: the screen's own pixels, supersampled
for (const [w, h, dpr] of [[1920, 1080, 1], [2560, 1440, 1], [1280, 720, 2]]) {
  const { ctx, page, errors } = await open({ w, h, dpr, live: true });
  await sleep(800);
  const v = await page.evaluate(() => {
    const b = document.querySelector('#title .creator'), c = b.querySelector('.cprev'), r = c.getBoundingClientRect(), gl = b.__hs.R.renderer.domElement;
    b.__st.hold = true; const t0 = performance.now(); for (let i = 0; i < 10; i++) b.__step(1 / 30); const ms = (performance.now() - t0) / 10; b.__st.hold = false;
    return { canvas: [c.width, c.height], css: [r.width, r.height], dpr: devicePixelRatio, gl: [gl.width, gl.height], ms: +ms.toFixed(1), ir: getComputedStyle(c).imageRendering };
  });
  const want = v.css.map((x) => x * v.dpr);
  ok(`4. ${w}x${h} @${dpr}: the preview holds the screen's pixels (${v.canvas.join('x')} for ${want.map(Math.round).join('x')}), drawn at ${v.gl.join('x')} (up to 2x within the 2.4 M pixel budget, at least 1.3x, filtered down; Roy 2.11 the hero larger); ${v.ms} ms a frame here (software GL)`,
    v.canvas.every((x, i) => Math.abs(x - want[i]) <= 1.5) && v.gl.every((x, i) => x <= v.canvas[i] * 2 + 2 && x >= v.canvas[i] * 1.3) && v.gl[0] * v.gl[1] <= 2.41e6 + 4 * (v.gl[0] + v.gl[1]) && v.ir === 'auto', v);
  if (SHOTS && dpr === 1 && w === 1920) await page.screenshot({ path: `${SHOTS}/steady-sharp-1920.png` });
  ok(`4. ${w}x${h} @${dpr}: no page errors`, !errors.length, errors.slice(0, 2));
  await ctx.close();
}

console.log(`CREATOR STEADY: ${pass} passed, ${fail} failed`);
await browser.close(); srv.close();
process.exit(fail ? 1 : 0);
