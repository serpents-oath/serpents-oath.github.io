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
// Roy 20.11 (faster tests). On this sandbox's software GL one drawn frame takes ~0.5 s, so the game runs at ~2 frames a second and
// a page answers a test's call only between frames; with the 3D draw skipped the same page runs at real time (measured: 27 frames a
// second, game time 10x faster, a screenshot 0.3 s for 2-4 s). Nothing in the game changes: the test page swaps g.R.render.
//   NODRAW=1          every openGame page skips the 3D draw (only for tests listed as draw-free in tests/testmap.mjs)
//   KIT_TIMING=1      at the end prints where the time went: pages booted, boot s, fixed sleeps s, screenshots s
const NODRAW = process.env.NODRAW === '1', TIMING = process.env.KIT_TIMING === '1';
const spent = { t0: Date.now(), pages: 0, boot: 0, sleep: 0, shots: 0, nshots: 0 };
if (TIMING) process.on('exit', () => console.log(`KIT_TIMING total ${((Date.now() - spent.t0) / 1000).toFixed(1)} s | ${spent.pages} page(s) booted in ${(spent.boot / 1000).toFixed(1)} s | fixed sleeps ${(spent.sleep / 1000).toFixed(1)} s | ${spent.nshots} screenshot(s) ${(spent.shots / 1000).toFixed(1)} s${NODRAW ? ' | NODRAW' : ''}`));
export const sleep = (ms) => { spent.sleep += ms; return new Promise((r) => setTimeout(r, ms)); };
// the 3D draw off on this page (the camera's matrices are still brought up to date, as a draw would: picking and screen positions
// keep working). The loop, the input, the HUD and every rule run as in play; what the canvas shows stays the last drawn frame, so
// not for a test that looks at pixels or at what a draw leaves behind (draw calls, shadow maps, compiled programs)
export const noDraw = (page) => page.evaluate(() => { const R = __g.R; if (R.__draw) return; R.__draw = R.render; R.render = () => { R.camera?.updateMatrixWorld(); }; });
export const drawAgain = (page) => page.evaluate(() => { const R = __g.R; if (R.__draw) { R.render = R.__draw; delete R.__draw; } });
// wait on a condition in the page instead of a fixed sleep: fn runs in the page (as page.waitForFunction), checked every 50 ms
export const until = (page, fn, arg = null, timeout = 120000) => page.waitForFunction(fn, arg, { timeout, polling: 50 });
// n more game frames have run (a click's effect, a window's first layout), however long a frame takes on this machine
export const frames = (page, n = 2) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k > n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
// the element is shown and its box has stood still (2 frames and `still` ms): a window that has finished opening or landing.
// Gives up after `max` ms, so in place of `sleep(max)` it is never slower; false = it never showed or never stood still
export const settled = (page, sel, max = 700, still = 150) => page.evaluate(({ sel, max, still }) => new Promise((r) => {
  const t0 = performance.now(); let last = null, since = 0, n = 0;
  const f = () => {
    const now = performance.now(), e = document.querySelector(sel), b = e && e.getClientRects().length ? e.getBoundingClientRect() : null;
    const k = b ? [b.x, b.y, b.width, b.height].map((v) => v.toFixed(1)).join() : null;
    if (k === null || k !== last) { last = k; since = now; n = 0; } else n++;
    if (k !== null && n >= 2 && now - since >= still) r(true); else if (now - t0 >= max) r(false); else requestAnimationFrame(f);
  };
  f();
}), { sel, max, still });
// s seconds of GAME time have passed (a cooldown, a buff's length): the same wait on a slow and on a fast machine
export const gameWait = (page, s, timeout = 600000) => page.waitForFunction(({ s, key }) => { const g = __g; window[key] ??= g.time; if (g.time - window[key] >= s) { delete window[key]; return true; } return false; }, { s, key: '__gw' + Math.random().toString(36).slice(2) }, { timeout, polling: 50 });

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
  return chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] }); // (no /dev/shm: the container is short of memory)
}
// a page in play: mode 'online' or 'campaign'; q: more of the query; draw: false = the 3D draw skipped once in play (noDraw above)
export async function openGame(browser, port, { mode = 'online', lvl = 40, q = '', w = 1280, h = 720, label = '', lang = 'en', draw = !NODRAW } = {}) {
  const t0 = Date.now(), ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', label, String(e.stack || e).slice(0, 400)); });
  await page.goto(`http://localhost:${port}/index.html?${/[?&]mouse=/.test(q) ? '' : 'mouse=0&'}play=1&nohow=1&nosave=1&lang=${lang}&mode=${mode}&lvl=${lvl}&story=ch2&place=elaia&hour=11${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  if (!draw) await noDraw(page);
  await sleep(1200); spent.sleep -= 1200; spent.pages++; spent.boot += Date.now() - t0;
  if (TIMING) { const wt = page.waitForTimeout.bind(page), sh = page.screenshot.bind(page); page.waitForTimeout = (ms) => { spent.sleep += ms; return wt(ms); }; page.screenshot = async (...a) => { const s = Date.now(); try { return await sh(...a); } finally { spent.nshots++; spent.shots += Date.now() - s; } }; }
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
