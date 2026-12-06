// Integration 09.11: no shop row may show an id for a name (set_argive_sword1@37^e, sa_rog_*): every offer of every shop (town
// roles, the four halls, online and campaign, many levels) and the row drawn in the shop window carry the item's own name.
//   PORT=9660 node tests/shop_names.mjs   (a static server serving this folder on PORT)
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9660);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const online of [false, true]) {
  const tag = online ? 'online' : 'campaign';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.stack || e).slice(0, 300)));
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=en${online ? '&mode=online' : ''}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(500);
  const r = await page.evaluate(async () => {
    const g = __g, { t } = await import('/js/i18n.js'), bad = [], seen = new Set();
    const S = g.poiTowns.find((s) => s.id === 'elaia');
    const npcs = ['weaponsmith', 'armourer', 'trader', 'priest'].map((role) => ({ role, place: 'elaia', S, key: role }));
    const hall = (g.jobPlaces?.people?.list || []).map((p) => p.shop).filter(Boolean);
    let n = 0;
    for (const lv of [1, 5, 10, 20, 37, 60, 100, 150, 200, 300]) {
      g.hero.level = lv;
      for (const npc of [...npcs, ...hall]) {
        for (const o of g.shops.stock(npc)) {
          n++; const nm = t(o.name), k = (npc.role || npc.key) + '|' + o.id; if (seen.has(k)) continue; seen.add(k);
          if (!nm || /[@^_]/.test(nm)) bad.push([npc.role || npc.key, lv, o.id, nm]);
        }
        for (const o of g.shops.sellList(lv)) { const nm = t(o.name); if (!nm || /[@^_]/.test(nm)) bad.push(['sell', lv, o.id, nm]); }
      }
    }
    return { n, hall: hall.length, bad: bad.slice(0, 20) };
  });
  // (the floor only says "enough offers were looked at". The campaign's four Elaia shops gave 420 over the ten levels until potions178
  // (Roy 15.11, CHANGE_LEDGER: the draughts are sold by town, so Elaia's priest lists 6 a level, not 22): 260 since then, measured
  // at 234e88d^ and at head; online the halls keep it far above 300. Divine Paths (Roy 05.12): no campaign shop sells a skill, 200 since)
  ok(`${tag}: no offer of any shop has an id-looking name`, r.n > (online ? 300 : 150) && r.bad.length === 0 && (!online || r.hall >= 4), r);
  // a staged offer whose name is the raw id (what the preview showed): the row still reads the item's own name
  const row = await page.evaluate(async () => {
    const g = __g, C = await import('/js/catalog.js'), ids = ['set_argive_sword1@37^e', 'sa_rog_knucklebone_charm', 'sa_rog_twin_keres', 'sa_rog_parazonium'];
    for (const id of ids) C.resolve(id);
    const S = g.poiTowns.find((s) => s.id === 'elaia'), npc = { role: 'weaponsmith', place: 'elaia', S, key: 'weaponsmith' };
    const real = g.shops.stock.bind(g.shops);
    g.shops.stock = (n) => ids.map((id) => ({ key: (/rog_(knuckle|twin)/.test(id) ? 'g:' : 'w:') + id, id, kind: /rog_(knuckle|twin)/.test(id) ? 'gear' : 'weapon', name: id, desc: '', icon: null, price: [{ id: 'drachma', n: 5, name: 'Drachma' }], can: true, min: 1 }));
    g.shops.open(npc);
    await new Promise((r) => setTimeout(r, 900));
    const names = [...document.querySelectorAll('#shop .offer')].filter((li) => !String(li.dataset.k).startsWith('r:')).map((li) => li.querySelector('.nm').textContent); // (shopstock, Roy 20.11: the rotating stock's rows follow the staged ones; they are not this check's)
    g.ui.closeShop?.(); g.shops.stock = real;
    return names;
  });
  ok(`${tag}: staged offers named by their raw ids are drawn with the item's own names`, row.length === 4 && /Argive/.test(row[0]) && (!online || row.every((x) => !/[@^_]/.test(x))), row); // (the rogue's sa_rog_* pieces are online-only: no such id in the campaign)
//;
  ok(`${tag}: no page errors`, errs.length === 0, errs.slice(0, 2));
  await ctx.close();
}
await browser.close();
console.log(`\n${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
