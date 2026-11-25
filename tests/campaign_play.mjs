// Campaign chapters 5-20 (js/campaign/): a bot plays one chapter from its start to the next chapter's first step.
//   CH=5 PORT=8791 node tests/campaign_play.mjs           (starts its own static server; one browser)
//   DONE=c5_open,c5_market   beats already done (default: none: the chapter's own opening plays too)
//   SIDES=1   also runs the optional errands        DRAW=1   draws the 3D (slow here) and reports draw calls in the stage
//   HOOK=path.js   page-side script that may set window.__botHook = (g, e) => true when it handled boss e itself this tick
//   LVL=20    the hero's level       SHOT=dir   screenshots at each beat (needs DRAW=1)      MAXS=900  give up after this many seconds
// The bot: advances every line, takes the first choice, goes to the gold mark, uses story spots, cuts foes down a slice at
// a time (a boss: 3% a tick, so every phase is entered in order), and reports each beat as it is saved, page errors, and
// how the chapter ended. PASS when the story reached the next chapter with no page error.
import { readFile } from 'node:fs/promises';
import { serve, ROOT, sleep, ok, tally, noDraw } from './jobs_testkit.mjs';

const CH = +(process.env.CH || 5), PORT = +(process.env.PORT || 8791), LVL = +(process.env.LVL || 20), DRAW = process.env.DRAW === '1', MAXS = +(process.env.MAXS || 900);
const PW = process.env.PW_CORE || '/opt/node-tools/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const srv = await serve(ROOT, PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
const page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
page.on('console', (m) => { if (m.type() === 'warning' && /campaign|boss reset|chapter/.test(m.text())) console.log('WARN', m.text().slice(0, 300)); });
const done = process.env.DONE || '';
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&god=1&lvl=${LVL}&story=ch${CH}&done=${done}&place=elaia&hour=11`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000 });
if (!DRAW) await noDraw(page);
if (process.env.HOOK) await page.evaluate(await readFile(process.env.HOOK, 'utf8'));
await page.evaluate(({ sides }) => {
  const g = __g, B = window.__bot = { log: [], beats: new Set(g.story.done), calls: 0, n: 0 };
  setInterval(() => {
    try {
      const ui = g.ui, p = g.player; B.n++;
      for (const k of g.story.done) if (!B.beats.has(k)) { B.beats.add(k); B.log.push('beat ' + k + ' @' + g.time.toFixed(0) + 's realm=' + (g.world.realm?.id || '-')); }
      if (g.world.realm?.id?.startsWith('camp_')) B.calls = Math.max(B.calls, g.R?.renderer?.info?.render?.calls || 0);
      const btn = document.querySelector('.choices button'); if (btn && btn.offsetParent) { btn.click(); return; }
      if (ui._adv) { ui._adv(); return; }
      if (g.cutscene || g.state !== 'play') return;
      for (const e of g.enemies) {
        if (e.dead || e.yielded) continue;
        if (e.D) { if (window.__botHook?.(g, e)) continue; if (!e.frozen) e.damage(e.maxHp * .03, p.pos, {}); }
        else e.damage(e.maxHp * .5, p.pos, {});
      }
      const it = g.interactables.find((q) => (q.kind === 'story' || (sides && q.kind === 'quest')) && (!q.cond || q.cond()) && (g.world.realm || Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 60));
      if (it && !g.storyFight) { p.pos.x = it.pos.x + .6; p.pos.z = it.pos.z + .6; p.snapGround(); it.onUse(it); return; }
      const m = g.markTarget; if (m && Math.hypot(m.x - p.pos.x, m.z - p.pos.z) > .5) { p.pos.x = m.x; p.pos.z = m.z - .2; p.snapGround(); }
    } catch (e) { B.log.push('BOT ERROR ' + (e.stack || e)); }
  }, 120);
}, { sides: process.env.SIDES === '1' });
const t0 = Date.now(); let seen = 0, last = '', lastT = Date.now(), end = null;
while (Date.now() - t0 < MAXS * 1000) {
  await sleep(1500);
  const s = await page.evaluate(() => ({ log: __bot.log, ch: __g.story.ch, obj: document.querySelector('#objective, .objective')?.textContent || '', realm: __g.world.realm?.id || '-', cut: __g.cutscene, fight: !!__g.storyFight, calls: __bot.calls, t: __g.time,
    boss: __g.enemies.filter((e) => e.D).map((e) => `${e.type} hp ${(e.hp / e.maxHp * 100).toFixed(0)}% ph ${e.phase} ${e.shield ? 'shield' : ''} ${e.act?.id || ''}`).join(' | ') }));
  for (; seen < s.log.length; seen++) console.log(' ', s.log[seen]);
  const st = `${s.ch} ${s.realm} cut=${s.cut} fight=${s.fight} obj="${s.obj.slice(0, 60)}" ${s.boss}`;
  if (st !== last) { last = st; lastT = Date.now(); console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${st}`); }
  if (process.env.SHOT && DRAW && seen) await page.screenshot({ path: `${process.env.SHOT}/ch${CH}_${String(seen).padStart(2, '0')}.png` }).catch(() => {});
  if (s.ch === 'ch' + (CH + 1) && s.realm !== 'camp_c' + CH) { end = s; break; }
  if (Date.now() - lastT > 150000) { console.log('STUCK for 150 s at:', st); break; }
}
ok(`chapter ${CH} played through to chapter ${CH + 1}`, !!end, end ? `game time ${end.t.toFixed(0)} s` : last);
ok('no page errors', errors.length === 0, errors[0]?.slice(0, 300) || '');
if (DRAW) ok('draw calls in the stage <= 100', (end?.calls ?? 999) <= 100, 'max ' + (end?.calls ?? '?'));
await browser.close(); srv.close?.();
const T = tally(); console.log(`${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
