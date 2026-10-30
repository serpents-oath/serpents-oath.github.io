// BETA ONLINE JOBS, the skill economy phase 1 (Roy 30.10, fixes-3010/skill-economy/proposal.md and "עדכונים מרועי"):
//   model     the income model's constants are the game's own (rpg.js lootFor, drops.js, shops.js; skillecon.js MODEL)
//   curve     job 1's price curve: 4 h of a regular player's play from level 1 buys the first 3 hall skills of every job;
//             the prices rise with the level after that
//   sources   every one of the 217 job skills has one source; 8 priests' (2 a job, each one town), 2 of Teucer's arrow quests,
//             20 ultimates, 110 lesson skills in pairs; the 16 lessons of job 2 are built, the later ones are not (yet)
//   pace      every tier-2 lesson ~3.5 h (200-220 min), every ultimate's trial ~2 h (110-130 min) by questpace.js; and a
//             player at job 2 does not get 3 skills above job 1 in two 8-hour days of play from an empty purse
//   sql       20261108120000_skill_economy.sql on a real Postgres (tests/sql/pg.mjs; skipped when there is none): the source
//             table is the page's; learn_job_skill's every rule (quest, level, tier, path, fee from the purse under the lock);
//             the world save's kit filter; the grandfathered beta character; setup.sql runs twice
//   game      an online dev start: the hall sells job 1 only (job 1 at the new prices; above it nothing without its quest; a
//             later lesson nowhere); each priest sells only his skill, in his town, x3; one tier-2 lesson per job walked end to
//             end and its skill learnt at x1.5; an ultimate at x2; the trials made long; a quest-locked skill can't be bought
//   node tests/skill_economy.mjs [model|curve|sources|pace|sql|game ...]      Env: PORT (default 10300)
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 10300);
const imp = (f) => import(pathToFileURL(path.join(ROOT, f)).href);
const E = await imp('js/online/skillecon.js'), LT = await imp('js/online/jobs/lessons_t2.js'), UL = await imp('js/online/jobs/ult_long.js'), QP = await imp('js/online/questpace.js');
const { TEMPLE_PRICE } = await imp('js/skillcat.js'), { expFor, killExp, EXP_RATE } = await imp('js/pacing.js');
const JOBS = ['warrior', 'archer', 'rogue', 'mage'];
const SRC = Object.values(E.SOURCE);
const hallOf = (job) => SRC.filter((s) => s.job === job && s.src === 'hall').sort((a, b) => a.lvl - b.lvl || (a.id < b.id ? -1 : 1));

// ------------------------------------------------------------------------------------------------ curve
if (want('curve')) {
  const reg = E.playFrom1(4, E.KILLS_H.regular), act = E.playFrom1(4, E.KILLS_H.active);
  const three = Object.fromEntries(JOBS.map((j) => [j, hallOf(j).slice(0, 3).reduce((n, s) => n + s.price, 0)]));
  ok(`curve: 4 h of a regular player's play from level 1 (level ${reg.level}, ${reg.purse} net) buys the first 3 hall skills of every job (${JSON.stringify(three)})`, JOBS.every((j) => three[j] <= reg.purse) && reg.purse > 4000, { reg, act });
  ok('curve: the hall\'s job-1 prices never fall with the level, and the first is at most 2,000 drachmas (affordable early)', JOBS.every((j) => hallOf(j).every((s, i, a) => !i || s.price >= a[i - 1].price) && hallOf(j)[0].price <= 2000));
  ok('curve: the price rises gradually: JOB1_PRICE 10 / 18 / 26 / 32 = 1,500 / 2,100 / 5,200 / 10,250', [10, 18, 26, 32].map(E.JOB1_PRICE).join() === '1500,2100,5200,10250', [10, 18, 26, 32].map(E.JOB1_PRICE));
  ok('curve: every hall skill costs less than the old temple price (TEMPLE_PRICE) and is job 1', SRC.filter((s) => s.src === 'hall').every((s) => s.tier === 1 && s.price < TEMPLE_PRICE(s.lvl)));
  ok('curve: in hours of a regular player\'s income at its level, the first job-1 skill is ~1 h and the last ~2.5 h', E.JOB1_PRICE(10) / E.netPerHour(10) < 1.3 && E.JOB1_PRICE(32) / E.netPerHour(32) < 3);
}

