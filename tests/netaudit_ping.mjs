// PING next to the FPS (Roy 07.11: "Add PING please. Where the FPS is shown, show the PING too."; js/netping.js,
// js/online/realtime.js startPing, js/fpsmeter.js, js/perfhud.js) and the diagnostics overlay (js/netdiag.js), in the real
// game in headless Chromium on the local Realtime stand-in (tests/perf/rt_stub.mjs: a real websocket, so the ping is a real
// round trip of a Phoenix heartbeat frame):
//   1. online: the FPS chip shows "ping N ms" within a few seconds; the F3 panel shows the ping; the "SO perf:" copy
//      line carries "ping N ms (p95 M)"; PING.sent grows about every 2 s and nothing of it is a channel message
//      (the stand-in's broadcast count does not grow with the pings)
//   2. the diagnostics overlay is OFF by default (no element, nothing installed); ?netdiag installs and shows it; F4
//      hides / shows it, with the five sections; the JSON / CSV exports work, without page errors
//   3. campaign: the chip shows FPS exactly as before, no ping element visible, PING.ms is null, no F4 overlay
//   PORT=9951 node tests/netaudit_ping.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startRealtimeStub, PAGE_STUB } from './perf/rt_stub.mjs';
import { ok, tally, sleep } from './jobs_testkit.mjs';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9951);
const ME = '00000000-0000-4000-8000-00000000000a';
const stub = await startRealtimeStub({ port: PORT, root: ROOT });
stub.character(ME, { name: 'Alkmene', level: 40 });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const section = async (name, fn) => { try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 600)); } };
async function open({ mode, q = '', online = true }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  if (online) await ctx.addInitScript(PAGE_STUB, { me: ME, name: 'Alkmene', port: PORT });
  await ctx.addInitScript(() => { try { localStorage.setItem('so_fps', '1'); } catch { /* */ } });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', mode, String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=40&mode=${mode}&story=ch2&place=elaia&hour=11${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000, polling: 500 });
  await page.evaluate(() => { const g = __g; g.godmode = true; if (g.spawner) g.spawner.update = () => {}; g.R.render = () => {}; g.R.renderPortrait = () => {}; window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 16); });
  return { page, ctx, errors };
}
const chip = (page) => page.evaluate(() => { const el = document.getElementById('fpsmeter'); if (!el) return null; const P = el.children[3]; return { fps: el.firstChild.textContent, kids: el.children.length, ping: P ? { text: P.textContent, hidden: P.hidden, lvl: P.dataset.lvl, shown: !P.hidden && P.getBoundingClientRect().width > 0 } : null }; });

