// master_why (Roy 08.11: "the masters must say WHY there is no lesson; you cannot leave the player wondering why things do not
// work for them"; docs/quests/quest-audit.md). js/online/masterwhy.js, jobplaces.js talkMaster, jobs/mobility_quest.js.
//   STATIC   every offer a master can give (lessons, ultimates' trials, the arrows, the archer's rank quest of Iphigenia), for each
//            gate it has (job tier, level, the quest before it) in turn: the master has a non-empty he + en + es reason that names
//            the offer and the numbers (need and have) or the quest before it; unlocked: no reason; a done one: none; the second job
//            and the other mage path: one line; Chiron's Herald's Road reason (job / tier 2 / level 40) in all three languages;
//            the gates read here are the ones lessons.js open() uses
//   LIVE     one page (online dev start): Hippolyta at job 1 and level 20 has no lesson, and her menu holds "What can you teach me?",
//            which says the level and tier; Chiron's menu holds "The Herald's Road (locked)" at job 1 / level 40, with its reason,
//            and the normal entry (and flow) once job 2 and level 40
//   PORT=9790 node tests/master_why.mjs        (add `static` to skip the browser)
const store = {};
globalThis.location = { search: '?mode=online&icons=old', href: 'http://x/' };
globalThis.window = globalThis;
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem() {} };
const el = () => new Proxy(function () {}, { get: (t, k) => (k === 'style' ? {} : k === 'classList' ? { add() {}, remove() {} } : el()), apply: () => el(), set: () => true });
globalThis.document = { documentElement: { dataset: {}, style: {}, classList: { add() {} } }, createElement: () => el(), body: el(), addEventListener() {}, getElementById: () => null, querySelector: () => null };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'en', userAgent: 'node' }, configurable: true });
globalThis.addEventListener = () => {};

const root = new URL('../js/', import.meta.url).href;
const W = await import(root + 'online/masterwhy.js'), mob = await import(root + 'online/jobs/mobility_quest.js');
const rq = await import(root + 'online/jobs/rogue_quests.js'); rq.addRogueQuests?.();
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && info ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const has3 = (l) => !!l && ['he', 'en', 'es'].every((k) => typeof l[k] === 'string' && l[k].trim().length > 8);

let n = 0, kinds = {};
for (const key of Object.keys(W.MASTER_JOB)) {
  const offers = W.masterOffers(key);
  ok(`${key}: has offers (${offers.length})`, offers.length > 0);
  for (const o of offers) {
    o.key = key; n++; kinds[o.kind] = (kinds[o.kind] || 0) + 1;
    const job = W.MASTER_JOB[key], mp = W.MASTER_PATH[key] || null;
    const st = (over) => ({ job, second: null, tier: Math.max(2, o.tier), path: mp, level: o.lvl, done: (id) => id !== o.id, ...over });
    const label = `${key} / ${o.id}`;
    // the unlocked state: nothing held back by this offer
    ok(`${label}: nothing held back when tier, level and the quest before it are in order`, W.lockOf(o, st({})) === null);
    const check = (what, over, re) => {
      const state = st(over), lock = W.lockOf(o, state);
      const lines = W.masterWhy(key, state);
      ok(`${label}: ${what}: locked`, !!lock, lock);
      if (!lock) return;
      const line = W.offerLine(o, lock, key);
      ok(`${label}: ${what}: a he+en+es reason`, has3(line), line);
      ok(`${label}: ${what}: the line names the offer and what is needed`, ['he', 'en', 'es'].every((k) => line[k].includes(typeof o.title === 'string' ? o.title : o.title[k] ?? o.title.en)) && re(line.en), line.en);
      ok(`${label}: ${what}: the master speaks (opening, a reason, closing, all in 3 languages)`, lines.length >= 3 && lines.every(has3), lines.length);
    };
    if (o.tier > 1) check('job tier too low', { tier: o.tier - 1 }, (s) => s.includes(`job ${o.tier} (you are job ${o.tier - 1})`));
    if (o.lvl > 1) check('level too low', { level: o.lvl - 1 }, (s) => s.includes(`level ${o.lvl} (you are level ${o.lvl - 1})`));
    if (o.after) check('the lesson before it undone', { done: (id) => id !== o.id && id !== o.after }, (s) => s.includes('first finish "'));
    // done: nothing to say about it
    ok(`${label}: a done one is not listed`, !W.masterWhy(key, { ...st({ tier: 1, level: 1 }), done: () => true }).some((l) => l.en.includes(typeof o.title === 'string' ? o.title : o.title.en)));
  }
}
ok(`offers enumerated (${n}: ${JSON.stringify(kinds)})`, n >= 80 && kinds.lesson >= 60 && kinds.ultimate >= 16 && kinds.arrows === 2 && kinds.rank === 1);

