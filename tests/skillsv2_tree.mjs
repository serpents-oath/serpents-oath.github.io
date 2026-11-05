// SKILLS V2: the skill tree (package T: js/skillsv2/tree.js, js/skillsv2/treeview.js) in node and in the real game (headless
// Chromium, the online dev start: ?mode=online, the page's stand-in server js/online/jobsdev.js). Sections (SECT=a,b):
//   pure    every job's nodes and layout (4 classes x 5 tiers = 20 jobs), the gate (no dead ends), the points ladder, the
//           price switch is one constant; random walks of learn / respec / oath changes: points never negative, never over
//           the pool, every learnt node's prerequisites learnt; carry-over and the server's word (adopt)
//   off     the switch off (no query): nothing of skills-v2, the K window is master's (jobtreeui.js categories, no bar)
//   jobs    the switch on: the K window for every one of the 20 jobs: its five tiers as tabs (the wizard: job 1 shared, then
//           both callings as a preview before her job-2 oath, only her calling's after it),
//           her tier's tab first, every node of the tab drawn with its category, cost and row (Roots ... Shared), every
//           prerequisite drawn as a connector, the next tier's nodes locked with the tier as the reason
//   flows   learn (the button, the points, the lit connector), locks with their reasons (level, prerequisite, points, tier,
//           quest, trial), the preview canvas, the reset (two clicks; free once per advancement; a paid one waits for the
//           server), points never shown negative when her level falls under what she spent
//   wizard  the split (Roy 05.11): job 1 one shared tab (both halves learnable), both callings previewed before the job-2
//           oath (each with its ultimate's variant), no pick before it; sworn: only her calling's tabs, its title, the other
//           calling's nodes PATH_LOCKED; a changed calling (an old page's priest) drops the left calling's job 2+ nodes
//   server  before the migration (the stand-in has no learn_v2_skill): learns stay on the device, queued; once the calls
//           exist (stand-ins of the migration's rules pushed into jobsdev.js DEV_RPC) the queue goes out, the server's
//           word wins (a refused learn is taken back)
//   lang    Hebrew and Spanish: the tabs, the bar and the button speak the language; the layout stays left to right
//   PORT=12960 node tests/skillsv2_tree.mjs
import { ROOT, serve, browserUp, openGame, ok, tally, freshServer, quiet, sleep } from './jobs_testkit.mjs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const PORT = +(process.env.PORT || 12960);
const ONLY = (process.env.SECT || '').split(',').filter(Boolean), want = (s) => !ONLY.length || ONLY.includes(s);
const section = async (name, fn) => { if (!want(name)) return; try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 700)); } };
const T = await import(pathToFileURL(path.join(ROOT, 'js/skillsv2/tree.js')).href);
const C = await import(pathToFileURL(path.join(ROOT, 'js/skillsv2/catalog.js')).href);
const CLASSES = ['warrior', 'rogue', 'archer', 'wizard'];
const TIER_START = [0, 10, 40, 80, 150, 200];

