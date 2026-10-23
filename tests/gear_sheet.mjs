// Round 33 GEAR: contact sheets of the weapons, shields, armour, wings, item models and icons (tests/gear_sheet.html).
//   PORT=8979 node tests/gear_sheet.mjs <out.png> "mode=weapons&grade=0" ["mode=icons" <out2.png> ...]
import fs from 'node:fs';
const PW = process.env.PW || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8979);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
page.on('pageerror', (e) => console.log('PAGEERROR', String(e.stack || e).slice(0, 400)));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('console', m.type(), m.text().slice(0, 300)); });
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  const out = args[i], q = args[i + 1];
  await page.goto(`http://localhost:${PORT}/tests/gear_sheet.html?${q}`);
  await page.waitForFunction(() => window.__done, null, { timeout: 900000, polling: 500 });
  const [url, tri, n] = await page.evaluate(() => [document.getElementById('out').toDataURL('image/png'), window.__tri, window.__n]);
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  console.log('wrote', out, n, 'models', Math.round(tri), 'tris', n ? Math.round(tri / n) + '/model' : '');
}
await browser.close();
