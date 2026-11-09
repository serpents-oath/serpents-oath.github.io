// The jobs tests' shared parts (tests/jobs_stats.mjs, tests/jobs_core.mjs): checks, a static server for the branch and for
// master side by side, the browser, and an online dev start (?mode=online&play=1: no sign-in; stats.js binds the page's
// stand-in server, js/online/jobsdev.js).
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Roy 29.10 (jobt1data.js tierK / manaFor, balance-all.md "Growth by the skill's tier"): a skill's mana grows the first 30 levels of
// its tier and then stays, its damage grows until the next tier's start (tier 5: 300) and then stays; a new tier starts where the
// last one stopped. Returns the rules that fail (empty: all hold)
export async function tierGrowthBad(root = ROOT) {
  const G = await import(pathToFileURL(path.join(root, 'js/online/jobt1data.js')).href), B = await import(pathToFileURL(path.join(root, 'js/online/balance.js')).href);
  const bad = [], need = (c, what) => { if (!c) bad.push(what); };
  need(JSON.stringify(G.TIER_START) === JSON.stringify([...B.TIER_LEVEL]), 'TIER_START = balance.js TIER_LEVEL');
  for (let t = 1; t <= 5; t++) {
    const s = B.TIER_LEVEL[t], m = s + 30, d = B.TIER_LEVEL[t + 1] ?? 300, mana = (L) => G.manaFor(100, L, t), k = (L) => G.tierK(L, t);
    need(mana(s + 1) > mana(s) && mana(m) > mana(m - 1), `tier ${t}: mana grows ${s}-${m}`);
    need(mana(m + 1) === mana(m) && mana(300) === mana(m), `tier ${t}: mana stays from ${m}`);
    need(k(s + 1) > k(s) && k(d) > k(d - 1), `tier ${t}: damage grows ${s}-${d}`);
    need(k(300) === k(d), `tier ${t}: damage stays from ${d}`);
    if (t > 1) need(k(s) === G.tierK(s, t - 1), `tier ${t}: starts where tier ${t - 1} stopped`);
  }
  return bad;
}
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
export const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/jobs-shots'; // (the final pictures: SHOTS=/mnt/project-files/serpents-oath/fixes-2710/jobs)
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
export const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
export const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
export const tally = () => ({ pass, fail });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary' };
export const serve = (root, port) => new Promise((r) => {
  const s = http.createServer(async (req, res) => {
    const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
    try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
  });
  s.listen(port, () => r(s));
});
// master (the commit this branch started from) unpacked next to the branch, for "the campaign is exactly as on master"
export async function masterTree(ref, dir) {
  try { await readFile(path.join(dir, 'index.html')); } catch { await mkdir(dir, { recursive: true }); execSync(`git -C "${ROOT}" archive ${ref} | tar -x -C "${dir}"`); }
  return dir;
}

export async function browserUp() {
  const { chromium } = await import(PW);
  return chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
}
// a page in play: mode 'online' or 'campaign'; q: more of the query
export async function openGame(browser, port, { mode = 'online', lvl = 40, q = '', w = 1280, h = 720, label = '', lang = 'en' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', label, String(e.stack || e).slice(0, 400)); });
  await page.goto(`http://localhost:${port}/index.html?${/[?&]mouse=/.test(q) ? '' : 'mouse=0&'}play=1&nohow=1&nosave=1&lang=${lang}&mode=${mode}&lvl=${lvl}&story=ch2&place=elaia&hour=11${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1200);
  return { page, ctx, errors };
}
export async function shot(page, name) {
  try { await mkdir(SHOTS, { recursive: true }); const b = await page.screenshot(); await writeFile(path.join(SHOTS, name), b, { flag: SHOTS.startsWith('/mnt/') ? 'wx' : 'w' }).catch(async (e) => { if (e.code === 'EEXIST') await writeFile(path.join(SHOTS, name.replace(/\.png$/, `-${Date.now()}.png`)), b, { flag: 'wx' }); else throw e; }); console.log('      shot', name); }
  catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 120) + ')'); }
}
// a quiet bench: no wild spawns, no monsters round her
export const quiet = (page) => page.evaluate(() => { const g = __g; if (g.spawner) { g.spawner.update = () => {}; } for (const e of g.enemies || []) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } g.enemies.length = 0; });
// a fresh stand-in server on the page (jobsdev.js), bound; returns nothing (the page keeps it as window.__dv)
export const freshServer = (page, o = {}) => page.evaluate(async (o) => {
  const g = __g, { devServer } = await import('/js/online/jobsdev.js');
  const dv = devServer(g, { level: g.hero.level, exp: g.hero.exp, lethe: 1, ...o }); window.__dv = dv;
  g.onlineStats.useClient(dv); await g.onlineStats.bind('local'); g.hero.clamp?.(); g.jobs.refresh();
  return g.onlineStats.view();
}, o);
