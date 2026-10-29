// BETA ONLINE JOBS, phase 9a (Roy's jobs spec, SerpentsOath_Jobs.md 17.4 "existing beta characters", 3.10): what happens to
// the characters made before jobs.
//   prices    the server's price table (20261104130000_jobs_beta.sql private.job_skill_price) is the game's own numbers
//             (tools/jobs_beta_prices.mjs: jobs.js paidPrice over the job tables), row for row
//   sql       the migration on a real Postgres (tests/sql/pg.mjs; skipped when there is none): job_refund (NO_JOB before a
//             job, STALE_REV, SKILLS_INVALID, the rules: a skill of a job never taken, a mage path skill while the mage has
//             no path, not above her level, known in her saved world or character_skills, priced; once: REFUND_DONE); the
//             purse; and the page's stand-in (jobsdev.js) answering the same sequence the same way (in the game part)
//   game      an online dev start at level 60 with no job: the free Water (3.10), Chiron at once (over 10), the quest
//             shortcut (over 40: a quest whose tier she has passed starts at its last step; 40 and under, or the tier of her
//             level: the whole quest), the first oath (the level stays; other jobs' skills grey; the server pays them back
//             once, into the purse; the skills the page paid before 9a are not paid again), the second oath (every tier of
//             the new job comes back; Set 1 is what she wore)
//   campaign  no phase-9a hook in the campaign (no g.jobsBeta, the quests' accept untouched)
//   node tests/jobs_beta.mjs [prices|sql|game|campaign ...]      Env: PORT (default 9851)
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, sleep, shot, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9851);
const MIG = path.join(ROOT, 'server/supabase/migrations/20261104130000_jobs_beta.sql');

// ------------------------------------------------------------------------------------------------ prices
let rows = null;
if (want('prices') || want('sql')) {
  const { priceRows } = await import(path.join(ROOT, 'tools/jobs_beta_prices.mjs'));
  rows = await priceRows(PORT + 4);
}
if (want('prices')) {
  const sql = readFileSync(MIG, 'utf8'), re = /\('([a-z0-9_]+)', '(\w+)', (null|'\w+'), (\d+), (\d+)\)/g, inMig = [];
  for (let m; (m = re.exec(sql));) inMig.push({ id: m[1], job: m[2], path: m[3] === 'null' ? null : m[3].slice(1, -1), unlock: +m[4], price: +m[5] });
  ok('prices: the migration\'s table is the game\'s numbers, row for row (tools/jobs_beta_prices.mjs)', JSON.stringify(inMig) === JSON.stringify(rows) && rows.length > 100, { mig: inMig.length, game: rows.length, diff: rows.filter((r, i) => JSON.stringify(r) !== JSON.stringify(inMig[i])).slice(0, 3) });
  ok('prices: every job has priced skills, and only the mage has path ones', ['warrior', 'archer', 'rogue', 'mage'].every((j) => rows.some((r) => r.job === j)) && rows.every((r) => !r.path || r.job === 'mage') && rows.some((r) => r.path), rows.length);
}

