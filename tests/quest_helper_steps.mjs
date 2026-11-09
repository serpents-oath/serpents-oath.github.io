// Roy 05.11 (the quest helper, the whole game): no person whose step of a quest has not come yet can be clicked or found.
// Only the step she is on is pointed at (quests.js atGiver / guideOf):
//   1. a quest on a step before its way back: the tracker has no "back to the giver" button, track(id, 'giver') is refused,
//      the arrow (markTarget) and the map's marks point at the current step only (no 'qwait' / 'qg_' mark on the giver)
//   2. a 'giver' guide saved from before (an old save) falls back to the current step
//   3. a quest with a talk step ahead: that person is not marked, nor the arrow's, until the step comes
//   4. on the way back ('return' step): the button is there, the giver can be followed, the arrow is on him
//   PORT=9611 node tests/quest_helper_steps.mjs   (a static server serving this folder on PORT)
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9611);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
const errors = [];
for (const mode of ['online', 'campaign']) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&story=ch2&place=elaia&hour=11&gfx=low&lvl=20${mode === 'online' ? '&mode=online' : ''}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene && __g.quests, null, { timeout: 900000 });
  const r = await page.evaluate(async () => {
    const g = __g, Qs = g.quests, { QUESTS } = await import('/js/quests.js'), out = {};
    const same = (a, b) => !!a && !!b && Math.hypot(a.x - b.x, a.z - b.z) < 1;
    const giverMarks = (q) => g.map.markers().filter((m) => m.id === 'qg_' + q.id || (String(m.id).includes(q.id) && (m.kind === 'qwait')));
    const fresh = (q) => { Qs.done.delete(q.id); delete Qs.act[q.id]; for (const a of q.after || []) Qs.done.add(a); Qs.begin(q.id, 'Tester'); };
    // a quest with a step before its way back, whose way back is a 'return' step
    const q = QUESTS.find((x) => !x.ext && !x.noReturn && x.steps.length >= 2 && x.steps[0].k !== 'return' && x.steps.some((s) => s.k === 'return'));
    if (!q) return { none: true };
    fresh(q); out.q = q.id; out.s0 = Qs.step(q)?.k;
    out.refused = Qs.track(q.id, 'giver') === false; Qs.track(q.id, 'step');
    g.ui.setTracker(Qs.trackerRows());
    const row = Qs.trackerRows().find((x) => x.id === q.id);
    out.row = { toGiver: row.toGiver, ready: row.ready };
    out.btn = !!document.querySelector(`#tracker .tk-giver[data-id="${q.id}"]`);
    const tg = Qs.targetOf(q), mt = Qs.markTarget(), giver = Qs.giverAt(q);
    out.arrowOnStep = !mt || !tg || same(mt, tg); out.arrowNotGiver = !mt || !giver || same(tg, giver) || !same(mt, giver);
    out.giverMarks = giverMarks(q).map((m) => m.kind);
    // 2. an old save's 'giver' guide
    Qs.guide = 'giver'; const mt2 = Qs.markTarget();
    out.oldGuide = { arrowOnStep: !mt2 || !tg || same(mt2, tg), marks: giverMarks(q).map((m) => m.kind), toGiver: Qs.trackerRows().find((x) => x.id === q.id).toGiver };
    Qs.guide = 'step';
    // 3. a talk step ahead (a person the quest meets later)
    const qt = QUESTS.find((x) => !x.ext && x.steps.findIndex((s) => s.k === 'talk') > 0);
    if (qt) {
      fresh(qt); Qs.track(qt.id, 'step'); const ti = qt.steps.findIndex((s) => s.k === 'talk');
      const st = Qs.act[qt.id], s0 = st.s; st.s = ti; const at = Qs.targetOf(qt); st.s = s0;
      const mk = g.map.markers().filter((m) => String(m.id).includes(qt.id)), mt3 = Qs.markTarget(), tg3 = Qs.targetOf(qt);
      out.talk = { q: qt.id, at: !!at, marked: mk.some((m) => same(m, at) && !same(at, tg3)), arrow: !!mt3 && same(mt3, at) && !same(at, tg3) };
      delete Qs.act[qt.id];
    }
    // 4. the way back
    const st = Qs.act[q.id]; st.s = q.steps.findIndex((s) => s.k === 'return'); Qs.refreshMarks();
    out.back = { ok: Qs.track(q.id, 'giver'), toGiver: Qs.trackerRows().find((x) => x.id === q.id).toGiver };
    g.ui.setTracker(Qs.trackerRows());
    out.back.btn = !!document.querySelector(`#tracker .tk-giver[data-id="${q.id}"]`);
    const mt4 = Qs.markTarget(); out.back.arrow = !mt4 || !giver || same(mt4, giver) || !!Qs.giverAt(q);
    delete Qs.act[q.id]; Qs.refreshMarks();
    return out;
  });
  if (r.none) { ok(`${mode}: a quest with a step before its way back`, false, r); continue; }
  ok(`${mode}: before the way back, the giver cannot be followed (track(id, 'giver') refused) (${r.q})`, r.refused, r);
  ok(`${mode}: before the way back, no "back to the giver" button in the tracker`, !r.btn && !r.row.toGiver && !r.row.ready, r);
  ok(`${mode}: before the way back, the arrow is on the current step and no mark waits on the giver`, r.arrowOnStep && r.arrowNotGiver && r.giverMarks.length === 0, r);
  ok(`${mode}: an old save's 'giver' guide falls back to the current step`, r.oldGuide.arrowOnStep && r.oldGuide.marks.length === 0 && !r.oldGuide.toGiver, r.oldGuide);
  if (r.talk) ok(`${mode}: a person met on a later step is neither marked nor pointed at before that step (${r.talk.q})`, !r.talk.marked && !r.talk.arrow, r.talk);
  ok(`${mode}: on the way back the button is there and the giver can be followed`, r.back.ok && r.back.toGiver && r.back.btn && r.back.arrow, r.back);
  await page.close();
}
ok('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close();
console.log(`QUEST HELPER STEPS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