// ------------------------------------------------------------------------------------------------ pure
await section('pure', async () => {
  const V = await import(pathToFileURL(path.join(ROOT, 'js/skillsv2/treeview.js')).href).catch((e) => ({ err: e }));
  ok('pure: the tree gate holds (no dead ends, two roots, chains fit the pool, the ladder, the points schedule)', T.validateTree().length === 0, T.validateTree().slice(0, 4));
  ok('pure: the price switch is ONE constant, points replace drachmas by default (TREE.md 5 option 1)', T.PRICE_MODE === 'points');
  const lay = V.treeLayout ? null : V.err;
  ok('pure: treeview.js loads in node (its layout is pure)', !lay, String(lay || ''));
  let n20 = 0;
  for (const cls of CLASSES) for (let t = 1; t <= 5; t++) {
    const tabs = V.treeLayout(cls).filter((x) => x.tier === t), recs = C.jobSkills(cls, t), ids = new Set(tabs.flatMap((x) => x.nodes.map((n) => n.real)));
    const allIn = recs.every((r) => ids.has(r.skill_id)) && ids.size === recs.length;
    const shared = recs.filter((r) => r.slot !== 'core').every((r) => tabs.every((x) => x.nodes.some((n) => n.real === r.skill_id && n.shared && n.row === x.rows - 1)));
    const rows = tabs.every((x) => x.nodes.filter((n) => !n.shared).every((n) => n.row === T.nodeOf(n.real).depth && n.req.every((p) => x.nodes.find((m) => m.id === p)?.row < n.row)));
    if (allIn && shared && rows && tabs.length === (cls === 'wizard' && t >= 2 ? 2 : 1)) n20++;
    else ok(`pure: ${cls} ${t} layout`, false, { allIn, shared, rows, tabs: tabs.length });
  }
  ok('pure: all 20 jobs lay out: every node once, in its prerequisite row, the move and ultimate in the shared row of every tab of the tier', n20 === 20, n20);
  ok('pure: the wizard: job 1 one shared tab with both halves; each calling\'s tabs hold only its own core nodes', V.treeLayout('wizard').every((x) => x.nodes.every((n) => n.shared || (x.group === 'first' ? x.tier === 1 : T.nodeOf(n.real).path === x.group))) && V.treeLayout('wizard')[0].nodes.filter((n) => !n.shared).length === 14);
  ok('pure: every node has a description in he / en / es and a preview act', C.SKILLS.every((r) => { const d = V.nodeDesc(r); return d.he && d.en && d.es && V.previewKind(r); }));
  // the points ladder
  ok('pure: regular job 1: 1 point at level 10, 14 at 39; +3 veteran once job 2 is hers', T.spEarned('warrior', 1, 10) === 1 && T.spEarned('warrior', 1, 39) === 14 && T.spAvail('warrior', 1, 2, 60) === 17 && T.spAvail('warrior', 2, 1, 60) === 0);
  ok('pure: wizard job 5: 22 at level 300, nothing before 200', T.spEarned('wizard', 5, 300) === 22 && T.spEarned('wizard', 5, 199) === 0);
  // random walks: learn / respec / level changes / oath; the invariants
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bad = [];
  for (const cls of CLASSES) for (let run = 0; run < 25; run++) {
    const tier = 1 + Math.floor(rnd() * 5); let level = TIER_START[tier] + Math.floor(rnd() * 40);
    let st = T.emptyState(), oath = cls === 'wizard' && tier >= 2 ? (rnd() < .5 ? 'hecate' : 'asclepius') : null; st = T.seeOath(st, oath).st;
    const ctx = () => ({ cls, tier, level, major: T.majorOf(st, oath), hasOld: () => false, drachma: 1e9 });
    const ids = C.SKILLS.filter((r) => r.class === cls && r.job_tier <= tier).map((r) => r.skill_id);
    for (let i = 0; i < 120; i++) {
      const x = rnd();
      if (x < .8) { const r = T.learn(st, ids[Math.floor(rnd() * ids.length)], ctx()); if (r.st) st = r.st; }
      else if (x < .85) { const r = T.respec(st, ctx()); if (r.st) st = r.st; }
      else if (x < .95) level = Math.min(300, level + 3);
      else if (cls === 'wizard' && oath) { oath = rnd() < .5 ? 'hecate' : 'asclepius'; st = T.seeOath(st, oath).st; }
      for (let t = 1; t <= tier; t++) {
        const c = ctx();
        if (T.left(st, c, t) < 0) bad.push({ cls, t, neg: T.left(st, c, t) });
        if (T.spent(st, cls, t) > T.avail(c, t)) bad.push({ cls, t, spent: T.spent(st, cls, t), avail: T.avail(c, t) });
      }
      for (const id of Object.keys(st.learnt)) if (T.nodeOf(id).pre.some((p) => !st.learnt[p])) bad.push({ id, orphan: true });
      for (const id of Object.keys(st.learnt)) if (!C.pathOpen(C.skill(id), ctx().major)) bad.push({ id, otherCalling: true });
      if (bad.length) break;
    }
  }
  ok('pure: 100 random walks (learn, reset, levels, calling changes): points never negative, never over the pool, no orphan node, never the other calling\'s', !bad.length, bad.slice(0, 3));
  // the shown points never go negative even when her level falls under what she spent (a server that says more)
  { let st = T.emptyState(); const c = { cls: 'warrior', tier: 1, level: 33, hasOld: () => false }; for (const id of ['war1_thrust', 'war1_arc', 'war1_bash', 'war1_quake']) st = T.learn(st, id, c).st;
    const low = { ...c, level: 10 }; ok('pure: level under what she spent: left() is 0, never negative; nothing more can be learnt', T.left(st, low, 1) === 0 && T.over(st, low, 1) > 0 && T.learnProblem(st, 'war1_leap', low) !== null); }
  // respec: free once per advancement
  { let st = T.emptyState(); const c = { cls: 'archer', tier: 2, level: 50, hasOld: () => false, drachma: 0 }; st = T.learn(st, 'arc1_double', c).st;
    const r1 = T.respec(st, c); st = T.learn(r1.st, 'arc1_double', c).st; const r2 = T.respec(st, c), r3 = T.respec(st, { ...c, drachma: 5000 }), r4 = T.respec(st, { ...c, tier: 3, level: 85 });
    ok('pure: reset free once at job 2, then the fee (NO_DRACHMA without it), free again at job 3', r1.free && r1.st && r2.code === 'NO_DRACHMA' && r3.st && r3.fee === T.respecFee(c) && r4.free, { r2: r2.code, fee: r3.fee }); }
  // carry-over and the server's word
  { const c = { cls: 'warrior', tier: 2, level: 60, hasOld: () => false }; const r = T.carryOver(T.emptyState(), c, ['pierce', 'war_shield_bash', 'crescent', 'harvest', 'charge']);
    ok('pure: the old kit carries over once (pierce, shield bash, crescent: yes; a job-3 skill: no), queued for the server', r.got.join() === 'war1_thrust,war1_bash,war2_combo' && r.st.pend.length === 3 && r.st.bf.warrior === 1 && T.carryOver(r.st, c, ['riposte']).got.length === 0, r.got);
    const a = T.adopt({ ...r.st, pend: [['learn', 'war2_combo']] }, { learnt: ['war1_thrust', 'war1_bash', 'war1_arc'] });
    ok("pure: the server's word: what it lists is hers (synced), a queued learn it has not seen stays, an unqueued one it lacks goes", a.learnt.war1_arc === 's' && a.learnt.war1_thrust === 's' && a.learnt.war2_combo === 'l' && !a.learnt.war9 && Object.keys(a.learnt).length === 4, a.learnt); }
});