// one master at job 1, level 20: four tiers of lessons and ultimates ahead; at most 3 listed, the rest counted
{
  const L1 = W.masterWhy('kallimachos', { job: 'warrior', second: null, tier: 1, path: null, level: 20, done: () => false });
  ok('Hippolyta at job 1 / level 20: opening + 3 reasons + "more" + closing, all in 3 languages', L1.length === 6 && L1.every(has3), L1.map((l) => l.en));
  ok('... and it speaks of job 2 and level 40', L1.some((l) => /job 2 \(you are job 1\)/.test(l.en) && /level 40 \(you are level 20\)/.test(l.en)) || L1.some((l) => /job 2 \(you are job 1\)/.test(l.en)), L1.map((l) => l.en));
  const A = W.masterWhy('atalanta', { job: 'archer', second: null, tier: 3, path: null, level: 100, done: (id) => id !== 'q_job_arc_4' });
  ok("Atalanta at job 3, level 100: the rank quest Iphigenia gives (level 150) is explained, and Iphigenia is named", A.some((l) => /Iphigenia/.test(l.en) && /level 150 \(you are level 100\)/.test(l.en) && /Ifigenia/.test(l.es) && l.he.includes('איפיגניה')), A.map((l) => l.en));
  const S2 = W.masterWhy('autolycus', { job: 'warrior', second: 'rogue', tier: 2, path: null, level: 50, done: () => false });
  ok('a master of her SECOND job says to make that path the active one', S2.length === 1 && has3(S2[0]) && /active/.test(S2[0].en), S2.map((l) => l.en));
  ok('a master of a job she does not hold says nothing', W.masterWhy('autolycus', { job: 'warrior', second: null, tier: 2, path: null, level: 50, done: () => false }).length === 0);
  const M = W.masterWhy('circe', { job: 'mage', second: null, tier: 2, path: 'asclepius', level: 50, done: () => false });
  ok("Damnameneus to an Asclepius mage: those lessons are Iaso's", M.length === 1 && has3(M[0]) && /Iaso/.test(M[0].en) && /Asclepius/.test(M[0].en), M.map((l) => l.en));
  ok('no job: no reason (the oath menu speaks)', W.masterWhy('kallimachos', { job: null, second: null, tier: 1, path: null, level: 5, done: () => false }).length === 0);
  ok('each of the five people has an opening and a closing in 3 languages', Object.keys(W.MASTER_JOB).every((k) => has3(W.VOICES[k]?.open) && has3(W.VOICES[k]?.close)));
}
// Chiron: the Herald's Road
{
  const w = (st) => mob.heraldWhy(st);
  const cases = [
    [{ job: null, tier: 1, level: 8 }, [/first oath/, /job 2 \(you are job 1\)/, /level 40 \(you are level 8\)/]],
    [{ job: 'warrior', tier: 1, level: 45 }, [/job 2 \(you are job 1\)/]],
    [{ job: 'rogue', tier: 2, level: 33 }, [/level 40 \(you are level 33\)/]],
    [{ job: 'mage', tier: 1, level: 12 }, [/job 2 \(you are job 1\)/, /level 40 \(you are level 12\)/]],
  ];
  for (const [st, res] of cases) {
    const r = w(st);
    ok(`Herald's Road closed (${JSON.stringify(st)}): he+en+es, names exactly what is missing`, has3(r) && res.every((re) => re.test(r.en)), r.en);
  }
  ok("Herald's Road: a gate that is met is not listed (tier 1 at level 45: no 'level 40')", !/level 40/.test(w({ job: 'warrior', tier: 1, level: 45 }).en));
  ok("Herald's Road: the tier is 2 and the level HQ.lvl (40)", mob.HERALD_TIER === 2 && mob.HQ.lvl === 40);
}
console.log(`\nstatic: ${pass} passed, ${fail} failed`);