// ------------------------------------------------------------------------------------------------ sql
let SQLSEQ = null; // (the sequence and its answers, replayed on the stand-in in the game part)
if (want('sql')) {
  if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
  else {
    const pg = await startPg({ db: 'jobs_beta' });
    ok('sql: every migration applies on a fresh database, jobs_beta applied', pg.files.includes('20261104130000_jobs_beta.sql'), pg.files.slice(-2));
    ok('sql: the price table holds the game\'s rows', +pg.one('select count(*) from private.job_skill_price') === rows.length);
    const u = pg.one(`insert into auth.users (email, raw_user_meta_data) values ('melanion@x.invalid', '{"username":"melanion"}') returning id`);
    const c = pg.one(`select (public.create_character('Melanion', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, u);
    const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select level, rev, drachma, jobs, active_job, job_refund_at, job_refunded from public.characters where id = '${id}') x`));
    // her skills: one of each kind the rules tell apart
    const pick = (f) => rows.find(f)?.id;
    const S = {
      arc: pick((r) => r.job === 'archer' && r.unlock <= 60),                 // a job she never took: paid
      war: pick((r) => r.job === 'warrior' && r.unlock <= 60),                 // her job: not paid
      hec: pick((r) => r.job === 'mage' && r.path === 'hecate' && r.unlock <= 60), // a path skill, no mage yet: paid
      rogHi: pick((r) => r.job === 'rogue' && r.unlock > 60),                  // above her level: not paid
      rogCs: pick((r) => r.job === 'rogue' && r.unlock <= 60),                 // only in character_skills: paid
      arc2: rows.filter((r) => r.job === 'archer' && r.unlock <= 60)[1]?.id,   // named, but not in her world: not paid
    };
    const kitSkills = [S.arc, S.war, S.hec, S.rogHi, 'charge'];
    pg.q(`update public.characters set level = 60, exp = 0, drachma = 1000, world = '${JSON.stringify({ hero: { jobKit: { none: { skills: kitSkills, slots: [], ult: null } } } })}' where id = '${c}'`);
    pg.q(`insert into public.character_skills (character_id, skill_id, source) values ('${c}', '${S.rogCs}', 'shop')`);
    const named = [S.arc, S.war, S.hec, S.rogHi, S.rogCs, S.arc2, 'charge', 'no_such_skill', S.arc];
    const seq = [], call = (name, args, sql) => { const e = pg.err(sql, u); seq.push({ name, args, code: e }); return e; };
    const refund = (skills, rev = row(c).rev) => `select public.job_refund('${c}', ${rev}, ${skills === null ? 'null' : `array[${skills.map((s) => `'${s}'`).join(',')}]::text[]`})`;
    ok('sql 17.4: no refund before a job -> NO_JOB', call('job_refund', { p_skills: named }, refund(named)) === 'NO_JOB');
    pg.jobQuestsDone(c); // (the quest in front of the oath: tests/server_checks.mjs)
    pg.q(`select public.job_advance('${c}', 'warrior', ${row(c).rev})`, u); seq.push({ name: 'job_advance', args: { p_job: 'warrior' }, code: 'NO_ERROR' });
    ok('sql 17.4: the first job takes her level (60)', row(c).jobs.warrior.level === 60 && row(c).level === 60);
    ok('sql: a stale rev -> STALE_REV', pg.err(refund(named, row(c).rev + 3), u) === 'STALE_REV');
    ok('sql: no list -> SKILLS_INVALID; 301 names -> SKILLS_INVALID', call('job_refund', { p_skills: null }, refund(null)) === 'SKILLS_INVALID' && call('job_refund', { p_skills: Array(301).fill('charge') }, refund(Array(301).fill('charge'))) === 'SKILLS_INVALID');
    const u2 = pg.one(`insert into auth.users (email, raw_user_meta_data) values ('other9a@x.invalid', '{"username":"other9a"}') returning id`);
    ok('sql: another account\'s character -> NOT_FOUND', pg.err(refund(named), u2) === 'NOT_FOUND');
    const d0 = row(c).drachma, ans = JSON.parse(pg.one(refund(named), u)); seq.push({ name: 'job_refund', args: { p_skills: named }, code: 'NO_ERROR', ans: { refund: ans.refund, skills: ans.skills } });
    const want9 = [S.arc, S.hec, S.rogCs].sort(), price = (id) => rows.find((r) => r.id === id).price, sum = want9.reduce((n, s) => n + price(s), 0);
    ok('sql 17.4: paid: a skill of a job never taken, a mage path skill (no mage yet), one known only in character_skills; not: her own job\'s, one above her level, one not in her world, a gift, an unknown id; a name twice is paid once',
      JSON.stringify(ans.skills) === JSON.stringify(want9) && ans.refund === sum, { got: ans.skills, want: want9, refund: ans.refund, sum, S });
    const r1 = row(c);
    ok('sql 17.4: the priest\'s drachmas are in the purse (characters.drachma), the paid skills and the time are kept', r1.drachma === d0 + sum && ans.drachma === r1.drachma && JSON.stringify(r1.job_refunded) === JSON.stringify(want9) && !!r1.job_refund_at, { d0, d: r1.drachma, sum });
    ok('sql 17.4: once a character -> REFUND_DONE (the purse does not move)', call('job_refund', { p_skills: named }, refund(named)) === 'REFUND_DONE' && row(c).drachma === r1.drachma);
    // a mage with a path chosen is not paid for path skills; an archived job counts as taken
    const c2 = pg.one(`select (public.create_character('Atalante', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, u);
    pg.q(`update public.characters set level = 60, world = '${JSON.stringify({ hero: { jobKit: { mage: { skills: [S.hec, S.arc] } } } })}', active_job = 'mage', jobs = '{"mage":{"level":60,"exp":0,"tier":2,"path":"hecate","alloc":{},"frac":0},"archer":{"level":30,"exp":0,"tier":1,"path":null,"alloc":{},"frac":0,"archived":true}}' where id = '${c2}'`);
    const a2 = JSON.parse(pg.one(`select public.job_refund('${c2}', ${JSON.parse(pg.one(`select row_to_json(x) from (select rev from public.characters where id = '${c2}') x`)).rev}, array['${S.hec}','${S.arc}']::text[])`, u));
    ok('sql 17.4: a mage with a path is not paid for a path skill; an archived job\'s skill is not paid (she held it)', a2.refund === 0 && a2.skills.length === 0, a2);
    SQLSEQ = { seq, kitSkills: [...kitSkills, S.rogCs], level: 60 };
  }
}

// ------------------------------------------------------------------------------------------------ game
if (want('game')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page, errors } = await openGame(browser, PORT, { lvl: 60, label: 'beta' });
    await quiet(page);
    await freshServer(page);
    const base = await page.evaluate(() => { const g = __g; return { beta: !!g.jobsBeta, wrapped: !!g.quests?.__jobsBeta, lethe: g.hero.count('lethe_water'), job: g.jobs.active, lv: g.hero.level }; });
    ok('game: g.jobsBeta is there and the quests are wrapped', base.beta && base.wrapped, base);
    ok('game 3.10 / 17.4: a character with no job holds the free Water of Lethe', base.lethe >= 1 && !base.job && base.lv === 60, base);
    // Chiron: over 10 with no job, he comes at once (no waiting for 8: she is long past it)
    await page.waitForFunction(() => !!__g.flags.jp?.chironMet, null, { timeout: 180000, polling: 200 }).catch(() => {});
    ok('game 17.4: a character over 10 with no job meets Chiron at once', await page.evaluate(() => !!__g.flags.jp?.chironMet && __g.mapPins?.has?.('chiron')));

    // ---- the stand-in answers the SQL's sequence the same way
    if (SQLSEQ) {
      const dev = await page.evaluate(async (Q) => {
        const { devServer } = await import('/js/online/jobsdev.js');
        const fake = { hero: { level: Q.level, exp: 0, skills: Q.kitSkills.slice(), count: () => 0 }, jobs: { kit: {} }, jobsBeta: __g.jobsBeta };
        const dv = devServer(fake, { level: Q.level }), out = [];
        for (const s of Q.seq) {
          let code = 'NO_ERROR', r = null; try { r = await dv.rpc(s.name, { ...s.args, p_rev: 0 }); } catch (e) { code = e.code; }
          out.push({ name: s.name, same: code === s.code && (!s.ans || (r.refund === s.ans.refund && JSON.stringify([...r.skills].sort()) === JSON.stringify(s.ans.skills))), code, want: s.code, r: r && { refund: r.refund, skills: r.skills }, ans: s.ans });
        }
        return out;
      }, SQLSEQ);
      ok('game: jobsdev.js answers the SQL\'s job_refund sequence the same way (codes, sum, skills)', dev.every((x) => x.same), dev.filter((x) => !x.same));
    }

    // ---- the quest shortcut (17.4)
    const sc = await page.evaluate(async () => {
      const g = __g, B = g.jobsBeta, H = g.hero, Q = g.quests, { QUESTS } = await import('/js/quests.js'), by = (id) => QUESTS.find((q) => q.id === id);
      const at = (id, lv) => { const l0 = H.level; H.level = lv; const i = B.shortcutStep(by(id)); H.level = l0; return i; };
      const steps = (id) => by(id)?.steps.map((s) => s.k + (s.id ? ':' + s.id : '')) || null;
      const take = (id, lv) => { const l0 = H.level; H.level = lv; Q.begin(id, 'Test'); const s = Q.act[id]?.s; const st = Q.stepsOf(by(id)).map((x) => x.done); Q.leaveStep(by(id)); delete Q.act[id]; H.level = l0; return { s, st }; };
      return {
        arc1: { steps: steps('q_job_arc_1'), at35: at('q_job_arc_1', 35), at40: at('q_job_arc_1', 40), at41: at('q_job_arc_1', 41), at60: at('q_job_arc_1', 60) },
        rog1: { steps: steps('q_job_rog_1'), at60: at('q_job_rog_1', 60) },
        arc2: { steps: steps('q_job_arc_2'), at60: at('q_job_arc_2', 60), at79: at('q_job_arc_2', 79), at80: at('q_job_arc_2', 80) },
        arc3: { at149: at('q_job_arc_3', 149), at150: at('q_job_arc_3', 150) },
        arc5: { at300: at('q_job_arc_5', 300) },
        mag2: { id: QUESTS.find((q) => /^q_job_mag_2_/.test(q.id))?.id, at80: at(QUESTS.find((q) => /^q_job_mag_2_/.test(q.id))?.id, 80) },
        other: B.shortcutStep(by('q_four_paths')),
        took60: take('q_job_war_1', 60), took35: take('q_job_mag_1', 35),
        war1: steps('q_job_war_1'), mag1: steps('q_job_mag_1'),
      };
    });
    const lastBefore = (st) => { let i = st.length - 1; while (i > 0 && /:back$|^return/.test(st[i])) i--; return i; };
    ok('game 17.4: the first oath\'s trial at 35 or 40: the whole quest; over 40: only the last step (before "go back")', sc.arc1.at35 === -1 && sc.arc1.at40 === -1 && sc.arc1.at41 === lastBefore(sc.arc1.steps) && sc.arc1.at60 === lastBefore(sc.arc1.steps) && sc.rog1.at60 === lastBefore(sc.rog1.steps), sc.arc1);
    ok('game 17.4: a tier quest only once her level passed its tier (tier 2: from 80; tier 3: from 150); the tier of her level and tier 5: the whole quest', sc.arc2.at60 === -1 && sc.arc2.at79 === -1 && sc.arc2.at80 === lastBefore(sc.arc2.steps) && sc.arc3.at149 === -1 && sc.arc3.at150 > 0 && sc.arc5.at300 === -1, { arc2: sc.arc2, arc3: sc.arc3, arc5: sc.arc5 });
    ok('game 17.4: the mage\'s path quests too; other quests never', !sc.mag2.id || sc.mag2.at80 > 0, sc.mag2) && ok('game: q_four_paths is never cut', sc.other === -1);
    ok('game 17.4: taken at 60, the warrior\'s trial starts at its last step, the earlier ones shown done; at 35 the mage\'s starts at its first', sc.took60.s === lastBefore(sc.war1) && sc.took60.st.slice(0, sc.took60.s).every(Boolean) && sc.took35.s === 0, { took60: sc.took60, war1: sc.war1, took35: sc.took35 });

    // ---- the first oath: level, locks, the refund from the server
    const first = await page.evaluate(async () => {
      const g = __g, J = g.jobs, H = g.hero, B = g.jobsBeta, { JOB_SKILLS } = await import('/js/online/jobskills.js'), { SKILLS } = await import('/js/weapons.js');
      const find = (f) => Object.keys(JOB_SKILLS).find((id) => SKILLS[id] && B.price(id) > 0 && f(JOB_SKILLS[id], SKILLS[id]));
      const pk = {
        arc: find((o, s) => o.job === 'archer' && o.tier === 1 && s.unlock <= 60),
        arc2: find((o, s) => o.job === 'archer' && o.tier >= 2 && s.unlock <= 60),
        hec: find((o, s) => o.job === 'mage' && o.path === 'hecate' && s.unlock <= 60),
        war: find((o, s) => o.job === 'warrior' && s.unlock <= 60),
        rogHi: find((o, s) => o.job === 'rogue' && s.unlock > 60),
        old: find((o, s) => o.job === 'rogue' && s.unlock <= 60),
      };
      for (const id of Object.values(pk)) if (id && !H.skills.includes(id)) H.skills.push(id);
      g.flags.jobRefund = [pk.old]; // (the page paid this one before 9a: not again)
      const lv = H.level, d0 = H.count('drachma');
      const expect = H.skills.filter((s) => s !== pk.old && JOB_SKILLS[s] && SKILLS[s] && B.price(s) > 0 && (SKILLS[s].unlock || 1) <= lv && (JOB_SKILLS[s].job !== 'warrior')).reduce((n, s) => n + B.price(s), 0);
      const locked = H.skills.filter((s) => SKILLS[s] && JOB_SKILLS[s] && JOB_SKILLS[s].job !== 'warrior').length;
      const r = await J.advance('warrior');
      return { ok: r.ok, pk, lv, after: H.level, jl: J.other, refund: H.count('drachma') - d0, expect, locked, flag: g.flags.jobRefundSrv, srv: { at: !!window.__dv.row.job_refund_at, n: window.__dv.row.job_refunded?.length }, paidList: g.flags.jobRefund.length,
        locks: { arc: J.skillLock(pk.arc), hec: J.skillLock(pk.hec), war: J.skillLock(pk.war) }, grey: g.invData().skills.find((s) => s.id === pk.arc)?.learned };
    });
    ok('game 17.4: the first oath keeps her level (60 is the warrior\'s level)', first.ok && first.after === first.lv && first.lv === 60, first);
    ok('game 17.4: another job\'s skills lock (grey; a mage path skill too, the mage being another job); her job\'s stay', first.locks.arc === 'job' && first.locks.hec === 'job' && first.locks.war !== 'job' && first.grey === false, first.locks);
    ok('game 17.4: the priest pays back what the locked skills cost (the server\'s sum, in the purse), not the one the page paid before 9a, not one above her level', first.refund === first.expect && first.expect > 0 && first.flag === 1 && first.srv.at, { refund: first.refund, expect: first.expect, srv: first.srv });
    await shot(page, 'beta-refund.png');
    const again = await page.evaluate(async () => { const g = __g, d0 = g.hero.count('drachma'); const r = await g.jobsBeta.refund(); const S = await g.onlineStats.call('job_refund', { p_skills: ['blink'] }); return { r, code: S.code, d: g.hero.count('drachma') - d0 }; });
    ok('game 17.4: once: the page does not ask again, the server says REFUND_DONE', again.r === null && again.code === 'REFUND_DONE' && again.d === 0, again);
    // the next login, after a call that failed (an older server): tried again, once
    const retry = await page.evaluate(async () => {
      const g = __g, d0 = g.hero.count('drachma'); g.flags.jobRefundSrv = 0; g.flags.jobRefund = []; window.__dv.row.job_refund_at = null;
      g.jobs.attach(g.hero, JSON.parse(JSON.stringify(g.hero.toJSON())));
      await new Promise((r) => setTimeout(r, 6000));
      return { d: g.hero.count('drachma') - d0, flag: g.flags.jobRefundSrv };
    });
    ok('game 17.4: a character sworn before the server paid (or whose call failed) is paid at the next login', retry.d > 0 && retry.flag === 1, retry);

    // ---- the second oath: the archer's skills come back, every tier; Set 1 is what she wore
    const sec = await page.evaluate(async (pk) => {
      const g = __g, J = g.jobs, H = g.hero, S = g.onlineStats;
      await S.spend({ str: 150, dex: 40 });
      const worn = { weapon: H.weapon, gear: { ...H.gear } };
      const r = await J.advance('archer');
      const kit = J.kit.archer?.skills || [];
      await new Promise((res) => setTimeout(res, 300));
      const sw = await J.switchMain({ instant: true });
      return { ok: r.ok, sw: sw.ok, kit, back: { arc: kit.includes(pk.arc), arc2: kit.includes(pk.arc2), hec: kit.includes(pk.hec) }, locks: { arc: J.skillLock(pk.arc), arc2: J.skillLock(pk.arc2) }, set0: J.loadouts?.[0], worn };
    }, first.pk);
    ok('game 17.4: taken as the second job, the archer gets back what she learnt of it: tier 1 free, a higher tier grey until she gets there', sec.ok && sec.sw && sec.back.arc && sec.back.arc2 && !sec.back.hec && !['job', 'tier', 'path'].includes(sec.locks.arc) && sec.locks.arc2 === 'tier', sec);
    ok('game 17.4 / 5.5: Set 1 is the gear she wore', sec.set0 && sec.set0.weapon === sec.worn.weapon && Object.entries(sec.worn.gear).every(([k, v]) => (sec.set0.gear[k] ?? null) === (v ?? null)), { set0: sec.set0, worn: sec.worn });
    ok('game: no page errors', !errors.length, errors.slice(0, 3));
  } finally { await browser.close(); srv.close(); }
}

// ------------------------------------------------------------------------------------------------ campaign
if (want('campaign')) {
  const srv = await serve(ROOT, PORT + 1), browser = await browserUp();
  try {
    const { page, errors } = await openGame(browser, PORT + 1, { mode: 'campaign', lvl: 60, label: 'campaign' });
    const c = await page.evaluate(async () => { const g = __g, { Quests } = await import('/js/quests.js'); return { beta: g.jobsBeta === undefined, jobs: g.jobs === undefined, own: Object.prototype.hasOwnProperty.call(g.quests, 'accept'), proto: g.quests.accept === Quests.prototype.accept }; });
    ok('campaign: no phase-9a hook (no g.jobsBeta, no g.jobs; the quests\' accept is the class\'s own)', c.beta && c.jobs && !c.own && c.proto, c);
    ok('campaign: no page errors', !errors.length, errors.slice(0, 3));
  } finally { await browser.close(); srv.close(); }
}

const T = tally(); console.log(`\n${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
