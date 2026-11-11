// Roy 11.11 (quests85), campaign and BETA ONLINE, real game in headless Chromium:
//   1. a quest's kill counts anywhere: a boar 3 km from the quest's place counts; the followed quest's map mark carries no
//      area any more (no red dashed ring), and the mob marks have no grounds (Quests.markGoals c: null)
//   2. no order between objectives: a kill objective further on (after a step of another kind) counts from the start, keeps
//      its count, and is passed at once when the quest gets there
//   3. the tracker's (and the quest log's) step marks: not started = an empty circle, under way (1/4) = a yellow circle
//      (li.go), done = struck through (li.ok, as before)
//   4. the quest progress banner ("1/4 Wild Boar") is 1.8 x its old size (22 px -> 39.6 px; 18 -> 32.4 on a small screen)
//   PORT=9810 node tests/quest_anywhere.mjs        QSHOTS=<dir> small screenshots (default: the scratchpad's quests85; 0: none)
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { ok, tally, serve, browserUp, openGame, quiet, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9810);
const QSHOTS = process.env.QSHOTS ?? '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/quests85';
const frames = (page, n = 3) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
async function snap(page, sel, name, pad = 0) {
  if (QSHOTS === '0') return;
  try {
    await mkdir(QSHOTS, { recursive: true });
    const b = await page.evaluate((sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? { x: r.left, y: r.top, width: r.width, height: r.height } : null; }, sel);
    if (!b) { console.log('      (no shot', name, ')'); return; }
    const clip = { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad), width: b.width + pad * 2, height: b.height + pad * 2 };
    await page.screenshot({ path: path.join(QSHOTS, name), clip, timeout: 120000 }); console.log('      shot', name);
  } catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 120) + ')'); }
}

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  for (const mode of (process.env.MODES || 'campaign,online').split(',')) {
    const { page, errors } = await openGame(browser, PORT, { mode, lvl: 30, label: mode });
    await quiet(page);
    const L = mode + ': ';
    // ---- 1 and 2: the rules
    const r = await page.evaluate(async () => {
      const g = __g, Qs = g.quests, { QUESTS } = await import('/js/quests.js'), { PLACES } = await import('/js/terrain.js'), out = {};
      g.world.sky.isNight = false; g.autosave = () => {}; g.S.sfx = () => {};
      const by = (id) => QUESTS.find((q) => q.id === id);
      for (const id of Object.keys(Qs.act)) delete Qs.act[id];
      const games = by('q_games'); Qs.accept(games, { name: null });
      const s0 = games.steps[0], c = PLACES[s0.at];
      Qs.onKill({ type: 'boar', pos: { x: c.x + 3000, z: c.z + 1500 }, dead: true, animal: false });
      out.far = { n: Qs.act.q_games.n, r: s0.r };
      out.mark = Qs.mapMarkers().find((m) => m.id === 'q_q_games') || null;
      out.goals = Qs.markGoals().filter((G) => G.q === 'q_games').map((G) => G.c); out.lvl = Qs.levelOf('q_games'); // (online it is over MARK_LVL: no marks)
      // 2. a kill objective after a step of another kind
      const fight = (s) => s.k === 'kill' || s.k === 'collect';
      const q = QUESTS.find((x) => !x.ext && !fight(x.steps[0]) && x.steps.some((s, i) => i > 0 && s.k === 'kill' && s.type?.length && !s.night && s.n > 1));
      out.qid = q?.id;
      if (q) {
        const k = q.steps.findIndex((s, i) => i > 0 && s.k === 'kill' && s.type?.length && !s.night), s = q.steps[k];
        Qs.act[q.id] = { s: 0, n: 0, giver: null }; Qs.enterStep(q);
        const foe = () => Qs.onKill({ type: s.type[0], pos: { x: -9999, z: 9999 }, dead: true, animal: false });
        foe(); out.ahead1 = { s: Qs.act[q.id].s, x: Qs.act[q.id].x?.[k], row: Qs.stepsOf(q)[k] };
        for (let i = 1; i < s.n + 2; i++) foe();
        out.aheadMet = { s: Qs.act[q.id].s, x: Qs.act[q.id].x?.[k], row: Qs.stepsOf(q)[k], need: s.n };
        const saved = JSON.parse(JSON.stringify(Qs.state())); out.savedX = saved.act[q.id]?.x?.[k];
        let guard = 0; while (Qs.act[q.id] && Qs.act[q.id].s < k && guard++ < 20) Qs.advance(q);
        out.passed = { s: Qs.act[q.id]?.s, done: Qs.done.has(q.id), k, len: q.steps.length };
        delete Qs.act[q.id]; Qs.done.delete(q.id);
      }
      return out;
    });
    ok(L + `a boar 3 km from the quest's place counts (r was ${r.far.r})`, r.far.n === 1, r.far);
    ok(L + "the followed quest's map mark carries no area (no red dashed ring)", r.mark && r.mark.area == null, r.mark);
    ok(L + 'the mob marks have no grounds', (r.lvl > 20 ? r.goals.length === 0 : r.goals.length > 0) && r.goals.every((c) => c === null), [r.lvl, r.goals]);
    ok(L + `a kill objective further on counts from the start (${r.qid})`, !!r.qid && r.ahead1.s === 0 && r.ahead1.x === 1 && r.ahead1.row.started && !r.ahead1.row.done && /^1\//.test(r.ahead1.row.progress), r.ahead1);
    ok(L + 'it stops at its count, shows done, and the count is saved', r.aheadMet.x === r.aheadMet.need && r.aheadMet.row.done && r.savedX === r.aheadMet.need, [r.aheadMet, r.savedX]);
    ok(L + 'the quest passes it at once when it gets there', r.passed.done || r.passed.s > r.passed.k, r.passed);

    // ---- 3. the tracker's marks, in three states (q_games: 4 boars AND 4 wolves; one boar is in from above)
    const look = () => page.evaluate(() => {
      __g.ui.setTracker(__g.quests.trackerRows());
      const rows = [...document.querySelectorAll('#tracker .tk[data-id=q_games] .tk-steps li')];
      return rows.map((li) => { const i = li.querySelector('i'), cs = getComputedStyle(i), sp = getComputedStyle(li.querySelector('span'));
        return { cls: li.className, bg: cs.backgroundColor, radius: cs.borderRadius, strike: sp.textDecorationLine }; });
    });
    const gold = await page.evaluate(() => { const d = document.createElement('i'); d.style.color = 'var(--gold)'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; });
    // state A: nothing yet (the boar is taken back for this picture)
    await page.evaluate(() => { __g.quests.act.q_games.n = 0; delete __g.quests.act.q_games.x; __g.ui.setTracker?.(__g.quests.trackerRows()); });
    await frames(page, 4);
    const A = await look();
    ok(L + 'not started: an empty circle (round, not yellow)', A[0].cls.includes('cur') && !A[0].cls.includes('go') && A[0].bg !== gold && A[0].radius === '50%' && A[1].bg !== gold, A);
    if (mode === 'campaign') await snap(page, '#tracker', 'tracker_1_not_started.png', 4);
    // state B: one boar of four
    await page.evaluate(() => { __g.quests.onKill({ type: 'boar', pos: { x: 0, z: 0 }, dead: true, animal: false }); }); await frames(page, 4);
    const B = await look();
    ok(L + 'in progress (1/4): the circle turns yellow', B[0].cls.includes('go') && B[0].bg === gold && B[1].bg !== gold && !B[1].cls.includes('go'), B);
    if (mode === 'campaign') await snap(page, '#tracker', 'tracker_2_in_progress.png', 4);
    // state C: four wolves: done, struck through
    await page.evaluate(() => { __g.ui.questBanner?.hide?.(); for (let i = 0; i < 4; i++) __g.quests.onKill({ type: 'wolf', pos: { x: 0, z: 0 }, dead: true, animal: false }); }); await frames(page, 4);
    const C = await look();
    ok(L + 'done: struck through (as before); the other stays yellow', C[1].cls.includes('ok') && C[1].strike.includes('line-through') && C[0].cls.includes('go'), C);
    if (mode === 'campaign') await snap(page, '#tracker', 'tracker_3_done.png', 4);
    // the quest log shows the same marks
    const LG = await page.evaluate(() => { const QL = __g.questLog; if (!QL?.open) return null; QL.open('q_games'); const lis = [...document.querySelectorAll('#questlog .qlsteps li')]; const o = lis.map((li) => li.className); QL.close(); return o; });
    ok(L + 'the quest log marks the same (go / ok)', !LG || (LG[0].includes('go') && LG[1].includes('ok')), LG);

    // ---- 4. the banner, 1.8 x
    const BN = await page.evaluate(async () => {
      document.querySelector('#tracker')?.classList.add('hidden');
      const st0 = window.setTimeout; window.setTimeout = (f, ms, ...a) => st0(f, Math.max(ms, 60000), ...a); // (the banner stays for the picture)
      try { __g.quests.onKill({ type: 'boar', pos: { x: 0, z: 0 }, dead: true, animal: false }); } finally { window.setTimeout = st0; }
      await new Promise((r) => setTimeout(r, 450));
      const el = document.getElementById('qbanner'), f = (s) => parseFloat(getComputedStyle(el.querySelector(s)).fontSize);
      return { shown: !el.classList.contains('hidden'), n: f('.qb-n'), name: f('.qb-name'), text: el.textContent.trim() };
    });
    ok(L + `the progress banner's text is 1.8 x (22 -> 39.6 px): "${BN.text}"`, BN.shown && Math.abs(BN.n - 39.6) < .05 && Math.abs(BN.name - 39.6) < .05, BN);
    if (mode === 'campaign') await snap(page, '#qbanner', 'progress_banner_x1_8.png', 24);
    ok(L + 'no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await page.context().close();
  }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`QUEST ANYWHERE: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
