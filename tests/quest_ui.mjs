// quest_ui (Roy 30.10): the quest log, the tracker's per-quest fold and the quest progress banner (js/questlog.js), in the
// real game in headless Chromium, campaign and online:
//   1. the HUD's quest button and the U key open and close the log; Escape closes it
//   2. Active lists every running quest, Available now every quest the game itself would offer now (Quests.available, and
//      online the jobs' rules: the first-oath trials at level 10+ with no job, The Four Paths); a job quest begun moves over
//   3. each quest in the tracker folds to its title line on its own button; the log folds and unfolds it too; the fold is the
//      character's (g.flags.qmin): it comes back after a real save and load (a campaign slot, Continue on the home screen)
//   4. an item or a kill that counts toward a step shows "n/N name" centred, its middle at 25% of the screen's height;
//      the next one updates it in place (1/3 -> 2/3); the last shows the step complete; it never takes a click
//   5. Hebrew (the English layout, Hebrew lines right to left), Spanish online, a phone-size screen with the touch controls; no page errors
//   6. quest-only items (js/questitems.js; online, Scythian Arrows' great feathers): a drop only for the quest's holder; at
//      the count no more is taken (a pick-up, loot-all, a gift), "You already have 15/15 Great Feather"; never sold or
//      traded (the game and the server's stand-in, qi_ ids too); gone when the quest is left or handed in
//   PORT=10400 node tests/quest_ui.mjs        (serves this folder itself on PORT)
//   QSECT=<names> only those sections (campaign, touch, online, quest items, save/load)
//   QSHOTS=<dir> the screenshots (default /mnt/project-files/serpents-oath/fixes-3010/quest-ui; QSHOTS=0: none)
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { ROOT, serve, browserUp, openGame, ok, tally, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 10400);
const QSHOTS = process.env.QSHOTS ?? '/mnt/project-files/serpents-oath/fixes-3010/quest-ui';
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
async function snap(page, name) {
  if (!QSHOTS || QSHOTS === '0') return;
  try { await mkdir(QSHOTS, { recursive: true }); await page.screenshot({ path: path.join(QSHOTS, name), timeout: 120000 }); console.log('      shot', name); }
  catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 100) + ')'); }
}
const frames = (page, n = 3) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const isOpen = (page) => page.evaluate(() => !!document.getElementById('questlog'));
const quietWorld = (page) => page.evaluate(() => { const g = __g; if (g.spawner) g.spawner.update = () => {}; for (const e of g.enemies || []) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } g.enemies.length = 0; g.godmode = true; document.querySelector('#mounthelp [data-a=go]')?.click(); });
// the banner's box against the screen
const bannerBox = (page) => page.evaluate(() => {
  const el = document.getElementById('qbanner'); if (!el || el.classList.contains('hidden')) return null;
  const r = el.getBoundingClientRect();
  return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight, n: el.querySelector('.qb-n').textContent, name: el.querySelector('.qb-name').textContent, q: el.querySelector('.qb-q').textContent, done: el.classList.contains('done'), full: el.classList.contains('full'), pre: el.querySelector('.qb-pre')?.textContent || '', pe: getComputedStyle(el).pointerEvents, ident: el.dataset.ident || (el.dataset.ident = String(Math.random())) };
});