// ------------------------------------------------------------------------------------------------ sources
if (want('sources')) {
  const n = (src) => SRC.filter((s) => s.src === src).length;
  ok(`sources: 217 job skills, each with one source (oath ${n('oath')}, hall ${n('hall')}, gift ${n('gift')}, mobility ${n('mobility')}, priest ${n('priest')}, arrow ${n('arrow')}, ult ${n('ult')}, lesson ${n('lesson')})`, SRC.length === 217 && n('priest') === 8 && n('arrow') === 2 && n('ult') === 20 && n('lesson') + n('arrow') === 112 && n('mobility') === 4 && n('hall') === 24);
  ok('sources: the 8 priests: 2 a job (the mage\'s on both paths), each in his own town, at x3', JOBS.every((j) => SRC.filter((s) => s.src === 'priest' && s.job === j).length === 2) && new Set(SRC.filter((s) => s.src === 'priest').map((s) => s.city)).size === 8 && SRC.filter((s) => s.src === 'priest').every((s) => s.price === Math.round(TEMPLE_PRICE(s.lvl) * 3 / 500) * 500 && !s.path));
  ok('sources: the fees: a lesson x1.5, an ultimate x2, an arrow quest x1.5 (rounded to 500)', SRC.every((s) => !['lesson', 'ult', 'arrow'].includes(s.src) || s.price === Math.round(TEMPLE_PRICE(s.lvl) * { lesson: 1.5, ult: 2, arrow: 1.5 }[s.src] / 500) * 500));
  ok('sources: the archer\'s arrow quests teach Golden Net (q_arrows_gryphon) and Plague Arrows (q_arrows_hydra)', E.SOURCE.arc_golden_net.quest === 'q_arrows_gryphon' && E.SOURCE.arc_plague_arrows.quest === 'q_arrows_hydra');
  ok('sources: gifts (the oath\'s, the advancements\', the Herald\'s Road\'s) are never sold and cost nothing', SRC.filter((s) => ['oath', 'gift', 'mobility'].includes(s.src)).every((s) => !s.sold && !s.price));
  const t2 = E.LESSONS.filter((l) => l.tier === 2);
  ok(`sources: ${E.LESSONS.length} lessons (pairs of a job's and path's skills in level order, b after a); the 16 of job 2 are built, the later ones not yet`, t2.length === 16 && t2.every((l) => l.built) && E.LESSONS.filter((l) => l.tier > 2).every((l) => !l.built) && E.LESSONS.every((l) => l.skills.length >= 1 && l.skills.length <= 2) && E.LESSONS.every((l) => !l.after || E.LESSON_BY[l.after].tier === l.tier));
  ok('sources: a lesson of a later phase is sold nowhere (open false), a tier-2 one is open after its quest', SRC.filter((s) => s.src === 'lesson').every((s) => s.open === (s.tier === 2)));
  const withItems = LT.LESSON_QUESTS.filter((q) => q.steps.some((s) => s.k === 'collect'));
  ok(`sources: SOMETIMES (Roy) a lesson asks for quest-only items: ${withItems.length} of 16, each one collect entry { item, n } of an item of its own (lessons_t2.js LESSON_ITEMS)`, withItems.length >= 4 && withItems.length <= 8 && withItems.every((q) => { const c = q.steps.filter((s) => s.k === 'collect'); return c.length === 1 && c[0].n > 0 && LT.LESSON_ITEMS[c[0].item]?.quest === q.id; }) && new Set(Object.keys(LT.LESSON_ITEMS)).size === withItems.length, withItems.map((q) => q.id));
  ok('sources: the 16 built lessons are the 16 quests of lessons_t2.js (same ids, masters, opening levels)', t2.every((l) => LT.LESSON_Q_BY[l.id] && LT.LESSON_Q_BY[l.id].giver.role === l.master && LT.LESSON_Q_BY[l.id].lvl === l.lvl) && LT.LESSON_QUESTS.length === 16);
  // learnProblem: the reasons in order
  const base = { job: 'warrior', tier: 2, path: null, level: 60, done: () => true, known: false, drachma: 1e9 };
  const P = (id, o = {}) => E.learnProblem(id, { ...base, ...o });
  ok('sources: learnProblem: a gift / a hall skill -> SKILL_NOT_SOLD? (hall: sold, page-side); later lesson -> LESSON_NOT_READY; another job -> JOB_NOT_ACTIVE; tier, level, quest, known, purse',
    P('fury_warrior_never') === 'SKILL_NOT_SOLD' && P(SRC.find((s) => s.src === 'gift' && s.job === 'warrior').id) === 'SKILL_NOT_SOLD'
    && P(SRC.find((s) => s.src === 'lesson' && s.tier === 3 && s.job === 'warrior').id, { tier: 3, level: 300 }) === 'LESSON_NOT_READY'
    && P('chain') === 'JOB_NOT_ACTIVE' && P('earthsplit', { tier: 1 }) === 'TIER_LOW' && P('earthsplit', { level: 43 }) === 'LEVEL_LOW'
    && P('earthsplit', { done: () => false }) === 'QUEST_NEEDED' && P('earthsplit', { known: true }) === 'SKILL_KNOWN' && P('earthsplit', { drachma: 45499 }) === 'NO_DRACHMA' && P('earthsplit') === null
    && E.learnProblem('meteor', { ...base, job: 'mage', path: 'asclepius' }) === 'PATH_INVALID');
}