// ------------------------------------------------------------------------------------------------ the browser
const needBrowser = ['off', 'jobs', 'flows', 'wizard', 'server', 'lang'].some(want);
const srv = needBrowser ? await serve(ROOT, PORT) : null;
const browser = needBrowser ? await browserUp() : null;
const ready = (page) => page.waitForFunction(() => window.__g?.skillsV2?.tree, null, { timeout: 120000 });
const dark = (page) => page.evaluate(() => { const R = __g.R; if (!R.__render) { R.__render = R.render; R.render = () => {}; } });
// a job on the stand-in server, a clean tree, her old kit only Charge (no carry-over unless a test asks)
const setJob = async (page, job, tier, level, path = null, skills = ['charge']) => {
  await freshServer(page, { level, active: job, jobs: { [job]: { level, exp: 0, tier, path, alloc: {}, frac: 0 } } });
  await page.evaluate(async ({ level, skills }) => {
    const g = __g, Tm = await import('/js/skillsv2/tree.js');
    g.hero.level = level; g.hero.skills = [...skills]; g.hero.slots = ['charge', null, null, null, null, null];
    const A = g.skillsV2.tree; A.st = Tm.emptyState(); A.server = 'unknown'; A.ver++; g.flags.sv2t = A.st; g.jobs.refresh();
  }, { level, skills });
};
const win = (page) => page.evaluate(async () => {
  const g = __g; if (!g.ui.skillsOpen) g.ui.onOpenSkills(); else g.ui.refreshSkills();
  for (let i = 0; i < 60 && !document.querySelector('#skillwin .snode.sv2n, #skillwin .jtnone, #skillwin .snode') ; i++) await new Promise((r) => setTimeout(r, 100));
  await new Promise((r) => setTimeout(r, 120));
  const w = document.getElementById('skillwin'); if (!w) return null;
  return {
    sel: w.querySelector('.sktab[aria-selected="true"]')?.dataset.b || null,
    tabs: [...w.querySelectorAll('.sktab')].map((b) => ({ id: b.dataset.b, text: b.textContent.trim(), n: b.querySelector('small')?.textContent })),
    groups: [...w.querySelectorAll('.jtg')].map((x) => x.textContent),
    nodes: [...w.querySelectorAll('.tgrid .snode')].map((b) => ({ id: b.dataset.id, cls: b.className, cost: b.querySelector('.sv2c')?.textContent || null, x: parseFloat(b.style.left), y: parseFloat(b.style.top) })),
    rows: [...w.querySelectorAll('.jtrow span')].map((s) => s.textContent),
    paths: [...w.querySelectorAll('.tgrid svg.tlines path')].map((p) => p.getAttribute('class') || ''),
    bar: w.querySelector('.sv2bar')?.textContent.replace(/\s+/g, ' ').trim() || null,
    barDir: w.querySelector('.sv2bar') ? getComputedStyle(w.querySelector('.sv2bar')).direction : null,
    blurb: w.querySelector('.tblurb')?.textContent || '', sv2: w.classList.contains('sv2t'),
    det: w.querySelector('.skdet')?.textContent.replace(/\s+/g, ' ').trim() || '',
    learnBtn: (() => { const b = w.querySelector('.sv2learn'); return b ? { text: b.textContent, disabled: b.disabled } : null; })(),
    pv: !!w.querySelector('.skdet canvas[data-sv2pv]'),
  };
});
const tab = (page, id) => page.evaluate(async (id) => { document.querySelector(`#skillwin .sktab[data-b="${id}"]`)?.click(); await new Promise((r) => setTimeout(r, 150)); }, id);
const pick = (page, id) => page.evaluate(async (id) => {
  for (let i = 0; i < 50 && __g.skillsV2.tree.busy; i++) await new Promise((r) => setTimeout(r, 100));
  for (let k = 0; k < 10; k++) { // (a re-render can swap the node under the click: until the detail shows it)
    const b = document.querySelector(`#skillwin .snode[data-id="${id}"]`); b?.click(); await new Promise((r) => setTimeout(r, 150));
    const nm = document.querySelector(`#skillwin .snode[data-id="${id}"] .snm`)?.textContent, dn = document.querySelector('#skillwin .skdet .nm')?.textContent;
    if (nm && nm === dn && document.querySelector(`#skillwin .snode.sel[data-id="${id}"]`)) return true;
  }
  return false;
}, id);
const learnSel = (page) => page.evaluate(async () => {
  const b = document.querySelector('#skillwin .sv2learn'), info = { id: b?.dataset.id || null, disabled: !!b?.disabled, n0: Object.keys(__g.skillsV2.tree.st.learnt).length, sel: document.querySelector('#skillwin .snode.sel')?.dataset.id, det: document.querySelector('#skillwin .skdet')?.textContent.replace(/\s+/g, ' ').slice(0, 300) };
  b?.click(); await new Promise((r) => setTimeout(r, 50)); for (let i = 0; i < 30 && __g.skillsV2.tree.busy; i++) await new Promise((r) => setTimeout(r, 100)); await new Promise((r) => setTimeout(r, 200));
  info.n1 = Object.keys(__g.skillsV2.tree.st.learnt).length; window.__lastLearn = info; return info;
});

