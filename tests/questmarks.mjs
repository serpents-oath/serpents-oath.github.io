// questmarks (Roy 06.11, MapleStory's model), in the real game in headless Chromium, campaign and the online dev start:
//   1. one mark a person, three states: a gold pulsing '!' = a new quest at her level (none for a quest above it: no dim '!'
//      any more), a still grey '?' ('wait') = a quest of hers under way, a gold pulsing '?' = done, the reward waits; the
//      order when one person has several: '?' > '!' > 'wait'
//   2. no '!' on anything that is not a person: the "go here" ground mark carries the quest arrow (questarrow.js, the one
//      over a marked monster, mobmarks.js); a thing to use wears the arrow, a story person the gold '?'; the map's followed
//      goal ('quest') is drawn with the arrow sprite, a tutorial seller with the '?'
//   3. the starting island (online) up to level 3: the marks grow, pulse harder and a gold ring lies under a gold mark;
//      not at level 4, not off the island, never in the campaign
//   4. no page errors
//   PORT=10760 node tests/questmarks.mjs        (serves this folder itself on PORT)
//   QMSHEET=<png> one contact sheet of small shots (default none); QMTMP=<dir> where the shots wait (deleted after)
import path from 'node:path';
import { mkdir, rm, rmdir, readFile } from 'node:fs/promises';
import { ROOT, serve, browserUp, openGame, ok, tally, sleep, quiet } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 10760);
const SHEET = process.env.QMSHEET || '';
const TMP = process.env.QMTMP || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/qm-shots';
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const shots = [];
const frames = (page, n = 3) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
// at: a world spot {x, z} (the shot is framed on it, the mark over it in the upper part); none: the player
async function snap(page, name, label, at = null) {
  if (!SHEET) return;
  await mkdir(TMP, { recursive: true });
  const f = path.join(TMP, name + '.png');
  for (let i = 0; i < 4; i++) { await page.evaluate(() => document.querySelector('#tip:not(.hidden) .tgot')?.click()); await sleep(150); } // (a first-time explanation read through)
  await page.evaluate(() => { const b = document.getElementById('banner'); if (b) b.style.visibility = 'hidden'; }); // (a place's name card over the shot)
  await frames(page, 8);
  const c = await page.evaluate((at) => {
    const g = __g, p = at || g.player.pos, v = new g.R.camera.position.constructor(p.x, g.world.ground(p.x, p.z) + 2, p.z).project(g.R.camera);
    return { x: (v.x * .5 + .5) * innerWidth, y: (-v.y * .5 + .5) * innerHeight };
  }, at);
  const x = Math.max(0, Math.min(1280 - 400, c.x - 200)), y = Math.max(0, Math.min(720 - 300, c.y - 120));
  try { await page.screenshot({ path: f, clip: { x, y, width: 400, height: 300 }, timeout: 120000 }); shots.push({ f, label }); }
  catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 100) + ')'); }
}
// the camera close on a spot, looking at it from the south-east (the game's own view, nearer)
const look = (page, x, z) => page.evaluate(async ([x, z]) => { const g = __g; await g.teleport(x + 3, z + 3); g.player.facing = Math.atan2(x - g.player.pos.x, z - g.player.pos.z); if (g.cam) { g.cam.zoom = .75; g.cam.autoZoom = 1; } }, [x, z]);

// what the marks over heads show now (Quests.drawSigns' pool and main.js's), after a draw
const heads = (page) => page.evaluate(() => { const g = __g; g.quests.drawSigns(0.016); return [...(g.quests.heads?.shown() || []), ...(g.markers?.heads?.shown() || [])]; });