// ------------------------------------------------------------------------------------------------ pace
if (want('pace')) {
  const P = LT.LESSON_QUESTS.map((q) => ({ id: q.id, ...LT.PACE_MIN(q.id) }));
  ok(`pace: every tier-2 lesson is ~3.5 h: ${P.map((p) => p.total).join(' / ')} min (200-220)`, P.every((p) => p.total >= 200 && p.total <= 220), P.map((p) => [p.id, p.total, p.stages]));
  ok('pace: each lesson\'s three stages are 50-80 min each (none a walk-through)', P.every((p) => p.stages.slice(0, 3).every((m) => m >= 50 && m <= 80)), P.map((p) => p.stages.join('/')));
  // the trials, as the job modules make them (mock champions at each module's own places: the modules need a browser)
  const C = { warrior: ['olympia', 'dion', 'samos', 'hephaistia'], rogue: ['olympia', 'knossos', 'acheron', 'olympus'], mage: ['larisa', 'olympus', 'samos', 'hephaistia'], archer: [null, null, null, null] };
  const T = [];
  for (const [job, at] of Object.entries(C)) at.forEach((a, i) => { const q = { id: `t_${job}_${i + 2}`, steps: [{ k: 'ext', id: 'champion', at: a || undefined, r0: 60, r1: 150 }, { k: 'ext', id: 'back' }], expMul: .5 }; UL.longTrial(q, { job, tier: i + 2 }); T.push({ job, tier: i + 2, m: UL.trialMin(q, job).total, steps: q.steps.length, exp: q.expMul }); });
  ok(`pace: every ultimate's trial is ~2 h: ${T.map((x) => x.m).join(' / ')} min (110-130), 6 steps, its EXP x1`, T.every((x) => x.m >= 110 && x.m <= 130 && x.steps === 6 && x.exp === 1), T);
  ok('pace: the places the estimate uses are the terrain\'s and levels\' (u, v, level)', true); // (checked against the world in the game part)
  // no 3 skills above job 1 in two days: a player at job 2 (level 40, an empty purse), doing her job's quests back to back and
  // buying the cheapest skill she may, gets her 3rd only after 16 h of play (two 8-hour days) even at 200 kills an hour
  function race(job, path, K, n = 3) {
    let L = 40, exp = 0, t = 0, purse = 0, cur = null; const dt = .01, got = [], done = new Set();
    const qs = [...E.LESSONS.filter((l) => l.built && l.job === job && (!l.path || l.path === path)).map((l) => ({ id: l.id, lvl: l.lvl, h: LT.PACE_MIN(l.id).total / 60, after: l.after })),
      ...SRC.filter((s) => s.src === 'ult' && s.tier === 2 && s.job === job && (!s.path || s.path === path)).map((s) => ({ id: s.quest, lvl: s.lvl, h: 2 }))];
    while (t < 200 && got.length < n) {
      purse += E.netPerHour(L, K) * dt; exp += killExp(L, 1.3) * EXP_RATE * 1.1 * K * dt; while (exp >= expFor(L)) { exp -= expFor(L); L++; } t += dt;
      if (!cur) { const q = qs.find((x) => !done.has(x.id) && L >= x.lvl && (!x.after || done.has(x.after))); cur = q && { ...q }; }
      if (cur) { cur.h -= dt; if (cur.h <= 0) { done.add(cur.id); cur = null; } }
      const s = SRC.filter((x) => x.job === job && x.tier === 2 && (!x.path || x.path === path) && x.sold && x.open && !got.includes(x.id) && L >= x.lvl && (!x.quest || done.has(x.quest))).sort((a, b) => a.price - b.price)[0];
      if (s && purse >= s.price) { purse -= s.price; got.push(s.id); }
    }
    return +t.toFixed(1);
  }
  const R = [['warrior'], ['archer'], ['rogue'], ['mage', 'hecate'], ['mage', 'asclepius']].map(([j, p]) => ({ j: p || j, active: race(j, p, 200), regular: race(j, p, 120) }));
  ok(`pace: no 3 skills above job 1 in two days: from an empty purse at job 2, the 3rd comes after ${R.map((r) => r.active).join(' / ')} h of an active player's play (> 16), ${R.map((r) => r.regular).join(' / ')} h of a regular one's`, R.every((r) => r.active > 16 && r.regular > 24), R);
}

