// Quests with several kill / collect objectives (small-fixes): they count in any order, not one after the other.
// Real game in headless Chromium, campaign and online (both run js/quests.js; the server keeps no quest progress, only the
// level's EXP, so nothing server-side orders the objectives):
//   1. q_games (4 boars AND 4 wolves): wolves first, then boars: the wolf kills count at once, the quest ends after the 8th kill
//   2. a kill past a met objective does not count twice; a kill of another kind counts for nothing
//   3. the quest panel lists both objectives, each with its own count; the tracker names the one still open
//   4. q_tanner (4 deer hides AND 2 boar tusks): the tusks first, the hides after: it moves on when both are in the satchel
//   5. the counts survive the save (Quests.state -> new Quests)
//   6. a single-objective quest is as before
//   PORT=9792 node tests/quest_parallel.mjs
import { ok, tally, serve, browserUp, openGame, quiet, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9792);
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  for (const mode of (process.env.MODES || 'campaign,online').split(',')) {
    const { page, errors } = await openGame(browser, PORT, { mode, lvl: 30, label: mode });
    await quiet(page);
    const r = await page.evaluate(async () => {
      const g = __g, Qs = g.quests, { QUESTS } = await import('/js/quests.js'), { PLACES } = await import('/js/terrain.js');
      const by = (id) => QUESTS.find((q) => q.id === id), out = {};
      g.world.sky.isNight = false; g.autosave = () => {}; g.S.toast = () => {}; g.S.sfx = () => {};
      const foe = (type, at) => ({ type, pos: { x: PLACES[at].x, z: PLACES[at].z }, dead: true, animal: false });
      const kill = (type, at = 'olympia') => Qs.onKill(foe(type, at));
      const games = by('q_games'); Qs.act[games.id] = { s: 0, n: 0, giver: null }; Qs.enterStep?.(games);
      const st = () => JSON.parse(JSON.stringify(Qs.act[games.id]));
      const progress = () => Qs.stepsOf(games).map((s) => [s.done, s.cur, s.progress]);
      // 1. wolves before boars
      kill('wolf'); kill('wolf'); out.afterWolves = { s: st().s, x: st().x, n: st().n };
      out.panel1 = progress(); out.tracker1 = Qs.progressOf(games); out.text1 = Qs.stepText(games);
      kill('boar'); out.afterBoar = { n: st().n, x: st().x };
      // 2. a kind that is no objective; the rest of the wolves; a fifth wolf (met: no more)
      kill('crab'); kill('wolf'); kill('wolf'); kill('wolf'); out.afterWolves5 = { n: st().n, x: st().x, active: !!Qs.act[games.id] };
      out.panel2 = progress(); out.tracker2 = Qs.progressOf(games);
      // 5. the save: a fresh Quests from the state
      const saved = JSON.parse(JSON.stringify(Qs.state())); out.savedAct = saved.act[games.id];
      const Q2 = new Qs.constructor(g, saved); out.reloaded = { n: Q2.act[games.id].n, x: Q2.act[games.id].x, s: Q2.act[games.id].s };
      kill('boar'); kill('boar'); out.stillOpen = !!Qs.act[games.id]; kill('boar');
      out.finished = { s: Qs.act[games.id]?.s, done: Qs.done.has(games.id), steps: games.steps.map((x) => x.k) };
      // 4. collecting in any order: the tusks first
      const tan = by('q_tanner'); Qs.act[tan.id] = { s: 0, n: 0, giver: null }; Qs.enterStep?.(tan);
      const H = g.hero; for (const id of ['deer_hide', 'boar_tusk']) H.takeItem?.(id, H.count(id));
      g.give('boar_tusk', 2); Qs.onItem('boar_tusk'); out.tanSteps = tan.steps.map((x) => x.k); out.tuskFirst = { open: !!Qs.act[tan.id], s: Qs.act[tan.id]?.s, panel: Qs.stepsOf(tan).map((s) => [s.done, s.cur, s.progress]) };
      g.give('deer_hide', 3); Qs.onItem('deer_hide'); out.threeHides = { s: Qs.act[tan.id]?.s };
      g.give('deer_hide', 1); Qs.onItem('deer_hide'); out.allIn = { s: Qs.act[tan.id]?.s, done: Qs.done.has(tan.id) };
      // 6. a single-objective quest: one kill step, as before
      const one = by('q_boar') || QUESTS.find((q) => q.steps.length && q.steps.filter((s) => s.k === 'kill').length === 1 && q.steps[0].k === 'kill' && q.steps[0].type?.length === 1 && q.steps[0].at);
      Qs.act[one.id] = { s: 0, n: 0, giver: null }; const s0 = one.steps[0];
      for (let i = 0; i < s0.n - 1; i++) Qs.onKill(foe(s0.type[0], s0.at));
      out.oneBefore = { n: Qs.act[one.id].n, s: Qs.act[one.id].s }; Qs.onKill(foe(s0.type[0], s0.at));
      out.oneAfter = { s: Qs.act[one.id]?.s, open: !!Qs.act[one.id], need: s0.n, steps: one.steps.length };
      return out;
    });
    const L = mode + ': ';
    ok(L + 'wolves killed first count at once (2 of 4, quest still on its first step)', r.afterWolves.s === 0 && r.afterWolves.n + (r.afterWolves.x?.[1] | 0) === 2, r.afterWolves);
    ok(L + 'the panel lists both objectives, both open, with their own counts', r.panel1.slice(0, 2).every((p) => p[1] === true && !p[0]) && r.panel1[2][1] === false && r.panel1[0][2] === '0/4' && r.panel1[1][2] === '2/4', r.panel1);
    ok(L + 'the tracker names the objective still to do (boars first: 0/4)', r.tracker1 === '0/4' && /boar/i.test(JSON.stringify(r.text1)), [r.tracker1, r.text1]);
    ok(L + 'a boar then counts for the boar objective', r.afterBoar.n === 1 && r.afterBoar.x?.[1] === 2, r.afterBoar);
    ok(L + 'a kill of another kind counts for nothing; a met objective takes no more (wolves stop at 4)', r.afterWolves5.n === 1 && r.afterWolves5.x?.[1] === 4 && r.afterWolves5.active, r.afterWolves5);
    ok(L + 'the panel ticks the met objective and keeps the other open', r.panel2[1][0] === true && r.panel2[0][0] === false && r.panel2[0][2] === '1/4', r.panel2);
    ok(L + 'the tracker moves to the open objective (1/4)', r.tracker2 === '1/4', r.tracker2);
    ok(L + 'the counts are saved and come back (boars 1, wolves 4)', r.savedAct.x?.[1] === 4 && r.reloaded.n === 1 && r.reloaded.x?.[1] === 4 && r.reloaded.s === 0, [r.savedAct, r.reloaded]);
    ok(L + 'the quest stays on its objectives until the last one is met, then moves on (to the hand-in, or done)', r.stillOpen === true && r.finished.s === 2 && r.finished.steps[2] === 'return', [r.stillOpen, r.finished]);
    ok(L + 'collect: tusks first, then hides: stays open until both are in hand', r.tuskFirst.open && r.tuskFirst.s === 0 && r.tuskFirst.panel[1][0] === true && r.threeHides.s === 0, [r.tuskFirst, r.threeHides]);
    ok(L + 'collect: the last hide moves the quest on past both objectives', r.allIn.s === 2 && r.tanSteps[2] === 'return', [r.allIn, r.tanSteps]);
    ok(L + 'a single-objective quest still ends on its last kill', r.oneBefore.s === 0 && r.oneBefore.n === r.oneAfter.need - 1 && (r.oneAfter.steps === 1 ? !r.oneAfter.open : r.oneAfter.s === 1), [r.oneBefore, r.oneAfter]);
    ok(L + 'no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`QUEST PARALLEL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
