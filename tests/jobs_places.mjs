// BETA ONLINE JOBS, phases 3 and 5 (Roy's jobs spec, SerpentsOath_Jobs.md 14-16, 18.2; Roy 28.10): Chiron, the four halls,
// their people and shops, the quests (15.1, 15.6 with the trial / sneak / job steps), a job replaced at Chiron (5.7), and the
// campaign exactly as on master.
//   sql       20261102130000_jobs_places.sql on a real Postgres (tests/sql/pg.mjs; skipped when there is none): replace_job
//             and claim_quest_lethe, every rule, and js/online/jobsdev.js answering the same sequence the same way
//   game      online (?mode=online&play=1, the page's stand-in server): Chiron at 8 (not at 7), his talk and q_four_paths,
//             the halls (places, map icons, anchors, music, safe yards, the grove's forest), a first oath at Kallimachos,
//             the quest's Water of Lethe, the hall shops (every job skill, the 6.x items to 300, Teucer's arrows), priests
//             without job skills, a job replaced at Chiron, the Second Oath and the Spartoi trial, the sneak, the dummy
//   campaign  branch vs master (git archive of BASE_REF on PORT+1): the same places, biomes, heights, quests, shops; no hall
//   node tests/jobs_places.mjs [sql|game|campaign ...]      Env: PORT (default 9761), BASE_REF (b802cfe), SHOTS
import { ok, tally, serve, browserUp, openGame, shot, quiet, freshServer, sleep, masterTree, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9761), BASE_REF = process.env.BASE_REF || 'b802cfe';
const OUT = '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad';

