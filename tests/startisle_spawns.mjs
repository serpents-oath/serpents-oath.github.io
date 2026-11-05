// BETA ONLINE, the starting island (Roy 05.11, starting-island-brief.md): NO monster on Prote is outside levels 1-6.
//   1. static   over a grid of the island and its waters: the area level (online/levels.js) is 1-6, the band is the Fields of
//               Elaia, the bestiary's day / night / cave lists and the sea's picks hold nothing above 6
//   2. guard    g.spawnEnemy on the island: a species above 6 becomes one of the island's, a level asked above 6 (a pack leader's
//               +4, a quest hunt) comes down to 6; off the island nothing changes
//   3. live     the land streamed at five island spots (village, Circle, Skala, ridge, ruins) at day and at night: every
//               monster that stands there is level 1-6
//   PORT=9611 node tests/startisle_spawns.mjs   (a static server serving this folder on PORT)
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9611);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?play=1&nohow=1&nosave=1&lang=en&mode=online&story=ch2&place=elaia&hour=11&gfx=low`, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });

// ---- 1. static
const st = await page.evaluate(async () => {
  const g = __g, SI = await import('/js/startisle.js'), OL = await import('/js/online/levels.js'), B = await import('/js/online/bestiary.js'), T = await import('/js/terrain.js');
  const c = SI.isleCentre(), bad = [], bands = new Set(), lv = [99, 0];
  let n = 0, rows = 0, sea = 0;
  for (let dx = -SI.ISLE.R; dx <= SI.ISLE.R; dx += 40) for (let dz = -SI.ISLE.R; dz <= SI.ISLE.R; dz += 40) {
    const x = c.x + dx, z = c.z + dz; if (!SI.onIsle(x, z)) continue; n++;
    const L = (g.onlineLevels?.level || OL.onlineLevelAt)(x, z); lv[0] = Math.min(lv[0], L); lv[1] = Math.max(lv[1], L);
    if (L < 1 || L > 6) bad.push(['level', x, z, L]);
    bands.add(B.bandAt(x, z).B.id);
    const h = T.heightAt(x, z), biome = T.biomeAt(x, z, h);
    for (const night of [false, true]) for (const cave of [false, true]) for (const [type] of B.listAt(x, z, biome, night, { cave })) { rows++; const R = B.ROWS.find((r) => r.id === type); if (!R || R.lv > 6) bad.push(['list', type, R?.lv]); }
    if (h < 0) for (let k = 0; k < 6; k++) { const e = B.seaPick(x, z, Math.random); if (e) { sea++; const R = B.SEA_ROWS?.find?.((r) => r.id === e[0]) || B.ROWS.find((r) => r.id === e[0]); if (R && R.lv > 6) bad.push(['sea', e[0], R.lv]); } }
  }
  return { n, rows, sea, lv, bands: [...bands], bad: bad.slice(0, 10), nBad: bad.length };
});
ok('the island grid: area levels 1-6 only', st.n > 300 && st.lv[0] >= 1 && st.lv[1] <= 6 && !st.bad.some((b) => b[0] === 'level'), { n: st.n, lv: st.lv });
ok('the island is the Fields of Elaia band', st.bands.length === 1 && st.bands[0] === 'elaia', st.bands);
ok('the bestiary lists (day, night, cave) and the sea picks hold nothing above 6', st.rows > 500 && st.nBad === 0, { rows: st.rows, sea: st.sea, bad: st.bad });

// ---- 2. the guard
const gd = await page.evaluate(async () => {
  const g = __g, SI = await import('/js/startisle.js'), { ETYPES } = await import('/js/entities.js'), v = SI.siteOf('east'), out = {};
  const mk = (type, x, z, o) => { const e = g.spawnEnemy(type, x, z, o); const r = { type: e.type, level: e.level }; e.dispose?.(); g.enemies = g.enemies.filter((q) => q !== e); return r; };
  out.bull = mk('obMarathonBull', v.x, v.z, {});
  out.tusk10 = mk('obOldTusk', v.x + 3, v.z, { level: 10 });
  out.boar = mk('obOliveBoar', v.x - 3, v.z, { level: 9, leader: true });
  out.plain = mk('boar', v.x, v.z + 3, {});
  const A = await import('/js/terrain.js'), at = A.PLACES.athenai;
  out.off = mk('obMarathonBull', at.x + 60, at.z + 60, {});
  out.bullLv = ETYPES.obMarathonBull?.fixedLv;
  return out;
});
ok('a species above 6 spawned on the island becomes an island species of level <= 6', gd.bull.type !== 'obMarathonBull' && gd.bull.level <= 6 && /^ob/.test(gd.bull.type), gd.bull);
ok('a level asked above 6 (a leader +4, a hunt) comes down to 6', gd.tusk10.level === 6 && gd.boar.level <= 6, [gd.tusk10, gd.boar]);
ok('a body without a fixed level takes the island level', gd.plain.level >= 1 && gd.plain.level <= 6, gd.plain);
ok('off the island nothing changes', gd.off.type === 'obMarathonBull' && gd.off.level === gd.bullLv, gd.off);

// ---- 3. live
const seen = [];
for (const hour of [11, 23]) {
  for (const k of ['village', 'masters', 'skala', 'ridge', 'east', 'ruins']) {
    await page.evaluate(async ([k, hour]) => { const SI = await import('/js/startisle.js'), s = SI.siteOf(k); __g.world.sky.hour = hour; __g.teleport(s.x + 12, s.z + 12); }, [k, hour]);
    await sleep(6000);
    const r = await page.evaluate(async () => { const SI = await import('/js/startisle.js'); return __g.enemies.filter((e) => !e.dead && SI.onIsle(e.pos.x, e.pos.z)).map((e) => [e.type, e.level]); });
    seen.push(...r);
  }
}
const over = seen.filter(([, l]) => l < 1 || l > 6);
ok('live: every monster standing on the island (day and night, six spots) is level 1-6', seen.length > 0 && over.length === 0, { n: seen.length, over: over.slice(0, 6), kinds: [...new Set(seen.map((s) => s[0]))] });
ok('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close();
console.log(`STARTING ISLAND SPAWNS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