const all = [];
for (const mode of ['campaign', 'online']) {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 3, label: mode });
  await quiet(page);
  await page.waitForFunction(() => [...__g.villagers.values()].filter((v) => v.place === 'elaia').length > 12, null, { timeout: 180000 }).catch(() => console.log('      (few townsfolk in Elaia)'));
  // ---------------------------------------------------------------- 1. the three states over a giver
  const pick = await page.evaluate(async () => {
    const g = __g, Qs = g.quests, { QUESTS } = await import('/js/quests.js');
    const q = QUESTS.find((x) => x.giver.place === 'elaia' && !x.ext && Qs.npcFor(x.giver) && x.steps.some((s) => s.k === 'return'));
    if (!q) return null;
    const npc = Qs.npcFor(q.giver);
    for (const x of QUESTS) if (Qs.isWho(npc, x.giver)) { Qs.done.add(x.id); delete Qs.act[x.id]; } // her other quests out of the way
    Qs.done.delete(q.id); for (const a of q.after || []) Qs.done.add(a);
    g.discovered?.add?.('elaia'); npc.hidden = false;
    window.__qm = { q, npc };
    return { id: q.id, lvl: q.lvl, need: q.takeLvl ?? q.lvl, x: npc.pos.x, z: npc.pos.z };
  });
  ok(`${mode}: an Elaia quest with its giver in town`, !!pick, pick);
  if (pick) {
    await look(page, pick.x, pick.z);
    const own = async () => { const n = await page.evaluate(() => ({ x: window.__qm.npc.pos.x, z: window.__qm.npc.pos.z })); return (await heads(page)).filter((h) => Math.hypot(h.x - n.x, h.z - n.z) < .8); }; // (she may walk about)
    const set = (fn) => page.evaluate(fn);
    // above her level: nothing (no dim '!' with a level)
    await set(() => { const { q } = window.__qm, g = __g; q._lv = q.lvl; q._tk = q.takeLvl; q.lvl = g.hero.level + 4; if (q.takeLvl != null) q.takeLvl = g.hero.level + 4; g.quests.refreshMarks(); });
    const above = await set(() => window.__qm.npc.questSign ?? null), aboveH = await own();
    ok(`${mode}: a quest above her level: no mark at all over the giver (no dim '!')`, above == null && aboveH.length === 0, { above, aboveH });
    const mapAbove = await set(() => __g.map.markers().filter((m) => m.kind === 'qlock' || (m.kind === 'qoffer' && String(m.id).includes(window.__qm.npc.key || '~'))).length);
    ok(`${mode}: nor on the map`, mapAbove === 0, mapAbove);
    // at her level: the gold '!'
    await set(() => { const { q } = window.__qm, g = __g; q.lvl = Math.min(q._lv, g.hero.level); if (q._tk != null) q.takeLvl = Math.min(q._tk, g.hero.level); g.quests.refreshMarks(); });
    const take = await set(() => window.__qm.npc.questSign), takeH = await own();
    const pulse = await page.evaluate(async () => { const g = __g, H = g.quests.heads, out = []; for (let i = 0; i < 8; i++) { g.quests.drawSigns(0.016); out.push(H.shown()[0]?.scale); g.time += .11; } return out; });
    ok(`${mode}: a new quest at her level: a gold '!' over the giver`, take === '!' && takeH.length === 1 && takeH[0].kind === '!', { take, takeH });
    ok(`${mode}: the gold '!' pulses`, Math.max(...pulse) - Math.min(...pulse) > .03, pulse);
    await frames(page, 6); await snap(page, `${mode}-1-new`, `${mode}: ! new quest`, await page.evaluate(() => ({ x: window.__qm.npc.pos.x, z: window.__qm.npc.pos.z })));
    // accepted: the grey '?', still
    await set(() => { const { q, npc } = window.__qm; __g.quests.accept(q, npc); __g.quests.refreshMarks(); });
    const wait = await set(() => window.__qm.npc.questSign), waitH = await own();
    const still = await page.evaluate(() => { const g = __g, H = g.quests.heads, out = []; for (let i = 0; i < 6; i++) { g.quests.drawSigns(0.016); const s = H.shown()[0]; out.push([s?.scale, H.slots[0].root.position.y]); g.time += .13; } return out; });
    ok(`${mode}: under way: a grey '?' over the giver`, wait === 'wait' && waitH.length === 1 && waitH[0].kind === 'wait', { wait, waitH });
    ok(`${mode}: the grey '?' holds still (no pulse, no bob)`, still.every((s) => s[0] === still[0][0] && Math.abs(s[1] - still[0][1]) < 1e-6), still);
    await frames(page, 6); await snap(page, `${mode}-2-wait`, `${mode}: grey ? under way`, await page.evaluate(() => ({ x: window.__qm.npc.pos.x, z: window.__qm.npc.pos.z })));
    // a second quest of hers she can take: the '!' wins over the grey '?'
    const prio1 = await set(() => {
      const { q, npc } = window.__qm, Qs = __g.quests, x = { ...q, id: 'q_qm_extra', steps: q.steps, after: [], story: null, lvl: 1, takeLvl: 1 };
      Qs.__extra = x; const orig = Qs.available.bind(Qs); Qs.available = (y) => (y === q ? false : orig(y)); // (her own is running)
      // markNpc walks the module's list: the stand-in quest goes there for a moment
      return import('/js/quests.js').then(({ QUESTS }) => { QUESTS.push(x); Qs.markNpc(npc); const s = npc.questSign; QUESTS.pop(); Qs.available = orig; Qs.markNpc(npc); return s; });
    });
    ok(`${mode}: one person, a quest under way and a new one: the '!' shows (priority ! > grey ?)`, prio1 === '!', prio1);
    // done: the gold '?'
    await set(() => { const { q } = window.__qm, Qs = __g.quests; Qs.act[q.id].s = q.steps.findIndex((s) => s.k === 'return'); Qs.refreshMarks(); });
    const turn = await set(() => window.__qm.npc.questSign), turnH = await own();
    ok(`${mode}: done, the reward waits: a gold '?' over the giver`, turn === '?' && turnH.length === 1 && turnH[0].kind === '?', { turn, turnH });
    const prio2 = await set(() => {
      const { q, npc } = window.__qm, Qs = __g.quests, x = { ...q, id: 'q_qm_extra2', after: [], story: null, lvl: 1, takeLvl: 1 };
      return import('/js/quests.js').then(({ QUESTS }) => { QUESTS.push(x); Qs.markNpc(npc); const s = npc.questSign; QUESTS.pop(); Qs.markNpc(npc); return s; });
    });
    ok(`${mode}: one person, a reward ready and a new quest: the gold '?' shows (priority ? > !)`, prio2 === '?', prio2);
    ok(`${mode}: one mark a person`, turnH.length === 1 && takeH.length === 1 && waitH.length === 1);
    await frames(page, 6); await snap(page, `${mode}-3-done`, `${mode}: ? reward ready`, await page.evaluate(() => ({ x: window.__qm.npc.pos.x, z: window.__qm.npc.pos.z })));
    await set(() => { const { q } = window.__qm, Qs = __g.quests; delete Qs.act[q.id]; Qs.done.add(q.id); Qs.refreshMarks(); });
  }
  // ---------------------------------------------------------------- 2. the arrow on what is not a person
  const tg = await page.evaluate(async () => {
    const g = __g; if (g.cam) g.cam.zoom = .75; const p = g.player.pos, at = { x: p.x - 3.2, z: p.z - 3.2 };
    g.markTarget = at; g.markWho = null;
    for (let i = 0; i < 40 && !g.markers.goal.U?.root.visible; i++) { document.querySelector('#tip:not(.hidden) .tgot')?.click(); await new Promise((r) => setTimeout(r, 150)); }
    const U = g.markers.goal.U;
    const goal = { vis: !!U?.root.visible, arrow: !!U?.arrow?.userData.qarrow && U.arrow.visible, bang: !!U?.glyph || !!U?.dot };
    // a story thing to use, and a story person, near her
    const n = Object.values(g.npcs)[0] || null;
    const thing = g.addInteract({ pos: { x: p.x + 1.6, z: p.z - 2.6 }, label: 'qm thing', kind: 'story' });
    const person = g.addInteract({ pos: { x: p.x + 5, z: p.z + 6 }, label: 'qm person', kind: 'story', person: true }); // (a story person's spot: main.js also finds her by g.npcs)
    // two whole frames of the game's loop past the new spots (main.js updateMarkers draws them): under load software GL
    // can take more than a second a frame, so a fixed wait may see none
    for (let k = 0, t0 = g.time; k < 2; k++, t0 = g.time) for (let w = 0; w < 600 && g.time === t0; w++) await new Promise((r) => setTimeout(r, 100));
    const sh = g.markers.heads.shown(), kindAt = (q) => sh.find((h) => Math.hypot(h.x - q.x, h.z - q.z) < .5)?.kind || null;
    const out = { goal, thing: kindAt(thing.pos), person: kindAt(person.pos), n: !!n };
    g.removeInteract(person);
    window.__qmThing = thing;
    // the map: the followed goal ('quest') with the arrow sprite
    (g.hiddenMarks ||= []).push({ id: 'qm_goal', kind: 'quest', x: at.x, z: at.z, name: 'qm', until: g.time + 1e4, known: true });
    g.map.open({}); await new Promise((r) => setTimeout(r, 900));
    const one = (k) => { const e = document.querySelector(`.mk.t-${k} .pi`); return e ? e.style.backgroundImage : null; };
    out.mapQuest = one('quest'); out.mapTut = one('tutshop'); g.ui.closeMap();
    const st = getComputedStyle(document.documentElement); out.cssArrow = st.getPropertyValue('--pi-qarrow').trim().slice(0, 30);
    return out;
  });
  ok(`${mode}: the "go here" ground mark carries the quest arrow, no '!'`, tg.goal.vis && tg.goal.arrow && !tg.goal.bang, tg.goal);
  ok(`${mode}: a story thing to use wears the arrow`, tg.thing === 'arrow', tg);
  ok(`${mode}: a story person wears the gold '?' (the step ends with her)`, tg.person === '?', tg);
  ok(`${mode}: the map draws the followed goal with the arrow sprite`, !!tg.cssArrow && !!tg.mapQuest && tg.mapQuest.includes('--pi-qarrow'), { q: tg.mapQuest, css: tg.cssArrow });
  ok(`${mode}: a tutorial seller on the map, if any, wears the '?'`, !tg.mapTut || tg.mapTut.includes('--pi-qmark)'), tg.mapTut);
  await frames(page, 6); await snap(page, `${mode}-4-arrow`, `${mode}: arrow: spot + thing`, await page.evaluate(() => ({ x: __g.player.pos.x - 1.5, z: __g.player.pos.z - 3 })));
  await page.evaluate(() => { const g = __g; g.markTarget = null; g.removeInteract(window.__qmThing); g.hiddenMarks = (g.hiddenMarks || []).filter((m) => m.id !== 'qm_goal'); });
  // ---------------------------------------------------------------- 3. the starting island's boost
  if (mode === 'campaign') {
    const b = await page.evaluate(async () => { const g = __g, { markBoost } = await import('/js/marks.js'); const lv = g.hero.level; g.hero.level = 1; const r = markBoost(g); g.hero.level = lv; return r; });
    ok('campaign: no starting-island boost, even at level 1', b === false, b);
  } else {
    const si = await page.evaluate(async () => {
      const g = __g, { markBoost } = await import('/js/marks.js');
      if (!g.startIsle?.spawn) return { none: true };
      g.godmode = true;
      // her level pinned for the test (the online stand-in server writes its own back every so often)
      window.__qmLv = 1; Object.defineProperty(g.hero, 'level', { get: () => window.__qmLv, set: () => {}, configurable: true });
      const offIsle = markBoost(g);
      for (const k of Object.keys(g.quests.act)) delete g.quests.act[k];
      g.flags = { ...(g.flags || {}), tutDone: 1 };
      const sp = g.startIsle.spawn(); await g.teleport(sp.x, sp.z); g.startIsle.afterTutorial?.();
      const c = g.startIsle.circle; if (c) await g.teleport(c.x + 6, c.z + 14);
      return { offIsle, here: g.startIsle.here(), x: c?.x, z: c?.z };
    });
    ok('online: the dev start reaches the starting island', !si.none && si.here, si);
    ok('online: off the island at level 1: no boost', si.offIsle === false, si);
    if (!si.none) {
      await page.waitForFunction(() => (__g.questFolk?.() || []).some((p) => p.questSign), null, { timeout: 180000, polling: 250 }).catch(() => {});
      const lo = await page.evaluate(async () => { const g = __g, { markBoost } = await import('/js/marks.js'); window.__qmLv = 1; await new Promise((r) => setTimeout(r, 300)); g.quests.drawSigns(0.016); const sh = g.quests.heads.shown(); return { boost: markBoost(g), sh, folk: (g.questFolk?.() || []).map((p) => [p.key, p.questSign]) }; });
      const gold = lo.sh.filter((h) => h.kind !== 'wait');
      ok('online, island, level 1: the marks are boosted (bigger, a gold ring on the ground)', lo.boost && gold.length > 0 && gold.every((h) => h.boost && h.ring && h.scale >= 1.4), lo);
      ok("online, island: the masters (a step of a quest under way) wear the gold '?', never '!'", lo.folk.filter(([k]) => k !== 'si_lykon' && k !== 'si_phaedra' && k !== 'si_boatman').every(([, s]) => s === '?'), lo.folk);
      const m0 = lo.sh.find((h) => h.kind === '?') || lo.sh[0];
      await look(page, m0.x, m0.z); await sleep(4500); // (the shots after the arrival light has faded: level 4, then level 3)
      const hi = await page.evaluate(async () => { const g = __g, { markBoost } = await import('/js/marks.js'); window.__qmLv = 4; await new Promise((r) => setTimeout(r, 300)); g.quests.drawSigns(0.016); const sh = g.quests.heads.shown(); return { boost: markBoost(g), sh }; });
      ok('online, island, level 4: plain marks again (no boost, no ring)', !hi.boost && hi.sh.length > 0 && hi.sh.every((h) => !h.boost && !h.ring && h.scale < 1.2), hi);
      await sleep(7000); await frames(page, 6); await snap(page, 'online-5-isle-lv4', 'island lv4: normal', m0);
      const three = await page.evaluate(async () => { const g = __g, { markBoost } = await import('/js/marks.js'); window.__qmLv = 3; return markBoost(g); });
      ok('online, island, level 3: still boosted (up to level 3)', three === true, three);
      await sleep(1500); await snap(page, 'online-6-isle-lv3', 'island lv3: boosted (ring, bigger)', m0);
    }
  }
  ok(`${mode}: no page errors`, errors.length === 0, errors.slice(0, 3));
  all.push(...errors);
  await ctx.close();
}

// ---------------------------------------------------------------- the contact sheet
if (SHEET && shots.length) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } }), page = await ctx.newPage();
  const cells = await Promise.all(shots.map(async (s) => `<figure><img src="data:image/png;base64,${(await readFile(s.f)).toString('base64')}"><figcaption>${s.label}</figcaption></figure>`));
  await page.setContent(`<style>body{margin:0;background:#1c1018;font:13px sans-serif;color:#efe6cf;display:flex;flex-wrap:wrap;gap:6px;padding:6px;width:1212px}
    figure{margin:0;width:296px}img{width:296px;height:222px;display:block;image-rendering:auto}figcaption{padding:2px 0}</style>${cells.join('')}`);
  await sleep(300);
  const box = await page.evaluate(() => ({ w: document.body.scrollWidth, h: document.body.scrollHeight }));
  await page.screenshot({ path: SHEET, clip: { x: 0, y: 0, width: Math.min(1224, box.w), height: box.h }, type: 'png' });
  console.log('      sheet', SHEET);
  await ctx.close();
}
for (const s of shots) await rm(s.f, { force: true });
await rmdir(TMP).catch(() => {});
await browser.close(); srv.close();
const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