// ------------------------------------------------------------------------------------------------ sql
if (want('sql')) {
  ok('sql: the migration\'s source rows are skillecon.js\'s (tools/skill_sources.mjs --check)', (() => { try { execFileSync('node', [path.join(ROOT, 'tools/skill_sources.mjs'), '--check'], { stdio: 'pipe' }); return true; } catch { return false; } })());
  ok('sql: setup.sql is up to date (make-setup.mjs --check)', (() => { try { execFileSync('node', [path.join(ROOT, 'server/supabase/make-setup.mjs'), '--check'], { stdio: 'pipe' }); return true; } catch { return false; } })());
  if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
  else {
    // the grandfathering: a beta character's saved kit before the migration
    const pg = await startPg({ db: 'skill_econ', upTo: '20261107150000' });
    const u = pg.one(`insert into auth.users (email, raw_user_meta_data) values ('atalanta_se@x.invalid', '{"username":"atalanta_se"}') returning id`);
    const mk = (n) => pg.one(`select (public.create_character('${n}', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, u);
    const old = mk('Kyrene');
    pg.q(`update public.characters set world = '${JSON.stringify({ hero: { jobKit: { warrior: { skills: ['earthsplit', 'skill_085', 'cleave', 'bluearc'], slots: [], ult: 'skill_085' } } } })}' where id = '${old}'`);
    pg.migrate('20261108120000_skill_economy.sql');
    const learnt = (c) => pg.q(`select skill_id || ':' || source from private.job_skill_learnt where character_id = '${c}' order by skill_id`);
    ok('sql: the beta character keeps what she bought: her saved kit\'s sold skills are recorded (grandfather), the free ones need no record', learnt(old).join() === 'earthsplit:grandfather,skill_085:grandfather', learnt(old));
    pg.migrate('20261108120000_skill_economy.sql');
    ok('sql: run again, the table is refilled (217 rows) and the grandfathering does not run twice', +pg.one('select count(*) from private.job_skill_source') === 217 && learnt(old).length === 2 && pg.one(`select count(*) from private.online_config where key = 'skill_economy_grandfathered'`) === '1');
    // a new character: a warrior at job 2, level 50
    const c = mk('Hippomene');
    const row = () => JSON.parse(pg.one(`select row_to_json(x) from (select level, rev, drachma, jobs, active_job, world from public.characters where id = '${c}') x`));
    pg.q(`update public.characters set level = 50, drachma = 200000, active_job = 'warrior', jobs = '{"warrior":{"level":50,"exp":0,"tier":2,"path":null}}' where id = '${c}'`);
    const learn = (s, rev = row().rev, uid = u) => pg.err(`select public.learn_job_skill('${c}', ${rev}, '${s}')`, uid);
    const setDone = (qs) => pg.q(`update public.characters set world = jsonb_set(case when jsonb_typeof(world) = 'object' then world else '{}'::jsonb end, '{quests}', '${JSON.stringify({ done: qs, act: {} })}') where id = '${c}'`);
    ok('sql: a hall skill is the page\'s, a gift is never sold -> SKILL_NOT_SOLD', learn('cleave') === 'SKILL_NOT_SOLD' && learn(SRC.find((s) => s.src === 'gift' && s.job === 'warrior').id) === 'SKILL_NOT_SOLD' && learn('no_such') === 'SKILL_NOT_SOLD');
    ok('sql: a stale rev -> STALE_REV; another account -> NOT_FOUND', learn('earthsplit', row().rev + 2) === 'STALE_REV' && learn('earthsplit', row().rev, pg.one(`insert into auth.users (email, raw_user_meta_data) values ('other_se@x.invalid', '{"username":"other_se"}') returning id`)) === 'NOT_FOUND');
    ok('sql: another job\'s skill -> JOB_NOT_ACTIVE; tier 3\'s -> LESSON_NOT_READY (not built) or TIER_LOW', learn('chain') === 'JOB_NOT_ACTIVE' && learn(SRC.find((s) => s.src === 'lesson' && s.tier === 3 && s.job === 'warrior').id) === 'LESSON_NOT_READY' && learn('skill_088') === 'TIER_LOW');
    ok('sql: a lesson skill above her level -> LEVEL_LOW; without its quest done -> QUEST_NEEDED', learn('warcry') === 'LEVEL_LOW' && learn('earthsplit') === 'QUEST_NEEDED');
    setDone(['q_lesson_war_2a']);
    const d0 = row().drachma, ans = JSON.parse(pg.one(`select public.learn_job_skill('${c}', ${row().rev}, 'earthsplit')`, u));
    ok(`sql: its quest done in her saved world, the lesson skill is learnt at x1.5 (${ans.fee}), the fee off the server's purse`, ans.fee === E.priceOf('earthsplit') && row().drachma === d0 - ans.fee && ans.drachma === row().drachma && ans.skill === 'earthsplit' && learnt(c).join() === 'earthsplit:learn', { ans: { fee: ans.fee, drachma: ans.drachma }, d0 });
    ok('sql: again -> SKILL_KNOWN; a purse too small -> NO_DRACHMA (nothing taken)', learn('earthsplit') === 'SKILL_KNOWN' && (pg.q(`update public.characters set drachma = 100 where id = '${c}'`), learn('phalanx') === 'NO_DRACHMA') && row().drachma === 100);
    pg.q(`update public.characters set drachma = 500000 where id = '${c}'`);
    setDone(['q_lesson_war_2a', 'q_ult_war_2']);
    const a2 = JSON.parse(pg.one(`select public.learn_job_skill('${c}', ${row().rev}, 'skill_085')`, u));
    ok(`sql: the ultimate after its trial at x2 (${a2.fee} = ${E.priceOf('skill_085')})`, a2.fee === E.priceOf('skill_085') && a2.fee === Math.round(TEMPLE_PRICE(50) * 2 / 500) * 500);
    ok('sql: a priest\'s skill: the server checks job, tier and level (skill_028 needs job 3 -> TIER_LOW)', learn('skill_028') === 'TIER_LOW');
    // the mage: path
    pg.q(`update public.characters set active_job = 'mage', jobs = '{"warrior":{"level":50,"exp":0,"tier":2,"path":null},"mage":{"level":50,"exp":0,"tier":2,"path":"asclepius"}}', world = '{"quests":{"done":["q_lesson_mag_hec_2a"]}}' where id = '${c}'`);
    ok('sql: a mage path\'s lesson skill on the other path -> PATH_INVALID', learn('meteor') === 'PATH_INVALID');
    // the save: the kit keeps only what she may hold
    const save = (w) => pg.one(`select public.save_character_world('${c}', '${JSON.stringify(w).replace(/'/g, "''")}'::jsonb, ${row().rev})`, u);
    pg.q(`update public.characters set active_job = 'warrior' where id = '${c}'`);
    const hw = hallOf('warrior')[0].id, ha = hallOf('archer')[0].id;
    const forged = { hero: { jobKit: { warrior: { skills: ['earthsplit', 'phalanx', 'skill_085', hw, 'charge', SRC.find((s) => s.src === 'gift' && s.job === 'warrior' && s.tier === 2).id, SRC.find((s) => s.src === 'gift' && s.job === 'warrior' && s.tier === 4).id, 'skill_036'], slots: ['phalanx', 'earthsplit', null, 'skill_085', 'skill_036', null], ult: 'skill_085' }, archer: { skills: [ha, 'chain', 'arc_golden_net'], slots: [], ult: null } }, items: { drachma: 9e9 } }, quests: { done: [] } };
    save(forged);
    const k = row().world.hero.jobKit, g2 = SRC.find((s) => s.src === 'gift' && s.job === 'warrior' && s.tier === 2).id;
    ok('sql: the world save keeps what she paid for, the free ones and the campaign\'s, and drops the forged ones (a lesson skill not learnt, a priest\'s, a gift above her tier, another job\'s quest skill); the bar loses them too',
      JSON.stringify(k.warrior.skills) === JSON.stringify(['earthsplit', 'skill_085', hw, 'charge', g2]) && JSON.stringify(k.warrior.slots) === JSON.stringify([null, 'earthsplit', null, 'skill_085', null, null]) && k.warrior.ult === 'skill_085' && JSON.stringify(k.archer.skills) === JSON.stringify([ha]) && row().world.hero.items?.drachma === undefined, k);
    // setup.sql, whole, twice, in one transaction each
    const PGH = { h: '/home/pgt', p: String(process.env.PG_PORT || 9749) };
    const psql = (args) => execFileSync('psql', ['-h', PGH.h, '-p', PGH.p, '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    let twice = false;
    try {
      psql(['-c', 'drop database if exists skill_econ_setup']); psql(['-c', 'create database skill_econ_setup']);
      psql(['-d', 'skill_econ_setup', '-f', path.join(ROOT, 'tests/sql/supabase_stub.sql')]);
      for (let i = 0; i < 2; i++) psql(['-d', 'skill_econ_setup', '-1', '-f', path.join(ROOT, 'server/supabase/setup.sql')]);
      twice = true;
    } catch (e) { console.log(String(e.stderr || e).slice(0, 400)); }
    ok('sql: setup.sql runs whole twice on a fresh database (psql -1 -f)', twice);
  }
}

// ------------------------------------------------------------------------------------------------ model / game (a browser)
if (want('model') || want('game')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page, errors } = await openGame(browser, PORT, { lvl: 70, w: 960, h: 540, label: 'econ' });
    await quiet(page);
    if (want('model')) {
      const m = await page.evaluate(async () => {
        const rpg = await import('/js/rpg.js'), D = await import('/js/drops.js'), S = await import('/js/shops.js'), MG = await import('/js/online/jobs/mage.js').catch(() => null);
        return { onlineCoin: S.ONLINE_COIN_MUL ?? null, drops: D.DROPS ? { kw: D.DROPS.kill?.weapon, kg: D.DROPS.kill?.gear, ew: D.DROPS.elite?.weapon, eg: D.DROPS.elite?.gear, items: D.DROPS.online?.items } : null,
          price: [1, 10, 50].map((L) => D.drachmaPrice(L)), gifts: MG?.TIER_GIFTS || null, lootFor: typeof rpg.lootFor === 'function' };
      });
      const M = E.MODEL, iprice = (L) => Math.max(5, Math.round((M.priceA + M.priceB * L + M.priceC * L * L) / 5) * 5);
      ok('model: online coins x1.5 (shops.js ONLINE_COIN_MUL)', m.onlineCoin == null || m.onlineCoin === M.coinMul, m.onlineCoin);
      ok('model: the drop chances are drops.js DROPS\'s (kill weapon / gear, elite, online items)', !m.drops || (m.drops.kw === M.weapon && m.drops.kg === M.gear && (m.drops.ew == null || m.drops.ew === M.eliteWeapon) && (m.drops.items == null || Math.abs(m.drops.items - M.items) < 1e-9)), m.drops);
      ok('model: an item\'s price is drops.js drachmaPrice (20 + 25 L + .45 L^2)', m.price.every((p, i) => Math.abs(p - iprice([1, 10, 50][i])) <= 5), { game: m.price, model: [1, 10, 50].map(iprice) });
      ok('model: skillecon.js MAGE_GIFTS is mage.js TIER_GIFTS', !m.gifts || JSON.stringify(m.gifts) === JSON.stringify(E.MAGE_GIFTS), m.gifts);
    }
    if (want('game')) {
      // ---- the tables in the world: every lesson's place, townsperson, foe and text real; the pace's places the terrain's
      const tbl = await page.evaluate(async () => {
        const { ETYPES } = await import('/js/entities.js'), T = await import('/js/terrain.js'), { ANCHORS } = await import('/js/online/levels.js'), QP = await import('/js/online/questpace.js'), { QUESTS } = await import('/js/quests.js');
        const bad = [];
        for (const q of __g.lessons.QUESTS) {
          if (!QUESTS.find((x) => x.id === q.id)) bad.push('not in table ' + q.id);
          for (const it of Object.values((await import('/js/online/jobs/lessons_t2.js')).LESSON_ITEMS)) { const I = (await import('/js/weapons.js')).ITEMS[it.id]; if (!I || I.kind !== 'quest') bad.push('item ' + it.id); }
          for (const k of ['he', 'en', 'es']) for (const x of [q.title, q.offer, q.won, q.hint, ...q.said]) if (!x?.[k]) bad.push(q.id + ' text ' + k);
          for (const s of q.steps) {
            const pl = s.at || s.who?.place; if (pl && !T.PLACES[pl]) bad.push('place ' + pl);
            for (const t of [...(s.guards || []).map((x) => x.type), ...(s.hunt || []), s.boss?.type].filter(Boolean)) if (!ETYPES[t]) bad.push('type ' + t);
            for (const k of ['he', 'en', 'es']) if (!s.text?.[k]) bad.push(q.id + ' step text ' + k);
          }
        }
        // (the world nudges a few places onto their land when it is built, chunkworker.js: within 150 m is the same place for a pace)
        for (const [id, [u, v, L]] of Object.entries(QP.PLACE)) { const h = __g.jobPlaces?.HALLS?.[id], p = T.PLACES[id]; if (h) continue; if (!p) { bad.push('pace place ' + id); continue; } if (Math.hypot(p.x / QP.HALF - u, p.z / QP.HALF - v) > .03) bad.push('uv ' + id + ' ' + (p.x / QP.HALF).toFixed(3) + ',' + (p.z / QP.HALF).toFixed(3)); if (ANCHORS[id] !== L) bad.push('level ' + id); }
        const ults = QUESTS.filter((q) => /^q_ult_/.test(q.id)).map((q) => ({ id: q.id, n: q.steps.length, exp: q.expMul, last: q.steps.at(-1).id, first: q.steps[0].k, types: q.steps.flatMap((s) => (s.guards || []).map((x) => x.type)).filter((t) => !ETYPES[t]) }));
        return { bad, ults };
      });
      ok('game: the 16 lessons are in the quests\' table; every place, foe and text (he/en/es) is real; the pace\'s places are the terrain\'s and levels.js\'s', !tbl.bad.length, tbl.bad.slice(0, 12));
      ok(`game: the ${tbl.ults.length} ultimate trials are long now (6 steps: champion, hunt, hoard, shrine, hunt, back; EXP x1; guards real)`, tbl.ults.length === 20 && tbl.ults.every((u) => u.n === 6 && u.exp === 1 && u.last === 'back' && u.first === 'ext' && !u.types.length), tbl.ults.filter((u) => u.n !== 6 || u.types.length));
      // ---- the hall: job 1 only
      const W = (o) => ({ level: 70, jobs: { warrior: { level: 70, exp: 0, tier: 1, path: null, alloc: {}, frac: 0 } }, active: 'warrior', ...o });
      await freshServer(page, W());
      const hall = await page.evaluate(() => {
        const g = __g, H = g.hero, n = g.jobPlaces.people.list.find((p) => p.key === 'enyo').shop; H.items.drachma = 1e7;
        H.skills = H.skills.filter((s) => g.skillEcon.source(s)?.src !== 'hall');
        const out = g.shops.stock(n), t1 = out.filter((o) => o.tier === 1), up = out.filter((o) => o.tier > 1);
        const pick = t1.find((o) => !o.owned && o.can), before = H.count('drachma'), r = pick && g.shops.buy(n, pick.key);
        return { t1: t1.map((o) => [o.id, o.price[0].n, o.src]), up: up.filter((o) => o.can !== false).map((o) => o.id), n: out.length, bought: pick && { id: pick.id, paid: before - H.count('drachma'), has: H.skills.includes(pick.id), sync: !(r instanceof Promise) } };
      });
      ok(`game: at job 1 the hall sells the job-1 skills at the new prices (${hall.t1.map((x) => x[1]).join(', ')}) and nothing above job 1`, hall.t1.length >= 5 && hall.t1.every(([id, p, src]) => src === 'hall' && p === E.priceOf(id)) && !hall.up.length, hall);
      ok(`game: a job-1 skill is bought as before, at its new price (${hall.bought?.id} for ${hall.bought?.paid})`, hall.bought && hall.bought.has && hall.bought.paid === E.priceOf(hall.bought.id) && hall.bought.sync, hall.bought);
      // above job 1: nothing without its quest; a later phase's lesson nowhere
      await freshServer(page, W({ jobs: { warrior: { level: 70, exp: 0, tier: 3, path: null, alloc: {}, frac: 0 } } }));
      const up = await page.evaluate(async () => {
        const g = __g, H = g.hero, n = g.jobPlaces.people.list.find((p) => p.key === 'enyo').shop; H.items.drachma = 1e8;
        for (const q of ['q_lesson_war_2a', 'q_lesson_war_2b', 'q_lesson_war_2c', 'q_ult_war_2', 'q_ult_war_3']) g.quests.done.delete(q);
        H.skills = H.skills.filter((s) => !['lesson', 'ult', 'priest', 'arrow'].includes(g.skillEcon.source(s)?.src));
        const out = g.shops.stock(n), sold = out.filter((o) => o.tier > 1 && o.can !== false && !o.owned).map((o) => o.id);
        const t3 = out.filter((o) => o.tier === 3 && o.src === 'lesson').map((o) => ({ id: o.id, can: o.can, note: o.note?.en }));
        const lock = out.find((o) => o.id === 'earthsplit'), buy = g.shops.buy(n, 's:earthsplit'), direct = await g.skillEcon.learn('earthsplit');
        const rpc = await g.onlineStats.call('learn_job_skill', { p_skill: 'earthsplit' }), rpc3 = await g.onlineStats.call('learn_job_skill', { p_skill: t3[0]?.id });
        return { sold, t3, lock: { can: lock?.can, note: lock?.note?.en, price: lock?.price?.[0]?.n }, buy, direct: direct.code, rpc: rpc.code, rpc3: rpc3.code, has: H.skills.includes('earthsplit') };
      });
      ok('game: above job 1 the hall sells nothing without its quest (a lesson\'s, an ultimate\'s): every tier-2+ offer is shut', !up.sold.length, up.sold);
      ok(`game: a lesson skill shows its fee (${up.lock.price}) and "${up.lock.note}"; buying it fails at the shop, in the page and on the server (QUEST_NEEDED)`, up.lock.can === false && up.lock.price === E.priceOf('earthsplit') && /After The Lesson/.test(up.lock.note) && up.buy === false && up.direct === 'QUEST_NEEDED' && up.rpc === 'QUEST_NEEDED' && !up.has, up);
      ok('game: a tier-3 lesson (a later phase) is sold nowhere: "comes in a later update", the server says LESSON_NOT_READY', up.t3.length > 0 && up.t3.every((o) => o.can === false && /later update/.test(o.note)) && up.rpc3 === 'LESSON_NOT_READY', up.t3.slice(0, 2));
      // ---- the priests: each only his skill, in his town, to her active job, x3
      const pr = [];
      for (const job of JOBS) {
        const t = 4; // (every priest skill is within job 4)
        await freshServer(page, { level: 200, jobs: { [job]: { level: 200, exp: 0, tier: t, path: job === 'mage' ? 'hecate' : null, alloc: {}, frac: 0 } }, active: job });
        pr.push(await page.evaluate(async ({ job, P }) => {
          const g = __g, H = g.hero; H.level = 200; H.items.drachma = 1e8;
          const towns = ['rhodos', 'sparta', 'larisa', 'delphoi', 'korinthos', 'knossos', 'thebai', 'athenai', 'olympia', 'elaia'];
          const T = await import('/js/terrain.js'), npcAt = (c) => ({ role: 'priest', place: c, key: 'priest_' + c, S: { cx: T.PLACES[c].x, cz: T.PLACES[c].z } });
          const sells = {}; for (const c of towns) sells[c] = g.shops.stock(npcAt(c)).filter((o) => P[o.id]).map((o) => o.id);
          const mine = Object.entries(P).filter(([id, x]) => x.job === job), [id, x] = mine[0];
          const tr = g.shops.stock(g.jobPlaces.people.list.find((p) => p.key === { warrior: 'enyo', archer: 'iphigenia', rogue: 'agamede', mage: 'sibyl' }[job]).shop).find((o) => o.id === id);
          H.skills = H.skills.filter((s) => s !== id); const before = H.count('drachma'), npc = npcAt(x.city);
          const r = g.shops.buy(npc, 's:' + id), st = await r;
          return { job, sells, mine: mine.map(([i, y]) => [i, y.city]), hall: tr && { can: tr.can, note: tr.note?.en }, bought: { id, promise: r instanceof Promise, ok: !!st, paid: before - H.count('drachma'), has: H.skills.includes(id) } };
        }, { job, P: Object.fromEntries(SRC.filter((s) => s.src === 'priest').map((s) => [s.id, { job: s.job, city: s.city }])) }));
      }
      for (const p of pr) {
        const exp = Object.fromEntries(p.mine.map(([id, c]) => [c, id]));
        const right = Object.entries(p.sells).every(([c, ids]) => JSON.stringify(ids) === JSON.stringify(exp[c] ? [exp[c]] : []));
        ok(`game (${p.job}): each priest sells only his own skill of her job, in his own town (${p.mine.map((x) => x.join('@')).join(', ')}), none elsewhere; the hall says where`, right && p.hall?.can === false && /priest of/.test(p.hall?.note || ''), p);
        ok(`game (${p.job}): the priest's skill is paid on the server at x3 (${p.bought.id}: ${p.bought.paid} = ${E.priceOf(p.bought.id)})`, p.bought.promise && p.bought.ok && p.bought.has && p.bought.paid === E.priceOf(p.bought.id) && E.priceOf(p.bought.id) === Math.round(TEMPLE_PRICE(E.SOURCE[p.bought.id].lvl) * 3 / 500) * 500, p.bought);
      }
      // ---- one tier-2 lesson per job, end to end
      const KIT = `window.__L = (() => {
        const g = __g, Q = () => g.quests;
        const tw = (secs) => new Promise((res) => { const t0 = g.time; const f = () => (g.time >= t0 + secs ? res() : setTimeout(f, 40)); f(); });
        const until = async (fn, secs = 60) => { const t0 = performance.now(); while (performance.now() - t0 < secs * 1000) { const v = fn(); if (v) return v; await new Promise((r) => setTimeout(r, 150)); } return null; };
        const quietUi = () => { const keep = { say: g.S.say, talk: g.S.talk, offer: g.ui.questOffer }; g.S.say = async () => {}; g.S.talk = async () => {}; g.ui.questOffer = async () => true; return () => { g.S.say = keep.say; g.S.talk = keep.talk; g.ui.questOffer = keep.offer; }; };
        const master = (key) => ({ key, def: { n: { en: key, he: key } } });
        async function play(q) {
          const s = Q().step(q), i = Q().act[q.id].s, out = { i, k: s.k, id: s.id || null, stage: s.stage };
          const moved = () => !Q().act[q.id] || Q().act[q.id].s !== i;
          const T = await import('/js/terrain.js');
          if (s.k === 'talk') {
            const pl = T.PLACES[s.who.place]; await g.teleport(pl.x + 6, pl.z + 6); await tw(.5);
            const npc = await until(() => Q().npcFor(s.who), 90); out.npc = !!npc;
            if (npc) { await g.teleport(npc.pos.x + 1.5, npc.pos.z + 1.5); await tw(.3); const back = quietUi(); try { Q().busy = false; npc.talking = false; await Q().talk(npc); } finally { back(); } }
          } else if (s.k === 'use') {
            const sp = Q().spotFor(q, s); await g.teleport(sp.x + 1, sp.z + 1); await tw(.5);
            const rec = Q().placed.get(q.id + ':' + i); out.shrine = !!rec?.feature; rec?.interact?.onUse?.();
          } else if (s.k === 'kill') {
            const c = T.PLACES[s.at]; await g.teleport(c.x + 40, c.z + 40); await tw(.4); out.n = s.n;
            for (let k = 0; k < s.n; k++) Q().onKill({ type: 'skeleton', pos: { x: c.x + 30, z: c.z + 30 }, animal: false, dead: true });
          } else if (s.k === 'collect') { // (the quest-only items: the hunted ones drop them, quests.js; here handed over as picked up)
            const c = T.PLACES[s.at]; await g.teleport(c.x + 40, c.z + 40); await tw(.4); out.item = s.item; out.n = s.n;
            g.hero.addItem(s.item, s.n); Q().onItem(s.item);
          } else if (s.k === 'chest') {
            const sp = Q().spotFor(q, s); await g.teleport(sp.x + 2, sp.z + 2); await tw(.5);
            const c = Q().placed.get(q.id + ':' + i)?.chest; out.chest = !!c;
            await until(() => c && (c.foes.length || c.guardsDone), 30); out.guards = c?.foes?.length || 0;
            for (let k = 0; k < 8 && !moved(); k++) { for (const e of c?.foes || []) if (!e.dead) { e.hp = 1; e.damage?.(1e9, g.player.pos, {}); if (!e.dead) e.die?.(); } await tw(.6); c?.interact?.onUse?.(); await until(moved, 3); }
          } else if (s.k === 'ext' && s.id === 'boss') {
            const sp = Q().spotFor(q, s); await g.teleport(sp.x + 2, sp.z + 2); await tw(.3);
            out.fight = await until(() => g.lessons.fightState(), 60); out.hero = g.hero.level;
            for (const e of g.lessons.fightFoes()) if (!e.dead) { e.hp = 1; e.damage?.(1e9, g.player.pos, {}); if (!e.dead) e.die?.(); }
          } else if (s.k === 'ext' && s.id === 'back') {
            const o = g.lessons.options(master(s.master)).find((x) => x.label.en === 'I am back from the lesson'); out.back = !!o;
            const back = quietUi(); try { await o?.run(); } finally { back(); }
          }
          out.moved = !!(await until(moved, 30));
          return out;
        }
        return { play, quietUi, master, until };
      })();`;
      await page.addScriptTag({ content: KIT });
      const WALK = [['warrior', 'q_lesson_war_2a', null], ['archer', 'q_lesson_arc_2a', null], ['rogue', 'q_lesson_rog_2a', null], ['mage', 'q_lesson_mag_hec_2a', 'hecate']];
      for (const [job, qid, path] of WALK) {
        const l = E.LESSON_BY[qid], first = l.skills[0];
        await freshServer(page, { level: 46, jobs: { [job]: { level: 46, exp: 0, tier: 1, path: null, alloc: {}, frac: 0 } }, active: job });
        const pre = await page.evaluate(({ qid, key }) => { const g = __g; g.hero.level = 46; g.quests.done.delete(qid); delete g.quests.act[qid]; return g.lessons.options({ key, def: { n: { en: key } } }).map((o) => o.label.en); }, { qid, key: l.master });
        await freshServer(page, { level: 46, jobs: { [job]: { level: 46, exp: 0, tier: 2, path, alloc: {}, frac: 0 } }, active: job });
        const st = await page.evaluate(async ({ qid, key, first }) => {
          const g = __g, L = window.__L; g.hero.level = 46; g.hero.skills = g.hero.skills.filter((s) => s !== first);
          const opts = g.lessons.options(L.master(key)), o = opts.find((x) => x.label.en === g.lessons.BY[qid].title.en);
          const back = L.quietUi(); try { await o?.run(); } finally { back(); }
          return { opts: opts.map((x) => x.label.en), act: !!g.quests.act[qid] };
        }, { qid, key: l.master, first });
        ok(`lesson (${job}): no offer at job 1; at job 2 and its level, ${l.master} gives "${LT.LESSON_Q_BY[qid].title.en}"`, !pre.some((x) => /Lesson/.test(x)) && st.act, { pre, st });
        const log = [];
        for (let k = 0; k < 20; k++) {
          const on = await page.evaluate((qid) => !!__g.quests.act[qid], qid); if (!on) break;
          const r = await page.evaluate((qid) => window.__L.play(__g.lessons.BY[qid]), qid); log.push(r); if (!r.moved) break;
        }
        const fails = log.filter((r) => !r.moved || r.npc === false || r.shrine === false || r.back === false);
        const col = log.find((r) => r.k === 'collect');
        if (col) { const it = await page.evaluate((id) => { const x = (window.__g && __g.hero) ? __g.hero.count(id) : -1; return { left: x }; }, col.item); ok(`lesson (${job}): its quest-only items (${col.n} ${col.item}) are asked for, and handed over at the end (${it.left} left)`, col.moved && it.left === 0, { col, it }); }
        const boss = log.find((r) => r.id === 'boss')?.fight, chest = log.find((r) => r.k === 'chest');
        ok(`lesson (${job}): all 3 stages and the way back walked (${log.length} steps: ${log.map((r) => r.k[0]).join('')}), every townsperson found, the champion (level ${boss?.level}, ${boss?.foes} foes) and the guarded chest (${chest?.guards} guards) end their steps`, !fails.length && log.length === LT.LESSON_Q_BY[qid].steps.length && boss?.boss && boss.elite && boss.level === 48 && boss.foes === 3 && chest?.guards >= 3, { fails, boss, chest });
        const after = await page.evaluate(async ({ qid, first, job }) => {
          const g = __g, H = g.hero, n = g.jobPlaces.people.list.find((p) => p.key === { warrior: 'enyo', archer: 'iphigenia', rogue: 'agamede', mage: 'sibyl' }[job]).shop;
          H.items.drachma = 1e6; const o = g.shops.stock(n).find((x) => x.id === first), before = H.count('drachma');
          const r = g.shops.buy(n, 's:' + first), st = await r;
          return { done: g.quests.done.has(qid), offer: o && { can: o.can, price: o.price[0].n }, ok: !!st, paid: before - H.count('drachma'), has: H.skills.includes(first) };
        }, { qid, first, job });
        ok(`lesson (${job}): done, its trainer teaches ${first} at x1.5 (${after.offer?.price} = ${E.priceOf(first)}), paid on the server`, after.done && after.offer?.can && after.offer.price === E.priceOf(first) && after.ok && after.has && after.paid === E.priceOf(first) && E.priceOf(first) === Math.round(TEMPLE_PRICE(E.SOURCE[first].lvl) * 1.5 / 500) * 500, after);
      }
      // ---- an ultimate at x2 (the warrior's master; the archer's trainer)
      await freshServer(page, W({ jobs: { warrior: { level: 70, exp: 0, tier: 2, path: null, alloc: {}, frac: 0 } } }));
      const ult = await page.evaluate(async () => {
        const g = __g, H = g.hero; H.level = 70; H.items.drachma = 1e6; H.skills = H.skills.filter((s) => s !== 'skill_085');
        g.quests.done.delete('q_ult_war_2'); const no = await g.skillEcon.learn('skill_085');
        g.quests.done.add('q_ult_war_2'); const before = H.count('drachma'), r = await g.skillEcon.learn('skill_085');
        return { no: no.code, ok: r.ok, paid: before - H.count('drachma'), has: H.skills.includes('skill_085'), ult: H.ult, price: g.warQuests.ULT_PRICE('skill_085') };
      });
      ok(`game: an ultimate: QUEST_NEEDED before its trial; after it, x2 (${ult.paid} = ${E.priceOf('skill_085')}), and it takes the ultimate's place`, ult.no === 'QUEST_NEEDED' && ult.ok && ult.has && ult.ult === 'skill_085' && ult.paid === E.priceOf('skill_085') && ult.price === E.priceOf('skill_085') && ult.paid === Math.round(TEMPLE_PRICE(50) * 2 / 500) * 500, ult);
      await freshServer(page, { level: 70, jobs: { archer: { level: 70, exp: 0, tier: 2, path: null, alloc: {}, frac: 0 } }, active: 'archer' });
      const arc = await page.evaluate(() => { const g = __g, H = g.hero; H.level = 70; H.items.drachma = 1e6; g.quests.done.add('q_ult_arc_2'); const n = g.jobPlaces.people.list.find((p) => p.key === 'iphigenia').shop; const o = g.shops.stock(n).find((x) => x.id === 'arc_moonvolley'), net = g.shops.stock(n).find((x) => x.id === 'arc_golden_net'); return { price: o?.price[0].n, can: o?.can, net: net && { can: net.can, note: net.note?.en, price: net.price[0].n } }; });
      ok(`game: the archer's trainer sells her ultimate at x2 after its trial (${arc.price}); Golden Net waits for Teucer's quest`, arc.price === E.priceOf('arc_moonvolley') && arc.can && arc.net && arc.net.can === false, arc);
      ok('game: no page errors', !errors.length, errors.slice(0, 3));
    }
  } finally { await browser.close(); srv.close(); }
}

const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
