// Round 33 GEAR: the icons where the player meets them (the satchel's cards and detail, the item tooltip, the equipped
// slots, the preview window, the skills window), screenshots for the before/after sheets.
//   PORT=8979 node tests/gear_ui.mjs <outdir> <prefix>
const PW = process.env.PW || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8979), OUT = process.argv[2] || '.', PRE = process.argv[3] || 'ui';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=160&story=ch2&god=1&hour=11`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 300000, polling: 1000 });
await sleep(2000);
await page.evaluate(async () => {
  const W = await import('/js/weapons.js'), H = __g.hero;
  for (const id of Object.keys(W.ITEMS)) H.items[id] = (H.items[id] || 0) + 2;
  for (const id of W.OUTFITS) if (!H.gearOwned.includes(id)) H.gearOwned.push(id);
  // fill the equipped strips (head, feet, wings) so their icon slots show
  for (const slot of ['head', 'feet', 'back']) { const id = H.gearOwned.find((x) => W.GEAR[x]?.slot === slot); if (id) try { H.wear(id); } catch (e) {} }
  try { __g.player.wearGear?.(); } catch (e) {}
});
// the software renderer draws an icon in ~50 ms and yields a frame between batches, so a full satchel takes minutes: wait for
// every icon the satchel will ask for (weapons, gear, items) before opening it, so the shots show the rendered icons
const nIc = await page.evaluate(async () => {
  const W = await import('/js/weapons.js'), H = __g.hero, ids = [...H.weapons, ...H.gearOwned, ...Object.keys(H.items)];
  await Promise.all(ids.map((id) => W.iconFor(id))); return ids.length;
});
console.log('icons ready', nIc);
const key = async (code) => { await page.keyboard.down(code); await sleep(90); await page.keyboard.up(code); await sleep(400); };
const shot = (name) => page.screenshot({ path: `${OUT}/${PRE}_${name}.png` });
const waitIcons = () => sleep(+(process.env.WAIT || 30000));
await key('KeyI'); await waitIcons(); await shot('weapons');
await page.evaluate(() => { const c = document.querySelector('#inventory .icard'); c?.click(); c?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); }); await sleep(1500); await shot('weapons_tip');
await page.evaluate(() => { document.querySelector('#inventory .tab[data-tab="gear"]')?.click(); }); await waitIcons(); await shot('armor');
await page.evaluate(() => { const t = [...document.querySelectorAll('#inventory .tab')].find((b) => /item/i.test(b.dataset.tab || '')); t?.click(); }); await waitIcons(); await shot('items');
await page.evaluate(() => { const c = document.querySelector('#inventory .icard'); c?.click(); }); await sleep(1500); await shot('items_detail');
await page.evaluate(() => { document.querySelector('#inventory .pvbtn')?.click(); }); await sleep(4000); await shot('preview');
await page.evaluate(() => __g.ui.closeInventory?.()); await sleep(500);
await key('KeyK'); await sleep(4000); await shot('skills');
await key('Escape'); await sleep(800); await shot('hud');
console.log('errors', errors.length);
await browser.close();
