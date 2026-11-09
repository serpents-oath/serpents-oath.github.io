// BETA ONLINE, the starting island, Roy 07.11 (three asks; branch isle2):
//   1. early boat  before the quests are done the boatman's label names the fare (500 drachma) and his talk offers it; with
//                  less than 500 the choice is refused (nothing taken, she stays); with 700 she pays 500 (200 left), sails
//                  once, lands on Elaia's quay with flags.si.left / early set; Chiron's talk needs no letter; a second talk does
//                  nothing. (The server's half: tests/startisle_early_sql.mjs; here the page alone, as before the migration)
//   2. island map  on the island the map opens (no "on no map" toast) over the island's own bounds, its raster painted land
//                  (not sea) at the village and sea off the shore, its marks only (village, Skala, the Circle, the quest marks),
//                  nothing of the mainland (no Elaia, no waystone, no mainland town); g.map.bounds (waypoint / party layers)
//                  follows; across, the mainland map is as before and shows none of the island
//   3. four masters four stand in the Circle, 90 degrees apart on the ring, no Iaso; Circe's reel is the mage's whole first
//                  page (a Hecate spell and the heal); the quest is 'Four Paths' and its texts count four; meeting the four
//                  moves it on; the guide's circle tip says four; the job choice itself is Chiron's as before
//   PORT=9613 node tests/startisle_isle2.mjs   (a static server serving this folder on PORT); SHOTS=dir saves three pictures
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9613);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
page.on('console', (m) => { if (/\[startisle\]|si demo/.test(m.text())) { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=online&story=ch2&place=elaia&hour=11&gfx=low`, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
const until = async (fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 150 }); return true; } catch { return false; } };
const SHOTS = process.env.SHOTS;

// a new character on the island, level 1, nothing done; the talks kept (what was said), the toasts kept
await page.evaluate(async () => {
  const g = __g, { onlineSpawn } = await import('/js/online/play.js'), T = await import('/js/terrain.js');
  g.godmode = true; g.hero.level = 1; g.hero.exp = 0; g.flags = { tutDone: 1 }; g.quests.act = {}; g.quests.done = new Set();
  window.__said = []; window.__toasts = [];
  const t0 = g.ui.toast; g.ui.toast = (h, ...a) => { __toasts.push(String(h)); return t0(h, ...a); };
  const say0 = g.S.say, talk0 = g.S.talk;
  g.S.say = async (who, l) => { __said.push([who, l?.en]); }; g.S.talk = async (lines) => { for (const [w, l] of lines) __said.push([w, l?.en]); };
  window.__real = { say: say0, talk: talk0, choose: g.S.choose };
  const at = onlineSpawn(g, T); g.teleport(at.x, at.z); g.player.facing = at.facing;
  g.startIsle.afterTutorial();
});
await sleep(3000);

// ---- 3. the four masters
const ms = await page.evaluate(async () => {
  const g = __g, SI = g.startIsle, { DAIS } = await import('/js/online/startisle/build.js'), { MASTERS, TX, islandQuests } = await import('/js/online/startisle/content.js'), { demoReel } = await import('/js/online/startisle/masterdemo.js'), { GX } = await import('/js/online/startisle/guide.js');
  const list = SI.folk.list.filter((p) => p.key.startsWith('si_') && p.def.role === 'isle_master');
  const ang = list.map((p) => (Math.atan2(p.x - SI.circle.x, p.z - SI.circle.z) * 180 / Math.PI + 720) % 360).sort((a, b) => a - b);
  const gaps = ang.map((a, i) => ((ang[(i + 1) % ang.length] - a + 360) % 360) || 360);
  const circe = MASTERS.find((m) => m.key === 'circe'), reel = circe ? demoReel(circe) : [];
  const q = islandQuests().find((x) => x.id === 'q_si_masters');
  return { keys: list.map((p) => p.key).sort(), d: list.map((p) => Math.round(Math.hypot(p.x - SI.circle.x, p.z - SI.circle.z) * 10) / 10), dais: Object.keys(DAIS).sort(), gaps, mastersN: MASTERS.length, reel, title: q.title.en, offer: q.offer.en, step: q.steps[0].text.en, all: TX.mastersAll.en, metN: TX.metN(2).en, tip: GX.circle().en, sub: (await import('/js/online/startisle/content.js')).NAMES_SI.circleSub.en };
});
ok('four masters stand in the Circle: warrior, archer, rogue and one mage (Circe); no Iaso', ms.keys.join() === 'si_atalanta,si_autolycus,si_circe,si_kallimachos' && ms.mastersN === 4 && ms.dais.join() === 'atalanta,autolycus,circe,kallimachos', ms.keys);
ok('on the ring, evenly spaced: 90 degrees apart', ms.d.every((d) => Math.abs(d - 7.2) < .3) && ms.gaps.every((x) => Math.abs(x - 90) < 2), { d: ms.d, gaps: ms.gaps });
ok("Circe's reel is the mage's whole first page: a Hecate spell and the heal among it, the basic attack first", ms.reel[0] === '__basic' && ms.reel.includes('heal') && ms.reel.length >= 4, ms.reel);
ok("the quest 'Four Paths' and every text of it count four (title, offer, step, the Circle's name, Kleon's words, the tip)", /^Four Paths$/.test(ms.title) && /Four masters/.test(ms.offer) && /four masters/.test(ms.step) && /all four/.test(ms.all) && /2 of 4/.test(ms.metN) && /Four/.test(ms.sub) && /Four .*masters.*warrior, archer, rogue and mage/.test(ms.tip.replace(/<[^>]+>/g, '')), ms);
// meeting the four moves the quest on (the demonstration itself: tests/startisle_flow.mjs)
const met = await page.evaluate(async () => {
  const g = __g, SI = g.startIsle, { MASTERS } = await import('/js/online/startisle/content.js');
  g.teleport(SI.circle.x + 3, SI.circle.z + 3); await new Promise((r) => setTimeout(r, 1500));
  const toasts = [];
  for (const m of MASTERS) { // (watch: the demonstration opens and is closed at once; the demonstration itself: tests/startisle_flow.mjs)
    __toasts.length = 0; const p = SI.folk.list.find((q) => q.key === 'si_' + m.key); const t0 = g.S.choose; g.S.choose = async () => 0;
    const pr = SI.folk.use(p); for (let k = 0; k < 200 && !(g.siDemo || g.jobTrailer); k++) await new Promise((r) => setTimeout(r, 50)); (g.jobTrailer || g.siDemo)?.skip?.(); g.siDemo?.close?.(); await pr;
    g.S.choose = t0; toasts.push(__toasts.join(' | '));
  }
  return { toasts, step: g.quests.extStep('q_si_masters'), met: Object.keys(g.flags.si.met || {}).filter((k) => !k.endsWith('_shown')).sort() };
});
ok('after the four are met: "Masters met: n of 4", then "all four masters", the quest on to Phaedra', /1 of 4/.test(met.toasts[0]) && /all four masters/.test(met.toasts[3]) && met.step === 'phaedra' && met.met.join() === 'atalanta,autolycus,circe,kallimachos', met);
if (SHOTS) { // the Circle of four, seen from the way in
  await page.evaluate(() => { const g = __g, c = g.startIsle.circle; g.teleport(c.x, c.z + 2.5); g.ui.toast = () => {}; });
  await sleep(2500); await page.screenshot({ path: `${SHOTS}/isle2-circle.png`, timeout: 180000 });
  await page.evaluate(() => { const t0 = __g.ui.toast; __g.ui.toast = (h, ...a) => { __toasts.push(String(h)); }; });
}

// ---- 2. the island map
await until(() => __g.map.done && __g.map.isle.done, null, 300);
const mp = await page.evaluate(async () => {
  const g = __g, SI = await import('/js/startisle.js'), T = await import('/js/terrain.js'), c = SI.isleCentre(), v = SI.siteOf('village'), I = g.map.isle, b = I.bounds;
  const px = (x, z) => { const d = I.ctx.getImageData(Math.floor((x - b.x0) / (b.x1 - b.x0) * I.N), Math.floor((z - b.z0) / (b.z1 - b.z0) * I.N), 1, 1).data; return [d[0], d[1], d[2]]; };
  __toasts.length = 0;
  g.ui.mapBtn?.onclick?.();
  const opened = !!g.ui.mapOpen, o = g.map.options(), ids = o.markers.map((m) => m.id);
  const isleOnly = o.markers.every((m) => m.x != null && SI.onIsle(m.x, m.z));
  const el = document.getElementById('worldmap'), marks = el ? el.querySelectorAll('.mapmarks .mk').length : 0, player = el ? !!el.querySelector('.mk.t-player') : false;
  const gb = g.map.bounds;
  return { opened, toast: __toasts.join(' | '), isleOnly, ids, marks, player, bounds: o.bounds, isle: SI.ISLE.R, centre: c, sameB: gb === b, zoom: o.zoom, img: o.image === I.canvas && I.done, land: px(v.x, v.z), sea: px(c.x + 760, c.z + 760), skala: px(SI.siteOf('skala').x, SI.siteOf('skala').z), main: T.PLACES.elaia && !ids.includes('elaia'), roadsIsle: T.roads.filter((r) => r.isle).length };
});
const seaLike = (p) => p[2] > p[0] && p[2] >= p[1] - 25, landLike = (p) => !seaLike(p);
ok('on the island the map opens (no toast)', mp.opened && !mp.toast, mp.toast);
ok("over the island's own bounds (its middle, 1.6 km across), whole in the view (zoom 1), its own painted raster", Math.abs(mp.bounds.x1 - mp.bounds.x0 - 2 * mp.isle) < 1 && Math.abs((mp.bounds.x0 + mp.bounds.x1) / 2 - mp.centre.x) < 1 && mp.zoom === 1 && mp.img && mp.sameB, mp.bounds);
ok('the raster: land at the village and at Skala, sea off the shore', landLike(mp.land) && landLike(mp.skala) && seaLike(mp.sea), { land: mp.land, skala: mp.skala, sea: mp.sea });
ok('its marks only: the village, Skala, the Circle, the watch-post, the quest mark; nothing of the mainland (no Elaia), her arrow', mp.isleOnly && ['si_village', 'si_skala', 'si_circle', 'si_ruins'].every((id) => mp.ids.includes(id)) && !mp.ids.includes('prote') && mp.main && mp.marks >= 4 && mp.player && mp.ids.some((id) => /^q/.test(id)), mp.ids);
if (SHOTS) { await sleep(600); await page.screenshot({ path: `${SHOTS}/isle2-map.png`, timeout: 180000 }); }
await page.evaluate(() => { if (__g.ui.mapOpen) __g.ui.mapBtn.onclick(); });
ok('the island roads are on it (laid), and the mainland raster still paints the island as sea', mp.roadsIsle >= 3 && await page.evaluate(async () => { const g = __g, SI = await import('/js/startisle.js'), T = await import('/js/terrain.js'), c = SI.isleCentre(), N = g.map.canvas.width, d = g.map.ctx.getImageData(Math.floor((c.x + T.HALF) / T.SIZE * N), Math.floor((c.z + T.HALF) / T.SIZE * N), 1, 1).data; return d[2] > d[0]; }));

// ---- 1. the early boat
await page.evaluate(() => { const P = __g.startIsle.folk.list.find((q) => q.key === 'si_boatman'); __g.teleport(P.x + 1.5, P.z + 1); });
await sleep(3000);
const poor = await page.evaluate(async () => {
  const g = __g, P = g.startIsle.folk.list.find((q) => q.key === 'si_boatman');
  const label = g.interactables.find((i) => i.pos === P.pos)?.label?.();
  g.hero.items.drachma = 100; __said.length = 0; __toasts.length = 0;
  let asked = null; g.S.choose = async (who, l, opts) => { asked = [l.en, opts.map((o) => o.en)]; return 0; };
  await g.startIsle.talk.boatman();
  return { label, asked, said: __said.map((x) => x[1]), left: g.flags.si?.left, purse: g.hero.count('drachma'), here: g.startIsle.here() };
});
ok('before the quests his label names the fare: "Sail to Elaia (500 drachma)"', poor.label === 'Sail to Elaia (500 drachma)', poor.label);
ok('his talk offers it: "500 drachma... Ready?" with "Pay 500 drachma and sail" / "Not yet"', /500 drachma/.test(poor.asked?.[0] || '') && poor.asked?.[1]?.[0] === 'Pay 500 drachma and sail' && poor.asked?.[1]?.[1] === 'Not yet', poor.asked);
ok('with 100 drachma: refused in his words, nothing taken, she stays', poor.said.some((s) => /do not have 500 drachma/.test(s || '')) && poor.purse === 100 && !poor.left && poor.here, poor);
if (SHOTS) { // the real choice on screen (his line before it stays scripted: it waits for a click)
  await page.evaluate(() => { __g.S.choose = __real.choose; window.__boat = __g.startIsle.talk.boatman(); });
  const choice = await until(() => document.querySelector('.choices button'), null, 20);
  await sleep(500); await page.screenshot({ path: `${SHOTS}/isle2-boat.png`, timeout: 180000 });
  if (choice) { await page.evaluate(() => { [...document.querySelectorAll('.choices button')].pop()?.click(); }); await page.evaluate(() => __boat); }
  else { await page.evaluate(() => { __g.S.choose = async () => 1; }); }
}
const paid = await page.evaluate(async () => {
  const g = __g, SI = await import('/js/startisle.js');
  g.hero.items.drachma = 700; __said.length = 0; __toasts.length = 0;
  let tps = 0; const tp0 = g.teleport; g.teleport = (...a) => { tps++; return tp0(...a); };
  g.S.choose = async () => 0;
  const t0 = performance.now();
  const a = g.startIsle.talk.boatman(), b = g.startIsle.talk.boatman(); await Promise.all([a, b]); // (two clicks at once)
  const AR = SI.arrivalOf(), p = g.player.pos;
  const r = { tps, secs: Math.round((performance.now() - t0) / 100) / 10, purse: g.hero.count('drachma'), si: { ...g.flags.si, met: undefined }, dQuay: Math.hypot(p.x - AR.x, p.z - AR.z), here: g.startIsle.here(), chiron: g.flags.jp?.chironMet, cut: g.cutscene, visible: g.player.rig.root.visible, toasts: __toasts.join(' | '), letter: g.quests.act.q_si_letter, masters: !!g.quests.act.q_si_masters };
  await g.startIsle.talk.boatman(); r.tps2 = tps; r.purse2 = g.hero.count('drachma'); r.idle = __said.slice(-1)[0]?.[1];
  g.teleport = tp0; return r;
});
ok('with 700 drachma: she sails once (two clicks, one crossing), 500 paid, 200 left', paid.tps === 1 && paid.purse === 200, { tps: paid.tps, purse: paid.purse });
ok("lands on Elaia's quay, off the island; flags.si.left and early set; the game hers again; Chiron on the square", paid.dQuay < 3 && !paid.here && paid.si.left === 1 && paid.si.early === 1 && !paid.cut && paid.visible && paid.chiron === 1, paid);
ok('told so: "500 drachma paid", then Elaia', /500 drachma paid/.test(paid.toasts) && /Elaia/.test(paid.toasts), paid.toasts);
ok('no letter quest was needed or started; her island quest stays as it was', paid.letter == null && paid.masters, { letter: paid.letter, masters: paid.masters });
ok('a second talk after the crossing: nothing more, nothing taken', paid.tps2 === 1 && paid.purse2 === 200 && /calm today/.test(paid.idle || ''), { tps2: paid.tps2, idle: paid.idle });
// Chiron: no letter in hand, his own words go on (the job choice unchanged)
const ch = await page.evaluate(async () => { const r = await __g.startIsle.chironHandoff(); return { r, act: !!__g.quests.act.q_si_letter }; });
ok("Chiron's handoff has nothing to take (no letter): his four-paths talk goes on as ever", ch.r === false && !ch.act, ch);
// across: the mainland map, as before, with nothing of the island
const mp2 = await page.evaluate(async () => { const SI = await import('/js/startisle.js'); const g = __g; g.ui.mapBtn?.onclick?.(); const o = g.map.options(), open = !!g.ui.mapOpen, b = g.map.bounds; if (open) g.ui.mapBtn.onclick(); return { open, mainland: o.bounds.x0 === -5018 && b.x0 === -5018, isleMarks: o.markers.filter((m) => m.x != null && SI.onIsle(m.x, m.z)).map((m) => m.id), img: o.image === g.map.canvas }; });
ok("across: the mainland's map opens as before (its bounds, its image), none of the island's marks on it", mp2.open && mp2.mainland && mp2.isleMarks.length === 0 && mp2.img, mp2);
ok('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close();
console.log(`STARTING ISLAND (isle2): ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
