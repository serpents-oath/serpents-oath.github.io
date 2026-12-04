// Roy 19.11 ("while the game loads after choosing a character, the music gets stuck"): the music keeps playing smoothly while
// the world is built. Runs the real game in headless Chromium and watches the music scheduler (audio.js _sched) through an
// enter-world load: how far behind the AudioContext clock the playing song's next note ever fell (an underrun: the time the
// music had nothing scheduled, heard as a stall), the resyncs (a jump after a long stall), and the longest main-thread task.
//   campaign  the home screen's song plays; New Game is clicked; the world loads (a fresh player, slot 1)
//   online    the online dev start (?mode=online&play=1, the in-page stand-in server); the select screen's song ('home') is
//             started as the load begins (the real flow: the select's music goes on under the loading screen)
// Also prints aheadMs: the main-thread cost of laying the song down ahead (audio.js setAhead).
//   PORT=9481 node tests/loadmusic.mjs [campaign|online]     (serves this folder itself on PORT)
// Pass: no underrun over 30 ms, no note scheduled late, and no resync from the start of the load until 3 s after the world is up.
// Prints one line per check and "LOADMUSIC: n passed, m failed"; exits 1 on any failure.
import { serve, ROOT, ok, tally, sleep } from './jobs_testkit.mjs';
const PW = process.env.PW_CORE || '/opt/node-tools/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9481);
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const server = await serve(ROOT, PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

// installed before the page's own scripts: wraps the engine's scheduler as soon as it exists and logs every underrun
const PROBE = (startSong) => {
  const L = window.__lm = { under: [], resync: 0, long: [], loadAt: null, playAt: null, song: null };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) L.long.push({ at: e.startTime, ms: e.duration }); }).observe({ entryTypes: ['longtask'] }); } catch (e) { /* no longtask */ }
  const iv = setInterval(() => {
    const g = window.__g, A = g?.audio;
    if (A && A.ctx && !A.__probed) {
      A.__probed = true; const s0 = A._sched.bind(A), a0 = A.setAhead?.bind(A);
      const inWin = () => L.loadAt != null && (L.playAt == null || performance.now() < L.playAt + 3000);
      for (const k of ['_note', '_drum']) { const f0 = A[k].bind(A), ti = k === '_note' ? 2 : 2; A[k] = function (...a) { if (inWin() && a[ti] < this.ctx.currentTime - .005) L.late = (L.late || 0) + 1; return f0(...a); }; }
      if (a0) A.setAhead = function (x) { const t = performance.now(); const r = a0(x); if (x) L.aheadMs = Math.max(L.aheadMs || 0, performance.now() - t); return r; };
      A._sched = function (s, now, h) {
        if (s === this.song && L.loadAt != null && (L.playAt == null || performance.now() < L.playAt + 3000)) {
          const u = now - s.next; if (u > 0) L.under.push({ song: s.name, u: +u.toFixed(3), st: g.state }); if (u > .5) L.resync++;
        }
        return s0(s, now, h);
      };
    }
    if (g && g.state === 'loading' && L.loadAt == null) { L.loadAt = performance.now(); if (startSong) A.play(startSong, { fade: 2.5 }); L.song = startSong || A.current; }
    if (g && g.state === 'play' && L.loadAt != null && L.playAt == null) L.playAt = performance.now();
    if (L.playAt != null && performance.now() > L.playAt + 3500) clearInterval(iv);
  }, 5);
};

async function run(tag, url, startSong, before) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.addInitScript(PROBE, startSong);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', tag, String(e.stack || e).slice(0, 300)));
  await page.goto(`http://localhost:${PORT}/index.html?${url}`, { timeout: 300000 });
  if (before) await before(page);
  await page.waitForFunction(() => window.__lm?.playAt != null && performance.now() > __lm.playAt + 3600, null, { timeout: 900000, polling: 200 });
  const R = await page.evaluate(() => {
    const L = __lm, maxU = L.under.reduce((m, x) => Math.max(m, x.u), 0), inLoad = L.long.filter((x) => x.at >= L.loadAt - 50 && x.at <= L.playAt + 3000);
    return { song: L.song, loadSecs: +((L.playAt - L.loadAt) / 1000).toFixed(1), maxUnder: maxU, under: L.under.filter((x) => x.u > .03).length, resync: L.resync, late: L.late || 0,
      longest: Math.round(inLoad.reduce((m, x) => Math.max(m, x.ms), 0)), longTasks: inLoad.length, aheadMs: L.aheadMs != null ? +L.aheadMs.toFixed(1) : null, ahead: __g.audio.ahead ?? null, ctx: __g.audio.ctx.state };
  });
  console.log(`  ${tag}:`, JSON.stringify(R));
  ok(`${tag}: the audio clock ran through the load (${R.ctx})`, R.ctx === 'running', R.ctx);
  ok(`${tag}: '${R.song}' never ran dry while the world loaded (worst underrun ${Math.round(R.maxUnder * 1000)} ms, longest main-thread task ${R.longest} ms)`, R.maxUnder <= .03 && R.under === 0, R);
  ok(`${tag}: no resync (a jump after a stall)`, R.resync === 0, R.resync);
  ok(`${tag}: no note or drum hit was scheduled after its time had passed (${R.late})`, R.late === 0, R.late);
  await ctx.close();
}

if (want('campaign')) await run('campaign', 'lang=en&nohow=1', null, async (page) => {
  await page.evaluate(() => localStorage.clear()); await page.reload({ timeout: 300000 });
  await page.waitForSelector('#title [data-a=new]', { timeout: 300000 });
  await page.waitForFunction(() => __g.audio.current && __g.audio.ctx?.state === 'running' && __g.audio.ctx.currentTime > 2, null, { timeout: 120000 });
  await sleep(1500);
  await page.click('#title [data-a=new]');
  await page.click('.dcard[data-tier=hero]'); await page.click('.dgo'); await page.click('[data-a=dyes]'); // (Roy 03.12: New Game now asks the permanent difficulty first)
});
if (want('online')) await run('online', 'mode=online&play=1&lang=en&nohow=1&nosave=1', 'home');

await browser.close(); server.close();
const { pass, fail } = tally();
console.log(`LOADMUSIC: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
