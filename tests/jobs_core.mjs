// BETA ONLINE JOBS, phase 2 (Roy's jobs spec SerpentsOath_Jobs.md 5, 7.3, 17.4, 18.2 "jobs"): jobs and the active job in the
// hero and on the server, job_advance / switch_job, the skills' job/tier/path overlay and its lock, the Second Oath at 30
// (once), Switch Main (not in a fight, 10 s), the inactive job's 30% EXP (client and server, exactly), the two gear sets,
// the save; and the campaign exactly as on master.
//   overlay   the job/tier/path table (js/online/jobskills.js) against the spec's counts
//   sql       the migration on a real Postgres (tests/sql/pg.mjs; skipped when there is none): job_advance (first, tier,
//             path, second; every refusal), switch_job (swap, cooldown), report_progress's 30% over many reports, the
//             save strip, the top list; and the page's stand-in server (jobsdev.js) answering the same sequence the same way
//   game      an online dev start at level 40: locks, refund, the Second Oath, the second job, the 30%, Switch Main, the
//             sets and their button, the settings row, the save; screenshots
//   campaign  branch vs master (git archive of BASE_REF on PORT+1): 155 skills, no jobs anywhere, the same hero numbers
//   node tests/jobs_core.mjs [overlay|sql|game|campaign ...]      Env: PORT (default 9745), BASE_REF (2a8cfe8), SHOTS
import { ok, near, tally, serve, browserUp, openGame, shot, quiet, freshServer, sleep, masterTree, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9745), BASE_REF = process.env.BASE_REF || '2a8cfe8';
const OUT = '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad';

// ------------------------------------------------------------------------------------------------ overlay
if (want('overlay')) {
  const { JOB_SKILLS } = await import(path.join(ROOT, 'js/online/jobskills.js'));
  const c = {}; for (const s of Object.values(JOB_SKILLS)) { const k = `${s.job}${s.path ? '/' + s.path : ''}:${s.tier}`; c[k] = (c[k] || 0) + 1; }
  // (Roy 30.10: each job's own move joins its tier 2, js/online/jobs/mobility_data.js: +1 at tier 2 for each job, the mage's shared)
  const ok3 = ['warrior', 'archer', 'rogue'].every((j) => c[`${j}:1`] === 8 && [2, 3, 4, 5].every((t) => c[`${j}:${t}`] === (t === 2 ? 10 : 9)));
  const okM = c['mage:1'] === 9 && [2, 3, 4, 5].every((t) => c[`mage:${t}`] === (t === 2 ? 3 : 2) && c[`mage/hecate:${t}`] === 8 && c[`mage/asclepius:${t}`] === 8);
  ok('overlay: 217 skills, 8 + 10 + 3x9 for warrior/archer/rogue, mage 9 then 3 / 2 shared + 8 a path (spec 8-11 and the four tier-2 moves)', Object.keys(JOB_SKILLS).length === 217 && ok3 && okM, c);
  ok('overlay: every entry has job, tier 1-5, a level; only the mage has paths', Object.values(JOB_SKILLS).every((s) => ['warrior', 'archer', 'rogue', 'mage'].includes(s.job) && s.tier >= 1 && s.tier <= 5 && s.lvl > 0 && (!s.path || s.job === 'mage')));
  ok('overlay: one ultimate a tier a job (a path)', Object.entries(c).every(([k]) => { const [jp, t] = k.split(':'); const [j, p] = jp.split('/'); const n = Object.values(JOB_SKILLS).filter((s) => s.job === j && (s.path || null) === (p || null) && s.tier === +t && s.ult).length; return n <= 1; }));
}

