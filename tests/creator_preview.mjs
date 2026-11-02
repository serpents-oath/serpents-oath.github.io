import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9834);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' && !cond ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function openCreator({ lang = 'en', q = '', live = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mode=online&lang=${lang}&hour=10${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => document.querySelector('#title'), null, { timeout: 120000 });
  await page.evaluate(async () => {
    const S = await import('/js/online/sanctuary.js'), ui = document.getElementById('ui');
    for (const t of [...document.querySelectorAll('#title')]) t.remove();
    window.__calls = [];
    const rpc = async (fn, a) => { __calls.push([fn, JSON.parse(JSON.stringify(a || {}))]); if (fn === 'create_character') return { id: 'c-new', slot: 0, name: a.p_name, appearance: a.p_appearance, level: 1 }; return 'AVAILABLE'; };
    window.__san = S.openSanctuary(ui, { client: { user: { id: 'u-test', username: 'Tester' }, select: async () => [], rpc, signOut: async () => {} }, hour: 10 });
  });
  await page.waitForSelector('#title.sanct .splace[data-slot="0"]', { timeout: 60000 });
  for (let i = 0; i < 3 && !(await page.$('#title .cpanel')); i++) { await page.click('#title .splace[data-slot="0"]'); await page.waitForTimeout(300); }
  await page.waitForSelector('#title .cpanel', { timeout: 15000 });
  if (!live) await page.evaluate(() => { document.querySelector('#title .creator').__st.hold = true; });
  return { ctx, page, errors };
}
const pick = (page, row, v) => page.click(`#title .chip[data-row=${row}][data-v=${v}]`);
const OUT = process.env.SHOTS || '/tmp';
for (const [lang, slot, hour] of [['he', 0, 10], ['he', 2, 18]]) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e.stack || e).slice(0, 300)));
  await page.goto(`http://localhost:${PORT}/index.html?mode=online&lang=${lang}&hour=${hour}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => document.querySelector('#title'), null, { timeout: 120000 });
  await page.evaluate(async (hour) => {
    const S = await import('/js/online/sanctuary.js'), ui = document.getElementById('ui');
    for (const t of [...document.querySelectorAll('#title')]) t.remove();
    const rpc = async () => 'AVAILABLE';
    window.__san = S.openSanctuary(ui, { client: { user: { id: 'u-test', username: 'Tester' }, select: async () => [], rpc, signOut: async () => {} }, hour });
  }, hour);
  await page.waitForSelector(`#title.sanct .splace[data-slot="${slot}"]`, { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/empty-${lang}-${hour}.png` });
  for (let i = 0; i < 3 && !(await page.$('#title .cpanel')); i++) { await page.click(`#title .splace[data-slot="${slot}"]`); await page.waitForTimeout(300); }
  await page.waitForSelector('#title .cpanel', { timeout: 15000 });
  for (const t of [2500, 3500, 3500]) { await page.waitForTimeout(t); await page.screenshot({ path: `${OUT}/creator-${lang}-${hour}-${t}-${Date.now() % 1000}.png` }); }
  await ctx.close();
}
await browser.close(); srv.close(); console.log('done');
