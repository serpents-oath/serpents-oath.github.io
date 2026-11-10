// BETA ONLINE, the starting island's guide (Roy 05.11, second brief: "VERY guided", marked quest monsters with advice on the
// way, the boat explained and pointed at; js/online/startisle/guide.js):
//   1. text     every guide line in Hebrew, English and Spanish; the letter quest's text names the boat, the pier and Chiron
//   2. signs    the gold '?' over the masters while the first quest asks for them (Roy 06.11: a step under way ends with them), '?' over Phaedra when it leads back to her,
//               drawn by the townsfolk's own head marks (Quests.drawSigns); the '!' of a quest she can take on the minimap
//   3. tips     the quest list, the '!' / '?', the Circle, the marked monsters, a level up, low health: each explained once
//               (ui.tip, the game's first-time explanations)
//   4. marks    a hunt's monsters are marked (Quests.markGoals / markHit, mobmarks.js) inside its area and not outside; the
//               advice says how strong they are next to her; at a level up, where to go next
//   5. boat     the letter's boat step: the arrow on Nausithous at the pier, a gold '?' over him (Roy 06.11), the boat explained
//   PORT=9611 node tests/startisle_guide.mjs   (a static server serving this folder on PORT)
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
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=online&story=ch2&place=elaia&hour=11&gfx=low`, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene && __g.startIsle?.guide, null, { timeout: 900000 });
const until = async (fn, arg, secs = 120) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 250 }); return true; } catch { return false; } };
// a tip shown, the explanations read through as a player would (Got it) so the next one comes
const tipped = (k, secs = 90) => until((k) => { document.querySelector('#tip:not(.hidden) .tgot')?.click(); return __g.ui.tipSeen(k); }, k, secs);

// ---- 1. text
const tx = await page.evaluate(async () => {
  const G = await import('/js/online/startisle/guide.js'), C = await import('/js/online/startisle/content.js'), bad = [];
  const each = (k, v) => { if (typeof v === 'function') v = v.length ? v(...Array.from({ length: v.length }, (_, i) => (i === 0 ? 3 : { he: 'א', en: 'a', es: 'a' }))) : v(); if (!v?.he || !v?.en || !v?.es) bad.push(k); };
  for (const [k, v] of Object.entries(G.GX)) each(k, v);
  for (const [k, v] of Object.entries(G.AREAS)) each('area ' + k, v);
  const L = C.islandQuests().find((q) => q.id === 'q_si_letter'), all = [L.offer, ...L.steps.map((s) => s.text)].map((x) => x.en).join(' ');
  const he = [L.offer, ...L.steps.map((s) => s.text)].every((x) => x.he && x.es);
  return { bad, all, he, lines: C.SAY.lykon.letter.length };
});
ok('every guide line has Hebrew, English and Spanish', tx.bad.length === 0, tx.bad);
ok("the letter quest says: the boat, the landing below the old tower (route79; was Skala's pier), the mainland, one way, Chiron on Elaia's square", /boat/i.test(tx.all) && /landing below the old tower/i.test(tx.all) && /mainland/i.test(tx.all) && /one way|no way back/i.test(tx.all) && /Chiron/.test(tx.all) && /square/.test(tx.all) && tx.he && tx.lines >= 3, tx);

// a new character on the island, Kleon's lessons done
await page.evaluate(async () => {
  const g = __g; g.godmode = true; g.hero.level = 1;
  for (const k of Object.keys(g.quests.act)) delete g.quests.act[k];
  g.flags = { tutDone: 1 };
  const sp = g.startIsle.spawn(); await g.teleport(sp.x, sp.z);
  g.startIsle.afterTutorial();
});
// ---- 3. the first tips
ok('the quest list explained once the first quest is under way (ui.tip)', await tipped('si_quest'), await page.evaluate(() => ({ act: Object.keys(__g.quests.act), here: __g.startIsle.here() })));
// ---- 2. the masters' '?' and the Circle
await page.evaluate(async () => { const c = __g.startIsle.circle; await __g.teleport(c.x + 6, c.z + 14); });
ok('at the Circle: the masters wear a gold "?" while the quest asks for them', await until(() => (__g.questFolk?.() || []).filter((p) => p.key !== 'si_lykon' && p.key !== 'si_phaedra' && p.questSign === '?').length === 4, null, 180), await page.evaluate(() => (__g.questFolk?.() || []).map((p) => [p.key, p.questSign])));
ok('the "?" is drawn by the townsfolk\'s own head marks', await until(() => (__g.quests.heads?.slots || []).some((s) => s.root.visible && s.cur?.kind === '?'), null, 60));
ok('the Circle and the marks over heads explained', (await tipped('si_circle')) && (await tipped('si_signs')));
// the four met: Phaedra's '?'
const ph = await page.evaluate(async () => {
  const g = __g, F = (g.flags.si ||= {}), C = await import('/js/online/startisle/content.js'); F.met = {}; for (const m of C.MASTERS) F.met[m.key] = 1;
  g.quests.advanceExt('q_si_masters', 'masters');
  const P = g.startIsle.folk.list.find((p) => p.key === 'si_phaedra'); g.teleport(P.x + 4, P.z + 4);
  return { step: g.quests.extStep('q_si_masters'), sign: g.startIsle.guide.signOf(P) };
});
ok("the masters met: a gold '?' over Phaedra (back to her)", ph.step === 'phaedra' && ph.sign === '?', ph);
// ---- the minimap's '!' for a quest she can take: Phaedra's nets, once the masters' quest is handed in
const mk = await page.evaluate(async () => {
  const g = __g; g.quests.advanceExt('q_si_masters', 'phaedra'); await new Promise((r) => setTimeout(r, 1200));
  const P = g.startIsle.folk.list.find((p) => p.key === 'si_phaedra');
  return { done: g.quests.done.has('q_si_masters'), sign: g.startIsle.guide.signOf(P), marks: g.map.markers().filter((m) => m.kind === 'qoffer' && String(m.id).includes('q_si')).map((m) => m.id) };
});
ok("a quest she can take: a '!' over Phaedra and on the minimap", mk.done && mk.sign === '!' && mk.marks.includes('qa_q_si_nets'), mk);
// ---- 4. the hunt: marked monsters, inside the area only; the advice
const hunt = await page.evaluate(async () => {
  const g = __g, Qs = g.quests, SI = await import('/js/startisle.js');
  Qs.begin('q_si_nets', 'Phaedra'); Qs.track('q_si_nets');
  const k = SI.siteOf('skala'), goals = Qs.markGoals();
  const mk = (type, x, z) => { const e = g.spawnEnemy(type, x, z, {}); const r = Qs.markHit(goals, e); e.dispose?.(); g.enemies = g.enemies.filter((q) => q !== e); return r; };
  const C = SI.isleCentre();
  return { goals: goals.filter((x) => x.q === 'q_si_nets').length, inside: mk('obFieldRat', k.x + 20, k.z + 10), other: mk('obBilly', k.x + 22, k.z + 8), outside: mk('obFieldRat', C.x + (k.x - C.x) * -1.2, C.z + (k.z - C.z) * -1.2), advice: g.startIsle.guide.huntAdvice('q_si_nets') };
});
ok("the hunt's monsters are marked (mobmarks: Quests.markGoals / markHit), only the asked kind, only in its area", hunt.goals >= 1 && hunt.inside && !hunt.other && !hunt.outside, hunt);
ok('the hunt advice: the monsters\' levels next to hers, in plain words', /level \d+–\d+/.test(hunt.advice?.en || '') && /You are level \d+/.test(hunt.advice.en) && !/בה/.test(hunt.advice.he.split(',')[1] || '') && !!hunt.advice.he && !!hunt.advice.es, hunt.advice);
ok('the marked monsters explained (ui.tip)', await tipped('si_kill'));
// a level up: explained, and where to go next
const lv = await page.evaluate(async () => { const g = __g; g.hero.level = 2; await new Promise((r) => setTimeout(r, 1500)); return { rec: g.startIsle.guide.recommend() }; });
lv.seen = await tipped('si_level');
ok('a level up explained, and the advice says where to go at her level', lv.seen && /You are level 2/.test(lv.rec?.en || '') && /Skala|meadows|ridge|ruins|quest/.test(lv.rec.en), lv);
// low health with a potion: the potions explained
await page.evaluate(() => { const g = __g, H = g.hero; g.godmode = false; H.items.potion_hp = 3; H.hp = Math.round(H.maxHp * .25); });
await sleep(1500);
const pt = await tipped('si_potion');
await page.evaluate(() => { __g.hero.hp = __g.hero.maxHp; __g.godmode = true; });
ok('low health with a potion: drinking one explained', pt);
// ---- 5. the boat
const bt = await page.evaluate(async () => {
  const g = __g, Qs = g.quests;
  for (const id of ['q_si_nets', 'q_si_crows', 'q_si_billy', 'q_si_boars', 'q_si_tusk']) { delete Qs.act[id]; Qs.done.add(id); }
  g.hero.level = 8; Qs.begin('q_si_letter', 'Lykon'); Qs.track('q_si_letter');
  g.flags.si.fire = 1; Qs.advanceExt('q_si_letter', 'fire'); Qs.advanceExt('q_si_letter', 'lykon');
  await new Promise((r) => setTimeout(r, 1500));
  const B = g.startIsle.folk.list.find((p) => p.key === 'si_boatman'), mt = Qs.markTarget(), row = Qs.trackerRows().find((r) => r.id === 'q_si_letter');
  return { step: Qs.extStep('q_si_letter'), arrow: mt && Math.round(Math.hypot(mt.x - B.x, mt.z - B.z)), sign: g.startIsle.guide.signOf(B), text: row?.text?.en, rec: g.startIsle.guide.recommend()?.en };
});
bt.tip = await tipped('si_boat');
ok("the boat step: the arrow on Nausithous at the landing (route79; was Skala's pier)", bt.step === 'boat' && bt.arrow != null && bt.arrow < 2, bt);
ok("the boat step: a gold '?' over Nausithous; the boat explained (one way, Chiron on Elaia's square)", bt.sign === '?' && bt.tip && /landing/.test(bt.text || '') && /landing/.test(bt.rec || ''), bt);
ok('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close();
console.log(`STARTING ISLAND GUIDE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
