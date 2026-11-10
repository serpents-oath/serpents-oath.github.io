// BETA ONLINE JOBS (Roy 3.11): the jobs' reel (js/online/jobtour.js) and the end of the "visit a hall" step. Roy 09.11 removed the
// Temple of the Four Paths by Elaia from the big map (the four masters stand together on the starting island only).
//   static   The Four Paths has two steps (Chiron, the oath) and no "hall" step; a save from before it (third step) is mended; the
//            reel of each job is its first tier (no skill from 40 up), every skill has an act that draws without a throw
//   game     online at level 1: no temple by Elaia (no place, no feature, no tour_ masters; a save that visited it and stands
//            where it was loads on the open ground); the reel (a window with the skills' icons, looping, closing) still plays
//            for each job and changes nothing; at 8 Chiron's talk ends on the oath step and sends her to the masters' villages;
//            at 10 the choice is as before (a master's trial, back, swear: a warrior)
//   node tests/jobs_tour.mjs [static|game ...]      Env: PORT (default 9791)
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9791);

// ------------------------------------------------------------------------------------------------ static
if (want('static')) {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(path.join(ROOT, 'js/online/jobquests.js'), 'utf8');
  const fp = /id: 'q_four_paths'[\s\S]*?reward:/.exec(src)?.[0] || '';
  ok('static: q_four_paths has no "hall" step (Roy 3.11)', fp && !/id: 'hall'/.test(fp) && (fp.match(/\{ k: '/g) || []).length === 2, (fp.match(/\{ k: '[a-z]+'/g) || []).join(' '));
  ok('static: nothing else asks for a hall visit (anyHallNear, the hall step)', !/anyHallNear|extStep\('q_four_paths'\) === 'hall'/.test(src) && !/anyHallNear/.test(await readFile(path.join(ROOT, 'js/online/jobplaces.js'), 'utf8')));
  const J = await readFile(path.join(ROOT, 'js/online/jobtour.js'), 'utf8');
  const lines = [...J.matchAll(/L\('([^']|\\')*', *(?:'([^']|\\')*'|"[^"]*"), *(?:'([^']|\\')*'|"[^"]*")\)/g)].length;
  ok('static: the reel has he / en / es text (each L has three languages)', lines >= 4, lines);
  ok('static: the temple is gone from the module (no site, no build, no talk, no tour_ people)', !/installTourSite|buildTemple|tourTalk|masterSpot|'tour_'/.test(J));
  ok('static: the reel has no files, images or fetches (a canvas the game draws)', !/fetch\(|new Audio|\.mp4|\.webm|\.png|\.gif/.test(J));
}

// ------------------------------------------------------------------------------------------------ game
if (want('game')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page, errors } = await openGame(browser, PORT, { lvl: 1, label: 'tour' });
    await quiet(page);
    const gwait = async (secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 240000, polling: 100 }).catch(() => {}); };
    const until = (fn, arg, ms = 120000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }).catch(() => {});
    const goto = async (x, z, secs = 2) => { await page.evaluate(async ([x, z]) => { await __g.teleport(x, z); }, [x, z]); await gwait(secs); };

    // ---- no temple by Elaia (Roy 09.11)
    const A = await page.evaluate(async () => {
      const g = __g, T = await import('/js/terrain.js'), I = await import('/js/i18n.js'), P = g.jobPlaces.people;
      return { tour: 'tour' in g.jobPlaces, place: !!T.PLACES.jobtour, mk: !!I.UI.mk?.jobtour, feature: !!g.world.features?.find?.((x) => x.id === 'jobtour'), people: P.list.filter((p) => p.key.startsWith('tour_')).length,
        halls: ['kallimachos', 'atalanta', 'autolycus', 'circe'].map((k) => P.list.some((p) => p.key === k)), level: g.hero.level, job: g.jobs.active };
    });
    ok('game: no Temple of the Four Paths: no place, no map mark, no feature, no tour_ masters; the four masters still in their own places', !A.tour && !A.place && !A.mk && !A.feature && A.people === 0 && A.halls.every(Boolean) && A.level === 1 && !A.job, A);
    // a save that visited the temple and stands where it was (~130 m from Elaia's square) loads on the open ground
    const E = await page.evaluate(async () => { const T = await import('/js/terrain.js'), E = T.PLACES.elaia; __g.flags.jp = { ...(__g.flags.jp || {}), tour: { warrior: 1, archer: 1, rogue: 1, mage: 1, all: 1 } }; return { x: E.x + 130, z: E.z }; });
    await goto(E.x, E.z, 4);
    const G = await page.evaluate(() => { const h = __g.player, y = __g.world.ground(h.pos.x, h.pos.z); return { x: h.pos.x, z: h.pos.z, y: h.pos.y, ground: y, state: __g.state }; });
    ok('game: standing where the temple was: on the ground, playing', Math.abs(G.y - G.ground) < 1.5 && G.state === 'play', G);

    // ---- the reel of each job: the first tier, every act draws, no choosing
    const before = await page.evaluate(() => { const g = __g; return { job: g.jobs.active, lvl: g.hero.level, hp: g.hero.maxHp, quests: Object.keys(g.quests.act).sort().join(','), stats: JSON.stringify(g.hero.stats), drachma: g.hero.count('drachma') }; });
    for (const job of ['warrior', 'archer', 'rogue', 'mage']) {
      await page.evaluate(async (job) => { const M = await import('/js/online/jobtour.js'); window.__talked = false; M.showSkills(__g, __g.ui, job).then(() => { window.__talked = true; }); }, job);
      await until(() => !!document.getElementById('jobtour'), null, 30000);
      const R = await page.evaluate(async (job) => {
        const o = document.getElementById('jobtour'), g = __g, st = g.jobTourState, M = await import('/js/online/jobtour.js');
        const out = { open: !!o, ids: st?.ids, want: M.reelOf(job), strip: o?.querySelectorAll('.strip button').length, canvas: !!o?.querySelector('canvas'), title: o?.querySelector('h2')?.textContent };
        // every frame of every skill: drawn without a throw and not blank; the stepping keys and the strip move the reel
        const cv = o.querySelector('canvas'), c = cv.getContext('2d'); out.pixels = []; out.names = [];
        for (let i = 0; i < st.ids.length; i++) { st.set(i); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const d = c.getImageData(0, 0, 480, 240).data; let n = 0; for (let k = 0; k < d.length; k += 97) if (d[k] > 120) n++; out.pixels.push(n); out.names.push(o.querySelector('.cap b').textContent); }
        out.kinds = st.ids.map((id) => M.kindOf(id, job));
        const before = st.idx; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); out.stepped = st.idx !== before;
        return out;
      }, job);
      ok(`game: ${job}: the reel opens with the job's first tier (${R.ids?.length} skills, the icons below)`, R.open && R.ids?.length >= 8 && R.strip === R.ids.length && JSON.stringify(R.ids) === JSON.stringify(R.want) && R.canvas && /\S/.test(R.title || ''), { open: R.open, ids: R.ids, strip: R.strip, title: R.title });
      ok(`game: ${job}: every skill's act draws something (${R.pixels.join(' ')}), each with its own name; the arrow key steps on`, R.pixels.every((n) => n > 200) && new Set(R.names).size === R.names.length && R.stepped, { names: R.names, kinds: R.kinds });
      await page.keyboard.press('Escape'); await until(() => window.__talked === true, null, 15000);
      const A2 = await page.evaluate(() => ({ gone: !document.getElementById('jobtour'), talked: window.__talked, st: !!__g.jobTourState }));
      ok(`game: ${job}: Escape closes the reel`, A2.gone && A2.talked && !A2.st, A2);
    }
    const after = await page.evaluate(() => { const g = __g; return { job: g.jobs.active, lvl: g.hero.level, hp: g.hero.maxHp, quests: Object.keys(g.quests.act).sort().join(','), stats: JSON.stringify(g.hero.stats), drachma: g.hero.count('drachma') }; });
    ok('game: the show changes nothing: no job, no level, no stat, no quest, no coin', JSON.stringify(before) === JSON.stringify(after), { before, after });

    // ---- the languages: Hebrew keeps the English layout (the window is ltr), the text lines their own direction
    const H = await page.evaluate(async () => {
      const I = await import('/js/i18n.js'), M = await import('/js/online/jobtour.js'); I.setLang('he');
      const p = M.showSkills(__g, __g.ui, 'mage'); await new Promise((r) => setTimeout(r, 200));
      const o = document.getElementById('jobtour'), fr = o.querySelector('.frame'), cs = getComputedStyle(fr), out = { dir: cs.direction, title: o.querySelector('h2').textContent, sub: o.querySelector('.sub').textContent, foot: o.querySelector('.foot').textContent, name: o.querySelector('.cap b').textContent };
      __g.jobTourState.close(); await p; I.setLang('es'); const p2 = M.showSkills(__g, __g.ui, 'warrior'); await new Promise((r) => setTimeout(r, 200)); out.es = document.querySelector('#jobtour .sub').textContent; __g.jobTourState.close(); await p2; I.setLang('en'); return out;
    });
    ok('game: Hebrew: the window keeps the left-to-right layout and its text is in Hebrew; Spanish has its text', H.dir === 'ltr' && /[֐-׿]/.test(H.sub) && /[֐-׿]/.test(H.title + H.name) && /[֐-׿]/.test(H.foot) && /muestra/.test(H.es), H);

    // ---- level 8: Chiron, the quest and its steps (no hall to visit)
    await page.evaluate(async () => {
      const g = __g, { t } = await import('/js/i18n.js'); window.__ans = []; window.__asked = []; window.__said = [];
      g.S.talk = async (ls) => { for (const l of ls) window.__said.push(t(l[1])); }; g.S.say = async (k, x) => { window.__said.push(t(x)); };
      g.S.choose = async (k, txt, opts) => { const o = opts.map((x) => t(x)); window.__asked.push(o); const a = window.__ans.shift(); if (a == null) return o.length - 1; return o.findIndex((s) => new RegExp(a, 'i').test(s)); };
    });
    await page.evaluate(async () => { const g = __g; g.hero.level = 8; g.hero.stats && g.hero.recalc?.(); });
    await until(() => !!__g.flags.jp?.chironMet && !!__g.jobPlaces.people.elaia?.rig, null, 180000);
    const C = await page.evaluate(async () => {
      const g = __g, P = g.jobPlaces.people; window.__ans = []; window.__asked = []; const ch = P.elaia;
      await P.talk(ch);
      const Q = g.quests, jq = g.jobQuests, n = jq.JQ_BY.q_four_paths.steps.map((s) => s.id || s.k);
      return { act: !!Q.act.q_four_paths, step: jq.stepOf('q_four_paths'), steps: n, said: window.__said.slice(-9).join(' | ') };
    });
    ok('game: Chiron at 8 begins The Four Paths: chiron -> oath only, and he sends her to the masters\' own villages (no temple)', C.act && C.step === 'job' && C.steps.join() === 'chiron,job' && /village of their own/.test(C.said) && !/Temple of the Four Paths/.test(C.said), C);
    // a save from before (third step) is mended
    await page.evaluate(() => { __g.quests.act.q_four_paths.s = 2; }); await gwait(2);
    const M2 = await page.evaluate(() => ({ s: __g.quests.act.q_four_paths.s, step: __g.jobQuests.stepOf('q_four_paths') }));
    ok('game: an old save on the third step is put on the oath step', M2.s === 1 && M2.step === 'job', M2);

    // ---- level 10: the choice is as before (a master's trial, back, the oath) and The Four Paths ends
    await page.evaluate(async () => { const g = __g, { devServer } = await import('/js/online/jobsdev.js'); const dv = devServer(g, { level: 10, exp: 0, lethe: 0 }); window.__dv = dv; g.onlineStats.useClient(dv); await g.onlineStats.bind('local'); g.hero.level = 10; g.hero.clamp?.(); g.jobs.refresh(); });
    const K = await page.evaluate(([x, z]) => ({ x, z }), [0, 0]); void K;
    const H0 = await page.evaluate(() => { const h = __g.jobPlaces.HALLS.marathon; return { x: h.x, z: h.z }; });
    await goto(H0.x + 3, H0.z + 6, 4);
    await until(() => { const p = __g.jobPlaces.people.list.find((q) => q.key === 'kallimachos'); return !!p?.rig; }, null, 120000);
    const T1 = await page.evaluate(async () => { window.__ans = ['trial']; window.__asked = []; const P = __g.jobPlaces.people; await Promise.race([P.talk(P.list.find((q) => q.key === 'kallimachos')), new Promise((r) => setTimeout(r, 90000))]); return { asked: window.__asked, act: !!__g.quests.act.q_job_war_1 }; });
    ok('game: at 10, Kallimachos in his hall still gives the first oath\'s trial', T1.act && T1.asked.some((o) => o.some((s) => /trial/i.test(s))), T1);
    await page.evaluate(() => { const g = __g, jq = g.jobQuests; for (let i = 0; i < 14 && g.quests.act.q_job_war_1 && jq.stepOf('q_job_war_1') !== 'back'; i++) g.quests.advance(jq.JQ_BY.q_job_war_1); });
    await page.evaluate(async () => { window.__ans = ['passed', 'swear']; window.__asked = []; const P = __g.jobPlaces.people; await Promise.race([P.talk(P.list.find((q) => q.key === 'kallimachos')), new Promise((r) => setTimeout(r, 90000))]); });
    await until(() => !!__g.quests.done?.has?.('q_four_paths'), null, 30000);
    const O = await page.evaluate(() => ({ job: __g.jobs.active, fp: !!__g.quests.done?.has?.('q_four_paths') }));
    ok('game: sworn at 10 as before: a warrior, and The Four Paths is done (the oath was its last step)', O.job === 'warrior' && O.fp, O);
    ok('game: no page error', errors.length === 0, errors.slice(0, 2));
    await page.context().close();
  } finally { await browser.close(); srv.close(); }
}
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