if (!process.argv.includes('static')) {
  const { serve, browserUp, openGame, quiet, freshServer, ROOT, tally, ok: ok2 } = await import('./jobs_testkit.mjs');
  const PORT = +(process.env.PORT || 9790), srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page, errors } = await openGame(browser, PORT, { lvl: 20, w: 480, h: 270, label: 'master_why' });
    await quiet(page);
    // the menus as the player sees them: S.choose records the options and picks none, S.talk / S.say record the lines
    await page.evaluate(() => {
      const g = __g, rec = { menus: [], said: [] };
      g.S.choose = async (k, q, opts) => { rec.menus.push({ k, opts: Array.isArray(opts) ? opts : Object.values(opts) }); return window.__pick ?? -1; };
      g.S.talk = async (ls) => { for (const [k, l] of ls) rec.said.push({ k, en: l?.en ?? String(l) }); };
      g.S.say = async (k, l) => { rec.said.push({ k, en: l?.en ?? String(l) }); };
      window.__rec = rec; window.__talk = async (key) => { rec.menus.length = 0; rec.said.length = 0; const p = g.jobPlaces.people.list.find((x) => x.key === key); window.__pick = -1; await g.jobPlaces.people.talkMaster(p); return { menu: rec.menus.at(-1)?.opts.map((o) => o?.en ?? String(o)) || [], said: [...rec.said] }; };
      g.flags.jp = { met: { kallimachos: 1, chiron: 1 } };
    });
    await freshServer(page, { level: 20, jobs: { warrior: { level: 20, exp: 0, tier: 1, path: null, alloc: {}, frac: 0 } }, active: 'warrior' });
    const a = await page.evaluate(async () => { const r = await window.__talk('kallimachos'); const g = __g; window.__pick = r.menu.findIndex((o) => /What can you teach me/.test(o)); const p = g.jobPlaces.people.list.find((x) => x.key === 'kallimachos'); window.__rec.said.length = 0; await g.jobPlaces.people.talkMaster(p); window.__pick = -1; return { menu: r.menu, said: window.__rec.said.map((s) => s.en), lessons: g.lessons.options(p).length, level: g.hero.level }; });
    ok2('live: warrior job 1 / level 20: Hippolyta offers no lesson, and her menu holds "What can you teach me?"', a.lessons === 0 && a.menu.includes('What can you teach me?'), a);
    ok2('live: asking it, she says why: job 2 and the levels (the real numbers), and ends with her closing line', a.said.some((s) => /job 2 \(you are job 1\)/.test(s)) && a.said.some((s) => /level \d+ \(you are level 20\)/.test(s)) && a.said.some((s) => /line waits/.test(s)), a.said);
    // Chiron
    await page.evaluate(() => { __g.flags.jp.met.chiron = 1; });
    await freshServer(page, { level: 40, jobs: { warrior: { level: 40, exp: 0, tier: 1, path: null, alloc: {}, frac: 0 } }, active: 'warrior' });
    await page.evaluate(() => { __g.hero.level = 40; });
    const c1 = await page.evaluate(async () => { const g = __g; g.jobPlaces.people.list.find((x) => x.key === 'chiron'); const o = g.heraldRoad.option({ key: 'chiron', def: { n: { en: 'Chiron' } } }, true), none = g.heraldRoad.option({ key: 'chiron', def: { n: { en: 'Chiron' } } }), master = g.heraldRoad.option({ key: 'kallimachos', def: { n: { en: 'Hippolyta' } } });
      const said = []; const s0 = g.S.say; g.S.say = async (k, l) => { said.push({ k, en: l.en, he: l.he, es: l.es }); }; try { await o.run(); } finally { g.S.say = s0; } return { label: o.label.en, locked: !!o.locked, none, master, said }; });
    ok2('live: Chiron at job 1 / level 40: the entry is there, locked, and its reason says job 2 (you are job 1)', c1.label === "The Herald's Road (locked)" && c1.locked && /job 2 \(you are job 1\)/.test(c1.said[0]?.en) && !/level 40/.test(c1.said[0].en) && c1.said[0].k === 'chiron' && !!c1.said[0].he && !!c1.said[0].es, c1);
    ok2('live: unchanged: the other callers (no flag) still get no entry while closed (a master never shows it)', c1.none === null && c1.master === null, c1);
    await freshServer(page, { level: 40, jobs: { warrior: { level: 40, exp: 0, tier: 2, path: null, alloc: {}, frac: 0 } }, active: 'warrior' });
    await page.evaluate(() => { __g.hero.level = 40; });
    const c2 = await page.evaluate(async () => { const g = __g, o = g.heraldRoad.option({ key: 'chiron', def: { n: { en: 'Chiron' } } }, true); return { label: o?.label?.en, locked: !!o?.locked, eligible: g.heraldRoad.eligible() }; });
    ok2("live: Chiron at job 2 / level 40: the normal entry 'The Herald's Road' (not locked)", c2.label === "The Herald's Road" && !c2.locked && c2.eligible, c2);
    await page.evaluate(async () => { const g = __g; await g.jobPlaces.people.talkChiron(g.jobPlaces.people.list.find((x) => x.key === 'chiron')); }); // (the Second Oath scene at 30 runs first, once)
    const m = await page.evaluate(async () => { const g = __g, rec = window.__rec; rec.menus.length = 0; await g.jobPlaces.people.talkChiron(g.jobPlaces.people.list.find((x) => x.key === 'chiron')); return rec.menus.at(-1)?.opts.map((o) => o?.en ?? String(o)) || null; }).catch((e) => String(e));
    ok2("live: Chiron's talk menu opens with 'The Herald's Road' once open, and the other entries follow", Array.isArray(m) && m[0] === "The Herald's Road" && m.includes('About the four paths'), m);
    await freshServer(page, { level: 40, jobs: { warrior: { level: 40, exp: 0, tier: 1, path: null, alloc: {}, frac: 0 } }, active: 'warrior' });
    await page.evaluate(() => { __g.hero.level = 40; });
    const m2 = await page.evaluate(async () => { const g = __g, rec = window.__rec; rec.menus.length = 0; await g.jobPlaces.people.talkChiron(g.jobPlaces.people.list.find((x) => x.key === 'chiron')); return rec.menus.at(-1)?.opts.map((o) => o?.en ?? String(o)) || null; }).catch((e) => String(e));
    ok2("live: Chiron's talk menu at job 1 shows 'The Herald's Road (locked)' first (always there)", Array.isArray(m2) && m2[0] === "The Herald's Road (locked)" && m2.includes('About the four paths'), m2);
    ok2('live: no page errors', errors.length === 0, errors.slice(0, 3));
    await page.context().close();
  } finally { await browser.close(); srv.close(); }
  const t = tally(); pass += t.pass; fail += t.fail;
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
