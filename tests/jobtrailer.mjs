// BETA ONLINE (Roy 07.11): the four masters' job trailers (js/jobtrailer.js, js/jobtrailer_data.js), each on its own under the
// virtual clock (tools/site/vclock.js: one frame = 1/30 s, so the slow machine does not matter):
//   1. ?trailer=1&job=<job> plays by itself once she is in the world (the test page hook in js/online/startisle/index.js)
//   2. every job: 15-25 s on screen, the hero's foes all fall, no page error, the frame (#jt) gone afterwards
//   3. the requirements card: shown 3-4 s, its numbers the game's own (js/online/balance.js JOB_STATS / ADVANCE_PRIMARY / TIER_LEVEL)
//   4. her real state unchanged after each: level, EXP, HP, place, facing, g.cutscene, the camera (mode, fov), g.enemies, her rig
//   5. Esc skips: the trailer closes within a second and restores the same
//   node tests/jobtrailer.mjs      (serves the repo itself on PORT, default 9736; one Chromium)
import { gameServer, browser, newPage, openGame } from '../tools/site/common.mjs';

const PORT = +(process.env.PORT || 9736), FPS = 30;
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
const JOBS = ['warrior', 'archer', 'rogue', 'mage'];

const srv = await gameServer(PORT); const b = await browser();
try {
  const { page, errors } = await newPage(b, 960, 540);
  const warns = [];
  page.on('console', (m) => { if (/\[jobtrailer\]/.test(m.text())) warns.push(m.text().slice(0, 300)); });
  await openGame(page, PORT, 'play=1&nohow=1&nosave=1&lang=he&mode=online&lvl=60&story=ch2&place=elaia&hour=11&gfx=low');
  await page.evaluate(() => window.__vclock.start());
  const step = (draw = false) => page.evaluate(async ([dt, draw]) => { window.__vclock.skipDraw = !draw; await window.__vclock.step(dt); }, [1 / FPS, draw]);
  const snap = () => page.evaluate(() => JSON.stringify({ lvl: __g.hero.level, exp: __g.hero.exp, hp: __g.hero.hp, pos: [+__g.player.pos.x.toFixed(2), +__g.player.pos.z.toFixed(2)], face: +__g.player.facing.toFixed(4), cut: !!__g.cutscene, mode: __g.cam.mode, fov: __g.R.camera.fov, n: __g.enemies.length, vis: __g.player.rig.root.visible, jt: !!document.getElementById('jt') }));
  const expected = await page.evaluate(async () => {
    const B = await import('/js/online/balance.js'), S = await import('/js/online/statswin.js');
    const out = {}; for (const j of ['warrior', 'archer', 'rogue', 'mage']) { const J = B.JOB_STATS[j]; out[j] = { ab: S.STAT_TEXT[J.primary].ab, ab2: S.STAT_TEXT[J.secondary].ab, need: [1, 2, 3, 4, 5].map((k) => B.ADVANCE_PRIMARY[k]), lvl: [1, 2, 3, 4, 5].map((k) => B.TIER_LEVEL[k]) }; }
    return out;
  });

  // one trailer under the clock: `start` begins it (or null when the URL hook does); frames until it closes (45 s cap)
  const run = async (job, start, { skipAt = -1 } = {}) => {
    const before = await snap();
    if (start) await page.evaluate(start, job);
    let card = null, cardFrames = 0, began = false, i = 0, res = null, titleOn = false, slowSeen = false;
    for (; i < 45 * FPS; i++) {
      await step(i % 15 === 0);
      const st = await page.evaluate(() => { const J = __g.jobTrailer; return J ? { t: J.t, card: J.cardOn, title: J.titleOn, slow: !!J.slow, text: J.cardOn ? document.querySelector('#jt .stats')?.textContent : null } : null; });
      if (st) { began = true; titleOn ||= st.title; slowSeen ||= st.slow; if (st.card) { cardFrames++; card ||= st.text; } if (skipAt >= 0 && st.t >= skipAt && !res) { await page.keyboard.press('Escape'); res = 'esc'; } }
      else if (began) break;
    }
    const after = await snap();
    const r = await page.evaluate(() => window.__res || __g.jobTrailerResult || null);
    return { before, after, r, card, cardSecs: cardFrames / FPS, frames: i, titleOn, slowSeen, skippedAt: res };
  };
  const check = (label, R, { skipped = false } = {}) => {
    const job = label.split(' ')[0];
    ok(`${label}: the trailer ran and closed`, R.r && R.r.job === job && !R.after.includes('"jt":true'), { frames: R.frames, r: R.r });
    if (!skipped) {
      ok(`${label}: 15-25 s on screen`, R.r && R.r.secs >= 15 && R.r.secs <= 25, R.r?.secs?.toFixed(1));
      ok(`${label}: the pack and the boss fell`, R.r && R.r.kills >= 5, R.r?.kills);
      ok(`${label}: the title card, slow motion, the requirements card`, R.titleOn && R.slowSeen && R.r?.card, { title: R.titleOn, slow: R.slowSeen, card: R.r?.card });
      ok(`${label}: the card is up 3-4 s`, R.cardSecs >= 2.8 && R.cardSecs <= 4.6, R.cardSecs.toFixed(1));
      const E = expected[job], txt = R.card || '';
      const nums = E.need.filter((n) => n > 0).every((n) => txt.includes(`${E.ab} ${n}`)), lvls = E.lvl.every((l) => txt.includes(String(l)));
      ok(`${label}: the card's numbers are the game's (${E.ab} ${E.need.join('/')}, levels ${E.lvl.join('/')})`, nums && lvls && txt.includes(`(${E.ab})`) && txt.includes(`(${E.ab2})`), txt.slice(0, 160));
    } else ok(`${label}: skipped within a second`, R.r?.skipped && R.r.secs < R.skippedAtSecs + 1.2, { secs: R.r?.secs, at: R.skippedAtSecs });
    ok(`${label}: her real state unchanged`, R.before === R.after, R.before === R.after ? '' : { before: R.before, after: R.after });
  };

  // (a few seconds of the world first: the place's own first-visit EXP and the like land before the baseline, not in a trailer)
  for (let i = 0; i < 6 * FPS; i++) await step(false);
  // 1. the four, started on the page
  const start = async (job) => { const M = await import('/js/jobtrailer.js'); window.__res = null; M.playJobTrailer(__g, job).then((r) => { window.__res = r; }); };
  for (const job of JOBS) { const R = await run(job, start); check(job, R); }

  // 5. Esc skips the rogue's at 3 s
  const R5 = await run('rogue', start, { skipAt: 3 }); R5.skippedAtSecs = 3.5; check('rogue (Esc)', R5, { skipped: true });

  // 3. the URL hook plays one by itself (a page of its own: ?trailer=1&job=mage)
  const h = await newPage(b, 640, 360);
  await openGame(h.page, PORT, 'play=1&nohow=1&nosave=1&lang=en&mode=online&lvl=60&story=ch2&place=elaia&hour=11&gfx=low&trailer=1&job=mage');
  await h.page.evaluate(() => window.__vclock.start());
  let hook = null;
  for (let i = 0; i < 40 * FPS && !hook; i++) { hook = await h.page.evaluate(async (dt) => { window.__vclock.skipDraw = true; await window.__vclock.step(dt); return __g.jobTrailerResult || null; }, 1 / FPS); }
  ok('?trailer=1&job=mage played by itself (g.jobTrailerResult)', hook && hook.job === 'mage' && hook.secs >= 15, hook);
  errors.push(...h.errors);
  ok('no page error', errors.length === 0, errors.slice(0, 3));
  ok('no [jobtrailer] warning', warns.length === 0, warns.slice(0, 5));
} finally { await b.close(); srv?.close(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
