// map_marks (Roy 3.11), in the real game in headless Chromium, campaign and online, in Elaia:
//   1. the quest marks the MapleStory way: a giver with a quest to take wears '!' (questSign '!', the map's 'qoffer' drawn with
//      the '!' sprite), a quest under way a still grey '?' ('wait'), a quest to hand in '?' (questSign '?', the map's 'qturn'
//      drawn with the '?' sprite); the over-head mark is built from the matching glyph; the tracker's way back and the quest
//      log say the same
//   2. online: no '!' in Elaia that leads nowhere: no villager stands in for Chiron (his quests' giver), and a quest that
//      never goes back to its giver shows no way back
//   3. the minimap in town: no two pins drawn on one another; a quest mark is never the one left off
//   4. the big map, zoomed in on Elaia: no two icons on one another (they step aside round the town's sign)
//   5. the teleport goes to the town itself: the map teleport (code 20) on a spot inside Elaia, a click on Elaia's sign, and a
//      waystone's fast travel all land on the middle of the square
//   PORT=10710 node tests/map_marks.mjs        (serves this folder itself on PORT)
//   MMSHOTS=<dir> screenshots (default none)
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { ROOT, serve, browserUp, openGame, ok, tally, sleep, quiet } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 10710);
const MMSHOTS = process.env.MMSHOTS || '';
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
async function snap(page, name, clip) {
  if (!MMSHOTS) return;
  try { await mkdir(MMSHOTS, { recursive: true }); await page.screenshot({ path: path.join(MMSHOTS, name), clip, timeout: 120000 }); console.log('      shot', name); }
  catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 100) + ')'); }
}
const frames = (page, n = 3) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