await section('online', async () => {
  const { page, errors } = await open({ mode: 'online', q: '&netdiag' });
  await page.waitForFunction(() => window.__rt?.status === 'on', null, { timeout: 120000 }).catch(() => {});
  const t0 = Date.now();
  await page.waitForFunction(() => /^ping \d+ ms$/.test(document.querySelector('#fpsmeter')?.children[3]?.textContent || ''), null, { timeout: 30000, polling: 250 }).catch(() => {});
  const c = await chip(page), P0 = await page.evaluate(() => ({ ...__rt.ping }));
  ok('1. online: the FPS chip shows "ping N ms" next to the FPS', c?.ping?.shown && /^ping \d+ ms$/.test(c.ping.text) && /^\d+$/.test(c.fps), JSON.stringify({ c, after: Date.now() - t0 }));
  ok('1. online: PING.ms is a number, p95 too, measured over the socket (sent, got)', Number.isFinite(P0.ms) && Number.isFinite(P0.p95) && P0.sent >= 1 && P0.got >= 1, JSON.stringify(P0));
  const b0 = stub.stats.byEvent['in:broadcast'] || 0, s0 = P0.sent;
  await page.evaluate(() => { __g.player.anim.moving = false; }); await sleep(4500);
  const P1 = await page.evaluate(() => ({ ...__rt.ping })), b1 = stub.stats.byEvent['in:broadcast'] || 0, hb = stub.stats.byEvent['in:heartbeat'] || 0;
  ok('1. online: about one ping every 2 s (4.5 s: 2 or 3 more), as heartbeat frames, not channel messages', P1.sent - s0 >= 2 && P1.sent - s0 <= 3 && hb >= P1.sent && b1 - b0 <= 2, JSON.stringify({ sent: P1.sent - s0, heartbeats: hb, broadcasts: b1 - b0 }));
  await page.keyboard.press('F3');
  await page.waitForFunction(() => /\d/.test(document.querySelector('#perfhud [data-k=ping]')?.textContent || ''), null, { timeout: 20000 }).catch(() => {});
  const hud = await page.evaluate(async () => { const el = document.querySelector('#perfhud [data-k=ping]'); const m = await import('/js/perfhud.js'); return { text: el?.textContent, hidden: el?.hidden, line: m.perfLine() }; });
  ok('1. online: the F3 panel shows the ping', hud.text && !hud.hidden && /ping \d+ ms/.test(hud.text), JSON.stringify(hud).slice(0, 300));
  ok('1. online: the "SO perf:" copy line carries "ping N ms (p95 M)" after the FPS', /SO perf:.*\bfps \|\s*ping \d+ ms \(p95 \d+\)/.test(hud.line || ''), hud.line);
  await page.keyboard.press('F3');
  // 2. the diagnostics overlay: ?netdiag installs it and shows it (asking for it is turning it on); F4 hides / shows
  const nd0 = await page.evaluate(() => ({ installed: !!__g.netDiag, el: !!document.getElementById('netdiag'), shown: !!document.getElementById('netdiag') && !document.getElementById('netdiag').hidden }));
  ok('2. ?netdiag installs the overlay and shows it', nd0.installed && nd0.el && nd0.shown, JSON.stringify(nd0));
  await page.keyboard.press('F4'); await sleep(300);
  const ndH = await page.evaluate(() => { const el = document.getElementById('netdiag'); return !el || el.hidden || el.getBoundingClientRect().width === 0; });
  ok('2. F4 hides it', ndH);
  await page.keyboard.press('F4'); await sleep(2500);
  const nd1 = await page.evaluate(() => { const el = document.getElementById('netdiag'); const t = el?.textContent || ''; return { shown: !!el && !el.hidden && el.getBoundingClientRect().width > 0, sections: ['CLIENT', 'NETWORK', 'SIMULATION', 'DATABASE', 'HEALTH'].filter((s) => t.includes(s)), ping: /PING/i.test(t), rows: __g.netDiag?.history?.().length ?? -1, json: (() => { try { const j = __g.netDiag.exportJson(); return j && typeof j === 'object' && Array.isArray(j.rows) ? j : String(j); } catch (e) { return String(e); } })(), csv: (__g.netDiag?.exportCsv?.() || '').split('\n').length }; });
  ok('2. F4 shows it again, with CLIENT / NETWORK / SIMULATION / DATABASE / HEALTH and a ping', nd1.shown && nd1.sections.length === 5 && nd1.ping, JSON.stringify({ ...nd1, json: !!nd1.json }));
  ok('2. history rows (1/s), JSON and CSV export work', nd1.rows >= 1 && nd1.json && typeof nd1.json === 'object' && nd1.csv >= 2, JSON.stringify({ rows: nd1.rows, csv: nd1.csv, json: typeof nd1.json }));
  ok('1-2. online: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
  await page.context().close();
});

await section('online default', async () => {
  const { page, errors } = await open({ mode: 'online' });
  await sleep(2000);
  const nd = await page.evaluate(() => ({ installed: !!__g.netDiag, el: !!document.getElementById('netdiag'), ls: (() => { try { return localStorage.getItem('so_netdiag'); } catch { return null; } })() }));
  ok('2. without ?netdiag (and so_netdiag unset) the overlay is not even installed', !nd.installed && !nd.el, JSON.stringify(nd));
  await page.keyboard.press('F4'); await sleep(300);
  ok('2. F4 does nothing then', await page.evaluate(() => !document.getElementById('netdiag')));
  ok('online default: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
  await page.context().close();
});

await section('campaign', async () => {
  const { page, errors } = await open({ mode: 'campaign', online: false });
  await sleep(3500);
  const c = await chip(page), P = await page.evaluate(async () => ({ ...(await import('/js/netping.js')).PING }));
  ok('3. campaign: the chip shows the FPS, the ping element stays hidden and empty', c && /^\d+$/.test(c.fps) && c.ping && c.ping.hidden && c.ping.text === '' && !c.ping.shown, JSON.stringify(c));
  ok('3. campaign: PING.ms null, nothing sent', P.ms === null && P.sent === 0, JSON.stringify(P));
  await page.keyboard.press('F3'); await sleep(2500);
  const hud = await page.evaluate(async () => { const el = document.querySelector('#perfhud [data-k=ping]'); const m = await import('/js/perfhud.js'); return { hidden: el?.hidden ?? true, line: m.perfLine() }; });
  ok('3. campaign: no ping in the F3 panel nor in the copy line', hud.hidden && hud.line && !/ping/.test(hud.line), JSON.stringify(hud).slice(0, 300));
  ok('3. campaign: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
  await page.context().close();
});

await browser.close(); await stub.close();
const t = tally(); console.log(`\n${t.pass} passed, ${t.fail} failed`); process.exit(t.fail ? 1 : 0);