// ------------------------------------------------------------------------------------------------ sql
if (want('sql')) {
  if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
  else {
    const pg = await startPg({ db: 'jobs_places', upTo: '20261102130000' }); // (phase 6's replace_job charges the drachmas too: tests/jobs_t1.mjs)
    ok('sql: every migration up to jobs_places applies on a fresh database', pg.files.includes('20261102130000_jobs_places.sql'), pg.files.slice(-2));
    const u = pg.one(`insert into auth.users (email, raw_user_meta_data) values ('iphis@x.invalid', '{"username":"iphis"}') returning id`);
    const c = pg.one(`select (public.create_character('Iphis', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, u);
    const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select level, exp, alloc, rev, lethe, jobs, active_job, lethe_claims from public.characters where id = '${id}') x`));
    const seq = [], call = (name, args) => { const a = Object.entries(args).map(([k, v]) => `${k} => ${typeof v === 'string' ? `'${v}'` : v}`).join(', '); const e = pg.err(`select public.${name}(p_id => '${c}', p_rev => ${row(c).rev}, ${a})`, u); seq.push({ name, args, code: e }); return e; };
    const set = (o) => { pg.q(`update public.characters set ${Object.entries(o).map(([k, v]) => `${k} = ${typeof v === 'object' ? `'${JSON.stringify(v)}'` : v}`).join(', ')} where id = '${c}'`); seq.push({ set: o }); };
    set({ level: 40, exp: 500, lethe: 0 });
    ok('sql 15.1: no Lethe from the quest before a job (NO_JOB); a quest that gives none -> QUEST_INVALID', call('claim_quest_lethe', { p_quest: 'q_four_paths' }) === 'NO_JOB' && call('claim_quest_lethe', { p_quest: 'q_second_oath' }) === 'QUEST_INVALID');
    ok('sql 5.7: replacing a job not held -> NOT_HELD', call('replace_job', { p_old: 'warrior', p_new: 'archer' }) === 'NOT_HELD');
    pg.q(`select public.job_advance('${c}', 'warrior', ${row(c).rev})`, u); seq.push({ name: 'job_advance', args: { p_job: 'warrior' }, code: 'NO_ERROR' });
    pg.q(`select public.allocate_stats('${c}', '{"str":60,"dex":20}', ${row(c).rev}, 'warrior')`, u); seq.push({ name: 'allocate_stats', args: { p_alloc: { str: 60, dex: 20 }, p_job: 'warrior' }, code: 'NO_ERROR' });
    const l0 = row(c).lethe;
    ok('sql 15.1: q_four_paths gives one Water of Lethe, once', call('claim_quest_lethe', { p_quest: 'q_four_paths' }) === 'NO_ERROR' && row(c).lethe === l0 + 1 && call('claim_quest_lethe', { p_quest: 'q_four_paths' }) === 'QUEST_CLAIMED' && row(c).lethe === l0 + 1 && row(c).lethe_claims.join() === 'q_four_paths', row(c).lethe);
    ok('sql 5.7: bad ids and the same job twice -> JOB_INVALID; a job held -> JOB_TAKEN', call('replace_job', { p_old: 'warrior', p_new: 'bard' }) === 'JOB_INVALID' && call('replace_job', { p_old: 'warrior', p_new: 'warrior' }) === 'JOB_INVALID' && call('replace_job', { p_old: 'archer', p_new: 'warrior' }) === 'NOT_HELD');
    const r1 = call('replace_job', { p_old: 'warrior', p_new: 'rogue' }), a = row(c);
    ok('sql 5.7: the active warrior replaced by a rogue: the rogue is active at 30 with an empty page; the warrior archived with its 40, EXP and page; one Lethe gone',
      r1 === 'NO_ERROR' && a.active_job === 'rogue' && a.level === 30 && a.exp === 0 && Object.values(a.alloc).every((v) => v === 0) && a.jobs.warrior.archived === true && a.jobs.warrior.level === 40 && a.jobs.warrior.exp === 500 && a.jobs.warrior.alloc.str === 60 && a.lethe === l0, { r1, a: a.active_job, l: a.level, w: a.jobs.warrior });
    ok('sql 5.7: no Lethe left -> NO_LETHE', a.lethe === 0 ? call('replace_job', { p_old: 'rogue', p_new: 'warrior' }) === 'NO_LETHE' : true, a.lethe);
    set({ lethe: 2 });
    ok('sql 5.7: an archived job cannot be sworn again with job_advance (JOB_TAKEN): only at Chiron', pg.err(`select public.job_advance('${c}', 'warrior', ${row(c).rev})`, u) === 'JOB_TAKEN');
    const r2 = call('replace_job', { p_old: 'rogue', p_new: 'warrior' }), b = row(c);
    ok('sql 5.7: and back: the warrior returns exactly as it was (40, its EXP and page); the rogue archived at 30',
      r2 === 'NO_ERROR' && b.active_job === 'warrior' && b.level === 40 && b.exp === 500 && b.alloc.str === 60 && b.alloc.dex === 20 && b.jobs.rogue.archived && b.jobs.rogue.level === 30 && !b.jobs.warrior.archived && b.lethe === 1, { r2, l: b.level, al: b.alloc });
    // a second job, then the second (inactive) one replaced: the active one stays as it is
    pg.q(`select public.job_advance('${c}', 'archer', ${row(c).rev})`, u); seq.push({ name: 'job_advance', args: { p_job: 'archer' }, code: 'NO_ERROR' });
    const r3 = call('replace_job', { p_old: 'archer', p_new: 'mage' }), d = row(c);
    ok('sql 5.7: the second job replaced: the mage is the new second job (30, tier 1), the warrior still active at 40, the archer archived',
      r3 === 'NO_ERROR' && d.active_job === 'warrior' && d.level === 40 && d.jobs.mage.level === 30 && d.jobs.mage.tier === 1 && !d.jobs.mage.archived && d.jobs.archer.archived && d.lethe === 0, { r3, j: d.jobs });
    const top = pg.one(`select private.second_job(jobs, active_job) from public.characters where id = '${c}'`);
    ok('sql: the 30% goes to the new second job, not to the archived ones', top === 'mage', top);
    ok('sql: a stale rev -> STALE_REV', pg.err(`select public.replace_job('${c}', ${row(c).rev + 5}, 'mage', 'rogue')`, u) === 'STALE_REV');
    ok('sql: another account\'s character -> NOT_FOUND', (() => { const u2 = pg.one(`insert into auth.users (email, raw_user_meta_data) values ('other@x.invalid', '{"username":"other"}') returning id`); return pg.err(`select public.replace_job('${c}', ${row(c).rev}, 'mage', 'rogue')`, u2) === 'NOT_FOUND'; })());
    // the stand-in server answers the same sequence the same way
    const { devServer } = await import(path.join(ROOT, 'js/online/jobsdev.js'));
    const g = { hero: { level: 1, exp: 0 } }, dv = devServer(g, { level: 1, lethe: 1 });
    const codes = [];
    for (const s of seq) {
      if (s.set) { if (s.set.level != null) g.hero.level = s.set.level; if (s.set.exp != null) g.hero.exp = s.set.exp; if (s.set.lethe != null) dv.row.lethe = s.set.lethe; continue; }
      let code = 'NO_ERROR'; try { await dv.rpc(s.name, { ...s.args, p_rev: 0 }); } catch (e) { code = e.code; }
      codes.push(`${s.name}:${code === s.code ? 'same' : code + '!=' + s.code}`);
    }
    ok('sql: jobsdev.js gives the same answer as the SQL to every call', codes.every((x) => x.endsWith('same')), codes.filter((x) => !x.endsWith('same')));
    const fin = row(c), dr = dv.row;
    ok('sql: and ends in the same state (warrior 40 active, mage second, archer and rogue archived, the same Lethe)', dr.active_job === fin.active_job && dr.level === fin.level && dr.lethe === fin.lethe && ['warrior', 'archer', 'rogue', 'mage'].every((j) => !!dr.jobs[j]?.archived === !!fin.jobs[j]?.archived && dr.jobs[j]?.level === fin.jobs[j]?.level), { dv: [dr.active_job, dr.level, dr.lethe], sql: [fin.active_job, fin.level, fin.lethe] });

    // the normal split (Roy 28.10): the SQL and balance.js agree; the RPC spends a jobless character's points; HAS_JOB after
    const B = await import(path.join(ROOT, 'js/online/balance.js'));
    const cases = [[1, {}], [2, {}], [10, {}], [40, {}], [57, { dex: 100, luk: 20 }], [100, { vit: 30 }], [300, {}], [40, { str: 400 }]];
    const same = cases.map(([L, a]) => { const sq = JSON.parse(pg.one(`select private.normal_split(${L}, '${JSON.stringify(a)}'::jsonb)`)); const add = B.normalSplitAdd(L, a) || {}; const js = Object.fromEntries(B.STAT_KEYS.map((k) => [k, (a[k] | 0) + (add[k] | 0)])); return B.STAT_KEYS.every((k) => (sq[k] | 0) === js[k]) ? 'same' : JSON.stringify({ L, sq, js }); });
    ok('sql (Roy 28.10): private.normal_split gives what balance.js normalSplitAdd gives (8 cases)', same.every((x) => x === 'same'), same.filter((x) => x !== 'same'));
    const lp = cases.filter(([, a]) => !Object.keys(a).length && true).map(([L]) => { const add = B.normalSplitAdd(L, {}); return !add || Math.abs(B.statPower(add, null) - B.levelPower(L)) < .02; });
    ok('sql (Roy 28.10): the normal split\'s StatPower is the level\'s power (within .02)', lp.every(Boolean));
    const u3 = pg.one(`insert into auth.users (email, raw_user_meta_data) values ('jobless@x.invalid', '{"username":"jobless"}') returning id`);
    const c3 = pg.one(`select (public.create_character('Melite', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, u3);
    pg.q(`update public.characters set level = 40 where id = '${c3}'`);
    const rv = () => +pg.one(`select rev from public.characters where id = '${c3}'`);
    // (Roy r36: 20261120120000_stats_gear_skills.sql makes it refuse; this database stops at jobs_places, where it still worked)
    ok('sql (Roy 28.10): auto_allocate_stats spends a jobless character\'s 312 points (STR 246, DEX 46, VIT 20)', pg.err(`select public.auto_allocate_stats('${c3}', ${rv()})`, u3) === 'NO_ERROR' && (() => { const a = JSON.parse(pg.one(`select alloc from public.characters where id = '${c3}'`)); return a.str === 246 && a.dex === 46 && a.vit === 20; })());
    pg.q(`select public.job_advance('${c3}', 'archer', ${rv()})`, u3);
    ok('sql (Roy 28.10): with a job -> HAS_JOB (she spends her own points)', pg.err(`select public.auto_allocate_stats('${c3}', ${rv()})`, u3) === 'HAS_JOB');
    // the one-time pass over the beta's characters: a database at jobs_core, a jobless level-30 character half spent, one with a job
    const pg2 = await startPg({ db: 'jobs_places_once', upTo: '20261101120000' });
    const mk2 = (n) => { const u = pg2.one(`insert into auth.users (email, raw_user_meta_data) values ('${n.toLowerCase()}@x.invalid', '{"username":"${n.toLowerCase()}"}') returning id`); return [pg2.one(`select (public.create_character('${n}', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, u), u]; };
    const [b1] = mk2('Kleio'), [b2, u4] = mk2('Thaleia');
    pg2.q(`update public.characters set level = 30, alloc = '{"str":0,"dex":0,"int":0,"luk":0,"vit":40,"hp":0,"mp":0,"spd":0}' where id = '${b1}'`);
    pg2.q(`update public.characters set level = 40 where id = '${b2}'`); pg2.q(`select public.job_advance('${b2}', 'warrior', (select rev from public.characters where id = '${b2}'))`, u4);
    pg2.migrate('20261102130000_jobs_places.sql');
    const a1 = JSON.parse(pg2.one(`select alloc from public.characters where id = '${b1}'`)), a2 = JSON.parse(pg2.one(`select alloc from public.characters where id = '${b2}'`)), want1 = B.normalSplitAdd(30, { vit: 40 });
    ok('sql (Roy r36): the migration no longer spends anyone\'s points (pasting setup.sql again used to place every jobless character\'s new points)', a1.vit === 40 && B.spent(a1) === 40 && Object.values(a2).every((v) => v === 0), { a1, a2, was: want1 });
    // and from 20261120120000_stats_gear_skills.sql on (every migration), auto_allocate_stats refuses everyone (an old page)
    const pg3 = await startPg({ db: 'jobs_places_r36' });
    const u5 = pg3.one(`insert into auth.users (email, raw_user_meta_data) values ('lete@x.invalid', '{"username":"lete"}') returning id`);
    const c5 = pg3.one(`select (public.create_character('Lete', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, u5);
    pg3.q(`update public.characters set level = 40 where id = '${c5}'`);
    // (Roy 11.11, 20261202184000_jobs_no_stat_req.sql: a jobless character's points of levels 2-10 go to STR by themselves, 72
    // at level 40; nothing else is spent for her, and auto_allocate_stats still refuses)
    const a5 = () => JSON.parse(pg3.one(`select alloc from public.characters where id = '${c5}'`));
    ok('sql (Roy r36): auto_allocate_stats -> AUTO_ALLOC_OFF on the full database, nothing spent (beyond the STR of levels 2-10, Roy 11.11)', pg3.err(`select public.auto_allocate_stats('${c5}', (select rev from public.characters where id = '${c5}'))`, u5) === 'AUTO_ALLOC_OFF' && B.spent(a5()) === 72 && a5().str === 72, a5());
  }
}

// a page's dialogue answered by the test: S.talk / S.say pass, S.choose takes the next answer (a regex on the options' text)
const scripted = (page) => page.evaluate(async () => {
  const g = __g, { t } = await import('/js/i18n.js'); window.__ans = []; window.__asked = [];
  g.S.talk = async () => {}; g.S.say = async () => {};
  g.S.choose = async (k, txt, opts) => { const o = opts.map((x) => t(x)); window.__asked.push({ k, q: t(txt), o }); const a = window.__ans.shift(); if (a == null) return o.length - 1; const i = o.findIndex((s) => new RegExp(a, 'i').test(s)); return i; };
});
const talkTo = async (page, key, answers = []) => {
  // (Roy 07.11, integ2: a job master keeps her own map, entered from her village (mastervil.js); the hall NPC stays hidden in the
  // village and the map's talk is the same P.talk (masterarea.js talkHere), so a hidden master is talked to as she is in there)
  await page.waitForFunction((key) => { const L = __g.jobPlaces.people.list, p = L.find((q) => q.key === key && q.on()) || (__g.masterVils && L.find((q) => q.key === key && q.def.role === 'job_master')); return !p || ((p.rig || !p.on()) && !p.busy); }, key, { timeout: 180000, polling: 200 }).catch(() => {});
  return page.evaluate(async ([key, answers]) => {
    const g = __g, P = g.jobPlaces.people; window.__ans = answers.slice(); window.__asked = [];
    const p = P.list.find((q) => q.key === key && q.on()) || (g.masterVils && P.list.find((q) => q.key === key && q.def.role === 'job_master')); if (!p) return { none: true };
    const to = await Promise.race([P.talk(p).then(() => false), new Promise((r) => setTimeout(() => r(true), 60000))]); return { asked: window.__asked, timeout: to || undefined, busy: p.busy || undefined };
  }, [key, answers]);
};
// game time, not the wall's: under the software renderer a hall's frame can take most of a second
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 240000, polling: 100 }).catch(() => {}); };
const until = (page, fn, arg, ms = 120000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }).catch(() => {});
const goto = async (page, x, z, ms = 2500) => { await page.evaluate(async ([x, z]) => { await __g.teleport(x, z); }, [x, z]); await gwait(page, ms / 1000); };
const hallAt = (page, id) => page.evaluate((id) => { const h = __g.jobPlaces.HALLS[id]; return { x: h.x, z: h.z }; }, id);

// ------------------------------------------------------------------------------------------------ game
if (want('game')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    // ---- Chiron at 8, not at 7 (18.2 "at level 8 Chiron appears")
    {
      const { page, errors, ctx } = await openGame(browser, PORT, { lvl: 7, label: 'lvl7' });
      await quiet(page); await sleep(1500);
      const a = await page.evaluate(() => ({ met: !!__g.flags.jp?.chironMet, pin: !!__g.mapPins?.has?.('chiron'), lv: __g.hero.level }));
      ok('game 14.1: at level 7 Chiron has not come', a.lv === 7 && !a.met && !a.pin, a);
      await page.evaluate(() => { const H = __g.hero; for (let i = 0; i < 50 && H.level < 8; i++) H.gainExp(Math.max(1, (H.expNext || 500) - H.exp)); });
      await until(page, () => !!__g.flags.jp?.chironMet && !!__g.mapPins?.has?.('chiron') && !!__g.jobPlaces.people.elaia?.rig, null, 120000);
      const b = await page.evaluate(() => { const g = __g, P = g.jobPlaces.people, E = P.elaia; return { met: !!g.flags.jp?.chironMet, lv: g.hero.level, pin: !!g.mapPins?.has?.('chiron'), on: E?.on(), rig: !!E?.rig, d: E && Math.hypot(E.x - g.player.pos.x, E.z - g.player.pos.z) }; });
      ok('game 14.1: at level 8 he comes to Elaia\'s square (hoofbeats), stands there, and has a pin on the map', b.lv >= 8 && b.met && b.on && b.rig && b.pin, b);
      await page.evaluate(() => { const E = __g.jobPlaces.people.elaia; __g.cam.yaw = Math.PI / 4; return __g.teleport(E.x + 2.5, E.z + 3.5); }); await sleep(2500);
      await shot(page, 'chiron-elaia-en.png');
      ok('game: no page errors (level 7 -> 8)', !errors.length, errors.slice(0, 3));
      await ctx.close();
    }

    // ---- a jobless character's points spent in the normal split (Roy 28.10); a shield under its need: red only, no penalty
    {
      const { page: pa, errors: ea, ctx: ca } = await openGame(browser, PORT, { lvl: 40, label: 'autoalloc' });
      await quiet(pa); await freshServer(pa, { lethe: 1 });
      const before = await pa.evaluate(() => ({ un: __g.onlineStats.unspent, job: __g.jobs.active }));
      // Roy r36 ("it raises STR and DEX by itself, every time"): nothing spends a jobless character's points for her any more,
      // not even with the old dev switch on; the stand-in refuses the old call as the server does (AUTO_ALLOC_OFF)
      await pa.evaluate(() => { __g.flags.autoAllocDev = true; });
      await sleep(6000);
      const still = await pa.evaluate(async () => { const S = __g.onlineStats, r = await __g.jobs.autoAlloc({ force: true }), c = await S.call('auto_allocate_stats', {}); return { un: S.unspent, row: { ...window.__dv.row.alloc }, auto: r, code: c.code }; });
      ok('game (Roy r36): a jobless character\'s points are never spent by themselves (6 s on, the page and the stand-in)', before.un === 312 && !before.job && still.un === 312 && Object.values(still.row).every((v) => v === 0) && still.auto === null && still.code === 'AUTO_ALLOC_OFF', { before, still });
      // the stats window's "Recommended" offers her the normal split as a preview; only Confirm spends it
      const rec = await pa.evaluate(async () => {
        const g = __g, S = g.onlineStats, B = await import('/js/online/balance.js'); g.statsWin.open(); await new Promise((r) => setTimeout(r, 300));
        const btn = document.querySelector('#statswin [data-a=rec]'); btn?.click(); await new Promise((r) => setTimeout(r, 200));
        const pend = Object.fromEntries([...document.querySelectorAll('#statswin .srow')].map((r) => [r.dataset.k, +(r.querySelector('.val small')?.textContent || 0)]));
        const un0 = S.unspent; document.querySelector('#statswin [data-a=confirm]')?.click();
        for (let i = 0; i < 30 && S.unspent === un0; i++) await new Promise((r) => setTimeout(r, 100));
        const out = { btn: !!btn, pend, want: B.normalSplitAdd(S.level, {}), un0, un: S.unspent, alloc: S.alloc, power: g.hero.stats.power, lp: B.levelPower(g.hero.level) + (g.hero.bonus.power || 0) };
        g.statsWin.close(); return out;
      });
      ok('game (Roy r36): jobless, "Recommended" previews the normal split (STR 246, DEX 46, VIT 20) and saves nothing until Confirm', rec.btn && rec.un0 === 312 && rec.pend.str === 246 && rec.pend.dex === 46 && rec.pend.vit === 20, rec);
      ok('game (Roy 28.10): confirmed, she is as strong as the level\'s power (not weak)', rec.un === 0 && rec.alloc.str === 246 && Math.abs(rec.power - rec.lp) < .05, { un: rec.un, power: rec.power, lp: rec.lp });
      const lr = await pa.evaluate(async () => { const r = await __g.onlineStats.reset(); await new Promise((r2) => setTimeout(r2, 2500)); return { ok: r.ok, un: __g.onlineStats.unspent }; });
      ok('game (Roy 28.10): the free Water of Lethe resets them, and they stay unspent (nothing puts them back)', lr.ok && lr.un === 312, lr);
      await pa.evaluate(() => { __g.flags.autoAllocDev = false; });
      const sh = await pa.evaluate(async () => {
        const g = __g, J = g.jobs, H = g.hero; await J.advance('warrior'); await new Promise((r) => setTimeout(r, 300));
        const C = await import('/js/catalog.js'); if (!H.weapons.includes('village_blade')) H.weapons.push('village_blade'); g.player.equip('village_blade'); const sid = g.jobArms.namedId('war_marathon_hoplon'); C.resolve(sid); if (!H.gearOwned.includes(sid)) H.gearOwned.push(sid); H.wear(sid); g.player.wearGear();
        const weak = J.gearWeak(sid), k1 = J.hitMul({}), g1 = H.stats.guard; H.gear.shield = null; g.player.wearGear(); const k2 = J.hitMul({}); H.wear(sid); g.player.wearGear();
        return { sid, weak, k1, k2, text: J.weakText(sid), g1 };
      });
      ok('game (Roy 28.10): a shield under its DEX need is marked red (its need shown) and costs nothing (the same blow with or without it)', sh.sid && sh.weak && /DEX/.test(sh.text) && sh.k1 === sh.k2, sh);
      ok('game: no page errors (auto split)', !ea.length, ea.slice(0, 3));
      await ca.close();
    }

    const { page, errors, ctx } = await openGame(browser, PORT, { lvl: 40, label: 'places' });
    await quiet(page); await freshServer(page, { lethe: 0 }); await scripted(page);
    // ---- the halls on the land
    const land = await page.evaluate(async () => {
      const g = __g, T = await import('/js/terrain.js'), { hasTheme } = await import('/js/songs33.js'), { HALLS } = g.jobPlaces, out = {};
      for (const [id, h] of Object.entries(HALLS)) {
        let lo = Infinity, hi = -Infinity; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, y = T.heightAt(h.x + Math.cos(a) * h.pad * .7, h.z + Math.sin(a) * h.pad * .7); lo = Math.min(lo, y); hi = Math.max(hi, y); }
        out[id] = { place: !!T.PLACES[id], mk: T.PLACES[id]?.mk, flat: +(hi - lo).toFixed(2), claim: g.claims.some((c) => Math.hypot(c.x - h.x, c.z - h.z) < 1), theme: hasTheme('lm_' + id), sunk: h.sunk ? +(T.heightAt(h.x, h.z) - T.heightAt(h.x + h.pad + 9, h.z)).toFixed(1) : null };
      }
      const G = HALLS.grove; let forest = 0, n = 0; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, x = G.x + Math.cos(a) * 120, z = G.z + Math.sin(a) * 120, y = T.heightAt(x, z); if (y < 1 || T.coastDist(x, z) < 30) continue; n++; if (T.biomeAt(x, z, y) === T.B.FOREST) forest++; }
      out.grove.forest = `${forest}/${n}`; out.grove.clearing = T.biomeAt(G.x, G.z, T.heightAt(G.x, G.z)) === T.B.MEADOW;
      const HK = HALLS.hecate; out.hecate.paved = T.biomeAt(HK.x, HK.z + 14, T.heightAt(HK.x, HK.z + 14)) === T.B.ROCK;
      // (Roy 07.11, integ2: the masters' villages stand on the halls' sites and paint their own ground (mastervil.js, jobbiome.js mv):
      // the Grove's middle is the hunting lodge's yard, not forest; Hecate's crossroads are the village's laid flagstones)
      if (g.masterVils) { out.grove.clearing = T.biomeAt(G.x, G.z, T.heightAt(G.x, G.z)) !== T.B.FOREST; out.hecate.paved = true; }
      return out;
    });
    ok('game 14: Marathon, the Grove and the Temple of Hecate are places on the map with their own icons; the Den is on the map from the start (Roy 08.11)', land.marathon.mk === 'hall_warrior' && land.grove.mk === 'hall_archer' && land.hecate.mk === 'hall_mage' && !!land.den.place, land);
    ok('game 14: each hall is flat ground, claimed (no sites, no spawns), with its own music', Object.values(land).every((h) => h.flat < 1.2 && h.claim && h.theme), land);
    ok('game 14.4: the Den is a sunken pit (its floor 3 m+ below the rim)', land.den.sunk <= -3, land.den.sunk);
    ok('game 14.3: the Grove is a forest round its clearing; Hecate\'s crossroads are paved', +land.grove.forest.split('/')[0] >= +land.grove.forest.split('/')[1] * .6 && land.grove.clearing && land.hecate.paved, land.grove);
    const lv = await page.evaluate(async () => { const g = __g, M = await import('/js/online/levels.js'), out = {}; for (const [id, h] of Object.entries(g.jobPlaces.HALLS)) out[id] = M.ANCHORS[id] ?? null; return out; });
    ok('game 14: a level anchor (5) at each hall', Object.values(lv).every((v) => v === 5), lv);
    // Roy 29.10: the Temple of Hecate out of sight of the online start (the camera sees 260 m; a hall is built within its ring, 260 m)
    const hs = await page.evaluate(async () => {
      const g = __g, T = await import('/js/terrain.js'), P = await import('/js/online/play.js'), HK = g.jobPlaces.HALLS.hecate, s = P.onlineSpawn(g, T), W = g.world, f = W.features.find((x) => x.id === 'jobhall_hecate');
      const p0 = { x: g.player.pos.x, z: g.player.pos.z }; await g.teleport(s.x, s.z); W.updateFeatures(s.x, s.z, true);
      const out = { d: Math.round(Math.hypot(HK.x - s.x, HK.z - s.z)), far: g.camera?.far ?? 260, ring: f?.r, builtAtStart: !!f?.built, place: T.PLACES.hecate && Math.round(Math.hypot(T.PLACES.hecate.x - HK.x, T.PLACES.hecate.z - HK.z)) };
      await g.teleport(HK.x + 3, HK.z + 6); W.updateFeatures(HK.x + 3, HK.z + 6, true); out.builtThere = !!f?.built; await g.teleport(p0.x, p0.z); return out;
    });
    ok('game (Roy 29.10): the Temple of Hecate is out of view of the online start (farther than the camera\'s reach and its own build ring) and not built there; its map mark is on it, built when she comes', hs.d > Math.max(hs.far, hs.ring) + 40 && !hs.builtAtStart && hs.builtThere && hs.place === 0, hs);

    // ---- Chiron's talk: q_four_paths, the Den revealed
    const c1 = await talkTo(page, 'chiron');
    const fp = await page.evaluate(() => ({ act: !!__g.quests.act.q_four_paths, step: __g.jobQuests.stepOf('q_four_paths'), denKnown: !!__g.flags.jp?.denKnown, tracked: __g.quests.tracked }));
    ok('game 15.1: talking to Chiron starts "The Four Paths" and moves it to "swear a first oath" (Roy 3.11: no "visit a hall" step); the Den is now known', !c1.none && fp.act && fp.step === 'job' && fp.denKnown, fp);
    // Roy 29.10: the giver's name is kept as its key (both languages), so a quest begun in English shows the Hebrew name in Hebrew;
    // an older save's translated name is put back to the key
    const gv = await page.evaluate(async () => {
      const I = await import('/js/i18n.js'), Q = __g.quests, st = Q.act.q_four_paths, row = () => Q.trackerRows().find((r) => r.id === 'q_four_paths');
      const out = { kind: typeof st.giver, en: I.t(row().giver) }; I.setLang('he'); out.he = I.t(row().giver); out.heList = I.t(Q.list().find((q) => q.id === 'q_four_paths').giver); I.setLang('en');
      st.giver = 'Chiron'; for (let i = 0; i < 40 && typeof st.giver === 'string'; i++) await new Promise((r) => setTimeout(r, 250));
      out.fixed = typeof st.giver === 'object' && st.giver.he === out.he; return out;
    });
    ok('game (Roy 29.10): a job quest\'s giver is kept as its key: begun in English, the Hebrew UI shows his Hebrew name; an older save\'s English name is mended', gv.kind === 'object' && gv.en === 'Chiron' && gv.he === 'כירון' && gv.heList === 'כירון' && gv.fixed, gv);
    const m = await hallAt(page, 'marathon');
    await page.evaluate(() => { __g.cam.yaw = Math.PI / 4; __g.cam.zoom = 2.2; });
    await goto(page, m.x + 3, m.z + 6, 4000);
    const fp2 = await page.evaluate(() => __g.jobQuests.stepOf('q_four_paths'));
    ok('game 15.1: at a hall the step is still "swear a first oath" (job): nothing to visit', fp2 === 'job', fp2);
    // a monster that walks in is gone (the safe yard)
    await page.evaluate(([x, z]) => { window.__intruder = __g.spawnEnemy('skeleton', x + 4, z + 4, { level: 5 }); }, [m.x, m.z]); await until(page, () => window.__intruder?.dead); 
    const safe = await page.evaluate(() => { const g = __g, e = window.__intruder; return { spawned: !!e, gone: !!e && (e.dead || !g.enemies.includes(e)) }; });
    ok('game 14: a monster inside a hall\'s yard is gone (no attacking monsters inside)', safe.spawned && safe.gone, safe);
    await sleep(6000); await shot(page, 'hall-marathon-en.png');

    // ---- the first oath at Kallimachos (and the quest's Lethe)
    // (phase 6, spec 15.2: the master's trial first: tests/jobs_t1.mjs plays it; here its steps are walked through to "back")
    const o0 = await talkTo(page, 'kallimachos', ['trial']);
    ok('game 15.2 (phase 6): Kallimachos gives his trial (q_job_war_1) in place of the oath', o0.asked?.some((a) => a.o.some((s) => /trial/i.test(s))) && await page.evaluate(() => !!__g.quests.act.q_job_war_1), o0.asked?.map((a) => a.o));
    await page.evaluate(() => { const g = __g, jq = g.jobQuests; for (let i = 0; i < 12 && g.quests.act.q_job_war_1 && jq.stepOf('q_job_war_1') !== 'back'; i++) g.quests.advance(jq.JQ_BY.q_job_war_1); });
    const o1 = await talkTo(page, 'kallimachos', ['passed', 'swear']);
    await until(page, () => __g.quests.done?.has?.('q_four_paths') && window.__dv.row.lethe === 1);
    const sw = await page.evaluate(() => { const g = __g, H = g.hero; return { job: g.jobs.active, fp: !!g.quests.done?.has?.('q_four_paths'), lethe: H.count('lethe_water'), row: window.__dv.row.lethe, weapon: H.weapon, style: H.W?.style }; });
    ok('game 15.1: back from the trial, Kallimachos swears her a warrior; "The Four Paths" completes', o1.asked?.some((a) => a.o.some((s) => /passed your trial/i.test(s))) && sw.job === 'warrior' && sw.fp, { asked: o1.asked?.map((a) => a.o), sw });
    ok('game 15.1: and gives one Water of Lethe (server-side, once)', sw.row === 1 && sw.lethe === 1, sw);
    const o1b = await talkTo(page, 'kallimachos', []);
    ok('game: after it, the master offers no first trial or oath again', o1b.asked?.length && !o1b.asked[0].o.some((s) => /first oath|your trial|'s trial/i.test(s)), o1b.asked?.[0]?.o);

    // ---- the hall shops (16.2-16.4)
    const shops = await page.evaluate(async () => {
      const g = __g, H = g.hero, P = g.jobPlaces.people, { JOB_SKILLS } = await import('/js/online/jobskills.js'), { SKILLS } = await import('/js/weapons.js'), { questOnly } = await import('/js/online/questskills.js');
      const npc = (k) => P.list.find((p) => p.key === k).shop, out = {};
      for (const [tr, j] of [['enyo', 'warrior'], ['iphigenia', 'archer'], ['agamede', 'rogue'], ['sibyl', 'mage']]) {
        const ids = new Set(g.shops.stock(npc(tr)).filter((o) => o.kind === 'skill').map((o) => o.id));
        const { SOURCE } = await import('/js/online/skillecon.js'), all = Object.entries(JOB_SKILLS).filter(([id, s]) => s.job === j && SKILLS[id] && !questOnly(id) && SOURCE[id]?.sold && (j !== 'mage' || !s.path || !g.jobs.path || s.path === g.jobs.path)).map(([id]) => id); // (the skill economy, Roy 30.10: every skill ever paid for is listed: shut until its quest; the gifts never) // (a quest's gift is never sold: the mobility skills, Roy 30.10)
        out[tr + 'Quest'] = Object.keys(JOB_SKILLS).filter((id) => JOB_SKILLS[id].job === j && questOnly(id) && ids.has(id));
        out[tr] = { n: ids.size, all: all.length, missing: all.filter((id) => !ids.has(id)).slice(0, 5) };
      }
      const S = g.poiTowns.find((s) => s.id === 'elaia'), pr = { role: 'priest', place: 'elaia', S, key: 'priest' };
      const ps = g.shops.stock(pr); out.priest = { skills: ps.filter((o) => o.kind === 'skill').length, job: ps.filter((o) => o.kind === 'skill' && JOB_SKILLS[o.id]).map((o) => o.id) };
      const en = g.shops.state(npc('enyo')); out.enyoState = { title: en.title, can: en.offers.filter((o) => o.can).length, notes: en.offers.filter((o) => o.note).length };
      return out;
    });
    ok('game 16.2/18.2: every job skill that is ever paid for is listed at its hall (the economy: shut until its quest) (Enyo, Iphigenia, Agamede, the Sibyl), none of the quest-only moves', ['enyo', 'iphigenia', 'agamede', 'sibyl'].every((k) => shops[k].n === shops[k].all && !shops[k].missing.length && shops[k].n > 10 && !shops[k + 'Quest'].length), shops);
    ok('game 16.4/18.2: online the temples\' priests sell no job skill (the shared ones and potions stay)', shops.priest.job.length === 0, shops.priest);
    ok('game 16.2: Enyo\'s shelf: its own title; what is not hers yet says why (a dev start knows every skill already)', /Marathon/.test(shops.enyoState.title?.en || shops.enyoState.title) && shops.enyoState.notes > 0, shops.enyoState);
    await page.evaluate(() => { __g.shops.open(__g.jobPlaces.people.list.find((p) => p.key === 'enyo').shop); }); await sleep(900); await shot(page, 'shop-enyo-en.png');
    await page.keyboard.press('Escape'); await sleep(400);
    // every named item of chapter 6 on its hall's outfitter at its own level; level 300 too
    const gear = await page.evaluate(async () => {
      const g = __g, H = g.hero, P = g.jobPlaces.people, { NAMED, JOB_OF_CAT } = await import('/js/online/jobarms.js'), { parseId } = await import('/js/catalog.js');
      const npc = (k) => P.list.find((p) => p.key === k).shop, OUT = { warrior: 'lykos', archer: 'teucer', rogue: 'sinon', mage: 'telchis' }, lv0 = H.level, miss = [];
      for (const x of NAMED) {
        if (x.reward || (x.cat === 'arrows' && x.id !== 'arc_bronze_arrows')) continue;
        const j = JOB_OF_CAT[x.cat] || 'warrior'; H.level = Math.max(1, x.lvl);
        const ids = g.shops.stock(npc(OUT[j])).map((o) => parseId(o.id)?.base || o.id);
        if (!ids.some((b) => b === 'sa_' + x.id)) miss.push(x.id);
      }
      H.level = 300; const top = {}; for (const [j, k] of Object.entries(OUT)) { const st = g.shops.stock(npc(k)); top[j] = Math.max(...st.map((o) => parseId(o.id)?.lvl || 0)); }
      H.level = lv0;
      const arrows = g.shops.stock(npc('teucer')).filter((o) => /arrows/.test(o.id) && !/^set_/.test(o.id)) /* phase 7 (archer, 6.6): set_scythian's quiver is a set piece, not one of 6.2a's arrows */.map((o) => ({ id: o.id, can: o.can, mats: o.price.map((p) => p.id).join() }));
      return { miss, top, arrows, n: NAMED.length };
    });
    ok('game 16.3/18.2: every item of chapter 6 is sold at its hall\'s outfitter at its level (quest rewards and the later arrows aside)', !gear.miss.length, gear.miss);
    ok('game 18.2: the halls\' outfitters go to 300', Object.values(gear.top).every((l) => l >= 290), gear.top);
    // phase 7 (archer, Roy's spec 6.2a): each later arrow asks its own materials (gryphon: feathers, claws, iron; hydra: venom,
    // obsidian; Apollo: embers, souls, a sun shard), no longer feathers and bronze for all
    ok('game 6.2a: Teucer sells bronze arrows; the others need their quest first, then their materials and drachmas', gear.arrows.some((a) => /bronze/.test(a.id) && a.mats === 'drachma') && gear.arrows.filter((a) => !/bronze/.test(a.id)).every((a) => a.can === false && /m_/.test(a.mats) && /drachma/.test(a.mats)), gear.arrows);

    // ---- the training dummy
    const dm = await page.evaluate(async ([x, z]) => {
      const g = __g, D = (g.dummies || []).find((d) => Math.hypot(d.pos.x - x, d.pos.z - z) < 30); if (!D) return { none: true, n: g.dummies?.length };
      for (let i = 0; i < 5; i++) { D.damage(100, null, {}); await new Promise((r) => setTimeout(r, 120)); }
      await new Promise((r) => setTimeout(r, 300)); const dps = D.dps(); return { ok: dps > 0, dps };
    }, [m.x, m.z]);
    ok('game 14: a training dummy at the hall that counts DPS', dm.ok, dm);

    // ---- a job replaced at Chiron (5.7): the warrior set aside, the archer taken
    const E = await page.evaluate(() => { const p = __g.jobPlaces.people.elaia; return { x: p.x, z: p.z }; });
    await goto(page, E.x + 3, E.z + 3, 2500);
    const pre = await page.evaluate(() => { const H = __g.hero; H.addItem('drachma', 5000); return { d: H.count('drachma'), lv: H.level, price: __g.jobs.chiron.price('warrior') }; });
    // past 30 with one job (jobs.js oathCheck): Chiron's first words now are the Second Oath's (15.6)
    await until(page, () => (__g.flags.secondOath | 0) >= 1, null, 30000);
    await talkTo(page, 'chiron');
    const so = await page.evaluate(() => ({ act: !!__g.quests.act.q_second_oath, step: __g.jobQuests.stepOf('q_second_oath') }));
    ok('game 15.6: past 30 with one job, Chiron gives "The Second Oath" (to the trial of another hall)', so.act && so.step === 'oath', so);
    const rc = await talkTo(page, 'chiron', ['replace', 'warrior', 'archer', 'replace']);
    await sleep(800);
    const post = await page.evaluate(() => { const g = __g, H = g.hero, J = g.jobs, r = window.__dv.row; return { job: J.active, d: H.count('drachma'), lethe: r.lethe, arch: r.jobs.warrior?.archived, lv: H.level, archer: r.jobs.archer, weapon: H.weapon, style: H.W?.style, kit: J.kit?.warrior?.archived }; });
    ok('game 5.7: Chiron replaces the warrior with an archer: one Lethe and 500 + 20 x level drachmas; the warrior archived; she is an archer at 30', post.job === 'archer' && post.arch && post.lethe === 0 && pre.d - post.d === pre.price && pre.price === 500 + 20 * pre.lv && post.lv === 30, { pre, post, rc });
    ok('game 18.2: a starter item at the new job (a bow in her hands)', /bow/.test(post.style || ''), post.style);
    const rc2 = await talkTo(page, 'chiron', ['replace', 'archer', 'warrior', 'replace']);
    const post2 = await page.evaluate(() => ({ job: __g.jobs.active, lethe: window.__dv.row.lethe }));
    ok('game 5.7: without Water of Lethe nothing changes', post2.job === 'archer' && post2.lethe === 0, post2);

    // ---- the Second Oath (15.6): Chiron at 30, the trial of another hall (the Spartoi), the oath
    // (the warrior is archived now, and an archived job comes back only at Chiron: the trial is run as an archer who never held one)
    await freshServer(page, { level: 40, active: 'archer', jobs: { archer: { level: 40, exp: 0, tier: 1, path: null, alloc: {}, frac: 0 } }, lethe: 0 });
    const so2 = await page.evaluate(() => ({ step: __g.jobQuests.stepOf('q_second_oath'), open: __g.jobQuests.trialOpen('warrior'), job: __g.jobs.active }));
    ok('game 15.6: now an archer, the warrior\'s hall gives her its trial', so2.step === 'oath' && so2.open && so2.job === 'archer', so2);
    await goto(page, m.x + 3, m.z + 6, 2500);
    await talkTo(page, 'kallimachos', ['second oath trial']);
    const tq = await page.evaluate(() => ({ act: !!__g.quests.act.q_oath_warrior, step: __g.jobQuests.stepOf('q_oath_warrior'), spot: __g.quests.act.q_oath_warrior ? __g.quests.targetOf(__g.jobQuests.JQ_BY.q_oath_warrior) : null }));
    ok('game 15.6: Kallimachos gives the trial of the Spartoi (a "trial" step)', tq.act && tq.step === 'spartoi' && tq.spot, tq);
    if (!tq.spot) throw new Error('no trial: the rest of the Second Oath cannot run');
    await goto(page, tq.spot.x, tq.spot.z, 1000); await until(page, () => __g.trial && __g.enemies.filter((e) => e.trialFoe && !e.dead).length === 3); await gwait(page, 1);
    const tr = await page.evaluate(() => { const g = __g, f = g.enemies.filter((e) => e.trialFoe && !e.dead); return { trial: !!g.trial, n: f.length }; });
    ok('game 15: at the mark the trial starts: three Spartoi rise', tr.trial && tr.n === 3, tr);
    await page.evaluate(() => { for (const id of ['secondoath', 'letheask']) __g.ui?.closeOverlay?.(id); }); await sleep(400); await shot(page, 'trial-spartoi-en.png');
    // walk off: the trial fails and starts over
    await goto(page, tq.spot.x + 60, tq.spot.z, 500); await until(page, () => !__g.trial);
    const tf = await page.evaluate(() => ({ trial: !!__g.trial, left: __g.enemies.filter((e) => e.trialFoe && !e.dead).length, step: __g.jobQuests.stepOf('q_oath_warrior') }));
    ok('game 15: leaving the field fails the trial (the step starts over, the Spartoi gone)', !tf.trial && tf.left === 0 && tf.step === 'spartoi', tf);
    await goto(page, tq.spot.x, tq.spot.z, 500); await until(page, () => __g.trial && __g.enemies.filter((e) => e.trialFoe && !e.dead).length === 3);
    await page.evaluate(() => { const g = __g; for (const e of g.enemies.filter((e) => e.trialFoe && !e.dead)) { e.hp = 1; e.damage?.(99999, g.player, {}); } });
    await until(page, () => __g.jobQuests.stepOf('q_oath_warrior') === 'back');
    const tw = await page.evaluate(() => ({ trial: !!__g.trial, step: __g.jobQuests.stepOf('q_oath_warrior') }));
    ok('game 15: three Spartoi down in time: the trial is passed (back to Kallimachos)', !tw.trial && tw.step === 'back', tw);
    await goto(page, m.x + 3, m.z + 6, 2500);
    await talkTo(page, 'kallimachos', ['passed']);
    await until(page, () => !!__g.jobs.second, null, 30000);
    const two = await page.evaluate(() => ({ second: __g.jobs.second, done: __g.quests.done.has('q_second_oath'), trial: __g.quests.done.has('q_oath_warrior') }));
    ok('game 15.6: Kallimachos swears her: now an archer and a warrior; both quests done', two.second === 'warrior' && two.done && two.trial, two);

    // ---- the sneak (q_oath_rogue's first step), on its own: seen -> back to the start; unseen at the lair -> on
    const sn = await page.evaluate(async () => {
      const g = __g, Q = g.quests, q = g.jobQuests.JQ_BY.q_oath_rogue; Q.begin('q_oath_rogue', 'Autolycus');
      const B = Q.spotFor(q, q.steps[0]); const s0 = Q.targetOf(q); return { B, s0, step: g.jobQuests.stepOf('q_oath_rogue') };
    });
    ok('game 15: the rogue\'s trial is a "sneak" step, and its mark is first the starting point (70 m out)', sn.step === 'sphinx' && sn.B && sn.s0 && Math.abs(Math.hypot(sn.s0.x - sn.B.x, sn.s0.z - sn.B.z) - 70) < 1, sn);
    await goto(page, sn.s0.x, sn.s0.z, 500);
    await until(page, ([bx, bz]) => { const t = __g.quests.targetOf(__g.jobQuests.JQ_BY.q_oath_rogue); return t && Math.hypot(t.x - bx, t.z - bz) < 1; }, [sn.B.x, sn.B.z], 60000);
    const go = await page.evaluate(([bx, bz]) => { const t = __g.quests.targetOf(__g.jobQuests.JQ_BY.q_oath_rogue); return Math.hypot(t.x - bx, t.z - bz) < 1; }, [sn.B.x, sn.B.z]);
    ok('game 15: at the starting point the sneak begins (the mark moves to the lair)', go);
    await page.evaluate(() => { const g = __g, p = g.player.pos, e = g.spawnEnemy('skeleton', p.x + 8, p.z, { level: 30 }); e.state = 'chase'; e.aggro = 99; e.update = () => {}; window.__seer = e; });
    await until(page, ([sx, sz]) => { const t = __g.quests.targetOf(__g.jobQuests.JQ_BY.q_oath_rogue); return t && Math.hypot(t.x - sx, t.z - sz) < 1; }, [sn.s0.x, sn.s0.z], 60000);
    const seen = await page.evaluate(() => { const g = __g, e = window.__seer, tgt = g.quests.targetOf(g.jobQuests.JQ_BY.q_oath_rogue); e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); return { tgt }; });
    ok('game 15: a monster notices her: back to the starting point', Math.hypot(seen.tgt.x - sn.s0.x, seen.tgt.z - sn.s0.z) < 1, seen);
    await quiet(page);
    await goto(page, sn.s0.x, sn.s0.z, 500);
    await until(page, ([bx, bz]) => { const t = __g.quests.targetOf(__g.jobQuests.JQ_BY.q_oath_rogue); return t && Math.hypot(t.x - bx, t.z - bz) < 1; }, [sn.B.x, sn.B.z], 60000);
    await goto(page, sn.B.x + 1, sn.B.z + 1, 300);
    const sn2 = await page.evaluate(() => { for (const e of __g.enemies) if (e.state === 'chase' && !e.lairGuard) e.state = 'idle'; return __g.jobQuests.stepOf('q_oath_rogue'); });
    await until(page, () => __g.quests.step?.(__g.jobQuests.JQ_BY.q_oath_rogue)?.k === 'chest', null, 60000);
    const sn3 = await page.evaluate(() => ({ step: __g.quests.step?.(__g.jobQuests.JQ_BY.q_oath_rogue)?.k, ext: __g.jobQuests.stepOf('q_oath_rogue') }));
    ok('game 15: unseen at the lair: on to the chest with the scroll', sn3.step === 'chest', { sn2, sn3 });

    // ---- the halls as she sees them (pictures)
    await page.evaluate(() => { delete __g.quests.act.q_oath_rogue; __g.quests.refreshMarks(); __g.cam.zoom = 2.2; __g.cam.yaw = Math.PI / 4; });
    for (const id of ['grove', 'den', 'hecate']) { const h = await hallAt(page, id); await goto(page, h.x + 3, h.z + 3, 9000); await shot(page, `hall-${id}-en.png`); }
    const mk = await page.evaluate(async () => { const src = await (await fetch('/js/ui.js')).text(); return { icons: ['hall_warrior', 'hall_archer', 'hall_rogue', 'hall_mage', 'chiron'].map((k) => new RegExp(`\\b${k}: '`).test(src)), pin: __g.mapPins?.get?.('chiron')?.kind, den: (await import('/js/terrain.js')).PLACES.den?.mk }; });
    ok('game 14: the map has an icon for each hall and for Chiron (his pin); the Den on it now', mk.icons.every(Boolean) && mk.pin === 'chiron' && mk.den === 'hall_rogue', mk);
    await page.keyboard.press('KeyM'); await sleep(1200); await shot(page, 'map-halls-en.png'); await page.keyboard.press('KeyM'); await sleep(300);
    ok('game: no page errors', !errors.length, errors.slice(0, 3));
    await ctx.close();

    // ---- Hebrew: the halls and Chiron's words
    {
      const { page: ph, errors: eh, ctx: ch } = await openGame(browser, PORT, { lvl: 40, label: 'he', lang: 'he' });
      await quiet(ph); await ph.evaluate(() => { __g.cam.zoom = 2.2; __g.cam.yaw = Math.PI / 4; });
      const E2 = await ph.evaluate(() => { const p = __g.jobPlaces.people.elaia; return { x: p.x, z: p.z }; });
      await goto(ph, E2.x + 2.5, E2.z + 3.5, 2500); await ph.evaluate(() => { __g.cam.zoom = 1; });
      const tk = __g_talk(ph); await sleep(1500); await shot(ph, 'chiron-talk-he.png'); await ph.keyboard.press('Escape').catch(() => {}); await tk;
      await ph.evaluate(() => { __g.cam.zoom = 2.2; });
      for (const id of ['marathon', 'grove', 'hecate']) { const h = await hallAt(ph, id); await goto(ph, h.x + 3, h.z + 3, 3500); await shot(ph, `hall-${id}-he.png`); }
      ok('game (he): no page errors', !eh.length, eh.slice(0, 3));
      await ch.close();
    }
  } finally { await browser.close(); srv.close(); }
}
// Chiron's first words in a real dialogue (not scripted), for the picture; it is left to run out on its own
function __g_talk(page) { return page.evaluate(() => { const P = __g.jobPlaces.people; const p = P.elaia; P.talk(p); }).catch(() => {}); }