const ONLY = (process.env.QSECT || '').split(',').filter(Boolean); // (QSECT='quest items': only those sections)
const section = async (name, fn) => { if (ONLY.length && !ONLY.includes(name)) return; try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 600)); } };
{
  // ============================================================== campaign
  await section('campaign', async () => {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 12, lang: 'en', label: 'campaign' });
    await quietWorld(page);
    // ---- 1. open and close
    await page.click('#qlbtn'); await frames(page);
    ok('campaign: the HUD quest button opens the quest log', await isOpen(page));
    ok('campaign: the button shows its key (U)', (await page.$eval('#qlbtn .k', (k) => k.textContent)) === 'U');
    await page.click('#questlog [data-a=close]'); await frames(page);
    ok('campaign: its X closes it', !(await isOpen(page)));
    await page.keyboard.press('KeyU'); await frames(page, 4);
    ok('campaign: U opens the quest log', await isOpen(page));
    await page.keyboard.press('KeyU'); await frames(page, 4);
    ok('campaign: U again closes it', !(await isOpen(page)));
    await page.keyboard.press('KeyU'); await frames(page, 4);
    await page.keyboard.press('Escape'); await frames(page, 4);
    ok('campaign: Escape closes it (and opens no pause)', !(await isOpen(page)) && !(await page.$('#pause')));
    const k = await page.evaluate(async () => { const K = await import('/js/keys.js'); return { u: K.keys.actionOf('KeyU'), old: (K.keys.load({ v: 2, map: { KeyW: 'up', KeyK: 'skills' } }), K.keys.actionOf('KeyU')), taken: (K.keys.load({ v: 2, map: { KeyU: 'skill7' } }), K.keys.keysOf('quests').length), kept: (K.keys.load({ v: 2, q: 1, map: { KeyW: 'up' } }), K.keys.keysOf('quests').length), fin: (K.keys.reset(), K.keys.actionOf('KeyU')) }; });
    ok('keys: U is the quest log; an older key table gets it on U (or the tray when U is taken); one saved since keeps the choice', k.u === 'quests' && k.old === 'quests' && k.taken === 0 && k.kept === 0 && k.fin === 'quests', JSON.stringify(k));

    // ---- 2. the lists
    const L1 = await page.evaluate(async () => {
      const { QUESTS } = await import('/js/quests.js'); const Qs = __g.quests;
      for (const q of QUESTS) __g.discovered.add(q.giver?.place);
      const by = (id) => QUESTS.find((q) => q.id === id);
      __g.hero.takeItem('wolf_pelt', __g.hero.count('wolf_pelt'));
      Qs.accept(by('q_boars'), { name: { he: 'הרועה', en: 'the Shepherd' } });
      Qs.accept(by('q_smith'), { name: { he: 'הנפח', en: 'the Smith' } });
      const expect = QUESTS.filter((q) => Qs.available(q)).map((q) => q.id).sort();
      __g.questLog.open(); await new Promise((r) => setTimeout(r, 300));
      const lists = __g.questLog.lists();
      const rows = { act: [...document.querySelectorAll('#questlog .qlrow.act')].map((b) => b.dataset.q), av: [...document.querySelectorAll('#questlog .qlrow.av')].map((b) => b.dataset.q) };
      return { expect, lists, rows, act: Object.keys(Qs.act).sort(), lvTooHigh: QUESTS.filter((q) => !q.ext && !Qs.act[q.id] && q.lvl > __g.hero.level).map((q) => q.id) };
    });
    ok('campaign: Active lists every running quest', JSON.stringify([...L1.rows.act].sort()) === JSON.stringify(L1.act) && L1.act.includes('q_boars') && L1.act.includes('q_smith'), JSON.stringify(L1.rows.act));
    ok('campaign: Available now is exactly what the game would offer now (level, order and story met, not started)', JSON.stringify([...L1.rows.av].sort()) === JSON.stringify(L1.expect) && L1.expect.length > 0, `${L1.rows.av.length} vs ${L1.expect.length}`);
    ok('campaign: no running quest and no quest above her level is offered', !L1.rows.av.some((id) => L1.act.includes(id) || L1.lvTooHigh.includes(id)));
    // the details of a running quest: steps, where, reward
    await page.click('#questlog .qlrow[data-q=q_smith]'); await frames(page);
    const D1 = await page.evaluate(() => { const d = document.querySelector('#questlog .qldet'); return { title: d.querySelector('.qltitle')?.textContent, where: d.querySelector('.qlwhere')?.textContent.replace(/\s+/g, ' ').trim(), steps: [...d.querySelectorAll('.qlsteps li')].map((li) => li.className + ':' + li.textContent.trim()), rew: d.querySelectorAll('.qlrew .chip').length, track: !!d.querySelector('[data-a=track]'), min: !!d.querySelector('[data-a=min]') }; });
    ok('campaign: a running quest shows its steps (the one she is on with its count), where to go and the reward', D1.title === 'Pelts for the Forge' && /Athens/.test(D1.where) && D1.steps[0].startsWith('cur:') && /0\/3/.test(D1.steps[0]) && D1.steps.length === 2 && D1.rew > 0 && D1.track && D1.min, JSON.stringify(D1));
    const avId = L1.rows.av[0];
    await page.click(`#questlog .qlrow[data-q="${avId}"]`); await frames(page);
    const D2 = await page.evaluate(() => { const d = document.querySelector('#questlog .qldet'); return { kick: d.querySelector('.qlkick')?.textContent, where: d.querySelector('.qlwhere')?.textContent.replace(/\s+/g, ' ').trim(), lv: d.querySelector('.qllv')?.textContent, steps: d.querySelectorAll('.qlsteps li').length }; });
    ok('campaign: an available quest says who gives it and where, its level and its steps', /Available/.test(D2.kick) && /To start: talk to .+, .+/.test(D2.where) && /Level \d+/.test(D2.lv) && D2.steps > 0, JSON.stringify(D2));
    await page.click('#questlog .qlrow[data-q=q_boars]'); await frames(page);
    await snap(page, 'questlog_en_desktop.png');

    // ---- 3. the tracker's folds
    await page.evaluate(() => { __g.questLog.close(); __g.ui.setTracker(__g.quests.trackerRows()); }); await frames(page);
    const tk0 = await page.evaluate(() => ({ btns: document.querySelectorAll('#tracker .tk-min').length, open: !document.getElementById('tracker').classList.contains('shut') }));
    if (!tk0.open) await page.click('#tracker .tk-head');
    ok('tracker: every quest has its own fold button', tk0.btns === 2, JSON.stringify(tk0));
    await page.click('#tracker .tk-min[data-id=q_boars]'); await frames(page);
    const tk1 = await page.evaluate(() => { const a = document.querySelector('#tracker .tk[data-id=q_boars]'), b = document.querySelector('#tracker .tk[data-id=q_smith]'); return { amin: a.classList.contains('min'), asteps: !!a.querySelector('.tk-steps'), bmin: b.classList.contains('min'), bsteps: !!b.querySelector('.tk-steps'), flag: __g.flags.qmin, focus: document.activeElement?.className || '' }; });
    ok('tracker: the button folds that quest (only it) to its title line', tk1.amin && !tk1.asteps && !tk1.bmin && tk1.bsteps, JSON.stringify(tk1));
    ok('tracker: the fold is kept with the character (g.flags.qmin) and the button keeps no focus', tk1.flag?.q_boars === 1 && !/tk-min/.test(tk1.focus), JSON.stringify(tk1));
    await page.keyboard.press('KeyU'); await frames(page, 4);
    await page.click('#questlog .qlrow[data-q=q_boars]'); await frames(page);
    const lg = await page.evaluate(() => ({ badge: !!document.querySelector('#questlog .qlrow[data-q=q_boars] .qlmin'), btn: document.querySelector('#questlog [data-a=min]')?.textContent.trim() }));
    ok('log: a folded quest is marked in the list, and the quest offers "Show in tracker"', lg.badge && /Show in tracker/.test(lg.btn), JSON.stringify(lg));
    await page.click('#questlog [data-a=min]'); await frames(page);
    ok('log: "Show in tracker" unfolds it in the tracker', await page.evaluate(() => !document.querySelector('#tracker .tk[data-id=q_boars]').classList.contains('min') && !__g.flags.qmin.q_boars));
    await page.click('#questlog [data-a=min]'); await frames(page);
    ok('log: "Minimise in tracker" folds it again', await page.evaluate(() => document.querySelector('#tracker .tk[data-id=q_boars]').classList.contains('min')));
    await page.evaluate(() => __g.questLog.close()); await frames(page);
    await snap(page, 'tracker_one_minimised.png');
    // Roy 30.10: the X at the end corner closes the list, the fold sits just before it; U brings it back
    const xg = await page.evaluate(() => { const x = document.querySelector('#tracker .tk-x')?.getBoundingClientRect(), f = document.querySelector('#tracker .tk-fold')?.getBoundingClientRect(); return x && f ? { x: x.left, f: f.left } : null; });
    ok('tracker: an X sits at the end corner with the fold just before it', xg && xg.x > xg.f, JSON.stringify(xg));
    await page.click('#tracker .tk-x'); await frames(page);
    ok('tracker: the X closes the quest list', await page.evaluate(() => document.getElementById('tracker').classList.contains('hidden')));
    await page.keyboard.press('KeyU'); await frames(page, 4);
    ok('tracker: opening the quest log alone leaves it closed, and the log offers "Show quests"', await page.evaluate(() => document.getElementById('tracker').classList.contains('hidden') && !document.querySelector('#questlog [data-a=showtk]').hidden && /Show quests/.test(document.querySelector('#questlog [data-a=showtk]').textContent)));
    await page.click('#questlog [data-a=showtk]'); await frames(page);
    ok('tracker: "Show quests" brings it back and the button goes', await page.evaluate(() => !document.getElementById('tracker').classList.contains('hidden') && document.querySelector('#questlog [data-a=showtk]').hidden));
    await page.evaluate(() => __g.questLog.close()); await frames(page);
    await snap(page, 'tracker_x.png');

    // ---- 4. the banner
    await page.evaluate(async () => { __g.give('wolf_pelt', 1); await new Promise((r) => setTimeout(r, 120)); });
    const b1 = await bannerBox(page);
    ok('banner: an item for a quest shows "1/3 Wolf Pelt"', b1 && b1.n === '1/3' && b1.name === 'Wolf Pelt' && /Pelts for the Forge/.test(b1.q), JSON.stringify(b1));
    ok('banner: centred left to right (within 2 px)', b1 && Math.abs(b1.cx - b1.vw / 2) <= 2, b1 && `${b1.cx} vs ${b1.vw / 2}`);
    ok('banner: its middle at 25% of the screen height (within 2 px)', b1 && Math.abs(b1.cy - b1.vh * .25) <= 2, b1 && `${b1.cy} vs ${b1.vh * .25}`);
    ok('banner: it never takes a click (pointer-events none)', b1 && b1.pe === 'none');
    await page.waitForTimeout(450); await snap(page, 'banner_midgame.png');
    await page.evaluate(async () => { __g.give('wolf_pelt', 1); await new Promise((r) => setTimeout(r, 120)); });
    const b2 = await bannerBox(page);
    ok('banner: the next pickup updates it in place (2/3, the same element)', b2 && b2.n === '2/3' && b2.ident === b1?.ident, JSON.stringify(b2));
    await page.evaluate(async () => { __g.give('wolf_pelt', 1); await new Promise((r) => setTimeout(r, 120)); });
    const b3 = await bannerBox(page);
    ok('banner: the last one shows the step complete (3/3)', b3 && b3.n === '3/3' && b3.done && /Complete/.test(b3.q), JSON.stringify(b3));
    await snap(page, 'banner_complete.png');
    await sleep(3600);
    ok('banner: it fades away after a couple of seconds', !(await bannerBox(page)));
    const kb = await page.evaluate(async () => { const Qs = __g.quests, { QUESTS } = await import('/js/quests.js'), q = QUESTS.find((x) => x.id === 'q_boars'), c = Qs.targetOf(q); Qs.onKill({ type: 'boar', pos: { x: c.x, z: c.z } }); await new Promise((r) => setTimeout(r, 120)); return Qs.act.q_boars.n; });
    const b4 = await bannerBox(page);
    ok('banner: a kill for a kill-count step shows too ("1/5 Wild Boar")', kb === 1 && b4 && b4.n === '1/5' && /boar/i.test(b4.name), JSON.stringify(b4));

    // ---- 5. Hebrew, phone size, touch
    await page.evaluate(async () => { const I = await import('/js/i18n.js'); I.setLang('he'); __g.ui.setTracker(__g.quests.trackerRows()); __g.questLog.open('q_boars'); await new Promise((r) => setTimeout(r, 300)); });
    const he = await page.evaluate(() => ({ dir: document.documentElement.dir, ub: getComputedStyle(document.querySelector('#questlog .qlrow[data-q=q_boars] b')).unicodeBidi, listLeft: document.querySelector('#questlog .qllist')?.getBoundingClientRect().left < document.querySelector('#questlog .qldet')?.getBoundingClientRect().left, title: document.querySelector('#questlog .whead h2')?.textContent.trim(), act: document.querySelector('#questlog .qlh')?.textContent, row: document.querySelector('#questlog .qlrow[data-q=q_boars] b')?.textContent, rect: (() => { const r = document.getElementById('questlog').getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom]; })() }));
    ok('Hebrew: the log laid out as in English (the list on the left), its Hebrew lines read right to left', he.dir === 'ltr' && he.ub === 'plaintext' && he.listLeft && he.title === 'יומן המשימות' && /פעילות/.test(he.act) && /חזירי בר/.test(he.row), JSON.stringify(he));
    ok('Hebrew: the window is on the screen', he.rect[0] >= 0 && he.rect[1] >= 0 && he.rect[2] <= 1280 && he.rect[3] <= 720, JSON.stringify(he.rect));
    await snap(page, 'questlog_he_desktop.png');
    await page.evaluate(() => __g.questLog.close());
    // phone (390x844): one column, the list, then the quest picked with Back
    await page.setViewportSize({ width: 390, height: 844 }); await sleep(500);
    for (const lang of ['he', 'en']) {
      await page.evaluate(async (lang) => { const I = await import('/js/i18n.js'); I.setLang(lang); __g.questLog.close(); await new Promise((r) => setTimeout(r, 100)); __g.questLog.open(); await new Promise((r) => setTimeout(r, 300)); }, lang);
      const ph = await page.evaluate(() => { const w = document.getElementById('questlog').getBoundingClientRect(), l = document.querySelector('#questlog .qllist'), d = document.querySelector('#questlog .qldet'); return { w: [w.x, w.y, w.right, w.bottom], list: l.getClientRects().length > 0, det: d.getClientRects().length > 0, sw: document.documentElement.scrollWidth }; });
      ok(`phone (${lang}): the log fits the screen and shows the list first`, ph.w[0] >= 0 && ph.w[2] <= 390 && ph.w[3] <= 844 && ph.list && !ph.det && ph.sw <= 390, JSON.stringify(ph));
      await snap(page, `questlog_${lang}_phone.png`);
      await page.click('#questlog .qlrow[data-q=q_boars]'); await frames(page);
      const pd = await page.evaluate(() => ({ list: document.querySelector('#questlog .qllist').getClientRects().length > 0, det: document.querySelector('#questlog .qldet').getClientRects().length > 0, back: !!document.querySelector('#questlog .qldet [data-a=back]')?.getClientRects().length }));
      ok(`phone (${lang}): a quest picked fills the window, with Back`, !pd.list && pd.det && pd.back, JSON.stringify(pd));
      await snap(page, `questlog_${lang}_phone_detail.png`);
      await page.click('#questlog [data-a=back]'); await frames(page);
      ok(`phone (${lang}): Back returns to the list`, await page.evaluate(() => document.querySelector('#questlog .qllist').getClientRects().length > 0));
    }
    await page.evaluate(() => __g.questLog.close());
    const hb = await page.evaluate(() => { const r = document.getElementById('qlbtn').getBoundingClientRect(); return { x: r.x, r: r.right, y: r.y, b: r.bottom, vis: r.width > 0 }; });
    ok('phone: the HUD quest button is on the screen', hb.vis && hb.x >= 0 && hb.r <= 390 && hb.b <= 844, JSON.stringify(hb));
    await snap(page, 'hud_phone.png');
    ok('campaign: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
    await ctx.close();
  });

  // ============================================================== touch, phone size: the HUD button by a tap
  await section('touch', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR touch', String(e.stack || e).slice(0, 300)); });
    await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=campaign&lvl=12&story=ch2&place=elaia&hour=11&touch=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
    await sleep(1200); await quietWorld(page);
    await page.evaluate(async () => { const { QUESTS } = await import('/js/quests.js'); __g.quests.accept(QUESTS.find((q) => q.id === 'q_boars'), { name: 'Philon' }); __g.ui.setTracker(__g.quests.trackerRows()); });
    await page.tap('#qlbtn'); await frames(page, 4);
    ok('touch: a tap on the HUD quest button opens the log', await isOpen(page));
    await page.tap('#questlog .qlrow[data-q=q_boars]'); await frames(page);
    ok('touch: a tap picks a quest', await page.evaluate(() => document.querySelector('#questlog .qldet .qltitle')?.textContent === 'Boars in the Olive Grove'));
    await page.tap('#questlog [data-a=close]'); await frames(page);
    if (await page.evaluate(() => document.getElementById('tracker').classList.contains('shut'))) await page.tap('#tracker .tk-head');
    const tb = await page.evaluate(() => { const r = document.querySelector('#tracker .tk-min').getBoundingClientRect(); return [r.width, r.height]; });
    await page.tap('#tracker .tk-min[data-id=q_boars]'); await frames(page);
    ok('touch: the fold button is thumb-sized and a tap folds the quest', tb[0] >= 30 && tb[1] >= 30 && await page.evaluate(() => document.querySelector('#tracker .tk[data-id=q_boars]').classList.contains('min')), JSON.stringify(tb));
    ok('touch: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
    await ctx.close();
  });

  // ============================================================== online, with a job quest
  await section('online', async () => {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 40, lang: 'en', label: 'online' });
    await quietWorld(page);
    await page.click('#qlbtn'); await frames(page);
    ok('online: the HUD quest button opens the quest log', await isOpen(page));
    await page.keyboard.press('KeyU'); await frames(page, 4);
    ok('online: U closes it', !(await isOpen(page)));
    const O1 = await page.evaluate(() => ({ job: __g.jobs?.active || null, lists: __g.questLog.lists() }));
    ok('online (no job yet, level 40): the four first-oath trials and The Four Paths are available', !O1.job && ['q_four_paths', 'q_job_war_1', 'q_job_arc_1', 'q_job_rog_1', 'q_job_mag_1'].every((id) => O1.lists.available.includes(id)), JSON.stringify(O1));
    ok('online (no job yet): no tier, oath or ultimate quest of a job is offered', !O1.lists.available.some((id) => /^q_(job_\w{3}_[2-5]|ult_|oath_)/.test(id) || id === 'q_second_oath' || id === 'q_herald_road'), JSON.stringify(O1.lists.available));
    await page.evaluate(() => { __g.jobQuests.begin('q_job_war_1', { he: 'קלימכוס', en: 'Kallimachos' }); __g.jobQuests.track('q_job_war_1'); __g.questLog.open('q_job_war_1'); });
    await sleep(400);
    const O2 = await page.evaluate(() => ({ lists: __g.questLog.lists(), det: document.querySelector('#questlog .qldet')?.innerText.replace(/\s+/g, ' '), rows: [...document.querySelectorAll('#questlog .qlrow.act')].map((b) => b.dataset.q) }));
    ok('online: a job quest begun is Active (with its step, where and count) and leaves Available, with the other first trials', O2.lists.active.includes('q_job_war_1') && O2.rows.includes('q_job_war_1') && !O2.lists.available.some((id) => /^q_job_\w{3}_1$/.test(id)) && /Marathon bulls/.test(O2.det) && /0\/12/.test(O2.det) && /Where:/.test(O2.det), JSON.stringify(O2).slice(0, 600));
    await snap(page, 'questlog_online_en.png');
    // a kill toward the job quest: the banner
    const ok1 = await page.evaluate(async () => { const Qs = __g.quests, { QUESTS } = await import('/js/quests.js'), q = QUESTS.find((x) => x.id === 'q_job_war_1'), c = Qs.targetOf(q) || __g.player.pos; Qs.onKill({ type: 'marathonBull', pos: { x: c.x, z: c.z } }); await new Promise((r) => setTimeout(r, 150)); return Qs.act.q_job_war_1.n; });
    const ob = await bannerBox(page);
    ok('online: a kill toward a job quest shows "1/12 ..." at the same spot', ok1 === 1 && ob && ob.n === '1/12' && Math.abs(ob.cx - ob.vw / 2) <= 2 && Math.abs(ob.cy - ob.vh * .25) <= 2, JSON.stringify(ob));
    // Spanish (online only)
    await page.evaluate(async () => { const I = await import('/js/i18n.js'); I.setLang('es'); __g.questLog.refresh(); });
    const es = await page.evaluate(() => ({ t: document.querySelector('#questlog .whead h2')?.textContent.trim(), h: [...document.querySelectorAll('#questlog .qlh')].map((x) => x.textContent) }));
    ok('online: the log speaks Spanish', es.t === 'Diario de misiones' && /Activas/.test(es.h[0]) && /Disponibles ahora/.test(es.h[1]), JSON.stringify(es));
    await page.evaluate(async () => { const I = await import('/js/i18n.js'); I.setLang('en'); __g.questLog.close(); });
    ok('online: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
    await ctx.close();
  });

  // ============================================================== quest-only items (questitems.js), online
  await section('quest items', async () => {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 40, lang: 'en', label: 'qitems' });
    await quietWorld(page);
    const harpyKill = (n = 1) => page.evaluate(async (n) => {
      const { PLACES } = await import('/js/terrain.js'), P = PLACES.delphoi, g = __g, k0 = g.pickups.length, R = Math.random;
      Math.random = () => 0; // (every drop chance hits)
      try { for (let i = 0; i < n; i++) g.quests.onKill({ type: 'harpy', pos: { x: P.x + 30, z: P.z + 30 } }); } finally { Math.random = R; }
      return g.pickups.slice(k0).map((p) => p.id);
    }, n);
    const st = () => page.evaluate(async () => { const { questItemState } = await import('/js/questitems.js'); const S = questItemState(__g, 'great_feather'); return { state: S?.state ?? null, room: S?.room, have: __g.hero.count('great_feather'), step: __g.quests.act.q_arrows_scythian?.s ?? null }; });
    const Q0 = await page.evaluate(async () => { const { ITEMS } = await import('/js/weapons.js'), { isQuestItem } = await import('/js/questitems.js'); return { qi: isQuestItem('great_feather'), flag: ITEMS.great_feather?.questItem === true, kind: ITEMS.great_feather?.kind, act: !!__g.quests.act.q_arrows_scythian }; });
    ok('quest items: Scythian Arrows\' great feather is declared a quest item (questItem: true on its step)', Q0.qi && Q0.flag && Q0.kind === 'quest' && !Q0.act, JSON.stringify(Q0));
    // without the quest: nothing drops, whatever asks
    const d0 = await harpyKill(3);
    const d0b = await page.evaluate(() => { const g = __g, k0 = g.pickups.length; g.dropLoot('great_feather', 1, g.player.pos.x + 2, g.player.pos.z); return g.pickups.length - k0; });
    ok('quest items: without the quest a harpy drops no feather, and no drop of one is made at all', !d0.includes('great_feather') && d0b === 0, JSON.stringify({ d0, d0b }));
    // with it: harpies round Delphi drop it
    await page.evaluate(() => { __g.quests.begin('q_arrows_scythian', { he: 'אטלנטה', en: 'Atalanta' }); });
    const d1 = await harpyKill(1);
    ok('quest items: with the quest open a harpy round Delphi drops a feather for her', d1.includes('great_feather'), JSON.stringify(d1));
    // she gathers up to the count; one more is refused, with the banner
    await page.evaluate(() => { for (const p of [...__g.pickups]) if (p.id === 'great_feather') { p.root?.removeFromParent(); __g.pickups.splice(__g.pickups.indexOf(p), 1); } __g.give('great_feather', 14); });
    const s14 = await st();
    await page.evaluate(() => __g.give('great_feather', 3)); await sleep(150);
    const s15 = await st();
    ok('quest items: a gift of 3 at 14/15 brings her to 15 only, and the step is done', s14.have === 14 && s14.state === 'open' && s15.have === 15 && s15.step === 1 && s15.state === 'full', JSON.stringify({ s14, s15 }));
    await page.evaluate(() => __g.questBannerHide?.() ?? document.getElementById('qbanner')?.classList.add('hidden'));
    await page.evaluate(() => __g.give('great_feather', 1)); await sleep(150);
    const fb = await bannerBox(page), s15b = await st();
    ok('quest items: at the count one more is refused, and the banner says "You already have 15/15 Great Feather"', s15b.have === 15 && fb && fb.full && fb.pre === 'You already have' && fb.n === '15/15' && fb.name === 'Great Feather' && Math.abs(fb.cx - fb.vw / 2) <= 2 && Math.abs(fb.cy - fb.vh * .25) <= 2 && fb.pe === 'none', JSON.stringify({ fb, s15b }));
    await snap(page, 'banner_quest_item_full.png');
    // it still drops (the step is behind her), but a pick-up, loot-all and the satchel check all leave it
    const d2 = await harpyKill(1);
    const P2 = await page.evaluate(async () => {
      const g = __g, L = g.pickups.filter((p) => p.id === 'great_feather');
      const fits = g.satchelFits('great_feather', 1); g.onLoot('great_feather', 2);
      // the drop moved to her feet: the Loot's own pick-up runs for a second
      for (const p of L) { p.pos?.set?.(g.player.pos.x, p.pos.y, g.player.pos.z); if (p.root) p.root.position.set(g.player.pos.x, p.root.position.y, g.player.pos.z); p.away = 0; }
      await new Promise((r) => setTimeout(r, 1200));
      return { fits, have: g.hero.count('great_feather'), left: g.pickups.filter((p) => p.id === 'great_feather').length };
    });
    ok('quest items: past the count it still drops; the satchel check says no, loot-all and walking over it take nothing', d2.includes('great_feather') && P2.fits === false && P2.have === 15 && P2.left >= 1, JSON.stringify({ d2, P2 }));
    // a Hebrew and a Spanish cap
    const lang = await page.evaluate(async () => { const I = await import('/js/i18n.js'), out = {}; for (const l of ['he', 'es']) { I.setLang(l); __g.questItemRefused('great_feather'); await new Promise((r) => setTimeout(r, 2600)); __g.give('great_feather', 1); out[l] = document.querySelector('#qbanner .qb-pre')?.textContent + ' ' + document.querySelector('#qbanner .qb-n')?.textContent + ' ' + document.querySelector('#qbanner .qb-name')?.textContent; } out.ic = getComputedStyle(document.querySelector('#qbanner .qb-ic')).display; I.setLang('en'); return out; });
    ok('quest items: the cap speaks Hebrew and Spanish', /^כבר יש לך 15\/15 /.test(lang.he) && /^Ya tienes 15\/15 Pluma grande$/.test(lang.es) && lang.ic === 'none', JSON.stringify(lang)); // (the feather's own Spanish name; the banner shows no icon box, empty or not)
    // never sold, traded or offered; the server's stand-in refuses it and any qi_ id
    const T = await page.evaluate(async () => {
      const { tradeable, normOffer } = await import('/js/online/trade.js'), { tradeNorm } = await import('/js/online/tradedev.js');
      const code = (id) => { try { tradeNorm({ i: [['i', id, 1]] }); return 'ok'; } catch (e) { return e.code; } };
      return { sell: __g.shops.sellList(40).some((x) => (x.id || x[0]) === 'great_feather'), offer: tradeable(__g.hero).some((x) => x.id === 'great_feather'), norm: normOffer({ d: 0, i: [['i', 'great_feather', 1]] }), srv: code('great_feather'), qi: code('qi_test_plume'), plain: code('wolf_pelt') };
    });
    ok('quest items: not in the sell list, not offered in a trade, an offer with it is refused; the server refuses it and qi_ ids', !T.sell && !T.offer && T.norm === null && T.srv === 'TRADE_UNTRADEABLE' && T.qi === 'TRADE_UNTRADEABLE' && T.plain === 'ok', JSON.stringify(T));
    // over the count somehow (an old save): trimmed back
    await page.evaluate(() => { __g.hero.addItem('great_feather', 5); });
    await page.waitForFunction(() => __g.hero.count('great_feather') <= 15, null, { timeout: 15000 }).catch(() => {}); // (the check runs once a second of real time, on a frame: a loaded machine draws few)
    const s20 = await st();
    ok('quest items: more than the count (an old save) is taken back down to it', s20.have === 15, JSON.stringify(s20));
    // left (abandoned): they go
    await page.evaluate(() => { delete __g.quests.act.q_arrows_scythian; });
    await page.waitForFunction(() => __g.hero.count('great_feather') === 0, null, { timeout: 15000 }).catch(() => {});
    const sA = await st();
    ok('quest items: the quest left, the feathers go (and nothing more drops)', sA.have === 0 && sA.state === null && !(await harpyKill(1)).includes('great_feather'), JSON.stringify(sA));
    // handed in: they go
    const H = await page.evaluate(async () => { const { QUESTS } = await import('/js/quests.js'), Qs = __g.quests; Qs.begin('q_arrows_scythian', { en: 'Atalanta' }); __g.give('great_feather', 15); const s = Qs.act.q_arrows_scythian?.s; Qs.complete(QUESTS.find((q) => q.id === 'q_arrows_scythian')); await new Promise((r) => setTimeout(r, 2500)); return { s, have: __g.hero.count('great_feather'), done: Qs.done.has('q_arrows_scythian') }; });
    ok('quest items: handed in, she keeps none', H.s === 1 && H.have === 0 && H.done, JSON.stringify(H));
    ok('quest items: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
    await ctx.close();
  });

  // ============================================================== a real save and load (campaign slot 1, Continue)
  await section('save/load', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR save', String(e.stack || e).slice(0, 300)); });
    await page.goto(`http://localhost:${PORT}/index.html?lang=en`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('serpents-oath-slots', '1'); localStorage.setItem('serpents-oath-active', '1'); localStorage.setItem('serpents-oath-lang', 'en'); localStorage.setItem('serpents-oath-save-1', JSON.stringify({ t: Date.now(), campaignDifficulty: { id: 'hero', locked: true, selectedAt: new Date().toISOString(), configVersionAtSelection: 1 } })); }); // (Roy 03.12: the slot carries its permanent difficulty; the autosave keeps it)
    await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&lang=en&mode=campaign&lvl=12&story=ch2&place=elaia&hour=11`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
    await sleep(1200); await quietWorld(page);
    await page.evaluate(async () => { const { QUESTS } = await import('/js/quests.js'); const Qs = __g.quests; Qs.accept(QUESTS.find((q) => q.id === 'q_boars'), { name: 'Philon' }); Qs.accept(QUESTS.find((q) => q.id === 'q_smith'), { name: 'Hephaistion' }); __g.ui.setTracker(Qs.trackerRows()); });
    await frames(page);
    if (await page.evaluate(() => document.getElementById('tracker').classList.contains('shut'))) await page.click('#tracker .tk-head');
    await page.click('#tracker .tk-min[data-id=q_smith]'); await frames(page);
    await page.evaluate(() => __g.autosave()); await sleep(300);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('serpents-oath-save-1') || 'null')?.flags?.qmin || null);
    ok('save: the fold is written into the slot with the world (flags.qmin)', saved?.q_smith === 1 && !saved?.q_boars, JSON.stringify(saved));
    await page.goto(`http://localhost:${PORT}/index.html?lang=en`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForSelector('#title [data-a=continue]', { timeout: 120000 }); await sleep(500);
    await page.click('#title [data-a=continue]'); await sleep(400);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000 });
    await sleep(2500);
    await page.evaluate(() => __g.ui.setTracker(__g.quests.trackerRows())); await frames(page);
    if (await page.evaluate(() => document.getElementById('tracker').classList.contains('shut'))) await page.click('#tracker .tk-head');
    const ld = await page.evaluate(() => ({ flag: __g.flags.qmin, act: Object.keys(__g.quests.act).sort(), smith: document.querySelector('#tracker .tk[data-id=q_smith]')?.classList.contains('min'), boars: document.querySelector('#tracker .tk[data-id=q_boars]')?.classList.contains('min') }));
    ok('load: after Continue the same quest is still folded in the tracker, the other open', ld.flag?.q_smith === 1 && ld.smith === true && ld.boars === false && ld.act.join() === 'q_boars,q_smith', JSON.stringify(ld));
    ok('save/load: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
    await ctx.close();
  });
}
await browser.close(); srv.close();
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