// ------------------------------------------------------------------------------------------------ sql
if (want('sql')) {
  if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
  else {
    const pg = await startPg({ db: 'jobs_core' });
    const user = (u) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${u}@x.invalid', '{"username":"${u}"}') returning id`);
    const mk = (uid, name) => pg.one(`select (public.create_character('${name}', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, uid);
    const row = (id) => JSON.parse(pg.one(`select row_to_json(c) from (select level, exp, alloc, rev, lethe, jobs, active_job from public.characters where id = '${id}') c`));
    const J = (sql, uid) => JSON.parse(pg.one(sql, uid));
    const u = user('hero_one'), c = mk(u, 'Atalanta');
    pg.jobQuestsDone(c); // (the quests in front of the advances: tests/server_checks.mjs)
    const adv = (j, p = null) => `select public.job_advance('${c}', '${j}', 0${p ? `, '${p}'` : ''})`;
    // a record of every call, run again on the stand-in server below
    const seq = [];
    const call = (name, args, sql) => { const e = pg.err(sql, u); seq.push({ name, args, code: e }); return e; };
    pg.q(`update public.characters set level = 9 where id = '${c}'`); seq.push({ set: { level: 9 } });
    ok('sql: first job under level 10 -> LEVEL_LOW', call('job_advance', { p_job: 'warrior' }, adv('warrior')) === 'LEVEL_LOW');
    ok('sql: an unknown job -> JOB_INVALID', call('job_advance', { p_job: 'bard' }, adv('bard')) === 'JOB_INVALID');
    ok('sql: switch with no job -> NO_JOB', call('switch_job', {}, `select public.switch_job('${c}', 0)`) === 'NO_JOB');
    pg.q(`update public.characters set level = 40, exp = 500, alloc = '{"str":50,"dex":10,"int":0,"luk":0,"vit":0,"hp":0,"mp":0,"spd":0}' where id = '${c}'`); seq.push({ set: { level: 40, exp: 500, alloc: { str: 50, dex: 10 } } });
    ok('sql: first job (warrior) at 40', call('job_advance', { p_job: 'warrior' }, adv('warrior')) === 'NO_ERROR');
    let r = row(c);
    ok('sql: the first job takes her level and EXP, its page starts empty (17.4: the free reset)', r.active_job === 'warrior' && r.jobs.warrior.level === 40 && r.jobs.warrior.exp === 500 && r.jobs.warrior.tier === 1 && Object.values(r.alloc).every((v) => v === 0), r);
    ok('sql: tier 2 without STR 120 -> STAT_LOW', call('job_advance', { p_job: 'warrior' }, adv('warrior')) === 'STAT_LOW');
    ok('sql: spending for another job -> JOB_NOT_ACTIVE', call('allocate_stats', { p_alloc: { str: 120 }, p_job: 'archer' }, `select public.allocate_stats('${c}', '{"str":120}', 0, 'archer')`) === 'JOB_NOT_ACTIVE');
    ok('sql: spending for the active job', call('allocate_stats', { p_alloc: { str: 120, dex: 30 }, p_job: 'warrior' }, `select public.allocate_stats('${c}', '{"str":120,"dex":30}', 0, 'warrior')`) === 'NO_ERROR');
    ok('sql: a path for a warrior -> PATH_INVALID', call('job_advance', { p_job: 'warrior', p_path: 'hecate' }, adv('warrior', 'hecate')) === 'PATH_INVALID');
    ok('sql: tier 2 at 40 with STR 120', call('job_advance', { p_job: 'warrior' }, adv('warrior')) === 'NO_ERROR' && row(c).jobs.warrior.tier === 2);
    ok('sql: tier 3 at 40 -> LEVEL_LOW', call('job_advance', { p_job: 'warrior' }, adv('warrior')) === 'LEVEL_LOW');
    ok('sql: the second job (archer) once a job reached 30', call('job_advance', { p_job: 'archer' }, adv('archer')) === 'NO_ERROR');
    r = row(c);
    ok('sql: the second job starts at 30, tier 1, an empty page; the active one stays warrior 40', r.jobs.archer.level === 30 && r.jobs.archer.exp === 0 && r.jobs.archer.tier === 1 && r.active_job === 'warrior' && r.level === 40 && r.alloc.str === 120, r.jobs.archer);
    ok('sql: a job she holds -> JOB_TAKEN (not the active one)', call('job_advance', { p_job: 'archer' }, adv('archer')) === 'JOB_TAKEN');
    ok('sql: a third job -> JOBS_FULL', call('job_advance', { p_job: 'rogue' }, adv('rogue')) === 'JOBS_FULL');
    ok('sql: Switch Main', call('switch_job', {}, `select public.switch_job('${c}', 0)`) === 'NO_ERROR');
    r = row(c);
    ok('sql: after the switch the row is the archer\'s (30, its page), the warrior\'s written back (40, EXP 500, STR 120)', r.active_job === 'archer' && r.level === 30 && r.exp === 0 && r.alloc.str === 0 && r.jobs.warrior.level === 40 && r.jobs.warrior.exp === 500 && r.jobs.warrior.alloc.str === 120, r);
    ok('sql: again at once -> SWITCH_COOLDOWN', call('switch_job', {}, `select public.switch_job('${c}', 0)`) === 'SWITCH_COOLDOWN');
    ok('sql: the archer spends its own page', call('allocate_stats', { p_alloc: { dex: 100, str: 30 }, p_job: 'archer' }, `select public.allocate_stats('${c}', '{"dex":100,"str":30}', 0, 'archer')`) === 'NO_ERROR');
    pg.q(`update public.characters set job_switched_at = now() - interval '11 seconds' where id = '${c}'`); seq.push({ cooldownOver: true });
    ok('sql: 10 s later the switch back', call('switch_job', {}, `select public.switch_job('${c}', 0)`) === 'NO_ERROR');
    r = row(c);
    ok('sql: back to the warrior: 40, EXP 500, STR 120 / DEX 30; the archer kept DEX 100', r.active_job === 'warrior' && r.level === 40 && r.exp === 500 && r.alloc.str === 120 && r.alloc.dex === 30 && r.jobs.archer.alloc.dex === 100, r);
    // a mage's path
    const u2 = user('mage_one'), m = mk(u2, 'Medea'); pg.jobQuestsDone(m);
    pg.q(`update public.characters set level = 40 where id = '${m}'`);
    pg.q(`select public.job_advance('${m}', 'mage', 0)`, u2); pg.q(`select public.allocate_stats('${m}', '{"int":120}', 0, 'mage')`, u2);
    ok('sql: mage tier 2 without a path -> PATH_INVALID; a bad one too', pg.err(`select public.job_advance('${m}', 'mage', 0)`, u2) === 'PATH_INVALID' && pg.err(`select public.job_advance('${m}', 'mage', 0, 'ares')`, u2) === 'PATH_INVALID');
    ok('sql: mage tier 2 on the path of Hecate', pg.err(`select public.job_advance('${m}', 'mage', 0, 'hecate')`, u2) === 'NO_ERROR' && row(m).jobs.mage.path === 'hecate' && row(m).jobs.mage.tier === 2);
    // the 30%: many reports of odd sizes; the archer gets floor(0.3 x the sum), the fraction carried, levels on the curve
    pg.q(`update public.profiles set is_admin = true where id = '${u}'`); // (an admin's reports skip the pace limit; the 30% is the same)
    const before = row(c).jobs.archer, need = (L) => +pg.one(`select need from private.exp_curve where level = ${L}`);
    let lvl = 40, exp = 500, gained = 0;
    const report = (add) => { exp += add; while (exp >= need(lvl)) { exp -= need(lvl); lvl++; } gained += add; return pg.one(`select public.report_progress('${c}', ${lvl}, ${exp}, 0)`, u); };
    for (const add of [7, 13, 1, 1, 1, 101, 3333, 9]) report(add);
    let a = row(c).jobs.archer, tot = (o) => { let s = o.exp; for (let L = 30; L < o.level; L++) s += need(L); return s; };
    ok(`sql 5.4: 8 reports, ${gained} EXP: the archer got exactly floor(0.3 x ${gained}) = ${Math.floor(.3 * gained)}`, tot(a) - tot(before) === Math.floor(.3 * gained) && near(a.frac, .3 * gained - Math.floor(.3 * gained), 1e-6), { a, gained });
    const big = need(30) * 5; report(big);
    a = row(c).jobs.archer;
    ok('sql 5.4: a big report levels the archer on the curve (still exactly 30%)', a.level > 30 && tot(a) - tot(before) === Math.floor(.3 * gained), a);
    const ans = J(`select public.report_progress('${c}', ${lvl}, ${exp}, 0)`, u);
    ok('sql: report_progress answers jobs and active_job', ans.jobs?.archer && ans.active_job === 'warrior');
    ok('sql: the warrior (active) is not given its own 30%', row(c).level === lvl && row(c).exp === exp);
    // the save strip and the top list
    pg.one(`select public.save_character_world('${c}', '{"jobs":{"x":1},"active_job":"mage","hero":{"jobs":{"x":1},"activeJob":"mage","jobKit":{"warrior":{"skills":["a"]}},"loadouts":[{},{}]}}', ${row(c).rev})`, u);
    const w = JSON.parse(pg.one(`select world from public.characters where id = '${c}'`));
    ok('sql: the world save drops jobs / active_job / hero.jobs / hero.activeJob, keeps jobKit and loadouts', !('jobs' in w) && !('active_job' in w) && !('jobs' in w.hero) && !('activeJob' in w.hero) && w.hero.jobKit?.warrior && Array.isArray(w.hero.loadouts) && row(c).active_job === 'warrior');
    pg.q(`update public.profiles set is_admin = false where id = '${u}'`);
    pg.q(`update public.characters set job_switched_at = now() - interval '11 seconds' where id = '${c}'`);
    pg.q(`select public.switch_job('${c}', ${row(c).rev})`, u); // now the archer is active (its level is lower)
    const top = pg.q(`select name || ':' || level from public.leaderboard_top(5)`);
    ok('sql: the top list shows a character at the higher of its jobs\' levels', top.includes(`Atalanta:${row(c).jobs.warrior.level}`) && row(c).level < row(c).jobs.warrior.level, top);

    // the stand-in server answers the same sequence the same way
    const { devServer } = await import(path.join(ROOT, 'js/online/jobsdev.js'));
    let clock = 0; globalThis.performance = { now: () => clock * 1000 };
    const g = { hero: { level: 1, exp: 0 } }, dv = devServer(g, { level: 1 });
    const codes = [];
    for (const s of seq) {
      if (s.set) { Object.assign(g.hero, { level: s.set.level ?? g.hero.level, exp: s.set.exp ?? g.hero.exp }); if (s.set.alloc) dv.row.alloc = { ...dv.row.alloc, ...s.set.alloc }; continue; }
      if (s.cooldownOver) { clock += 11; continue; }
      let code = 'NO_ERROR'; try { await dv.rpc(s.name, { ...s.args, p_rev: 0 }); } catch (e) { code = e.code; }
      codes.push(`${s.name}:${code === s.code ? 'same' : code + '!=' + s.code}`);
    }
    ok('sql: jobsdev.js gives the same answer as the SQL to every call of the sequence', codes.every((x) => x.endsWith('same')), codes.filter((x) => !x.endsWith('same')));
    const dr = dv.row;
    ok('sql: and ends in the same state (active warrior 40, STR 120 / DEX 30; archer 30, DEX 100; warrior tier 2)', dr.active_job === 'warrior' && dr.level === 40 && dr.alloc.str === 120 && dr.alloc.dex === 30 && dr.jobs.archer.alloc.dex === 100 && dr.jobs.warrior.tier === 2, { a: dr.active_job, l: dr.level, al: dr.alloc });
  }
}

// ------------------------------------------------------------------------------------------------ game
if (want('game')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page, errors } = await openGame(browser, PORT, { lvl: 40, label: 'core' });
    await quiet(page);
    await freshServer(page);
    // BETA ONLINE JOBS phase 7 (28.10): p7 = the new skills a job's tiers 2-5 add (the mage's: js/online/jobs/mage.js g.mage.NEW; the warrior's: js/online/jobs/warrior.js g.jobWarrior.NEW)
    const ov = await page.evaluate(async () => {
      const { SKILLS } = await import('/js/weapons.js'), { JOB_SKILLS } = await import('/js/online/jobskills.js');
      const ex = Object.entries(JOB_SKILLS).filter(([, s]) => s.exists).map(([id]) => id);
      const later = new Set([...Object.keys(window.__g.mage?.NEW || {}), ...Object.keys(window.__g.jobWarrior?.NEW || {}), ...Object.entries(SKILLS).filter(([, s]) => s.phase7 || s.jobArc).map(([id]) => id)]).size; // phase 7: the mage's NEW and every job's phase7-flagged skills and the archer's jobArc ones
      return { n: Object.keys(SKILLS).length, later, ex: ex.length, missing: ex.filter((id) => !SKILLS[id]), touched: Object.values(SKILLS).filter((s) => 'job' in s || 'path' in s).length };
    });
    ok('game: online the skill table is untouched (155 + phase 6\'s 15 new job-1 skills + phase 7\'s new ones; no job/path fields); the overlay\'s existing ids are all real', ov.n === 155 + 15 + ov.later && ov.touched === 0 && !ov.missing.length && ov.ex > 100, ov);
    const pre = await page.evaluate(() => { const g = __g, J = g.jobs, H = g.hero; return { skills: H.skills.slice(), locks: H.skills.filter((s) => J.skillLock(s)).length, drachma: H.items.drachma | 0 }; });
    ok('game 17.4: before a first job nothing is locked', pre.locks === 0 && pre.skills.length > 0, pre);
    // a first job: other jobs' skills grey, a refund for the ones she paid for
    const first = await page.evaluate(async () => {
      const g = __g, J = g.jobs, H = g.hero, { JOB_SKILLS } = await import('/js/online/jobskills.js'), { SKILLS } = await import('/js/weapons.js');
      // give her a known archer skill and a known warrior one (from the overlay) to see both sides
      const arch = Object.keys(JOB_SKILLS).find((id) => JOB_SKILLS[id].job === 'archer' && JOB_SKILLS[id].tier === 1 && SKILLS[id] && !SKILLS[id].ult && SKILLS[id].unlock);
      const war = Object.keys(JOB_SKILLS).find((id) => JOB_SKILLS[id].job === 'warrior' && JOB_SKILLS[id].tier === 1 && SKILLS[id] && !SKILLS[id].ult);
      const war2 = Object.keys(JOB_SKILLS).find((id) => JOB_SKILLS[id].job === 'warrior' && JOB_SKILLS[id].tier === 2 && SKILLS[id] && !SKILLS[id].ult);
      for (const id of [arch, war, war2]) if (id && !H.skills.includes(id)) H.skills.push(id);
      H.slots[0] = arch; H.slots[1] = war;
      const d0 = H.items.drachma | 0;
      const r = await J.advance('warrior');
      const inv = g.invData().skills, I = (id) => inv.find((s) => s.id === id);
      const toasts = [];
      return { ok: r.ok, arch, war, war2, lockArch: J.skillLock(arch), lockWar: J.skillLock(war), lockWar2: J.skillLock(war2), refund: (H.items.drachma | 0) - d0, invArch: { learned: I(arch).learned, note: I(arch).note }, invWar: I(war).learned, cast: g.castSkillId(arch), title: J.title(), job: J.active };
    });
    ok('game 7.3: first job (warrior): an archer skill locks ("job"), a tier-2 warrior skill too ("tier"), a tier-1 warrior skill is free', first.ok && first.lockArch === 'job' && first.lockWar2 === 'tier' && first.lockWar === null, first);
    ok('game 7.3: the locked skill is grey in the skills window with the reason, and cannot be cast', first.invArch.learned === false && /another job/.test(first.invArch.note || '') && first.invWar === true && first.cast === false, first.invArch);
    ok('game 17.4: the priest pays back the locked skills she bought (a dev start knows them all: a big sum)', first.refund > 1000, first.refund);
    ok('game: her title is the tier\'s (Hoplite)', first.title === 'Hoplite' && first.job === 'warrior', first.title);
    // the Second Oath: a critical window once (she is past 30 when she swears the first)
    await page.waitForFunction(() => !!document.querySelector('#secondoath'), null, { timeout: 15000 }).catch(() => {});
    const so = await page.evaluate(() => ({ el: !!document.querySelector('#secondoath'), crit: document.querySelector('#secondoath')?.classList.contains('critical'), text: document.querySelector('#secondoath')?.textContent.slice(0, 200), flag: __g.flags.secondOath }));
    ok('game 5.2: the Second Oath window opens (critical) at 30+ with one job', so.el && so.crit && so.flag === 1, so);
    await shot(page, 'second-oath.png');
    await page.evaluate(() => document.querySelector('#secondoath [data-a=later]')?.click()); await sleep(400);
    const again = await page.evaluate(async () => { __g.jobs.oathCheck(); __g.hero.gainExp(5); await new Promise((r) => setTimeout(r, 300)); return !!document.querySelector('#secondoath'); });
    ok('game 5.2: only once (another check, a level later: nothing)', !again);
    // the skills window before a second job: the job bar, no switch button
    await page.keyboard.press('KeyK'); await page.waitForSelector('#skillwin .jobbar', { timeout: 15000 }).catch(() => {}); // (a loaded machine is slow to open it)
    const bar1 = await page.evaluate(() => ({ bar: !!document.querySelector('#skillwin .jobbar'), sw: !!document.querySelector('#skillwin .jobbar .jsw') }));
    ok('game: the skills window shows the job bar, no Switch Main yet', bar1.bar && !bar1.sw, bar1);
    await page.keyboard.press('KeyK'); await sleep(300); await page.evaluate(() => __g.ui?.closeSkills?.()); // (jobs-places: the K above lands on the focused tree and leaves it open on master too; close it for sure)
    // spend the warrior's page, then the second oath
    const sec = await page.evaluate(async () => {
      const g = __g, J = g.jobs, H = g.hero, S = g.onlineStats;
      await S.spend({ str: 120, dex: 40 });
      const set0 = { weapon: H.weapon, gear: { ...H.gear } };
      const r = await J.advance('archer');
      return { ok: r.ok || r.code, second: J.second, other: J.other, loadouts: J.loadouts, set0, flag: g.flags.secondOath, kit: Object.keys(J.kit) };
    });
    ok('game 5.2: the second job (archer) starts at 30; Set 2 opens as a copy of Set 1', sec.ok === true && sec.second === 'archer' && sec.other.level === 30 && sec.loadouts?.length === 2 && JSON.stringify(sec.loadouts[1]) === JSON.stringify(sec.loadouts[0]) && sec.loadouts[0].weapon === sec.set0.weapon, sec);
    // the 30% on the client: exact over odd amounts, the fraction carried
    const share = await page.evaluate(() => {
      const g = __g, J = g.jobs, H = g.hero, o0 = J.other; let sum = 0;
      for (const n of [7, 13, 1, 1, 1, 33, 2, 9]) { H.gainExp(n); sum += n; }
      const o1 = J.other; return { sum, add: o1.exp - o0.exp, frac: o1.frac, lv: o1.level === o0.level };
    });
    ok(`game 5.4: the archer got exactly floor(0.3 x ${share.sum}) = ${Math.floor(.3 * share.sum)} EXP, the rest carried`, share.lv && share.add === Math.floor(.3 * share.sum) && near(share.frac, .3 * share.sum - Math.floor(.3 * share.sum), 1e-9), share);
    // Switch Main: not in a fight
    await page.keyboard.press('KeyK'); await page.waitForFunction(() => /\|/.test(document.querySelector('#skillwin .jobbar .jsw')?.textContent || ''), null, { timeout: 30000 }).catch(() => {});
    const bar2 = await page.evaluate(() => document.querySelector('#skillwin .jobbar .jsw')?.textContent.replace(/\s+/g, ' ').trim());
    ok('game 5.3: Switch Main at the top of the skills window: "Warrior 40 | Archer 30"', /Warrior 4\d \| Archer 30/.test(bar2 || ''), bar2);
    await shot(page, 'skills-switch-main.png');
    await page.keyboard.press('KeyK'); await sleep(300);
    const fight = await page.evaluate(async () => { const g = __g, ic = g.inCombat; g.inCombat = () => true; g.hasAttacked = true; const r = await g.jobs.switchMain({ instant: true }); g.inCombat = ic; g.hasAttacked = false; return r.code; });
    ok('game 5.3: refused in the middle of a fight', fight === 'fight');
    const sw = await page.evaluate(async () => {
      const g = __g, J = g.jobs, H = g.hero, S = g.onlineStats;
      const inv0 = JSON.stringify({ w: H.weapons, g: H.gearOwned, i: Object.fromEntries(Object.entries(H.items).filter(([k]) => k !== 'lethe_water')) });
      const before = { level: H.level, alloc: S.alloc, skills: H.skills.slice(), slots: H.slots.slice(), set: J.activeLoadout };
      const r = await J.switchMain({ instant: true });
      const after = { level: H.level, alloc: S.alloc, skills: H.skills.slice(), slots: H.slots.slice(), set: J.activeLoadout, job: J.active, title: J.title() };
      const inv1 = JSON.stringify({ w: H.weapons, g: H.gearOwned, i: Object.fromEntries(Object.entries(H.items).filter(([k]) => k !== 'lethe_water')) });
      const cd = await J.switchMain({ instant: true });
      return { ok: r.ok, before, after, sameInv: inv0 === inv1, cd: cd.code };
    });
    ok('game 5.3: Switch Main: archer 30, its own (empty) page, its own skills and bar', sw.ok && sw.after.job === 'archer' && sw.after.level === 30 && Object.values(sw.after.alloc).every((v) => v === 0) && sw.after.slots.every((s) => !s) && sw.after.title === 'Hunter', sw.after);
    ok('game 5.5: the linked gear set changed to Set 2 with it', sw.before.set === 0 && sw.after.set === 1);
    ok('game 5.3: the satchel is shared (weapons, gear, items the same)', sw.sameInv);
    ok('game 5.3: again at once -> refused (10 s)', sw.cd === 'cd');
    // the gear sets: change Set 2, flip to Set 1 and back
    const sets = await page.evaluate(async () => {
      const g = __g, J = g.jobs, H = g.hero;
      const other = H.weapons.find((w) => w !== H.weapon && g.hero.canWield(w));
      g.player.equip(other); const w2 = H.weapon;
      g.time += 5; const a = J.setLoadout(0); const w1 = H.weapon;
      const cd = J.setLoadout(1); // at once: the 3 s
      g.time += 5; const b = J.setLoadout(1); const w2b = H.weapon;
      return { a, b, cd, w1, w2, w2b, loadouts: J.loadouts };
    });
    ok('game 5.5: each set keeps its own weapon (Set 2 changed, Set 1 as it was)', sets.a && sets.b && sets.w2 === sets.w2b && sets.w1 !== sets.w2, sets);
    ok('game 5.5: a set change at once -> refused (3 s)', sets.cd === false);
    for (let i = 0; i < 3 && !(await page.evaluate(() => __g.ui.invOpen)); i++) { await page.keyboard.press('KeyI'); await sleep(900); }
    const btn = await page.evaluate(() => document.querySelector('#previewwin .setsw')?.textContent);
    ok('game 5.5: the Set 1 / Set 2 button by her figure in the satchel', /Set 1.*Set 2/.test(btn || ''), btn);
    await shot(page, 'satchel-set-button.png');
    await page.evaluate(() => { __g.time += 5; document.querySelector('#previewwin .setsw')?.click(); }); await sleep(300);
    const clicked = await page.evaluate(() => __g.jobs.activeLoadout);
    ok('game 5.5: the button flips the set', clicked === 0, clicked);
    for (let i = 0; i < 3 && await page.evaluate(() => __g.ui.invOpen); i++) { await page.keyboard.press('Escape'); await sleep(500); }
    // the settings row
    for (let i = 0; i < 4 && !(await page.$('#ppane-game')); i++) { await page.keyboard.press('Escape'); await sleep(900); } // (a tip on screen takes the first Escape)
    const row = await page.evaluate(() => { const b = document.querySelector('#ppane-game [data-a=jobset]'); return b ? b.textContent : null; });
    ok('game 5.5: settings (Game): "Switch Main also changes the gear set: on"', /gear set: on/.test(row || ''), row);
    await page.evaluate(() => document.querySelector('#ppane-game [data-a=jobset]')?.click()); await sleep(200);
    const row2 = await page.evaluate(() => [document.querySelector('#ppane-game [data-a=jobset]')?.textContent, __g.jobs.link]);
    ok('game 5.5: the toggle turns it off', /: off/.test(row2[0] || '') && row2[1] === false, row2);
    await page.keyboard.press('Escape'); await sleep(600);
    // the switch back (10 s later): the warrior's level, page, skills and bar again; the set stays (link off)
    const back = await page.evaluate(async () => {
      const g = __g, J = g.jobs, H = g.hero, S = g.onlineStats; g.time += 11; window.__dv.row.switchedAt = -1e9;
      const set = J.activeLoadout; const r = await J.switchMain({ instant: true });
      return { ok: r.ok || r.code, level: H.level, alloc: S.alloc, job: J.active, slots: H.slots.slice(), set, setAfter: J.activeLoadout, other: J.other };
    });
    ok('game 5.3: back to the warrior: 40+, STR 120 / DEX 40, its bar back; the archer\'s 30 kept', back.ok === true && back.job === 'warrior' && back.level >= 40 && back.alloc.str === 120 && back.alloc.dex === 40 && back.slots[1] === first.war && back.other.level === 30, back);
    ok('game 5.5: with the link off the set stayed', back.set === back.setAfter);
    // the save: kits, sets, link; and back again from it
    const save = await page.evaluate(async () => {
      const g = __g, J = g.jobs, H = g.hero, o = JSON.parse(JSON.stringify(H.toJSON()));
      const { Hero } = await import('/js/rpg.js');
      const kit = o.jobKit, ld = o.loadouts;
      // a fresh hero from the save, attached: its bar is the warrior's
      const h2 = new Hero(o); h2.skills = []; h2.slots = [null, null, null, null, null, null];
      J.attach(h2, o); const slots2 = h2.slots.slice(), skills2 = h2.skills.length;
      J.attach(H, o); // (and the real one again)
      return { kitJobs: Object.keys(kit || {}).sort(), ld: Array.isArray(ld) && ld.length === 2, act: o.activeLoadout, link: o.linkLoadout, noServer: !('jobs' in o) && !('activeJob' in o), slots2, war: kit?.warrior?.slots };
    });
    ok('game 5.6: the save keeps both kits (skills, bar), both sets, the active set and the link', save.kitJobs.join() === 'archer,warrior' && save.ld && save.link === false && save.noServer, save);
    ok('game 5.6: a hero made from that save gets the warrior\'s bar back', JSON.stringify(save.slots2) === JSON.stringify(save.war), save.slots2);
    ok('game: no page errors', !errors.length, errors.slice(0, 3));
  } finally { await browser.close(); srv.close(); }
}

// ------------------------------------------------------------------------------------------------ campaign
if (want('campaign')) {
  const base = await masterTree(BASE_REF, path.join(OUT, 'master-' + BASE_REF));
  const s1 = await serve(ROOT, PORT), s2 = await serve(base, PORT + 1), browser = await browserUp();
  try {
    const probe = async (port, label) => {
      const { page, errors } = await openGame(browser, port, { mode: 'campaign', lvl: 40, label });
      await quiet(page);
      const r = await page.evaluate(async () => {
        const g = __g, H = g.hero, W = await import('/js/weapons.js'), R = await import('/js/rpg.js');
        const st = H.stats, inv = g.invData ? null : null;
        const sd = [1, 1.6].map((k) => R.swingDamage(H, k, () => .5));
        return { skills: Object.keys(W.SKILLS).length, items: !!W.ITEMS?.lethe_water || !!R.ITEMS?.lethe_water, jobs: !!g.jobs, stats: !!g.onlineStats, statsWin: !!g.statsWin, statDamage: !!g.statDamage, luk: 'luk' in (H.alloc || {}),
          st: JSON.stringify(st), sd: JSON.stringify(sd), hp: H.maxHp, mp: H.maxMp, power: st.power };
      });
      await page.keyboard.press('KeyK'); await sleep(700);
      r.jobbar = await page.evaluate(() => !!document.querySelector('.jobbar'));
      await page.keyboard.press('KeyK'); await sleep(300);
      await page.keyboard.press('KeyO'); await sleep(500);
      r.statswin = await page.evaluate(() => !!document.querySelector('#statswin'));
      await page.keyboard.press('KeyI'); await sleep(700);
      r.setsw = await page.evaluate(() => !!document.querySelector('.setsw'));
      r.weak = await page.evaluate(() => document.querySelectorAll('.bcell.weak, .pdslot.weak').length);
      r.errors = errors.length;
      await page.context().close();
      return r;
    };
    const b = await probe(PORT, 'campaign-branch'), m = await probe(PORT + 1, 'campaign-master');
    ok('campaign: 155 skills (branch and master)', b.skills === 155 && m.skills === 155, { b: b.skills, m: m.skills });
    ok('campaign: no jobs, no stat points, no O window, no Water of Lethe, no LUK', !b.jobs && !b.stats && !b.statsWin && !b.statDamage && !b.items && !b.luk && !b.statswin, b);
    ok('campaign: no job bar, no set button, nothing red in the satchel', !b.jobbar && !b.setsw && b.weak === 0, { jobbar: b.jobbar, setsw: b.setsw, weak: b.weak });
    ok('campaign: the hero\'s numbers are exactly master\'s (stats, HP, Mana, power, a swing)', b.st === m.st && b.hp === m.hp && b.mp === m.mp && b.power === m.power && b.sd === m.sd && b.sd.includes('dmg'), b.st === m.st ? { power: b.power, sd: b.sd } : { b: b.st, m: m.st });
    ok('campaign: no page errors (branch)', !b.errors);
  } finally { await browser.close(); s1.close(); s2.close(); }
}

const { pass, fail } = tally();
console.log(`JOBS CORE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