// ---- off: master's window
await section('off', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 90, label: 'off' });
  await quiet(page); await dark(page);
  await freshServer(page, { level: 90, active: 'archer', jobs: { archer: { level: 90, exp: 0, tier: 3, path: null, alloc: {}, frac: 0 } } });
  await page.evaluate(() => { __g.hero.level = 90; __g.jobs.refresh(); });
  const w = await win(page);
  ok('off: no skills-v2 object, no tree hook', await page.evaluate(() => !__g.skillsV2 && !document.getElementById('sv2tree-css')));
  ok("off: the K window is master's (the archer's four categories and Common; no tier tabs, no bar)", w && ['arc_marks', 'arc_volley', 'arc_hunt', 'arc_wind'].every((id) => w.tabs.some((x) => x.id === id)) && !w.tabs.some((x) => /^t\d$/.test(x.id)) && !w.bar && !w.sv2, w?.tabs.map((x) => x.id));
  ok('off: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

let P = null; // (one page for the switch-on sections)
const onPage = async () => { if (P) return P; P = await openGame(browser, PORT, { mode: 'online', lvl: 60, q: '&skillsv2=1', w: 1280, h: 800, label: 'on' }); await quiet(P.page); await dark(P.page); await ready(P.page); return P; };

// ---- every job
await section('jobs', async () => {
  const { page } = await onPage();
  const V = await import(pathToFileURL(path.join(ROOT, 'js/skillsv2/treeview.js')).href);
  const JOB = { warrior: 'warrior', rogue: 'rogue', archer: 'archer', wizard: 'mage' };
  const fails = []; let good = 0;
  for (const cls of CLASSES) for (let t = 1; t <= 5; t++) {
    const lv = TIER_START[t] + 6, job = JOB[cls], path = cls === 'wizard' && t >= 2 ? 'hecate' : null;
    await page.evaluate(() => __g.ui.closeSkills());
    await setJob(page, job, t, lv, path);
    const w = await win(page);
    const myTab = cls === 'wizard' ? (t >= 2 ? `damage${t}` : 'w1') : `t${t}`, layTab = V.treeLayout(cls).find((x) => x.id === myTab);
    const edges = layTab.nodes.reduce((a, n) => a + n.req.length, 0);
    const why = [];
    if (w.tabs.length !== (cls === 'wizard' ? (t >= 2 ? 5 : 9) : 5)) why.push('tabs ' + w.tabs.length);
    if (cls === 'wizard' && w.groups.length !== (t >= 2 ? 2 : 3)) why.push('groups ' + w.groups.length);
    if (w.sel !== myTab) why.push('sel ' + w.sel);
    if (w.nodes.length !== layTab.nodes.length) why.push(`nodes ${w.nodes.length}/${layTab.nodes.length}`);
    if (!w.nodes.every((n) => /\bsv2n\b/.test(n.cls) && /\bk-(attack|buff|utility|mobility|ultimate)\b/.test(n.cls))) why.push('category');
    if (!w.nodes.filter((n) => T.nodeOf(n.id.replace(/~s$/, '')).buy).every((n) => +n.cost === T.nodeOf(n.id).cost)) why.push('cost');
    if (w.paths.length !== edges) why.push(`connectors ${w.paths.length}/${edges}`);
    if (!/Roots/.test(w.rows[0] || '') || !/Shared/.test(w.rows.at(-1) || '')) why.push('rows ' + w.rows.join('/'));
    if (!w.bar || !/Categories/.test(w.bar)) why.push('bar');
    if (!/points free/.test(w.blurb)) why.push('blurb ' + w.blurb);
    if (t < 5) { await tab(page, cls === 'wizard' ? `damage${t + 1}` : `t${t + 1}`); const w2 = await win(page); if (!w2.nodes.filter((n) => !/~s$/.test(n.id) && T.nodeOf(n.id).buy).every((n) => /st-level tier/.test(n.cls))) why.push('next tier not locked by tier'); if (!/not yours yet/.test(w2.blurb)) why.push('next blurb'); }
    if (why.length) fails.push(`${cls}${t}: ${why.join(', ')}`); else good++;
  }
  ok('jobs: the tree renders for all 20 jobs (tabs, her tier first, every node with category and cost, rows, connectors, bar, the next tier locked)', good === 20, fails.slice(0, 6));
  await page.evaluate(() => __g.ui.closeSkills());
});

// ---- learn, locks, preview, reset
await section('flows', async () => {
  const { page, errors } = await onPage();
  await page.evaluate(() => __g.ui.closeSkills());
  await setJob(page, 'warrior', 1, 16);
  let w = await win(page);
  const st = (id) => w.nodes.find((n) => n.id === id)?.cls || '';
  ok('flows: level 16, job 1: the two roots ready, Shield Bash waits for its prerequisite, a level-20 node for its level, the move for its quest', /sv2-ready/.test(st('war1_thrust')) && /sv2-ready/.test(st('war1_arc')) && /sv2-prereq/.test(st('war1_bash')) && /sv2-level/.test(st('war1_quake')) && /sv2-level/.test(st('war1_mob')), w.nodes.map((n) => n.id + ':' + n.cls.match(/sv2-\w+/)?.[0]));
  ok('flows: the points line: 3 of 3 free, the next point\'s level', w.blurb.includes(`Job I: 3 of 3 points free · next point at level ${T.nextPointLevel('warrior', 1, 16)}`), w.blurb);
  await pick(page, 'war1_bash'); w = await win(page);
  ok('flows: a locked node says why (learn its prerequisite first), what it needs and opens, and has its preview', w.det.includes(`Locked: learn ${C.skill('war1_thrust').name.en} first`) && /Requires/.test(w.det) && /Opens/.test(w.det) && w.pv && w.learnBtn?.disabled, w.det.slice(0, 260));
  await pick(page, 'war1_thrust'); w = await win(page);
  ok('flows: a ready node: "Learn · 1 points", enabled', w.learnBtn && !w.learnBtn.disabled && /Learn · 1 points/.test(w.learnBtn.text), w.learnBtn);
  await learnSel(page); w = await win(page);
  ok('flows: learnt: the node is hers, 2 points left, Shield Bash ready now and its connector marked open', /sv2-learned/.test(st('war1_thrust')) && /sv2-ready/.test(st('war1_bash')) && /2 of 3 points free/.test(w.blurb) && w.paths.some((p) => /sv2open/.test(p)), { blurb: w.blurb, paths: w.paths });
  await pick(page, 'war1_bash'); await learnSel(page); w = await win(page);
  ok('flows: Shield Bash learnt (2 points): the connector lit, 0 left, the other root now waits for points', /sv2-learned/.test(st('war1_bash')) && w.paths.some((p) => /\bon\b/.test(p)) && /0 of 3 points free/.test(w.blurb) && /sv2-points/.test(st('war1_arc')), { blurb: w.blurb, arc: st('war1_arc') });
  await pick(page, 'war1_arc'); w = await win(page);
  ok('flows: the points lock says what it needs and that levels bring more', /Needs 1 points: 0 left in job I/.test(w.det), w.det.slice(0, 200));
  await tab(page, 't2'); w = await win(page);
  const locked2 = w.nodes.filter((n) => !n.id.includes('_mob') && !n.id.includes('_ult')).every((n) => /st-level tier/.test(n.cls));
  await pick(page, 'war2_combo'); w = await win(page);
  ok('flows: job 2\'s nodes say they open at job 2 (Myrmidon)', locked2 && /Locked: opens at job 2 \(Myrmidon\)/.test(w.det), w.det.slice(0, 160));
  await pick(page, 'war2_ult'); w = await win(page);
  ok('flows: at job 1 the ultimate says it opens at job 2 (no Learn button)', /Locked: opens at job 2/.test(w.det) && !w.learnBtn, w.det.slice(0, 160));
  // points never shown negative: her level drops under what she spent (a server that knows better)
  await page.evaluate(() => { __g.hero.level = 10; __g.skillsV2.tree.refresh(); });
  await tab(page, 't1'); w = await win(page);
  ok('flows: her level under what she spent: the points read 0, never negative', /0 of 1 points free/.test(w.blurb) && !/-\d/.test(w.bar + w.blurb), { blurb: w.blurb, bar: w.bar });
  await page.evaluate(() => { __g.hero.level = 16; __g.skillsV2.tree.refresh(); });
  // the reset: two clicks, free once per advancement
  const r1 = await page.evaluate(async () => { const b = () => document.querySelector('#skillwin .sv2reset'); const t0 = b().textContent; b().click(); await new Promise((r) => setTimeout(r, 60)); const t1 = b().textContent; b().click(); await new Promise((r) => setTimeout(r, 400)); return { t0, t1, learnt: Object.keys(__g.skillsV2.tree.st.learnt) }; });
  w = await win(page);
  ok('flows: reset: the first click asks, the second gives every point back (free, one per advancement)', /Free reset/.test(r1.t0) && /Click again/.test(r1.t1) && r1.learnt.length === 0 && /3 of 3 points free/.test(w.blurb), r1);
  await pick(page, 'war1_thrust'); await learnSel(page);
  const r2 = await page.evaluate(async () => { const b = () => document.querySelector('#skillwin .sv2reset'); const t0 = b().textContent; b().click(); await new Promise((r) => setTimeout(r, 60)); b().click(); await new Promise((r) => setTimeout(r, 400)); return { t0, learnt: Object.keys(__g.skillsV2.tree.st.learnt) }; });
  ok('flows: the next reset in the same tier costs drachmas and waits for the server (nothing lost meanwhile)', /Reset · 360 ₯/.test(r2.t0) && r2.learnt.includes('war1_thrust'), r2);
  // at job 2, level 62: the move comes from its quest, the ultimate from its trial; neither is bought
  await page.evaluate(() => __g.ui.closeSkills());
  await setJob(page, 'warrior', 2, 62);
  await win(page); await pick(page, 'war2_ult'); const wu = await win(page); await pick(page, 'war2_mob'); const wm = await win(page);
  ok('flows: the ultimate comes from its trial and the move from its quest (no Learn button on either)', /Comes from job 2's ultimate trial/.test(wu.det) && !wu.learnBtn && /Herald's Road/.test(wm.det) && !wm.learnBtn, [wu.det.slice(0, 120), wm.det.slice(0, 120)]);
  ok('flows: the window\'s layout is untouched by the tree (master\'s window; one bar above the grid)', await page.evaluate(() => document.querySelectorAll('#skillwin .sv2bar').length === 1 && document.querySelector('#skillwin .sktree').firstElementChild.classList.contains('sv2bar')));
  ok('flows: no page errors', !errors.length, errors.slice(0, 2));
  await page.evaluate(() => __g.ui.closeSkills());
});

// ---- the wizard
await section('wizard', async () => {
  const { page, errors } = await onPage();
  await page.evaluate(() => __g.ui.closeSkills());
  await setJob(page, 'mage', 1, 30);
  let w = await win(page);
  ok('wizard: before the job-2 oath: job 1 shared, then both callings as a preview (War-Magus, Oracle-Hierophant)', w.groups.length === 3 && /shared by both/.test(w.groups[0]) && /War-Magus.*preview/.test(w.groups[1]) && /Oracle-Hierophant.*preview/.test(w.groups[2]) && w.tabs.length === 9 && w.sel === 'w1', { g: w.groups, sel: w.sel });
  ok('wizard: job 1 holds both halves and the move', ['wiz1_needle', 'wiz1_heal', 'wiz1_mob'].every((id) => w.nodes.some((n) => n.id === id)));
  await pick(page, 'wiz1_heal'); await learnSel(page);
  await pick(page, 'wiz1_needle'); await learnSel(page);
  const L1 = await page.evaluate(() => Object.keys(__g.skillsV2.tree.st.learnt));
  ok('wizard: job 1: she learns both halves', L1.includes('wiz1_heal') && L1.includes('wiz1_needle'), L1);
  const noPick = await page.evaluate(() => ({ btn: document.querySelectorAll('#skillwin [data-sv2a="major"]').length, bar: document.querySelector('#skillwin .sv2maj')?.textContent || '' }));
  ok('wizard: no pick before the oath; the bar says the calling is chosen at job 2', noPick.btn === 0 && /At job 2 you choose for good/.test(noPick.bar), noPick);
  const ultName = async (tb, id) => { await tab(page, tb); return page.evaluate((id) => document.querySelector(`#skillwin .snode[data-id="${id}"] .snm`)?.textContent, id); };
  const u1 = await ultName('damage2', 'wiz2_ult'), u2 = await ultName('support2', 'wiz2_ult~s');
  ok('wizard: each calling previews its own ultimate (War-Magus: Dragonwake Cataclysm, Oracle-Hierophant: Hera\'s Grace)', u1 === 'Dragonwake Cataclysm' && u2 === "Hera's Grace", { u1, u2 });
  // sworn at job 2: only her calling
  await page.evaluate(() => __g.ui.closeSkills());
  await freshServer(page, { level: 45, active: 'mage', jobs: { mage: { level: 45, exp: 0, tier: 2, path: 'hecate', alloc: {}, frac: 0 } } });
  await page.evaluate(() => { __g.hero.level = 45; __g.jobs.refresh(); });
  w = await win(page);
  const sw = await page.evaluate(async () => ({ learnt: Object.keys(__g.skillsV2.tree.st.learnt), bar: document.querySelector('#skillwin .sv2maj')?.textContent || '', other: (await __g.skillsV2.tree.learn('wiz2_touch')).code }));
  ok('wizard: sworn War-Magus: job 1 + her four calling tabs only, Magos title, job 1 kept, the other calling PATH_LOCKED', w.tabs.length === 5 && w.tabs.every((x) => x.id === 'w1' || /^damage/.test(x.id)) && sw.learnt.length === 2 && w.sel === 'damage2' && /Magos/.test(w.tabs.find((x) => x.id === 'damage2').text) && /War-Magus/.test(sw.bar) && sw.other === 'PATH_LOCKED', { sw, tabs: w.tabs.map((x) => x.id) });
  await page.evaluate(() => __g.ui.closeSkills());
  await freshServer(page, { level: 45, active: 'mage', jobs: { mage: { level: 45, exp: 0, tier: 2, path: 'asclepius', alloc: {}, frac: 0 } } });
  await page.evaluate(() => { __g.hero.level = 45; __g.jobs.refresh(); });
  w = await win(page);
  const ch = await page.evaluate(() => Object.keys(__g.skillsV2.tree.st.learnt));
  ok('wizard: a changed calling (an old priest): job 1 kept, now the Oracle-Hierophant\'s tabs and title', ch.length === 2 && w.tabs.every((x) => x.id === 'w1' || /^support/.test(x.id)) && /Oracle of Asclepius/.test(w.tabs.find((x) => x.id === 'support2').text), { ch, tabs: w.tabs.map((x) => x.id) });
  ok('wizard: no page errors', !errors.length, errors.slice(0, 2));
  await page.evaluate(() => __g.ui.closeSkills());
});

// ---- the server: local first, synced once the calls exist
await section('server', async () => {
  const { page, errors } = await onPage();
  await page.evaluate(() => __g.ui.closeSkills());
  await setJob(page, 'rogue', 1, 20);
  let w = await win(page);
  await pick(page, 'rog1_bite'); await learnSel(page); await pick(page, 'rog1_backstab'); await learnSel(page);
  w = await win(page);
  const a = await page.evaluate(() => { const A = __g.skillsV2.tree; return { server: A.server, learnt: A.st.learnt, pend: A.st.pend.length, saved: JSON.stringify(__g.flags.sv2t?.learnt || {}) }; });
  ok('server: before the migration (no learn_v2_skill): the learns stay on this device, queued, in the world save', a.server === 'no' && a.learnt.rog1_bite === 'l' && a.pend === 2 && /rog1_bite/.test(a.saved), { ...a, last: await page.evaluate(() => window.__lastLearn) });
  ok('server: the bar says the tree waits for the server; the nodes show it', /kept on this device/.test(w.bar) && w.nodes.some((n) => /sv2-local/.test(n.cls)), w.bar);
  // the migration lands: stand-ins of its calls on the dev server (the same rules: tree.js), and one refusal
  const b = await page.evaluate(async () => {
    const { DEV_RPC } = await import('/js/online/jobsdev.js'), Tm = await import('/js/skillsv2/tree.js'), g = __g;
    const db = { learnt: [] };
    const ctxOf = (row) => ({ cls: Tm.CLS_OF[row.active_job], tier: row.jobs[row.active_job]?.tier || 1, level: row.level, hasOld: () => false, drachma: 0 });
    const stOf = () => { const s = Tm.emptyState(); for (const id of db.learnt) s.learnt[id] = 's'; return s; };
    DEV_RPC.push((name, a, { row, view, err }) => {
      if (name === 'v2_tree_state') return { ...view(), v2: { learnt: [...db.learnt], free: {} } };
      if (name === 'learn_v2_skill') {
        if (a.p_skill === 'rog1_backstab') throw err('NO_POINTS'); // (the server says no to this one)
        const c = Tm.learnProblem(stOf(), a.p_skill, ctxOf(row)); if (c) throw err(c);
        db.learnt.push(a.p_skill); return { ...view(), v2: { learnt: [...db.learnt], free: {} }, fee: 0 };
      }
      return undefined;
    });
    window.__sv2db = db;
    await g.skillsV2.tree.sync({ force: true });
    const A = g.skillsV2.tree; return { server: A.server, learnt: A.st.learnt, pend: A.st.pend.length, db: db.learnt };
  });
  ok('server: once the calls exist the queue goes out: the server holds it, the node reads synced', b.server === 'yes' && b.db.join() === 'rog1_bite' && b.learnt.rog1_bite === 's' && b.pend === 0, b);
  ok("server: a learn the server refuses is taken back (the server's word wins)", !b.learnt.rog1_backstab, b.learnt);
  await pick(page, 'rog1_backstab'); w = await win(page);
  await pick(page, 'rog1_lunge'); w = await win(page);
  ok('server: the bar now says the tree is saved on the server', /saved on the server/.test(w.bar), w.bar);
  await pick(page, 'rog1_flurry'); await learnSel(page);
  const c = await page.evaluate(() => ({ learnt: __g.skillsV2.tree.st.learnt, db: window.__sv2db.learnt, pend: __g.skillsV2.tree.st.pend.length }));
  ok('server: a new learn goes straight to the server', c.learnt.rog1_flurry === 's' && c.db.includes('rog1_flurry') && c.pend === 0, { ...c, last: await page.evaluate(() => window.__lastLearn) });
  ok('server: no page errors', !errors.length, errors.slice(0, 2));
  await page.evaluate(() => __g.ui.closeSkills());
});
if (P) await P.ctx.close();

// ---- he / es
await section('lang', async () => {
  for (const [lang, re, btn] of [['he', /הופליט|מירמידון/, /ללמוד/], ['es', /Hoplita|Hoplite|Mirmidón|Myrmidon/, /Aprender/]]) {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 20, q: '&skillsv2=1', lang, label: lang });
    await quiet(page); await dark(page); await ready(page);
    await setJob(page, 'warrior', 1, 20);
    await win(page); await pick(page, 'war1_thrust'); const w = await win(page);
    const dir = await page.evaluate(() => { const g = document.querySelector('#skillwin .tgrid .snode[data-id="war1_thrust"]'), h = document.querySelector('#skillwin .tgrid .snode[data-id="war1_arc"]'); return { thrust: parseFloat(g.style.left), arc: parseFloat(h.style.left) }; });
    ok(`lang ${lang}: the tabs, the bar and the button speak ${lang}`, re.test(w.tabs[0].text) && btn.test(w.learnBtn?.text || '') && (lang === 'he' ? /קטגוריות/.test(w.bar) : /Categorías/.test(w.bar)), { tab: w.tabs[0].text, btn: w.learnBtn?.text, bar: w.bar?.slice(0, 80) });
    const V = await import(pathToFileURL(path.join(ROOT, 'js/skillsv2/treeview.js')).href), t1 = V.treeLayout('warrior')[0].nodes, col = (id) => t1.find((n) => n.id === id).col;
    ok(`lang ${lang}: the layout stays left to right as in English (the bar ltr, the roots in the layout's order)`, w.barDir === 'ltr' && (dir.thrust < dir.arc) === (col('war1_thrust') < col('war1_arc')), { dir: w.barDir, ...dir });
    ok(`lang ${lang}: no page errors`, !errors.length, errors.slice(0, 2));
    await ctx.close();
  }
});

if (browser) await browser.close();
srv?.close();
const { pass, fail } = tally();
console.log(`SKILLS V2 TREE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
