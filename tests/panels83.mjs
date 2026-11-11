// panels83 (Roy 11.11): the skills window, smaller, showing only the jobs she has taken (online); the STATS window ~30% smaller
// with Combat Power, the core numbers and a details section (online; the campaign has no stats window).
// PORT=9740 node tests/panels83.mjs   (starts its own static server; one Chromium)
//   skills (online)  a warrior of job II: no skill of job III-V in the window, no "Other professions" tab, the tabs and the tree
//                    are there, the window at most 760 px wide; Switch to a job III character: job III appears
//   stats (online)   at most 400 px wide; Combat Power and the blow's damage range are js/charsheet.js's, which follow the game's
//                    own maths (W.dmg x power x the job's correction x .92 / 1.08); Details opens the sum-up (Power, Max HP...
//                    totals = Hero.stats); a better weapon raises Combat Power while the window is open; + / preview / Clear work
//   campaign         the skills window keeps its five tabs, at most 760 px wide, double-click / BIND card there; no page errors
import { ok, tally, serve, browserUp, openGame, freshServer, quiet, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9740);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const W2 = { level: 75, active: 'warrior', alloc: { str: 300, dex: 80, vit: 100 }, jobs: { warrior: { level: 75, exp: 0, tier: 2, path: null, alloc: { str: 300, dex: 80, vit: 100 }, frac: 0 } } };
const openSk = (page) => page.evaluate(async () => {
  const g = __g; if (!g.ui.skillsOpen) g.ui.onOpenSkills(); else g.ui.refreshSkills();
  for (let i = 0; i < 40 && !document.querySelector('#skillwin .snode'); i++) await new Promise((r) => setTimeout(r, 150));
  const w = document.getElementById('skillwin'), r = w.getBoundingClientRect(), { JOB_SKILLS } = await import('/js/online/jobskills.js');
  const all = [];
  for (const b of w.querySelectorAll('.sktab')) { b.click(); await new Promise((r) => setTimeout(r, 120)); all.push(...[...w.querySelectorAll('.snode')].map((n) => n.dataset.id)); }
  return { w: r.width, h: r.height, tabs: [...w.querySelectorAll('.sktab')].map((b) => b.dataset.b), tiers: [...new Set(all.map((id) => JOB_SKILLS[id]?.tier || 0))].sort(), n: all.length };
});
try {
  // ------------------------------------------------------------------ online
  const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 75, w: 1600, h: 900, label: 'online' });
  await quiet(page);
  await freshServer(page, W2);
  const s1 = await openSk(page);
  ok('skills: a warrior of job II sees only job I-II skills (and general ones)', s1.n > 0 && s1.tiers.every((t) => t <= 2) && s1.tiers.includes(2), s1);
  ok('skills: no "Other professions" tab', !s1.tabs.includes('otherprof'), s1.tabs);
  ok('skills: the window is much smaller (<= 760 x 600, was 1220 x 960)', s1.w <= 760 && s1.h <= 600, s1);
  await page.evaluate(() => __g.ui.closeSkills());
  await freshServer(page, { ...W2, level: 95, jobs: { warrior: { ...W2.jobs.warrior, level: 95, tier: 3 } } });
  await page.evaluate(() => { __g.hero.level = 95; __g.jobs.refresh(); });
  const s2 = await openSk(page);
  ok('skills: after taking job III its skills appear (no job IV-V)', s2.tiers.includes(3) && s2.tiers.every((t) => t <= 3), s2);
  await page.evaluate(() => __g.ui.closeSkills());
  // the stats window
  const st = () => page.evaluate(async () => {
    const { heroSheet } = await import('/js/charsheet.js'), g = __g, sh = heroSheet(g), w = document.getElementById('statswin'), H = g.hero, k = g.statDamage ? g.statDamage({}) : 1;
    const blow = H.W.dmg * H.stats.power * k;
    return { w: w?.getBoundingClientRect().width, cp: w?.querySelector('.cpn')?.textContent, shCp: sh.cp.toLocaleString('en-US'), cpN: sh.cp, min: sh.blowMin, max: sh.blowMax, wantMin: Math.max(1, Math.round(blow * .92)), wantMax: Math.max(1, Math.round(blow * 1.08)),
      rows: w ? [...w.querySelectorAll('.srow')].length : 0, det: !!w?.querySelector('.sdet:not([hidden]) .dr'), power: w?.querySelector('.dr[data-d=power] .dv')?.textContent, statPow: H.stats.power, hp: w?.querySelector('.dr[data-d=maxHp] .dv')?.textContent, statHp: H.stats.maxHp };
  });
  await page.evaluate(async () => { __g.statsWin.toggle(); await new Promise((r) => setTimeout(r, 600)); });
  let a = await st();
  ok('stats: the window is ~30% narrower (<= 400 px, was 560) and keeps its eight rows', a.w <= 400 && a.rows === 8, a);
  ok('stats: Combat Power shown is charsheet.js\'s, and positive', a.cp === a.shCp && a.cpN > 0, a);
  ok('stats: the blow\'s damage range is the game\'s (W.dmg x power x correction, x.92 - x1.08)', a.min === a.wantMin && a.max === a.wantMax, a);
  await page.evaluate(async () => { document.querySelector('#statswin [data-a=detail]').click(); await new Promise((r) => setTimeout(r, 300)); });
  a = await st();
  ok('stats: Details opens the sum-up, its totals are Hero.stats\'s (Power, Max HP)', a.det && a.power === (Math.round(a.statPow * 1000) / 10) + '%' && a.hp === Math.round(a.statHp).toLocaleString('en-US'), a);
  // a better weapon while the window is open: Combat Power goes up (the window's refresh)
  const cp0 = a.cpN;
  await page.evaluate(async () => { const H = __g.hero; const C = await import('/js/catalog.js'); const W = await import('/js/weapons.js');
    const best = Object.keys(W.WEAPONS).filter((id) => W.WEAPONS[id].dmg > H.W.dmg * 1.5 && !W.WEAPONS[id].bow).sort((x, y) => W.WEAPONS[y].dmg - W.WEAPONS[x].dmg)[0];
    if (best) { H.weapons.push(best); H.noLocks = true; __g.player.equip(best); } await new Promise((r) => setTimeout(r, 1200)); });
  a = await st();
  ok('stats: a stronger weapon raises Combat Power, shown while the window is open', a.cpN > cp0 && a.cp === a.shCp, { cp0, a });
  // the point controls as before
  const pv = await page.evaluate(async () => { const w = document.getElementById('statswin'), un0 = w.querySelector('.un').textContent; w.querySelector('.srow[data-k=hp] .plus').click(); await new Promise((r) => setTimeout(r, 100));
    const w2 = document.getElementById('statswin'), r = { un0, un1: w2.querySelector('.un').textContent, head: w2.querySelector('.prev h4')?.textContent }; w2.querySelector('[data-a=clear]').click(); await new Promise((r) => setTimeout(r, 100)); r.after = document.querySelector('#statswin .prev h4')?.textContent; return r; });
  ok('stats: + previews ("What changes"), Clear takes it back ("Now")', +pv.un1 === +pv.un0 - 1 && pv.head === 'What changes' && pv.after === 'Now', pv);
  ok('stats: O still closes it', await page.evaluate(async () => { __g.statsWin.toggle(); return !document.getElementById('statswin'); }));
  ok('online: no page errors', errors.length === 0, errors.slice(0, 2));
  await page.context().close();
  // ------------------------------------------------------------------ campaign
  const c = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, w: 1600, h: 900, label: 'campaign' });
  const cw = await c.page.evaluate(async () => { __g.ui.onOpenSkills(); for (let i = 0; i < 40 && !document.querySelector('#skillwin .snode'); i++) await new Promise((r) => setTimeout(r, 150));
    const w = document.getElementById('skillwin'), r = w.getBoundingClientRect(); w.querySelector('.snode').click(); await new Promise((r) => setTimeout(r, 150));
    return { w: r.width, h: r.height, tabs: [...w.querySelectorAll('.sktab')].map((b) => b.dataset.b).join(), card: !!w.querySelector('.skdet .nm'), bind: !!w.querySelector('.skdet .bindb, .skdet .assign'), stats: !!__g.statsWin }; });
  ok('campaign: the skills window keeps its trees (physical, mobility, area, support, path), smaller (<= 760 x 560, was 1000 x 700)', cw.tabs === 'physical,mobility,area,support,path' && cw.w <= 760 && cw.h <= 560, cw);
  ok('campaign: the card and its BIND / keys are there; no stats window in the campaign (as before)', cw.card && cw.bind && !cw.stats, cw);
  ok('campaign: no page errors', c.errors.length === 0, c.errors.slice(0, 2));
  await c.page.context().close();
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