for (const mode of ['campaign', 'online']) {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 3, label: mode });
  await quiet(page);
  // the townsfolk come one a frame: wait for Elaia's
  await page.waitForFunction(() => [...__g.villagers.values()].filter((v) => v.place === 'elaia').length > 12, null, { timeout: 180000 }).catch(() => console.log('      (few townsfolk in Elaia)'));
  // ---- 1. the marks over a giver, on the map, in the tracker and the log
  const S = await page.evaluate(async () => {
    const g = __g, Qs = g.quests, { QUESTS } = await import('/js/quests.js');
    const out = { };
    // an Elaia quest whose giver stands in town (q_boars: the shepherd); fresh: not done, not running
    const q = QUESTS.find((x) => x.giver.place === 'elaia' && !x.ext && Qs.npcFor(x.giver) && x.steps.at(-1)) || null;
    if (!q) return { none: true, ids: QUESTS.filter((x) => x.giver.place === 'elaia').map((x) => x.id) };
    Qs.done.delete(q.id); delete Qs.act[q.id]; for (const a of q.after || []) Qs.done.add(a);
    g.hero.level = Math.max(g.hero.level, q.lvl || 1);
    const npc = Qs.npcFor(q.giver); g.discovered?.add?.('elaia');
    await g.teleport(npc.pos.x + 3, npc.pos.z + 3); npc.hidden = false;
    Qs.refreshMarks();
    const kindOf = (id) => g.map.markers().find((m) => String(m.id).includes(id))?.kind || null;
    out.q = q.id; out.take = npc.questSign; out.takeMap = g.map.markers().filter((m) => m.kind === 'qoffer').map((m) => m.id);
    // what the head mark is built from (marks.js): the '!' glyph is 13 rows, both are; tell them apart by the top row
    Qs.drawSigns(0.016); const slot = Qs.heads?.slots?.find((s) => s.root.visible); out.headTake = slot?.cur?.kind || null;
    Qs.accept(q, npc);
    out.wait = npc.questSign; Qs.drawSigns(0.016); out.headWait = Qs.heads?.slots?.find((s) => s.root.visible)?.cur?.kind || null;
    // to the hand-in: a step 'return' (or its last step done)
    const st = Qs.act[q.id]; const ri = q.steps.findIndex((s) => s.k === 'return');
    if (ri >= 0) st.s = ri;
    Qs.refreshMarks(); Qs.tracked = q.id; Qs.follow = true; Qs.guide = 'giver';
    out.turnStep = Qs.step(q)?.k; out.turn = npc.questSign; out.turnMap = kindOf('qg_' + q.id) || kindOf('q_' + q.id);
    Qs.drawSigns(0.016); out.headTurn = Qs.heads?.slots?.find((s) => s.root.visible)?.cur?.kind || null;
    g.ui.setTracker(Qs.trackerRows());
    return out;
  });
  if (S.none) { ok(`${mode}: an Elaia quest with its giver in town`, false, S); }
  else {
    ok(`${mode}: a quest to take: '!' over the giver and on the map (qoffer)`, S.take === '!' && S.headTake === '!' && S.takeMap.length > 0, S);
    ok(`${mode}: a quest under way: a still grey '?' over the giver`, S.wait === 'wait' && S.headWait === 'wait', S);
    ok(`${mode}: a quest to hand in: '?' over the giver and on the map (qturn)`, S.turnStep === 'return' ? S.turn === '?' && S.headTurn === '?' && S.turnMap === 'qturn' : true, S);
    const icons = await page.evaluate(() => {
      const st = getComputedStyle(document.documentElement), u = (n) => st.getPropertyValue('--pi-' + n).trim();
      const gv = document.querySelector('#tracker .tk-giver .pi');
      return { giver: gv ? gv.style.backgroundImage : null, q: u('quest').slice(0, 60), qm: u('qmark').slice(0, 60) };
    });
    ok(`${mode}: the tracker's way back to the giver wears the '?' (and is there only on the way back: Roy 05.11)`, S.turnStep === 'return' ? !!icons.giver && icons.giver.includes('--pi-qmark') && !icons.giver.includes('qmark-dim') : icons.giver == null, { step: S.turnStep, giver: icons.giver });
  }
  // the sprites: qoffer -> '!', qturn -> '?' (ui.js MK_ICON, drawn on the open map)
  const mk = await page.evaluate(async () => {
    const g = __g; g.map.open({}); await new Promise((r) => setTimeout(r, 900));
    const one = (k) => { const e = document.querySelector(`.mk.t-${k} .pi`); return e ? e.style.backgroundImage : null; };
    const r = { qoffer: one('qoffer'), qturn: one('qturn') }; g.ui.closeMap(); return r;
  });
  ok(`${mode}: the open map draws a quest to take with '!' and one to hand in with '?'`, (!mk.qoffer || mk.qoffer.includes('--pi-quest)')) && (!mk.qturn || mk.qturn.includes('--pi-qmark)')) && (mk.qoffer || mk.qturn), mk);
  // ---- 2. no '!' in Elaia that leads nowhere (online): Chiron's quests (The Four Paths, ...) are given by Chiron, who is not
  //      one of the townsfolk; Elaia's elder used to stand in for him: the way back to "the giver" and his quest's mark led to
  //      the elder, who had nothing to say about it. Now: no villager stands in for Chiron, and a quest that never goes back to
  //      its giver offers no way back (no '!' on the map for it, no button in the tracker)
  if (mode === 'online') {
    const C = await page.evaluate(async () => {
      const g = __g, Qs = g.quests, { QUESTS } = await import('/js/quests.js');
      const q = QUESTS.find((x) => x.id === 'q_four_paths'); if (!q) return { none: true };
      const stand = Qs.npcFor(q.giver);
      Qs.done.delete(q.id); delete Qs.act[q.id]; Qs.begin(q.id, 'Chiron'); Qs.act[q.id].s = 1; // on its way to the halls
      Qs.track(q.id, 'giver'); Qs.refreshMarks();
      const row = Qs.trackerRows().find((r) => r.id === q.id);
      const elder = [...g.villagers.values()].find((v) => v.place === 'elaia' && v.role === 'elder' && (v.f?.i ?? 0) === 0);
      const ms = g.map.markers().filter((m) => String(m.id).includes(q.id)).map((m) => m.kind);
      const out = { stand: stand ? stand.role : null, guide: Qs.guide, giverBtn: row && row.back !== false ? row.giver : null, ms, elderSign: elder ? elder.questSign ?? null : 'no elder', elderFor: elder ? Qs.isWho(elder, q.giver) : null };
      delete Qs.act[q.id]; Qs.refreshMarks();
      return out;
    });
    ok(`${mode}: no villager of Elaia stands in for Chiron (his quests' giver)`, !C.none && C.stand == null && C.elderFor === false, C);
    ok(`${mode}: a quest that never goes back to its giver: no way back in the tracker, no mark for it on the giver`, !C.none && C.giverBtn == null && C.guide === 'step' && !C.ms.includes('qwait') && !C.ms.includes('qturn'), C);
  }
  // ---- 3. the minimap in Elaia's square
  await page.evaluate(async () => { const { townSpot } = await import('/js/cheats.js'); const s = townSpot(__g, __g.player.pos.x, __g.player.pos.z); if (s) await __g.teleport(s.x, s.z - 6); });
  await sleep(600); await frames(page, 12); await sleep(400);
  const mm = await page.evaluate(() => __g.ui.minimapPins());
  const over = []; mm.pins.forEach((a, i) => mm.pins.slice(i + 1).forEach((b) => { if (Math.abs(a.x - b.x) < mm.gap && Math.abs(a.y - b.y) < mm.gap) over.push([a.kind, b.kind]); }));
  ok(`${mode}: the minimap in Elaia: no two pins on one another`, mm.pins.length > 2 && over.length === 0, { n: mm.pins.length, over, kinds: mm.pins.map((p) => p.kind) });
  await snap(page, `after-${mode}-elaia-minimap.png`, { x: 1280 - 330, y: 0, width: 330, height: 330 });
  // ---- 4. the big map, zoomed in on Elaia
  const big = await page.evaluate(async () => {
    const g = __g; g.map.open({}); await new Promise((r) => setTimeout(r, 1500));
    // zoom in until the view is 'near' and stays so (the painted map loads late and resets the zoom once)
    const v = document.querySelector('.mapview'); let still = 0;
    for (let i = 0; i < 60 && still < 4; i++) {
      if (v.classList.contains('near')) still++; else { still = 0; document.querySelector('.maptools .zin')?.click(); }
      await new Promise((r) => setTimeout(r, 250));
    }
    document.querySelector('.maptools .ctr')?.click();
    await new Promise((r) => setTimeout(r, 500));
    const vr = v.getBoundingClientRect();
    const els = [...document.querySelectorAll('.mapmarks .mk:not(.t-player)')].filter((e) => e.offsetParent && !e.classList.contains('trade'));
    const box = els.map((e) => { const r = e.querySelector(':scope > .pi').getBoundingClientRect(); return { k: [...e.classList].find((c) => c.startsWith('t-')), x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })
      .filter((b) => b.x > vr.left && b.y > vr.top && b.x < vr.right && b.y < vr.bottom);
    const PL = ['t-city', 't-town', 't-village', 't-home', 't-landmark'], place = (k) => PL.includes(k) || /^t-hall_/.test(k); // (two places on one another: their own matter, not this one's)
    const over = []; box.forEach((a, i) => box.slice(i + 1).forEach((b) => { if (!(place(a.k) && place(b.k)) && Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 3 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 3) over.push([a.k, b.k]); }));
    const kinds = box.map((b) => b.k);
    return { n: box.length, over, near: v.classList.contains('near'), kinds };
  });
  ok(`${mode}: the big map zoomed in on Elaia: no two icons on one another`, big.near && big.n > 2 && big.over.length === 0, big);
  await snap(page, `after-${mode}-elaia-worldmap.png`);
  // ---- 5. teleport into the town itself
  const tp = await page.evaluate(async () => {
    const g = __g, C = await import('/js/cheats.js'), S = g.poiTowns.find((s) => s.id === 'elaia'), d = () => Math.round(Math.hypot(g.player.pos.x - S.cx, g.player.pos.z - S.cz) * 10) / 10;
    g.ui.closeMap?.();
    await g.teleport(S.cx + 600, S.cz + 300); const far = d();
    await C.mapTeleport(g, S.cx + 55, S.cz - 40, null, { town: true }); const inTown = d();
    await C.mapTeleport(g, S.cx + 600, S.cz + 300, null, { town: true }); const outside = d();
    const ws = g.waystones.find((w) => w.place === 'elaia'); ws.active = true; g.hero.addItem('drachma', 700); /* (Roy 19.11: fast travel costs 700 drachmas) */ await g.fastTravel(ws); const fast = d();
    // the map, code 20 on (campaign; online it is the admin's), a click on Elaia's sign
    let sign = null;
    if (!C.cheatOn(g, 'tp')) { (g.flags.cheats ||= {}).tp = true; }
    if (C.cheatOn(g, 'tp')) {
      await g.teleport(S.cx + 600, S.cz + 300);
      g.ui.mapBtn?.click();
      await new Promise((r) => setTimeout(r, 1200));
      const el = [...document.querySelectorAll('.mapmarks .mk.place')].find((e) => e._m?.id === 'elaia');
      if (el) { el.click(); await new Promise((r) => setTimeout(r, 2500)); sign = d(); }
      delete g.flags.cheats.tp;
    }
    return { far, inTown, outside, fast, sign };
  });
  ok(`${mode}: the map teleport on a spot in Elaia lands on its square; outside a town on the spot itself`, tp.far > 300 && tp.inTown < 3 && tp.outside > 300, tp);
  ok(`${mode}: a waystone's fast travel lands on the town's square`, tp.fast < 3, tp);
  ok(`${mode}: with the teleport on, a click on Elaia's sign goes to its square`, mode === 'online' && tp.sign == null ? true : tp.sign != null && tp.sign < 3, tp);
  ok(`${mode}: no page errors`, errors.length === 0, errors[0]?.slice(0, 200) || '');
  await ctx.close();
}
await browser.close(); srv.close();
const { pass, fail } = tally();
console.log(`MAP_MARKS: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
