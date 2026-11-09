// BETA ONLINE, the starting island (Roy 05.11, starting-island-brief.md: "existing characters untouched"): a character that
// already has a place keeps everything.
//   1. load     play.js onlineSave on a saved world (a place by Athens, level 14, quests open and done, flags): the place, the
//               level, the quests and the flags come back as they were, and no island spawn is asked for; a world with no
//               place (a new character) is the only one that gets one
//   2. in game  an existing character standing by Elaia: the island install leaves her where she is, her quests and flags
//               as they were (no island quest, no flags.si), Kleon's lessons do not start, Chiron may still come to her (only
//               the island holds him back), a fall wakes her by the old rule, the map opens
//               the mainland's level curve keeps its old anchor by Elaia
//   3. rollback ?oldstart=1 (the switch, js/startisle.js START_ISLE_ON): the old start village beside Elaia is laid out again,
//               nothing is built on the island, onlineSpawn is the old one
//   PORT=9611 node tests/startisle_existing.mjs   (a static server serving this folder on PORT)
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9611);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
const errors = [];
const open = async (q) => {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=online&story=ch2&place=elaia&hour=11&gfx=low${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
  return page;
};
const page = await open('&lvl=14');
const pageOld = open('&oldstart=1'); // (loads alongside)

// ---- 1. a saved world loads as it was
const ld = await page.evaluate(async () => {
  const P = await import('/js/online/play.js');
  const world = { v: 2, wh: 5018, pos: [1310.5, -260.2], quests: { act: { q_boars: { s: 1, n: 2 } }, done: ['q_wolves'], tracked: 'q_boars' }, flags: { tutDone: 1, jp: { chironMet: 1 }, caveGen: 2 }, checkpoint: [1300, -250], hero: { slots: [null, null, null, null, null, null] } };
  const row = { id: 'x', name: 'Arete', level: 14, exp: 120, drachma: 900, rev: 7, appearance: { body: 'f', hair: 'f_braids', skin: 'skin_2', outfit: 'f_white_dress', weapon: 'sword' }, world };
  const sv = P.onlineSave(row, [], { hour: 11, keys: null, howSeen: true, wh: 5018 });
  const fresh = P.onlineSave({ ...row, world: null }, [], { hour: 11, keys: null, howSeen: true, wh: 5018 });
  return { pos: sv.pos, quests: sv.quests, flags: sv.flags, check: sv.checkpoint, level: sv.hero?.level, freshPos: fresh.pos ?? null };
});
ok('an existing world keeps its place, checkpoint, quests and flags (no flags.si)', JSON.stringify(ld.pos) === '[1310.5,-260.2]' && JSON.stringify(ld.check) === '[1300,-250]' && ld.quests.act.q_boars.s === 1 && ld.quests.done[0] === 'q_wolves' && ld.flags.tutDone === 1 && !ld.flags.si, ld);
ok('its level stays the row\'s own (14)', ld.level === 14 || ld.level == null, ld.level);
ok('only a world with no place is a new character (the island spawn)', ld.freshPos == null, ld.freshPos);

// ---- 2. in game, by Elaia
const p0 = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z, lvl: __g.hero.level, q: JSON.stringify(__g.quests.state().act), flags: JSON.stringify(__g.flags) }));
await sleep(5000);
const g2 = await page.evaluate(async () => {
  const g = __g, { input } = await import('/js/input.js'), m = await import('/js/online/tutorial.js'), SI = await import('/js/startisle.js');
  const tut = m.runTutorial(g, g.S, { input, running: () => false });
  g.ui.mapBtn.onclick(); const map = !!g.ui.mapOpen; if (map) g.ui.mapBtn.onclick();
  return { x: g.player.pos.x, z: g.player.pos.z, lvl: g.hero.level, q: JSON.stringify(g.quests.state().act), flags: JSON.stringify(g.flags), si: g.flags.si ?? null, isleQ: Object.keys(g.quests.act).filter((k) => k.startsWith('q_si')), tut: !!tut, here: g.startIsle.here(), haven: g.startIsle.haven(g.player.pos), map, on: SI.startIsleOn() };
});
ok('the island install leaves her where she was, at her level', Math.hypot(g2.x - p0.x, g2.z - p0.z) < 2 && g2.lvl === p0.lvl && p0.lvl === 14, { p0, g2 });
ok('her quests and flags as they were: no island quest, no flags.si', g2.q === p0.q && !g2.si && g2.isleQ.length === 0, g2);
ok("Kleon's lessons do not start off the island", !g2.tut && !g2.here, g2);
ok('a fall: the old rule (no island haven); the map opens', g2.haven === null && g2.map, g2);
// Chiron: only the island holds him back
const ch = await page.evaluate(async () => { const g = __g; return { held: !!g.startIsle.here(), src: (await (await fetch('/js/online/jobplaces.js')).text()).includes('!g.startIsle?.here?.()') }; });
ok('Chiron is held back only on the island (here() false here)', !ch.held && ch.src, ch);
// the mainland's levels: the curve's anchor (online/levels.js start cap) stays at the old start beside Elaia, not the island
const lv = await page.evaluate(async () => { const T = await import('/js/terrain.js'), E = T.PLACES.elaia, _ = __g.onlineLevels?.level?.(E.x, E.z), st = __g.onlineLevels?.startPoint?.(), old = __g.poiOldStart; return { st, dE: st && Math.round(Math.hypot(st.x - E.x, st.z - E.z)), old: !!old, dOld: st && old && Math.round(Math.hypot(st.x - old.x, st.z - old.z)) }; });
ok("the mainland's level curve is anchored at the old start by Elaia (unchanged for everyone)", lv.st && lv.dE < 500 && lv.old && lv.dOld < 80, lv);

// ---- 3. the rollback switch
const po = await pageOld;
const ro = await po.evaluate(async () => {
  const g = __g, T = await import('/js/terrain.js'), SI = await import('/js/startisle.js'), P = await import('/js/online/play.js'), E = T.PLACES.elaia;
  const H = g.poiHamlets.find((h) => h.start), at = P.onlineSpawn(g, T);
  return { on: g.startIsle.on, sw: SI.startIsleOn(), H: H && { id: H.id, isle: H.isle, d: Math.round(Math.hypot(H.cx - E.x, H.cz - E.z)) }, isleH: g.poiHamlets.filter((h) => h.isle).length, places: Object.keys(T.PLACES).filter((k) => T.PLACES[k].isle), spawnIsle: SI.onIsle(at.x, at.z), dSpawn: Math.round(Math.hypot(at.x - E.x, at.z - E.z)), quests: Object.keys(g.quests.ext).filter((k) => k.startsWith('q_si')) };
});
ok('?oldstart=1: the switch is off; the old start village beside Elaia is laid out again', !ro.on && !ro.sw && ro.H && !ro.H.isle && ro.H.d < 500, ro);
ok('?oldstart=1: nothing built on the island, the spawn by Elaia', ro.isleH === 0 && ro.places.length === 0 && !ro.spawnIsle && ro.dSpawn < 600 && ro.quests.length === 0, ro);
ok('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close();
console.log(`STARTING ISLAND EXISTING SAVES: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