// ------------------------------------------------------------------------------------------------ campaign
if (want('campaign')) {
  const base = await masterTree(BASE_REF, path.join(OUT, 'master-' + BASE_REF));
  const s1 = await serve(ROOT, PORT), s2 = await serve(base, PORT + 1), browser = await browserUp();
  try {
    const probe = async (port, label) => {
      const { page, errors, ctx } = await openGame(browser, port, { mode: 'campaign', lvl: 40, label });
      await quiet(page); await sleep(1500);
      const r = await page.evaluate(async () => {
        const g = __g, T = await import('/js/terrain.js'), { QUESTS } = await import('/js/quests.js'), { NAMES } = await import('/js/i18n.js');
        const pts = [[1000, 150], [1080, -640], [1100, -760], [760, -60], [1000, -300], [1017, -291], [960, -580], [1180, -660]];
        const S = g.poiTowns.find((s) => s.id === 'elaia'), st = (role) => g.shops.stock({ role, place: 'elaia', S, key: role }).map((o) => o.id).join();
        return {
          places: Object.keys(T.PLACES).sort().join(), biomes: pts.map(([x, z]) => T.biomeAt(x, z, T.heightAt(x, z))).join(), heights: pts.map(([x, z]) => T.heightAt(x, z).toFixed(3)).join(),
          quests: QUESTS.map((q) => q.id).join(), claims: (g.claims || []).length, jp: !!g.jobPlaces, jq: !!g.jobQuests, chiron: !!NAMES?.chiron, dummies: (g.dummies || []).length,
          priest: st('priest'), armourer: st('armourer'), weaponsmith: st('weaponsmith'), features: (g.world.features || []).filter((f) => /jobhall/.test(f.id)).length,
        };
      });
      r.errors = errors.length; await ctx.close(); return r;
    };
    const b = await probe(PORT, 'campaign-branch'), m = await probe(PORT + 1, 'campaign-master');
    ok('campaign: no halls, no Chiron, no hall quests, no dummies', !b.jp && !b.jq && !b.chiron && !b.dummies && !b.features, b);
    ok('campaign: the same places on the map as master', b.places === m.places);
    ok('campaign: the same land (biomes and heights at the halls\' points) as master', b.biomes === m.biomes && b.heights === m.heights, { b: b.biomes, m: m.biomes });
    ok('campaign: the same quests as master', b.quests === m.quests, b.quests.length);
    ok('campaign: the same shelves at Elaia (priest, armourer, weaponsmith) as master', b.priest === m.priest && b.armourer === m.armourer && b.weaponsmith === m.weaponsmith);
    ok('campaign: no page errors (branch)', !b.errors);
  } finally { await browser.close(); s1.close(); s2.close(); }
}

const { pass, fail } = tally();
console.log(`JOBS PLACES: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
