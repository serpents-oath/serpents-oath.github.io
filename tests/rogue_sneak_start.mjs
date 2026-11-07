// Roy (fix41): the rogue's q_job_rog_1 sneak step showed nothing 55 m out toward Athens. A character who never talked to
// Chiron (no T.PLACES.den, no F().denKnown) on that step: the den becomes known, spotFor is non-null, the start has a visible
// mark, 6 m from it the sneak begins ('Quietly from here') with three watchdogs; caught: the mark is back.
//   node tests/rogue_sneak_start.mjs        Env: PORT (default 9871)
import { ok, tally, serve, browserUp, openGame, freshServer, ROOT } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9871);
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 120000, polling: 100 }).catch(() => {}); };
const until = (page, fn, arg, ms = 90000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 150 }).catch(() => {});
const goto = async (page, x, z, secs = .8) => { await page.evaluate(async ([x, z]) => { await __g.teleport(x, z); }, [x, z]); await gwait(page, secs); };

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, errors } = await openGame(browser, PORT, { lvl: 12 });
  await freshServer(page, { level: 12 });
  const pre = await page.evaluate(() => ({ known: !!__g.flags.jp?.denKnown, place: !!window.__T_den }));
  ok('start: the den is not known to a character far from it', !pre.known, pre);
  // the rogue's quest at the sneak step, Chiron never talked to
  const r0 = await page.evaluate(() => { const g = __g, Q = g.quests, q = g.jobQuests.JQ_BY.q_job_rog_1; Q.begin('q_job_rog_1', 'Autolycus'); for (let i = 0; i < 6 && Q.extStep('q_job_rog_1') !== 'den'; i++) Q.advance(q); return { step: Q.extStep('q_job_rog_1'), steps: q.steps.map((s) => s.k) }; });
  await page.evaluate(() => { __g.quests.tracked = null; }); // (followed, the tracker's own goal mark draws the same spot and ours stays off: untracked here)
  await gwait(page, 1.5);
  const r1 = await page.evaluate(async () => {
    const g = __g, Q = g.quests, q = g.jobQuests.JQ_BY.q_job_rog_1, T = await import('/js/terrain.js'), B = Q.spotFor(q, Q.step(q)), M = g.jobQuests.startMarker();
    const dx = T.PLACES.den ? T.PLACES.athenai.x - B.x : 0, dz = T.PLACES.den ? T.PLACES.athenai.z - B.z : 0, d = Math.hypot(dx, dz) || 1;
    return { step: Q.extStep('q_job_rog_1'), known: !!g.flags.jp?.denKnown, place: !!T.PLACES.den, B, M, calc: B && { x: B.x + dx / d * 55, z: B.z + dz / d * 55 }, onMap: g.jobPlaces.HALLS.den.known() };
  });
  ok('the quest is at the sneak step with Chiron never talked to', r0.step === 'den' && r1.step === 'den', r0);
  ok('the den is known (T.PLACES.den, denKnown, on the map)', r1.known && r1.place && r1.onMap, r1);
  ok('spotFor is non-null', !!r1.B, r1.B);
  ok('the start point is ~55 m from the room, toward Athens', r1.M && Math.abs(Math.hypot(r1.M.x - r1.B.x, r1.M.z - r1.B.z) - 55) < 1 && Math.hypot(r1.M.x - r1.calc.x, r1.M.z - r1.calc.z) < 1, r1);
  await goto(page, r1.M.x + 40, r1.M.z + 40, 1.5); // out of the 6 m, in sight of the mark
  await until(page, () => __g.jobQuests.startMarker()?.visible);
  const m1 = await page.evaluate(() => __g.jobQuests.startMarker());
  ok('the start mark exists in the world, on the start, visible', m1.visible && m1.inScene && Math.hypot(m1.at.x - m1.x, m1.at.z - m1.z) < .5, m1);
  ok('no sneak yet (no dogs)', await page.evaluate(() => !__g.jobQuests.sneakState()?.go && !__g.enemies.some((e) => e.watchdog && !e.dead)));
  // the toast: 6 m -> 'Quietly from here'
  await page.evaluate(() => { window.__toasts = []; const u = __g.ui, t0 = u.toast.bind(u); u.toast = (...a) => { window.__toasts.push(String(typeof a[0] === 'string' ? a[0] : JSON.stringify(a[0]))); return t0(...a); }; });
  await goto(page, r1.M.x + 3, r1.M.z + 3, .3);
  await until(page, () => __g.jobQuests.sneakState()?.go && __g.jobQuests.sneakState().dogs === 3);
  const s1 = await page.evaluate(() => ({ st: __g.jobQuests.sneakState(), toasts: window.__toasts, mk: __g.jobQuests.startMarker(), dogs: __g.enemies.filter((e) => e.watchdog && !e.dead).length }));
  ok('within 6 m: "Quietly from here" toast', s1.toasts.some((x) => /Quietly from here/.test(x)), s1.toasts);
  ok('three watchdogs spawn', s1.st?.go && s1.st.dogs === 3 && s1.dogs === 3, s1);
  await gwait(page, .6);
  ok('the mark is gone once the sneak started', await page.evaluate(() => !__g.jobQuests.startMarker()?.visible));
  await goto(page, r1.M.x + (r1.B.x - r1.M.x) * .3, r1.M.z + (r1.B.z - r1.M.z) * .3, .3); // (out along the way, past the 6 m of the start)
  await page.evaluate(() => { __g.enemies.find((e) => e.watchdog && !e.dead).state = 'chase'; });
  await until(page, () => !__g.jobQuests.sneakState()?.go);
  await gwait(page, .6);
  ok('caught: back to the start, the mark is back', await page.evaluate(() => !__g.jobQuests.sneakState()?.go && __g.jobQuests.startMarker()?.visible === true));
  ok('no page errors', errors.length === 0, errors.slice(0, 2));
  // a fresh character walking up to the village (no quest): the den becomes known at the village; far away it stays hidden
  await freshServer(page, { level: 12 });
  await page.evaluate(() => { for (const id of Object.keys(__g.quests.act)) delete __g.quests.act[id]; delete __g.flags.jp.denKnown; });
  await goto(page, 400, 200, 1); const far = await page.evaluate(() => !!__g.flags.jp?.denKnown);
  const den = await page.evaluate(() => { const h = __g.jobPlaces.HALLS.den; return { x: h.x, z: h.z }; });
  await goto(page, den.x - 50, den.z, 1.2); const near = await page.evaluate(() => !!__g.flags.jp?.denKnown);
  ok('at the rogue village the den becomes known; far away it does not', !far && near, { far, near });
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
