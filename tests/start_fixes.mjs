// Roy 27.10 (BETA ONLINE play-test): 6 "you aren't supposed to get all the MOUNTS at the start", 7 "the starting village
// needs to be next to ELAIA", 8 "the village NPCs shouldn't walk through water".
//   online: the start hamlet (poi.js startHamlet) just outside Elaia's wall, the spawn beside it (online/play.js
//     onlineSpawn), checked with ?oldstart=1 (Roy 05.11: new characters now start on the starting island, js/startisle.js;
//     this placement is its rollback, and tests/startisle_flow.mjs checks the island's); a fresh character owns no mount and the satchel lists none (vehicles.js onlineMounts / mountCollection);
//     a save owning all nine is cut back to the Bronze Warhorse; the townsfolk and the crowds of Elaia (its canal) never
//     stand in water, sampled over time
//   campaign: no start hamlet (the campaign's world unchanged), every mount still in the satchel's catalogue, and the
//     people of Elaia and of Larisa (a street and two stalls over its canal) never stand in water
//   PORT=9631 node tests/start_fixes.mjs   (a static server serving this folder on PORT)
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9631);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function boot(q) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => { page.errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&hour=11${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1000);
  return page;
}
// stand at (x, z) and watch the people round her for `secs` seconds: every visible villager and every crowd citizen near
// her, every 0.4 s; returns how many were seen, how many samples, and the ones found in water
async function watch(page, at, secs) {
  await page.evaluate(([x, z]) => { __g.godmode = true; __g.teleport(x, z); }, at);
  await sleep(2500);
  return page.evaluate(async (secs) => {
    const g = __g, W = g.world, wet = [], seen = new Set(); let n = 0;
    const t1 = performance.now() + secs * 1000;
    while (performance.now() < t1) {
      const P = g.player.pos;
      for (const v of g.villagers.values()) {
        if (v.hidden || !v.rig.root.visible || Math.hypot(v.pos.x - P.x, v.pos.z - P.z) > 70) continue;
        n++; seen.add(v.id); const d = W.depthAt(v.pos.x, v.pos.z); if (d > 0 && wet.length < 12) wet.push({ who: v.id, d: +d.toFixed(2), at: [Math.round(v.pos.x), Math.round(v.pos.z)] });
      }
      for (const T of g.poiCrowds?.live || []) for (const [i, f] of (T.set?.folk || []).entries()) {
        if (Math.hypot(f.x - P.x, f.z - P.z) > 70 || (!f.x && !f.z)) continue;
        n++; seen.add(T.id + ':' + i); const d = W.depthAt(f.x, f.z); if (d > 0 && wet.length < 12) wet.push({ who: T.id + ':' + i, d: +d.toFixed(2), at: [Math.round(f.x), Math.round(f.z)] });
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    return { people: seen.size, samples: n, wet };
  }, secs);
}

// ------------------------------------------------------------------ online
{
  const page = await boot('&mode=online&story=ch2&place=elaia&oldstart=1'); // (the old start beside Elaia: the starting island's rollback switch)
  const st = await page.evaluate(async () => {
    const T = await import('/js/terrain.js'), { onlineSpawn } = await import('/js/online/play.js');
    const S = __g.poi.towns.find((s) => s.id === 'elaia'), E = T.PLACES.elaia, sp = onlineSpawn(__g, T), H = __g.poiHamlets.find((h) => h.id === sp.hamlet);
    const far = __g.poiHamlets.filter((h) => !h.start).map((h) => Math.hypot(h.cx - E.x, h.cz - E.z)).sort((a, b) => a - b)[0];
    return { wall: S.Rw, hamlet: sp.hamlet, start: !!H?.start, hamletD: Math.round(Math.hypot(H.cx - E.x, H.cz - E.z)), spawnD: Math.round(Math.hypot(sp.x - E.x, sp.z - E.z)), nearestRoadHamlet: Math.round(far),
      spawnDry: __g.world.depthAt(sp.x, sp.z) === 0, hamletDry: __g.world.depthAt(H.cx, H.cz) === 0, inTown: !!__g.townAt(H.cx, H.cz, 4), lots: H.lots.length };
  });
  console.log('start', JSON.stringify(st));
  ok('online: the start hamlet is the one laid out by Elaia', st.start && st.hamlet === 'hamletStart', st);
  ok('online: the spawn is next to Elaia (under 250 m from its centre; the old hamlet was ' + st.nearestRoadHamlet + ' m)', st.spawnD < 250 && st.hamletD < 250, st);
  ok('online: the hamlet stands outside Elaia\'s wall, not in the town', st.hamletD - 24 > st.wall + 10 && !st.inTown, st);
  ok('online: the hamlet and the spawn are on dry land, with houses', st.spawnDry && st.hamletDry && st.lots >= 4, st);
  // mounts: a fresh character (no saved world): none, and the satchel lists none
  const m = await page.evaluate(async () => {
    const V = __g.vehicles, P = await import('/js/online/play.js'), M = await import('/js/mounts.js');
    const sv = P.onlineSave({ id: 'x', name: 'T', level: 1, exp: 0, hp: 100, mp: 50, drachma: 0, appearance: {}, world: {}, rev: 0 }, []);
    const fresh = { owned: [...V.owned], equipped: V.equipped, listed: V.mountCollection().length, savedVehicles: sv.vehicles ?? null, skill: __g.hero.skills.includes(M.MOUNT_SKILL) };
    // a save that owns all nine (a test or dev start): back to the Bronze Warhorse
    __g.hero.level = 1; V.owned = [...M.MOUNT_IDS]; V.equipped = 'mount_olympus_storm'; V.onlineMounts(__g);
    const all = { owned: [...V.owned], equipped: V.equipped, listed: V.mountCollection().map((r) => r.id), skill: __g.hero.skills.includes(M.MOUNT_SKILL) };
    // one that earned the warhorse and a boss's chicken at level 30, plus a dragon no boss of her level drops
    __g.hero.level = 30; V.owned = [M.STARTER_HORSE, 'mount_spartan_clucker', 'mount_chaos_dragon']; V.equipped = 'mount_spartan_clucker'; V.onlineMounts(__g);
    const some = { owned: [...V.owned], equipped: V.equipped };
    return { fresh, all, some, starter: M.STARTER_HORSE };
  });
  console.log('mounts', JSON.stringify(m));
  ok('online: a fresh character owns no mount, and the satchel lists none', m.fresh.owned.length === 0 && !m.fresh.equipped && m.fresh.listed === 0 && m.fresh.savedVehicles === null && !m.fresh.skill, m.fresh);
  ok('online: a save owning all nine keeps the Bronze Warhorse only (and its Call Mount)', m.all.owned.length === 1 && m.all.owned[0] === m.starter && m.all.equipped === m.starter && m.all.listed.length === 1 && m.all.skill, m.all);
  ok('online: earned mounts are kept, one above any boss drop of her level goes', m.some.owned.join() === [m.starter, 'mount_spartan_clucker'].join() && m.some.equipped === 'mount_spartan_clucker', m.some);
  // the people of Elaia, by its canal and its harbour (a crowd street ran over the canal at 1259, -210)
  const w = await page.evaluate(() => { const S = __g.poi.towns.find((s) => s.id === 'elaia'); return [S.cx, S.cz]; });
  for (const [label, at] of [['the square', w], ['the canal street', [1252, -205]]]) {
    const r = await watch(page, at, 45);
    ok(`online: Elaia (${label}): nobody stands in water`, r.samples > 40 && r.wet.length === 0, r);
  }
  ok('online: no page errors', page.errors.length === 0, page.errors.slice(0, 3));
  await page.screenshot({ path: process.env.SHOT_ONLINE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/start/start_fixes_online.png' });
  await page.context().close();
}

// ------------------------------------------------------------------ campaign
{
  const page = await boot('&story=ch2&place=larisa&lvl=40');
  const c = await page.evaluate(() => ({ start: __g.poiHamlets.some((h) => h.start), n: __g.poiHamlets.length, listed: __g.vehicles.mountCollection().length, owned: __g.vehicles.owned.length }));
  ok('campaign: no start hamlet, the world unchanged (14 road hamlets)', !c.start && c.n === 14, c);
  ok('campaign: the satchel lists the mounts she owns (Roy 28.10)', c.listed === c.owned, c);
  for (const [label, at] of [['the canal street', [-602, -2602]], ['the stalls by the canal', [-621, -2640]]]) {
    const r = await watch(page, at, 45);
    ok(`campaign: Larisa (${label}): nobody stands in water`, r.samples > 40 && r.wet.length === 0, r);
  }
  ok('campaign: no page errors', page.errors.length === 0, page.errors.slice(0, 3));
  await page.context().close();
}
await browser.close();
console.log(`START FIXES: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
