// Pictures for tests/creator_steady.mjs (Roy 31.10): the creator before (BEFORE=<a tree of master>) and after (this tree), at
// 1920 x 1080 with the world clock running as in the game: the woman, the man, the woman again after toggling (30 s on: the
// world's hour has moved 3 game hours), the window, and the hero close up (sharpness).
//   BEFORE=/path/to/master OUT=<dir> node tests/creator_steady_shots.mjs      (each picture written once: an existing one is kept)
import { writeFile, mkdir } from 'node:fs/promises';
import { serve, browserUp, sleep, ROOT } from './jobs_testkit.mjs';

const OUT = process.env.OUT || '/tmp/creator-shots', BEFORE = process.env.BEFORE, P0 = +(process.env.PORT || 9871);
await mkdir(OUT, { recursive: true });
const browser = await browserUp();
const save = async (name, buf) => { try { await writeFile(`${OUT}/${name}`, buf, { flag: 'wx' }); console.log('shot', name); } catch (e) { console.log('kept', name, e.code); } };

async function run(tag, root, port) {
  const srv = await serve(root, port);
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(240000);
  await page.goto(`http://localhost:${port}/index.html?mode=online&lang=en&warm=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => document.querySelector('#title'), null, { timeout: 120000 });
  await page.evaluate(async () => {
    const S = await import('/js/online/sanctuary.js'), ui = document.getElementById('ui');
    for (const t of [...document.querySelectorAll('#title')]) t.remove();
    window.__H = 17.2;
    window.__san = S.openSanctuary(ui, { client: { user: { id: 'u' }, select: async () => [], rpc: async () => 'AVAILABLE', signOut: async () => {} }, clock: { synced: true, sync: async () => true, hour: () => window.__H } });
  });
  await page.waitForSelector('#title.sanct .splace[data-slot="0"]', { timeout: 60000 });
  for (let i = 0; i < 3 && !(await page.$('#title .cpanel')); i++) { await page.click('#title .splace[data-slot="0"]'); await sleep(300); }
  await page.waitForFunction(() => { const b = document.querySelector('#title .creator'); return !b.__warm || b.__warm() <= 0; }, null, { timeout: 900000, polling: 1000 }); // (after: the warm-up done, as a player sees it a few seconds in)
  await sleep(3000);
  const hero = async () => { const r = await page.evaluate(() => { const b = document.querySelector('#title .cstage').getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height }; }); return r; };
  await save(`${tag}-1-female.png`, await page.screenshot());
  await page.click('#title .chip[data-row=body][data-v=m]'); await sleep(2500);
  await save(`${tag}-2-male.png`, await page.screenshot());
  await save(`${tag}-5-hero-closeup.png`, await page.screenshot({ clip: await hero() }));
  await page.evaluate(() => { window.__H = 20.2; }); // (the world's hour, 30 s later)
  await sleep(31500);
  await save(`${tag}-3-male-30s-later.png`, await page.screenshot());
  for (const b of ['f', 'm', 'f']) { await page.click(`#title .chip[data-row=body][data-v=${b}]`); await sleep(1200); }
  await save(`${tag}-4-female-after-toggling.png`, await page.screenshot());
  const pr = await page.evaluate(() => { const b = document.querySelector('#title .cpanel').getBoundingClientRect(); return { x: b.left - 20, y: b.top - 20, width: b.width + 40, height: b.height + 40, w: b.width }; });
  console.log(tag, 'panel width (screen px at 1920)', pr.w);
  delete pr.w; await save(`${tag}-6-panel.png`, await page.screenshot({ clip: pr }));
  await ctx.close(); srv.close();
}
if (BEFORE) await run('before', BEFORE, P0);
await run('after', ROOT, P0 + 1);
await browser.close();
