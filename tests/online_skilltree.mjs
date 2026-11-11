// The online skills window built around the jobs (Roy 31.10, online/jobtree.js, online/jobtreeui.js) and the archer's arrows
// (online/jobs/archer_arrows.js), the mage's support tree in party play. Sections (node tests/online_skilltree.mjs [section...]):
//   data     every job skill in one category of its own job; allJobSkills (the staff's /skill); the mage's attack schools (fire,
//            ice) and its support tree (heals, blessings); the archer's categories
//   window   no job: no tree, only Dash and the line to choose a job; an archer: her line up to the job she has taken (panels83:
//            no job not taken yet, no other path), by categories, tier rows, states;
//            Switch Main to the second job: its tree; back: the main's; the campaign's window keeps its four trees
//   arrows   every reworked archer skill puts arrow meshes (arrowMesh, userData.kind 'arrow') in the scene when cast
//   party    the support mage's heals and blessings on herself and on a party member (the signed zone message), and the
//            member's side (the clamped message applied)
//   shots    1920x1080, en + he: jobless, the archer's tree, the mage's attack and support trees, after Switch Main (SHOTS=...)
//   staff    (Roy 2.11) a GM / an admin who knows every skill: the window lists them by profession (warrior, archer, rogue,
//            mage) and inside each by job (Job I Hoplite...; the mage's paths each under their label, then both paths), every
//            job skill once in its own profession and job, the skills of no profession last; he / es labels; a player's
//            window (no job: Dash; a job: its tabs) is unchanged; SHOTS_GM=dir: the GM window in English at 1920x1080
//   prof     (Roy r36) "write on every skill which profession it belongs to", and (Roy r37) "you can buy skills that aren't
//            your profession's, but it shows a note that it's not your skill and asks if you still want to buy": the rule
//            (jobtree.js profBlockCode, skillProf), the tags he/en/es ("General" for a skill of no job); every shop online
//            SELLS another profession's skill (the hall trainers, the trader) with a red tag, a note and a question (an in-game
//            dialog over the shop: "Buy anyway" / "Cancel", whose skill it is, he/en/es); bought, it is hers but locked (skillLock
//            'job'), off the bar, filed in her second job's kit when that is its profession, and listed in the skills window's
//            "Other professions" tab; before a profession a profession's skill is still refused; staff buy anything; the
//            skills window and the bar's tooltip show the tag; on Postgres (tests/sql/pg.mjs): a saved job kit keeps another
//            profession's skill, a GM keeps everything and may learn any (tests/cross_job_sql.mjs: the rest of the server).
//            SHOTS_PROF=dir: English 1920x1080 pictures (the tags; the question)
import { ok, tally, serve, browserUp, openGame, freshServer, quiet, sleep, SHOTS, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9873);
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 600000, polling: 100 }).catch(() => {}); };
const dark = (page) => page.evaluate(() => { const R = __g.R; if (!R.__render) { R.__render = R.render; R.render = () => {}; } });
const BENCH = `window.__B = (() => {
  const g = __g;
  const wear = async (weapon, off) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; for (const id of [weapon, off].filter(Boolean)) C.resolve(id);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon);
    if (off) { if (!H.gearOwned.includes(off)) H.gearOwned.push(off); H.wear(off); } p.wearGear(); return { style: H.W.style, off: H.gear.shield }; };
  const foe = (dist = 5, side = 0) => { const p = g.player, a = p.facing + side;
    const e = g.spawnEnemy('skeleton', p.pos.x + Math.sin(a) * dist, p.pos.z + Math.cos(a) * dist, { level: g.hero.level }); e.maxHp = e.hp = 1e9; e.keepOut = () => {}; e.state = 'stagger'; e.t = 1e9; e.petT = 0; return e; };
  // every arrow mesh in the scene now (arrowMesh tags its group)
  const arrows = () => { let n = 0; g.scene.traverse((o) => { if (o.userData?.kind === 'arrow' && o.visible !== false) n++; }); return n; };
  return { wear, foe, arrows };
})();`;
const road = (page) => page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); }); // (out on the road: in town spells keep the peace)
const job = (page, o) => freshServer(page, o).then(() => page.evaluate(() => { __g.jobs.refresh(); }));
const win = (page) => page.evaluate(async () => {
  const g = __g; if (!g.ui.skillsOpen) g.ui.onOpenSkills(); else g.ui.refreshSkills();
  for (let i = 0; i < 40 && !document.querySelector('#skillwin .snode'); i++) await new Promise((r) => setTimeout(r, 150));
  const w = document.getElementById('skillwin'); if (!w) return null;
  return {
    job: g.jobs.active, tabsHidden: w.querySelector('.sktabs').hidden, tabs: [...w.querySelectorAll('.sktab')].map((b) => ({ id: b.dataset.b, n: +(b.querySelector('small')?.textContent.split('/')[1] || 0) })),
    groups: [...w.querySelectorAll('.jtg')].map((x) => x.textContent).filter(Boolean), nodes: [...w.querySelectorAll('.snode')].map((b) => ({ id: b.dataset.id, cls: b.className })),
    none: w.querySelector('.jtnone')?.textContent || '', rows: [...w.querySelectorAll('.jtrow span')].map((s) => s.textContent), path: !!w.querySelector('.pseg'),
  };
});
const tab = (page, id) => page.evaluate(async (id) => { document.querySelector(`#skillwin .sktab[data-b="${id}"]`)?.click(); await new Promise((r) => setTimeout(r, 200)); return [...document.querySelectorAll('#skillwin .snode')].map((b) => b.dataset.id); }, id);

// ------------------------------------------------------------------------------------------------ data
if (want('data')) {
  const T = await import(pathToFileURL(path.join(ROOT, 'js/online/jobtree.js')).href);
  const { JOB_SKILLS } = await import(pathToFileURL(path.join(ROOT, 'js/online/jobskills.js')).href);
  ok('data: every job skill sits in exactly one category of its own job', T.validateJobTree().length === 0, T.validateJobTree().slice(0, 5));
  const all = T.allJobSkills();
  ok('data: allJobSkills lists every skill of every job once (the staff\'s /skill)', all.length === Object.keys(JOB_SKILLS).length && new Set(all).size === all.length, all.length);
  for (const j of T.JOB_IDS_TREE) {
    const b = T.jobTree(j), n = b.reduce((a, x) => a + x.nodes.length, 0);
    ok(`data: the ${j}'s tree holds its whole line (${n}) in ${b.length} categories, tiers 1-5 as rows`, n === T.jobLineSkills(j).length && b.length >= 4 && b.every((x) => x.nodes.every((m) => m.row === m.tier - 1)), b.map((x) => x.id + ':' + x.nodes.length));
  }
  const M = T.jobTree('mage'), ids = (c) => M.find((x) => x.id === c)?.nodes.map((n) => n.id) || [];
  ok('data: the mage attacks with fire AND ice (and lightning, arcane): Hecate\'s schools, each opened by a tier-1 spell', ['mag_fire', 'mag_ice', 'mag_storm', 'mag_arcane'].every((c) => M.find((x) => x.id === c)?.group === 'hecate' && ids(c).some((id) => JOB_SKILLS[id].tier === 1)), ['mag_fire', 'mag_ice', 'mag_storm', 'mag_arcane'].map((c) => ids(c).length));
  const sup = ['heal_mend', 'heal_bless', 'heal_light'];
  ok('data: the support mage is a whole tree of its own (Asclepius: healing, blessings & wards, radiance), tiers 1-5', sup.every((c) => M.find((x) => x.id === c)?.group === 'asclepius') && sup.reduce((a, c) => a + ids(c).length, 0) >= 33 && [1, 2, 3, 4, 5].every((t) => sup.some((c) => ids(c).some((id) => JOB_SKILLS[id].tier === t))), sup.map((c) => ids(c).length));
  ok('data: the support tree has heals (single, area, over time, revive) and party blessings (damage, defence, speed, cooldowns)',
    ['heal_asclepius_touch', 'heal_paean', 'heal_healing_spring', 'heal_breath_of_asclepius'].every((id) => ids('heal_mend').includes(id)) && ['heal_song_of_muse', 'heal_aegis', 'heal_winged_sandals', 'heal_gift_of_hebe', 'hera'].every((id) => ids('heal_bless').includes(id)));
  ok('data: the archer\'s categories (Marksman, Volleys, Hunter\'s Craft, Wind & Flight)', T.jobTree('archer').map((x) => x.id).join() === 'arc_marks,arc_volley,arc_hunt,arc_wind');
  ok('data: no job yet shows only the starting skill (Dash)', T.STARTER.join() === 'charge');
  const st = (id, o) => T.jobNodeState(id, { has: () => false, exists: () => true, ...o });
  ok('data: node states (ready / level / tier / path / learnt)', st('heal_aegis', { job: 'mage', tier: 2, path: 'asclepius', level: 60 }) === 'ready' && st('heal_aegis', { job: 'mage', tier: 2, path: 'asclepius', level: 41 }) === 'level'
    && st('heal_aegis', { job: 'mage', tier: 1, path: null, level: 60 }) === 'tier' && st('heal_aegis', { job: 'mage', tier: 2, path: 'hecate', level: 60 }) === 'path' && st('heal_aegis', { job: 'mage', tier: 2, path: 'asclepius', level: 60, has: () => true }) === 'learned');
}

// ------------------------------------------------------------------------------------------------ prof (Roy r36): the rule
if (want('prof')) {
  const T = await import(pathToFileURL(path.join(ROOT, 'js/online/jobtree.js')).href);
  const { JOB_SKILLS } = await import(pathToFileURL(path.join(ROOT, 'js/online/jobskills.js')).href);
  const B = (id, o) => T.profBlockCode(id, o);
  ok('prof: a skill of her profession -> free; another profession\'s -> otherProf; before a profession -> noJob; staff -> free; a general skill (no job) -> free for all',
    B('pierce', { job: 'warrior' }) === null && B('arc_double_shot', { job: 'warrior' }) === 'otherProf' && B('fireball', { job: 'rogue' }) === 'otherProf' && B('pierce', { job: null }) === 'noJob'
    && B('arc_double_shot', { job: 'warrior', staff: true }) === null && B('charge', { job: 'warrior' }) === null && B('charge', { job: null }) === null && !JOB_SKILLS.charge);
  ok('prof: skillProf names the job, the tier and the mage\'s path (null for a general skill)', JSON.stringify(T.skillProf('heal_aegis')) === JSON.stringify({ job: 'mage', tier: JOB_SKILLS.heal_aegis.tier, path: 'asclepius' }) && T.skillProf('charge') === null);
  ok('prof: the texts are in he / en / es ("General" for a skill of no profession)', ['general', 'tier', 'otherProf', 'noJob'].every((k) => T.PROF_TX[k].he && T.PROF_TX[k].en && T.PROF_TX[k].es && T.PROF_TX[k].he !== T.PROF_TX[k].en) && T.PROF_TX.general.en === 'General');
  if (!pgAvailable()) ok('prof sql: (skipped: no local Postgres server binaries or not root)', true);
  else {
    const pg = await startPg({ db: 'skill_prof' });
    ok('prof sql: every migration applies (20261122120000_cross_job_skills.sql among them)', pg.files.includes('20261122120000_cross_job_skills.sql'), pg.files.slice(-3));
    const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
    const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, u);
    const SRC = pg.q(`select skill_id || '|' || job || '|' || src || '|' || tier from private.job_skill_source`).map((l) => { const [id, job, src, tier] = l.split('|'); return { id, job, src, tier: +tier }; });
    const hall = (j) => SRC.filter((x) => x.job === j && (x.src === 'hall' || x.src === 'oath') && x.tier === 1).map((x) => x.id);
    const [hw, ha] = [hall('warrior')[0], hall('archer')[0]];
    const u = mkU('prof_p'), c = mkC(u, 'Prokne');
    pg.q(`update public.characters set level = 40, drachma = 900000, active_job = 'warrior', jobs = '{"warrior":{"level":40,"exp":0,"tier":1,"path":null}}' where id = '${c}'`);
    const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select rev, world, role from public.characters where id = '${id}') x`));
    const save = (id, uid, w) => pg.one(`select public.save_character_world('${id}', '${JSON.stringify(w).replace(/'/g, "''")}'::jsonb, ${row(id).rev})`, uid);
    const forged = { hero: { jobKit: { warrior: { skills: [hw, ha, 'charge'], slots: [hw, ha, null, null, null, null], ult: null }, none: { skills: [ha, 'charge'], slots: [] } } } };
    save(c, u, forged);
    const k = row(c).world.hero.jobKit;
    ok(`prof sql (r37): a warrior's saved kit keeps her own hall skill (${hw}), the general one (charge) and the archer's she bought (${ha}), on the bar too; the jobless kit is not judged`,
      JSON.stringify(k.warrior.skills) === JSON.stringify([hw, ha, 'charge']) && JSON.stringify(k.warrior.slots) === JSON.stringify([hw, ha, null, null, null, null]) && JSON.stringify(k.none.skills) === JSON.stringify([ha, 'charge']), k);
    const learn = (id, uid, s0) => pg.err(`select public.learn_job_skill('${id}', ${row(id).rev}, '${s0}')`, uid);
    const lesson = SRC.find((x) => x.job === 'archer' && x.src === 'priest' && x.tier === 1) || SRC.find((x) => x.job === 'archer' && ['lesson', 'priest'].includes(x.src));
    ok(`prof sql (r37): learn_job_skill judges another profession's skill (${lesson.id}, job ${lesson.tier}) by her standing in it (job 1): ${lesson.tier > 1 ? 'TIER_LOW' : 'no refusal for the profession'}`, lesson.tier > 1 ? learn(c, u, lesson.id) === 'TIER_LOW' : learn(c, u, lesson.id) !== 'JOB_NOT_ACTIVE');
    // a GM: keeps every job's skills in any kit, and may learn another job's (logged)
    const ug = mkU('prof_gm'), cg = mkC(ug, 'Aglaia');
    pg.q(`update public.characters set role = 'gm', level = 300, drachma = 90000000, active_job = 'warrior', jobs = '{"warrior":{"level":300,"exp":0,"tier":5,"path":null}}', world = '{"quests":{"done":[]}}' where id = '${cg}'`);
    pg.q(`insert into private.rt_active (account_id, character_id, at) values ('${ug}', '${cg}', now()) on conflict (account_id) do update set character_id = excluded.character_id, at = excluded.at`);
    save(cg, ug, forged);
    ok('prof sql: a GM\'s kit keeps another profession\'s skill', JSON.stringify(row(cg).world.hero.jobKit.warrior.skills) === JSON.stringify([hw, ha, 'charge']), row(cg).world.hero.jobKit.warrior);
    const gl = learn(cg, ug, lesson.id);
    ok(`prof sql: a GM learns another profession's skill (${lesson.id}: ${gl}), logged`, gl === 'NO_ERROR' && +pg.one(`select count(*) from private.admin_log where action = 'learn_job_skill_staff'`) >= 1, gl);
  }
}

const needBrowser = ['window', 'arrows', 'party', 'shots', 'staff', 'prof'].some(want);
if (needBrowser) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    // ---------------------------------------------------------------------------------------------- window
    if (want('window')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 40, w: 1280, h: 720, label: 'window' });
      await quiet(page); await dark(page);
      await job(page, { level: 40 });
      await page.evaluate(() => { const H = __g.hero; H.skills = ['charge']; H.slots = ['charge', null, null, null, null, null]; });
      const w0 = await win(page);
      ok('window: no job: no tree, no tabs, only Dash, and the line to choose a job', w0 && !w0.job && w0.tabsHidden && w0.nodes.length === 1 && w0.nodes[0].id === 'charge' && /st-learned/.test(w0.nodes[0].cls) && /Choose a job/.test(w0.none) && !w0.path, w0);
      await page.evaluate(() => __g.ui.closeSkills());
      await page.evaluate(() => { const H = __g.hero; H.level = 90; });
      await job(page, { level: 90, active: 'archer', jobs: { archer: { level: 90, exp: 0, tier: 3, path: null, alloc: {}, frac: 0 } } });
      await page.evaluate(() => { const H = __g.hero; H.skills = [...new Set([...H.skills, 'arc_double_shot', 'arc_piercing_arrow', 'arc_power_shot', 'spearrain'])]; __g.jobs.refresh(); });
      const w1 = await win(page);
      const total = w1.tabs.filter((x) => x.id !== 'common').reduce((a, x) => a + x.n, 0);
      // panels83 (Roy 11.11: "a job's skills appear after taking that job"): only the tiers she has taken (job 3 here)
      const { JOB_SKILLS: JS3 } = await import(pathToFileURL(path.join(ROOT, 'js/online/jobskills.js')).href);
      const taken3 = Object.values(JS3).filter((o) => o.job === 'archer' && o.tier <= 3).length;
      ok('window: an archer of job 3: her line up to job 3 only (no job 4-5 skill) by its categories, plus Common for Dash', w1.job === 'archer' && !w1.tabsHidden && total === taken3 && total < 45 && ['arc_marks', 'common'].every((id) => w1.tabs.some((x) => x.id === id)) && !w1.nodes.some((n) => JS3[n.id]?.tier > 3), { tabs: w1.tabs, taken3 });
      const marks = await tab(page, 'arc_marks'), w1b = await win(page);
      ok('window: Marksman: tier rows with their titles, only the three jobs she has taken (job 3 hers), learnt nodes, none of a job not taken', marks.includes('arc_double_shot') && w1b.rows.length === 3 && /Hunter/.test(w1b.rows[0]) && w1b.nodes.some((n) => /st-learned/.test(n.cls)) && !w1b.nodes.some((n) => /tier/.test(n.cls)), { rows: w1b.rows, cls: w1b.nodes.map((n) => n.id + ':' + n.cls.split(' ')[1]) });
      const hidden5 = await page.evaluate(() => !document.querySelector('#skillwin .snode[data-id="skill_072"]'));
      ok('window: a job-5 skill (not taken yet) is not in the window at all', hidden5);
      // Switch Main: the second job's tree, then back
      await page.evaluate(() => { const H = __g.hero; H.level = 90; });
      await job(page, { level: 90, active: 'archer', jobs: { archer: { level: 90, exp: 0, tier: 3, path: null, alloc: {}, frac: 0 }, mage: { level: 45, exp: 0, tier: 2, path: 'asclepius', alloc: {}, frac: 0 } } });
      const sw = await page.evaluate(async () => { const J = __g.jobs; J._lastSwitchReset?.(); const r = await J.switchMain({ instant: true }); return { ok: r?.ok, code: r?.code, active: J.active, path: J.path }; });
      const w2 = await win(page);
      ok('window: after Switch Main to the mage: the mage\'s tree (Hecate\'s attack schools and Asclepius\' support tree), not the archer\'s', sw.active === 'mage' && w2.job === 'mage' && w2.tabs.some((x) => x.id === 'heal_bless') && w2.tabs.some((x) => x.id === 'mag_fire') && !w2.tabs.some((x) => x.id === 'arc_marks') && w2.groups.length === 2, { sw, tabs: w2.tabs.map((x) => x.id), groups: w2.groups });
      const hec = await tab(page, 'mag_fire'), w2b = await win(page);
      ok('window: the mage on Asclepius\' path: Hecate\'s path spells are not shown (not her path), her own tier-1 fire is', !hec.includes('meteor') && hec.includes('fireball') && !w2b.nodes.some((n) => /st-path/.test(n.cls)), w2b.nodes.map((n) => n.id + ':' + n.cls.split(' ')[1]));
      await gwait(page, 11); // (SWITCH_CD)
      const back = await page.evaluate(async () => { const J = __g.jobs, r = await J.switchMain({ instant: true }); return { ok: r?.ok, code: r?.code, active: J.active, skills: __g.hero.skills.filter((s) => /arc_|spearrain/.test(s)).length }; });
      const w3 = await win(page);
      ok('window: back to the main (archer): its tree, and its learnt skills kept', back.active === 'archer' && w3.job === 'archer' && w3.tabs.some((x) => x.id === 'arc_marks') && back.skills >= 4, { back, tabs: w3.tabs.map((x) => x.id) });
      ok('window: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
      // the campaign keeps its own window (four trees and the Path of Ascent)
      const c = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, w: 1280, h: 720, label: 'campaign' });
      await quiet(c.page); await dark(c.page);
      const cw = await c.page.evaluate(async () => { __g.ui.onOpenSkills(); for (let i = 0; i < 40 && !document.querySelector('#skillwin .snode'); i++) await new Promise((r) => setTimeout(r, 150)); return { tabs: [...document.querySelectorAll('#skillwin .sktab')].map((b) => b.dataset.b), view: !!__g.ui.skillView, none: !!document.querySelector('#skillwin .jtnone') }; });
      ok('window: the campaign\'s window is unchanged (physical, mobility, area, support, path)', cw.tabs.join() === 'physical,mobility,area,support,path' && !cw.view && !cw.none, cw);
      await c.page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- staff
    if (want('staff')) {
      const big = !!process.env.SHOTS_GM;
      const { page, errors } = await openGame(browser, PORT, { lvl: 300, w: big ? 1920 : 1280, h: big ? 1080 : 720, label: 'staff' });
      await quiet(page); await dark(page);
      await job(page, { level: 300, active: 'warrior', jobs: { warrior: { level: 300, exp: 0, tier: 5, path: null, alloc: {}, frac: 0 } } });
      // a player first (the same character): her window is the warrior's tabs, as always
      const p0 = await win(page);
      ok('staff: a player (the warrior) keeps her tabbed job tree, no staff list', p0 && p0.job === 'warrior' && !p0.tabsHidden && p0.tabs.some((x) => x.id === 'war_blade') && await page.evaluate(() => !document.querySelector('#skillwin .stsec')), p0?.tabs);
      await page.evaluate(() => __g.ui.closeSkills());
      // she becomes a GM and learns everything (/skill's page side: every skill of SKILLS)
      await page.evaluate(async () => { const R = await import('/js/online/staffrole.js'), { SKILLS } = await import('/js/weapons.js'); R.setStaffRole('gm'); const H = __g.hero; for (const id of Object.keys(SKILLS)) if (!H.skills.includes(id)) H.learn(id); __g.jobs.refresh(); });
      const list = () => page.evaluate(async () => {
        const g = __g; if (!g.ui.skillsOpen) g.ui.onOpenSkills(); else g.ui.refreshSkills();
        for (let i = 0; i < 40 && !document.querySelector('#skillwin .stsec'); i++) await new Promise((r) => setTimeout(r, 150));
        const w = document.getElementById('skillwin'); if (!w) return null;
        return {
          tabsHidden: w.querySelector('.sktabs').hidden, note: w.querySelector('.stfnote')?.textContent || '',
          secs: [...w.querySelectorAll('.stsec')].map((S) => ({ id: S.dataset.sec, name: S.querySelector('.stph b').textContent, subs: [...S.querySelectorAll('.stsub')].map((x) => x.textContent),
            runs: [...S.querySelectorAll('.strun')].map((r) => ({ key: r.dataset.run, head: r.querySelector('.strh span')?.textContent || '', ids: [...r.querySelectorAll('.snode')].map((b) => b.dataset.id) })) })),
          learnt: w.querySelectorAll('.snode.st-learned').length, nodes: w.querySelectorAll('.snode').length,
        };
      });
      const L = await list();
      const { JOB_SKILLS } = await import(pathToFileURL(path.join(ROOT, 'js/online/jobskills.js')).href);
      const ids = L?.secs.flatMap((S) => S.runs.flatMap((r) => r.ids)) || [];
      ok('staff: the GM\'s window is one list, no tabs: Warrior, Archer, Rogue, Mage, then the skills of no profession last', L && L.tabsHidden && L.secs.map((S) => S.id).join() === 'warrior,archer,rogue,mage,general' && L.secs.map((S) => S.name).slice(0, 4).join() === 'Warrior,Archer,Rogue,Mage' && /every skill, by profession/.test(L.note), L?.secs.map((S) => S.id + ':' + S.name));
      ok('staff: every job skill shown exactly once', ids.length === new Set(ids).size && Object.keys(JOB_SKILLS).every((id) => ids.includes(id)), { shown: ids.length, jobSkills: Object.keys(JOB_SKILLS).length });
      const misplaced = L.secs.filter((S) => S.id !== 'general').flatMap((S) => S.runs.flatMap((r) => r.ids.filter((id) => { const ov = JOB_SKILLS[id]; const t = +(/_(\d)$/.exec(r.key)?.[1] || 0), p = /hecate|asclepius/.exec(r.key)?.[0] || null;
        return !ov || ov.job !== S.id || (r.key === 'mage_both' ? ov.tier < 2 || ov.path : ov.tier !== t || (ov.path || null) !== p); }).map((id) => `${S.id}/${r.key}/${id}`)));
      ok('staff: each skill sits in its own profession and its own job (tier, and the mage\'s path)', !misplaced.length, misplaced.slice(0, 8));
      const W = L.secs.find((S) => S.id === 'warrior'), M = L.secs.find((S) => S.id === 'mage'), G = L.secs.find((S) => S.id === 'general');
      ok('staff: the warrior\'s jobs in order, each named (Job I · Hoplite ... Job V · Heir of Heracles)', W.runs.map((r) => r.key).join() === 'warrior_1,warrior_2,warrior_3,warrior_4,warrior_5' && /^Job I · Hoplite$/.test(W.runs[0].head) && /^Job V · Heir of Heracles$/.test(W.runs[4].head), W.runs.map((r) => r.head));
      ok('staff: the mage: Acolyte, then Hecate\'s path (Magos...), then Asclepius\' (Healer...), then both paths', M.runs[0].key === 'mage_1' && /Acolyte of Hecate/.test(M.runs[0].head) && M.subs.length === 2 && /Hecate/.test(M.subs[0]) && /Asclepius/.test(M.subs[1])
        && M.runs.find((r) => r.key === 'mage_hecate_2')?.head.endsWith('Magos') && M.runs.find((r) => r.key === 'mage_asclepius_2')?.head.endsWith('Healer') && M.runs[M.runs.length - 1].key === 'mage_both' && /Both paths/.test(M.runs[M.runs.length - 1].head), { runs: M.runs.map((r) => r.head), subs: M.subs });
      ok('staff: the last group holds only skills of no job (the game\'s general ones), Dash among them', G && G.runs.length === 1 && G.runs[0].ids.length > 0 && G.runs[0].ids.every((id) => !JOB_SKILLS[id]) && G.runs[0].ids.includes('charge') && /no profession/.test(G.name), { n: G?.runs[0].ids.length, name: G?.name });
      ok('staff: what she knows reads learnt', L.learnt > 150, { learnt: L.learnt, nodes: L.nodes });
      const det = await page.evaluate(async () => { document.querySelector('#skillwin .snode[data-id="impale"]')?.click(); await new Promise((r) => setTimeout(r, 200)); return document.querySelector('#skillwin .skdet')?.textContent.replace(/\s+/g, ' '); });
      ok('staff: a skill\'s detail names its profession and its job', /Warrior/.test(det) && /Job II · Myrmidon/.test(det), det?.slice(0, 240));
      // the labels in Hebrew and Spanish (the layout stays left to right)
      for (const [lang, prof, gen] of [['he', 'לוחמת', 'בלי מקצוע'], ['es', 'Guerrera', 'sin profesión']]) {
        const r = await page.evaluate(async (lang) => { const I = await import('/js/i18n.js'); I.setLang?.(lang); __g.ui.refreshSkills(); await new Promise((r) => setTimeout(r, 250));
          const w = document.getElementById('skillwin'); return { names: [...w.querySelectorAll('.stsec .stph b')].map((b) => b.textContent), dir: getComputedStyle(w.querySelector('.tgrid')).direction, head: w.querySelector('.strh span')?.textContent }; }, lang);
        ok(`staff: ${lang} labels (${r.names[0]} · ${r.names[4]}), the list still laid out left to right`, r.names[0] === prof && r.names[4]?.includes(gen) && r.dir === 'ltr' && !!r.head, r);
      }
      await page.evaluate(async () => { const I = await import('/js/i18n.js'); I.setLang?.('en'); __g.ui.refreshSkills(); });
      if (big) {
        const out = process.env.SHOTS_GM; await mkdir(out, { recursive: true }).catch(() => {});
        const lit = () => page.evaluate(() => { const R = __g.R; if (R.__render) { R.render = R.__render; delete R.__render; } });
        await lit(); await sleep(600);
        const snap = async (name, sec, off = 0) => { await page.evaluate(async ([sec, off]) => { const t = document.querySelector('#skillwin .sktree'), s = sec && document.querySelector(`#skillwin .stsec[data-sec="${sec}"]`); t.scrollTop = s ? s.offsetTop - t.offsetTop + off : 0; await new Promise((r) => setTimeout(r, 300)); }, [sec, off]);
          try { await writeFile(path.join(out, name), await page.screenshot({ timeout: 300000 })); console.log('      shot', name); } catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 120) + ')'); } };
        await snap('gm_skills_top.png', null);
        await snap('gm_skills_rogue_mage.png', 'mage', -330);
        await snap('gm_skills_mage_general.png', 'general', -330);
      }
      // no longer staff: the player's window is back (the warrior's tabs)
      await page.evaluate(async () => { const R = await import('/js/online/staffrole.js'); R.setStaffRole(null); __g.ui.closeSkills(); });
      const p1 = await win(page);
      ok('staff: back to a player: the warrior\'s tabbed tree again, no staff list', p1 && !p1.tabsHidden && p1.tabs.some((x) => x.id === 'war_blade') && await page.evaluate(() => !document.querySelector('#skillwin .stsec')), p1?.tabs);
      ok('staff: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- arrows
    if (want('arrows')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 260, w: 480, h: 270, label: 'arrows' });
      await quiet(page); await dark(page); await page.addScriptTag({ content: BENCH });
      await page.evaluate(() => { __g.hero.level = 260; });
      await freshServer(page, { level: 260, active: 'archer', jobs: { archer: { level: 260, exp: 0, tier: 5, path: null, alloc: { dex: 0 }, frac: 0 } } });
      await road(page); await gwait(page, .5);
      const set = await page.evaluate(async () => { const g = __g, C = await import('/js/catalog.js'), b = g.jobArms.baseAtLevel('bow', 260), bow = C.makeId(b, 260, 0), arrows = g.jobArms.namedId('arc_bronze_arrows'); await window.__B.wear(bow, arrows); g.jobs.refresh(); g.jobArcher.refresh(); return { arrowsOn: g.jobs.arrowsOn?.(), style: g.hero.W.style }; });
      const IDS = ['chain', 'arc_caltrops', 'arc_eagle_eye', 'arc_artemis_hound', 'arc_laurel_wreath', 'arc_sirius_strike', 'arc_star_mark', 'skill_006', 'skill_080', 'skill_084', 'skill_011', 'skill_023', 'skill_039', 'skill_062', 'skill_056', 'arc_power_shot', 'spearrain', 'zephyr'];
      const res = {};
      for (const id of IDS) {
        await page.evaluate(() => { const g = __g; for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0; g.skillCore?.kit?.clear?.(); window.__B.foe(6); window.__B.foe(7, .4); });
        const r = await page.evaluate(async (id) => {
          const g = __g, H = g.hero, p = g.player; if (!H.skills.includes(id)) H.skills.push(id); H.cds = {}; H.mp = H.maxMp; p.skillT = -1; p.lift = 0;
          const lock = g.jobs.skillLock(id); let cast = g.castSkillId(id);
          for (let k = 0; k < 20 && cast === false; k++) { await new Promise((r) => setTimeout(r, 250)); H.cds = {}; p.skillT = -1; cast = g.castSkillId(id); }
          let peak = 0; const t0 = performance.now(); while (performance.now() - t0 < 4000) { peak = Math.max(peak, window.__B.arrows()); if (peak) break; await new Promise((r) => setTimeout(r, 30)); }
          return { cast, lock, peak, name: H && (await import('/js/i18n.js')).t(g.skillName?.(id) || (await import('/js/weapons.js')).SKILLS[id]?.name) };
        }, id);
        res[id] = r; await gwait(page, 1.6);
      }
      const miss = IDS.filter((id) => !(res[id].peak > 0));
      ok(`arrows: every reworked archer skill looses arrow meshes when cast (${IDS.length} skills)`, set.arrowsOn && !miss.length, { miss: miss.map((id) => [id, res[id]]), set });
      const names = await page.evaluate(async () => { const { SKILLS } = await import('/js/weapons.js'); return ['zephyr', 'chain', 'arc_caltrops', 'skill_080'].map((id) => SKILLS[id].name.en + ' | ' + SKILLS[id].name.es); });
      ok('arrows: the reworked names say arrow (en / es)', names.every((n) => /Arrow/.test(n) && /Flecha/i.test(n)), names);
      ok('arrows: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
      // the campaign's Zephyr's Gust and Chain Lightning keep their names
      const c = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, w: 480, h: 270, label: 'campaign-arrows' });
      const cn = await c.page.evaluate(async () => { const { SKILLS } = await import('/js/weapons.js'); return [SKILLS.zephyr.name.en, SKILLS.chain.name.en]; });
      ok('arrows: the campaign\'s Zephyr\'s Gust and Chain Lightning are unchanged', cn.join() === "Zephyr's Gust,Chain Lightning", cn);
      await c.page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- party
    if (want('party')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 60, w: 480, h: 270, label: 'party' });
      await quiet(page); await dark(page); await page.addScriptTag({ content: BENCH });
      await page.evaluate(() => { __g.hero.level = 60; });
      await freshServer(page, { level: 60, active: 'mage', alloc: { int: 600, vit: 60 }, jobs: { mage: { level: 60, exp: 0, tier: 2, path: 'asclepius', alloc: { int: 600, vit: 60 }, frac: 0 } } });
      await road(page); await gwait(page, .5);
      await page.evaluate(async () => { const g = __g, C = await import('/js/catalog.js'), b = g.jobArms.baseAtLevel('staff', 60); await window.__B.wear(C.makeId(b, 60, 0)); g.jobs.refresh(); g.mage.refresh(true); });
      // a party member 4 m away at half health (realtime.js's view of her), and the zone channel caught
      await page.evaluate(async () => {
        const { rt } = await import('/js/online/realtime.js'), p = __g.player; window.__sent = [];
        Object.defineProperty(rt, 'status', { configurable: true, get: () => 'on' });
        rt.myState = () => ({ character_id: 'me', party_id: 'P1', zone: null }); rt.meId = () => 'me';
        rt.players = () => new Map([['peer1', { character_id: 'peer1', party_id: 'P1', name: 'Ally', x: p.pos.x + 4, z: p.pos.z, hp: 50, maxHp: 100 }]]);
        rt.sendZone = async (ev, m) => { window.__sent.push({ ev, ...m }); };
      });
      const cast = async (id, selfHp = 1) => page.evaluate(async ([id, selfHp]) => {
        const g = __g, H = g.hero, p = g.player; if (!H.skills.includes(id)) H.skills.push(id); g.mage.refresh(true); H.cds = {}; H.mp = H.maxMp; p.skillT = -1; H.hp = H.maxHp * selfHp; window.__sent.length = 0;
        window.__hp0 = H.hp; window.__temp0 = JSON.stringify(H.temp || {});
        let cast = g.castSkillId(id); for (let k = 0; k < 20 && cast === false; k++) { await new Promise((r) => setTimeout(r, 250)); H.cds = {}; p.skillT = -1; cast = g.castSkillId(id); }
        return { cast, lock: g.jobs.skillLock(id), inTown: !!g.inTown?.() };
      }, [id, selfHp]);
      const after = () => page.evaluate(() => ({ sent: window.__sent.map((m) => ({ ev: m.ev, to: m.to, k: m.k, pct: m.pct, id: m.id, speed: m.speed, power: m.power })), self: __g.hero.hp - window.__hp0, temp: __g.hero.temp, shield: __g.mageAllies.shieldLeft() }));
      // heal: the most wounded (the member at 50%) gets it, through the zone channel
      const c1 = await cast('heal_asclepius_touch', 1); await gwait(page, 1.2); const a1 = await after();
      ok('party: Asclepius\' Touch on the most wounded party member: a heal message to that member', c1.cast !== false && a1.sent.some((m) => m.ev === 'jb' && m.to === 'peer1' && (m.k === 'heal' || m.k === 'hot')), { c1, a1 });
      // the same heal on herself when she is the most wounded
      const c2 = await cast('heal_asclepius_touch', .2); await gwait(page, 1.2); const a2 = await after();
      ok('party: Asclepius\' Touch on herself when she is the most wounded', a2.self > 0, { c2, self: a2.self });
      // party blessing: Winged Sandals (speed) on her and the member
      const c3 = await cast('heal_winged_sandals', 1); await gwait(page, 1.2); const a3 = await after();
      ok('party: Winged Sandals blesses herself (speed) and sends the blessing to the member', (a3.temp?.speed || 0) > 0 && a3.sent.some((m) => m.to === 'peer1' && m.k === 'buff'), { c3, temp: a3.temp, sent: a3.sent });
      // a ward: Athena's Aegis on the most wounded (the member)
      const c4 = await cast('heal_aegis', 1); await gwait(page, 1); const a4 = await after();
      ok('party: Athena\'s Aegis shields the most wounded party member', a4.sent.some((m) => m.to === 'peer1' && m.k === 'shield'), { c4, sent: a4.sent });
      // the member's side: the message applied (and clamped) as a party member's
      const recv = await page.evaluate(() => { const g = __g, H = g.hero, A = g.mageAllies; H.hp = H.maxHp * .5; const h0 = H.hp; A._recv({ k: 'heal', pct: .2 }); const healed = (H.hp - h0) / H.maxHp; A._recv({ k: 'buff', id: 'heal_song_of_muse', power: 9, time: 5 }); return { healed, power: H.temp?.power || 0, base: H.stats.power }; });
      ok('party: on the member\'s page the heal and the blessing apply (the blessing clamped to +50%)', recv.healed > .19 && recv.power > 0 && recv.power <= recv.base * .51 + 1e-6, recv);
      ok('party: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- prof (Roy r36): the game
    if (want('prof')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 40, label: 'prof' });
      await quiet(page); await dark(page);
      const W = { level: 40, active: 'warrior', jobs: { warrior: { level: 40, exp: 0, tier: 1, path: null, alloc: {}, frac: 0 } } };
      await job(page, W);
      const shop = await page.evaluate(async () => {
        const g = __g, H = g.hero, ppl = g.jobPlaces.people.list, npc = (k) => ppl.find((p) => p.key === k).shop; H.items.drachma = 1e7;
        H.skills = H.skills.filter((s) => g.skillEcon.source(s)?.src !== 'hall');
        const tag = (o) => o.prof?.en || '';
        const arc = g.shops.stock(npc('iphigenia')).filter((o) => o.kind === 'skill'), war = g.shops.stock(npc('enyo')).filter((o) => o.kind === 'skill');
        const pick = arc.find((o) => o.can), d0 = H.count('drachma'), r = pick && g.shops.buy(npc('iphigenia'), pick.key);
        const after = pick && { has: H.skills.includes(pick.id), paid: d0 - H.count('drachma'), price: pick.price[0].n, onBar: H.slots.includes(pick.id), lock: g.jobs.skillLock(pick.id), owned: !!g.shops.stock(npc('iphigenia')).find((o) => o.id === pick.id)?.owned };
        const mine = war.find((o) => o.can), r2 = mine && g.shops.buy(npc('enyo'), mine.key);
        // a stand-in trader (the one shop that sells skills of any job for relics): its skill offers follow the same rule
        let trader = null; try { H.items.relic = 99; const t = g.shops.stock({ role: 'trader', place: 'prof_test', key: 'trader', S: { cx: 0, cz: 0 } }).filter((o) => o.kind === 'skill'); trader = t.map((o) => ({ id: o.id, can: o.can, other: o.profOther || null, blocked: o.profBlocked || null, ask: !!o.confirm, owned: !!o.owned, tag: tag(o) })); } catch (e) { trader = String(e.message); }
        // staff buy anything (a GM: staffrole.js), with no question
        const SR = await import('/js/online/staffrole.js'); SR.setStaffRole('gm');
        const staffArc = g.shops.stock(npc('iphigenia')).filter((o) => o.kind === 'skill');
        SR.setStaffRole(null);
        // the outfitter: a job piece above level 10 carries its stat requirements
        const lyk = g.shops.stock(npc('lykos')).filter((o) => (o.kind === 'weapon' || o.kind === 'gear') && o.reqs?.length);
        return {
          arc: arc.map((o) => ({ id: o.id, can: o.can, tier: o.tier, other: o.profOther, blocked: o.profBlocked || null, note: o.note?.en, ask: o.confirm && { t: o.confirm.title.en, en: o.confirm.text.en, he: o.confirm.text.he, es: o.confirm.text.es, yes: o.confirm.yes.en }, tag: tag(o), he: o.prof?.he, es: o.prof?.es })),
          war: war.map((o) => ({ id: o.id, can: o.can, tag: tag(o), ask: !!o.confirm })),
          r: !!r, pick: pick?.id, after, mine: mine?.id, r2: !!r2, has2: !!mine && H.skills.includes(mine.id), trader, staffBlocked: staffArc.filter((o) => o.profBlocked || o.profOther).length, staffCan: staffArc.some((o) => o.can), staffAsk: staffArc.some((o) => o.confirm),
          lyk: lyk.slice(0, 3).map((o) => ({ id: o.id, reqs: o.reqs })),
        };
      });
      const t1 = shop.arc.filter((o) => o.tier === 1);
      ok('prof (r37): a warrior at the archer\'s trainer: each skill tagged "Archer · Job N", marked another profession\'s (red), noted "not of your profession (you can still buy it)"', shop.arc.length > 3 && shop.arc.every((o) => o.other === 'otherProf' && !o.blocked && /^Archer · Job [IV]+/.test(o.tag)) && t1.every((o) => /not of your profession/.test(o.note || '')), shop.arc.slice(0, 3));
      ok('prof (r37): its job-1 skills CAN be bought (her standing in the archer\'s line: job 1); its higher ones wait for that job ("Needs job 2")', t1.length > 0 && t1.every((o) => o.can) && shop.arc.filter((o) => o.tier > 1).every((o) => o.can === false), shop.arc.map((o) => [o.id, o.tier, o.can]));
      const q0 = t1[0]?.ask;
      ok('prof (r37): each carries the question: "Another profession\'s skill" / "<skill> is a skill of the Archer profession, not of yours (Warrior) ... Buy it anyway?" / "Buy anyway"', t1.every((o) => o.ask) && q0.t === "Another profession's skill" && /is a skill of the Archer profession, not of yours \(Warrior\)/.test(q0.en) && /Buy it anyway\?$/.test(q0.en) && q0.yes === 'Buy anyway', q0);
      ok('prof (r37): the question in Hebrew and Spanish too (the job names by her body: קשתית / Arquera)', /קשתית/.test(q0.he) && /לקנות בכל זאת\?$/.test(q0.he) && /Arquera/.test(q0.es) && /¿Comprarla de todos modos\?$/.test(q0.es), { he: q0.he, es: q0.es });
      ok('prof: the tag in Hebrew and Spanish too (the job\'s names: קשתית / Arquera)', shop.arc.every((o) => /קשתית/.test(o.he || '') && /^Arquera · Trabajo/.test(o.es || '')), shop.arc[0]);
      ok(`prof (r37): buy() sells it (${shop.pick}): learnt, paid its price, owned in the list`, shop.r && shop.after?.has && shop.after.paid === shop.after.price && shop.after.owned, shop.after);
      ok('prof (r37): bought, it is locked for a warrior (skillLock \'job\') and takes no place on her bar', shop.after?.lock === 'job' && !shop.after.onBar, shop.after);
      ok('prof: her own trainer\'s skills are tagged "Warrior · Job I · Hoplite", ask nothing, and one is bought as before', shop.war.length > 3 && shop.war.every((o) => /^Warrior · Job [IV]+/.test(o.tag) && !o.ask) && shop.war.some((o) => /^Warrior · Job I · Hoplite$/.test(o.tag)) && shop.r2 && shop.has2, { war: shop.war.slice(0, 3), mine: shop.mine });
      ok('prof (r37): the trader\'s skills follow the rule too (tagged; another profession\'s ask first, none refused for it)', Array.isArray(shop.trader) && shop.trader.every((o) => o.tag && !o.blocked && (o.other !== 'otherProf' || o.ask || o.owned)), shop.trader);
      ok('prof: staff (a GM) buy any profession\'s skill: nothing marked, nothing asked', shop.staffBlocked === 0 && shop.staffCan && !shop.staffAsk, { blocked: shop.staffBlocked, can: shop.staffCan });
      ok('prof (Roy r36): Lykos\' warrior pieces above level 10 show their STR / DEX requirements', shop.lyk.length > 0 && shop.lyk.every((o) => o.reqs.some((x) => x.stat === 'str' && x.role === 'primary') && o.reqs.every((x) => typeof x.ok === 'boolean')), shop.lyk);
      // the shop window: Buy on another profession's skill opens the in-game question; Cancel buys nothing, "Buy anyway" buys it
      const ui = await page.evaluate(async () => {
        const g = __g, H = g.hero, n = g.jobPlaces.people.list.find((p) => p.key === 'iphigenia').shop, w8 = (ms) => new Promise((r) => setTimeout(r, ms));
        H.items.drachma = 1e7;
        const o = g.shops.stock(n).find((x) => x.kind === 'skill' && x.can && !x.owned); if (!o) return { none: true };
        const shut = g.ui.openShop(g.shops.state(n), { onBuy: (k) => g.shops.buy(n, k) }); await w8(300);
        const btn = () => document.querySelector(`#shop .buy[data-k="${o.key}"]`);
        btn().click(); await w8(550);
        const ask = document.querySelector('#shop .shopask'), q = ask && { role: ask.getAttribute('role'), title: ask.querySelector('h3')?.textContent, text: ask.querySelector('p')?.textContent, yes: ask.querySelector('.yes')?.textContent, no: ask.querySelector('.no')?.textContent, focus: document.activeElement?.className || '' };
        const d0 = H.count('drachma');
        document.querySelector('#shop .shopask .no').click(); await w8(200);
        const afterNo = { has: H.skills.includes(o.id), paid: d0 - H.count('drachma'), ask: !!document.querySelector('#shop .shopask'), open: !!document.querySelector('#shop') };
        // Escape closes the question, not the shop
        btn().click(); await w8(550);
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); await w8(200);
        const afterEsc = { ask: !!document.querySelector('#shop .shopask'), open: !!document.querySelector('#shop'), has: H.skills.includes(o.id) };
        btn().click(); await w8(550);
        document.querySelector('#shop .shopask .yes').click(); await w8(400);
        const afterYes = { has: H.skills.includes(o.id), paid: d0 - H.count('drachma'), price: o.price[0].n, owned: /Owned/.test(btn()?.textContent || '') };
        g.ui.closeShop?.(); await shut;
        return { id: o.id, q, afterNo, afterEsc, afterYes };
      });
      ok('prof (r37): Buy opens the in-game question over the shop (an alertdialog, not window.confirm), "Cancel" focused first', ui.q?.role === 'alertdialog' && ui.q.title === "Another profession's skill" && /not of yours/.test(ui.q.text) && ui.q.yes === 'Buy anyway' && ui.q.no === 'Cancel' && /\bno\b/.test(ui.q.focus), ui);
      ok('prof (r37): Cancel: nothing bought, nothing paid, the shop stays open', ui.afterNo && !ui.afterNo.has && ui.afterNo.paid === 0 && !ui.afterNo.ask && ui.afterNo.open, ui.afterNo);
      ok('prof (r37): Escape closes the question only (the shop stays), nothing bought', ui.afterEsc && !ui.afterEsc.ask && ui.afterEsc.open && !ui.afterEsc.has, ui.afterEsc);
      ok('prof (r37): "Buy anyway": learnt and paid, the offer shows Owned', ui.afterYes?.has && ui.afterYes.paid === ui.afterYes.price && ui.afterYes.owned, ui.afterYes);
      // the skills window (r37: an "Other professions" tab listed them; panels83: no longer shown)
      const ow = await page.evaluate(async (ids) => {
        const g = __g; if (!g.ui.skillsOpen) g.ui.onOpenSkills(); else g.ui.refreshSkills();
        for (let i = 0; i < 40 && !document.querySelector('#skillwin .snode'); i++) await new Promise((r) => setTimeout(r, 150));
        const tabEl = document.querySelector('#skillwin .sktab[data-b="otherprof"]'); tabEl?.click(); await new Promise((r) => setTimeout(r, 250));
        const nodes = [...document.querySelectorAll('#skillwin .snode')].map((b) => ({ id: b.dataset.id, cls: b.className, label: b.getAttribute('aria-label') }));
        document.querySelector('#skillwin .sktab')?.click(); await new Promise((r) => setTimeout(r, 200)); // (back on her own first tab)
        g.ui.closeSkills?.();
        return { tab: tabEl?.textContent || null, nodes, mine: nodes.filter((n) => ids.includes(n.id)), n: nodes.length };
      }, [shop.pick, ui.id]);
      // panels83 (Roy 11.11: "don't show skills that don't belong to the current job"): no "Other professions" tab any more;
      // the bought skills stay hers (still locked, as before)
      ok('prof: the skills window shows no "Other professions" tab (panels83), the bought skills stay hers', !ow.tab && ow.mine.length === 0 && await page.evaluate((ids) => ids.every((id) => __g.hero.skills.includes(id)), [shop.pick, ui.id]), { tab: ow.tab, mine: ow.mine, n: ow.n });
      // jobless: a profession's skill cannot be bought before a profession
      await job(page, { level: 40 });
      const nj = await page.evaluate(() => { const g = __g, n = g.jobPlaces.people.list.find((p) => p.key === 'enyo').shop; return g.shops.stock(n).filter((o) => o.kind === 'skill').map((o) => ({ can: o.can, blocked: o.profBlocked })); });
      ok('prof: no profession yet: a warrior skill is refused (noJob)', nj.length > 0 && nj.every((o) => o.can === false && o.blocked === 'noJob'), nj.slice(0, 2));
      // the skills window and the bar's tooltip carry the tag
      await job(page, W);
      const sw = await page.evaluate(async () => {
        const g = __g, H = g.hero; H.skills = [...new Set(['charge', 'pierce', ...H.skills])]; H.slots = ['pierce', 'charge', null, null, null, null];
        if (!g.ui.skillsOpen) g.ui.onOpenSkills(); else g.ui.refreshSkills();
        for (let i = 0; i < 40 && !document.querySelector('#skillwin .snode'); i++) await new Promise((r) => setTimeout(r, 150));
        document.querySelector('#skillwin .snode[data-id="pierce"]')?.click(); await new Promise((r) => setTimeout(r, 300));
        const det = document.querySelector('#skillwin .skdet .proftag')?.textContent || '';
        g.ui.closeSkills?.();
        return { det, bar: g.ui.skillProfTag('pierce'), gen: g.ui.skillProfTag('charge') };
      });
      ok('prof: the skills window\'s detail shows the profession tag ("Warrior · Job I · Hoplite")', /^Warrior · Job I/.test(sw.det), sw);
      ok('prof: the skill bar\'s tooltip tag; a skill of no profession says "General"', /^Warrior · Job I/.test(sw.bar) && sw.gen === 'General', sw);
      ok('prof: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
      // the picture (SHOTS_PROF=dir): a warrior at the archer's trainer, her own skill's tag in the skills window beside it
      if (process.env.SHOTS_PROF) {
        const out = process.env.SHOTS_PROF; await mkdir(out, { recursive: true }).catch(() => {});
        const { page: pp } = await openGame(browser, PORT, { lvl: 40, w: 1920, h: 1080, label: 'prof-shot', lang: 'en' });
        try {
          await quiet(pp); await gwait(pp, 1);
          await job(pp, W);
          await pp.evaluate(async () => {
            const g = __g, H = g.hero; H.items.drachma = 250000; H.skills = ['charge', 'pierce', 'bluearc']; H.slots = ['pierce', 'bluearc', 'charge', null, null, null];
            g.ui.onOpenSkills(); for (let i = 0; i < 40 && !document.querySelector('#skillwin .snode'); i++) await new Promise((r) => setTimeout(r, 150));
            document.querySelector('#skillwin .snode[data-id="pierce"]')?.click();
            const n = g.jobPlaces.people.list.find((p) => p.key === 'iphigenia').shop;
            g.ui.openShop(g.shops.state(n), { onBuy: (k) => g.shops.buy(n, k) });
            await new Promise((r) => setTimeout(r, 600));
            // side by side: the skills window to the left, the trainer's scroll to the right (both are dragged windows)
            const sk = document.getElementById('skillwin'), sc = document.querySelector('#shop .qscroll');
            if (sk) { sk.style.left = '16px'; sk.style.top = '60px'; sk.style.width = '1000px'; sk.style.height = '960px'; sk.style.transform = 'none'; }
            if (sc) { sc.style.position = 'fixed'; sc.style.left = '1040px'; sc.style.top = '40px'; sc.style.transform = 'none'; }
          });
          await sleep(2500);
          const b = await pp.screenshot({ timeout: 300000 }); await writeFile(path.join(out, 'en_skill_profession.png'), b); console.log('      shot en_skill_profession.png');
          // r37: Buy on the archer's skill: the question over the shop
          await pp.evaluate(async () => { const b = [...document.querySelectorAll('#shop .buy')].find((x) => !x.disabled); b?.scrollIntoView({ block: 'center' }); b?.click(); await new Promise((r) => setTimeout(r, 500)); });
          await sleep(1200);
          const b2 = await pp.screenshot({ timeout: 300000 }); await writeFile(path.join(out, 'en_skill_other_profession_ask.png'), b2); console.log('      shot en_skill_other_profession_ask.png');
        } catch (e) { console.log('      (prof shot', String(e.message).slice(0, 120) + ')'); }
        await pp.context().close().catch(() => {});
      }
    }

    // ---------------------------------------------------------------------------------------------- shots
    if (want('shots')) {
      const out = process.env.SHOTS_TREE || path.join(SHOTS, 'skilltree');
      await mkdir(out, { recursive: true }).catch(() => {});
      const save = async (page, name) => { try { const b = await page.screenshot({ timeout: 300000 }); await writeFile(path.join(out, name), b, { flag: out.startsWith('/mnt/') ? 'wx' : 'w' }); console.log('      shot', name); } catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 120) + ')'); } };
      // (a fresh page for each picture group: a 1920x1080 page on a loaded machine does not last long; the world is drawn only
      // for the picture itself)
      const lit = (page) => page.evaluate(() => { const R = __g.R; if (R.__render) { R.render = R.__render; delete R.__render; } });
      const langs = (process.env.SHOT_LANGS || 'en,he').split(',');
      // a page per picture (a second picture on the same page crashed it here), set up from scratch (the archer's line, then Switch Main to the mage on Asclepius' path)
      const archerUp = async (page, mpath = 'asclepius') => {
        await page.addScriptTag({ content: BENCH });
        await page.evaluate(() => { __g.hero.level = 120; });
        await job(page, { level: 120, active: 'archer', jobs: { archer: { level: 120, exp: 0, tier: 3, path: null, alloc: { dex: 600 }, frac: 0 }, mage: { level: 120, exp: 0, tier: 3, path: mpath, alloc: { int: 600 }, frac: 0 } } });
        await page.evaluate(async () => { const g = __g, C = await import('/js/catalog.js'), b = g.jobArms.baseAtLevel('bow', 120); await window.__B.wear(C.makeId(b, 120, 0), g.jobArms.namedId('arc_bronze_arrows')); });
        await page.evaluate(() => { const H = __g.hero; H.skills = [...new Set(['charge', 'arc_double_shot', 'arc_piercing_arrow', 'arc_hunters_mark', 'arc_snare_arrow', 'arc_scatter_shot', 'arc_power_shot', 'spearrain', 'skill_020', 'skill_018', 'arc_pinning_volley', 'zephyr'])]; H.slots = ['arc_double_shot', 'spearrain', 'arc_power_shot', null, 'zephyr', 'charge']; __g.jobs.refresh(); });
      };
      const mageUp = async (page) => {
        await archerUp(page);
        await page.evaluate(async () => { await __g.jobs.switchMain({ instant: true }); });
        await page.evaluate(async () => { const g = __g, C = await import('/js/catalog.js'), b = g.jobArms.baseAtLevel('staff', 120); await window.__B.wear(C.makeId(b, 120, 0)); g.hero.gear.shield = null; g.player.wearGear(); const H = g.hero; H.skills = [...new Set([...H.skills, 'heal', 'fireball', 'skill_002', 'skill_008', 'heal_asclepius_touch', 'heal_serpent_dart', 'heal_aegis', 'heal_winged_sandals', 'prophecy', 'hera', 'heal_holy_lance', 'heal_dawn_ray', 'phoenix'])]; H.slots = ['heal_asclepius_touch', 'heal_aegis', 'heal_winged_sandals', 'hera', 'heal', 'prophecy']; g.jobs.refresh(); });
      };
      // (the attack shots: a mage on Hecate's path, so her own fire and ice read as learnt or ready)
      const hecateUp = async (page) => {
        await archerUp(page, 'hecate');
        await page.evaluate(async () => { await __g.jobs.switchMain({ instant: true }); });
        await page.evaluate(async () => { const g = __g, C = await import('/js/catalog.js'), b = g.jobArms.baseAtLevel('staff', 120); await window.__B.wear(C.makeId(b, 120, 0)); g.hero.gear.shield = null; g.player.wearGear(); const H = g.hero; H.skills = [...new Set([...H.skills, 'fireball', 'skill_002', 'skill_073', 'meteor', 'chimaera', 'skill_019', 'skill_008', 'blizzard', 'iceprison', 'skill_029'])]; H.slots = ['fireball', 'meteor', 'skill_008', 'blizzard', 'chimaera', 'skill_019']; g.jobs.refresh(); });
      };
      const SETS = [
        [async (page) => { await job(page, { level: 40 }); await page.evaluate(() => { const H = __g.hero; H.skills = ['charge']; H.slots = ['charge', null, null, null, null, null]; }); }, [[null, '1_jobless']]],
        [archerUp, [['arc_volley', '2_archer_volleys']]], [archerUp, [['arc_marks', '3_archer_marksman']]],
        [mageUp, [['heal_bless', '4_switched_mage_support']]], [mageUp, [['heal_mend', '5_mage_healing']]],
        [hecateUp, [['mag_fire', '6_mage_fire']]], [hecateUp, [['mag_ice', '7_mage_ice']]],
      ];
      const only = process.env.SHOT_ONLY; // (e.g. 6_mage_fire: just that picture)
      for (const lang of langs) for (const [up, shots] of SETS) {
        if (only && !shots.some(([, n]) => n === only)) continue;
        if (shots.every(([, n]) => existsSync(path.join(out, `${lang}_${n}.png`)))) continue; // (already taken: the mount is written once)
        let page = null;
        try {
          ({ page } = await openGame(browser, PORT, { lvl: 40, w: 1920, h: 1080, label: 'shots-' + lang, lang }));
          await quiet(page); await lit(page); await gwait(page, 1); await dark(page); // (one fresh frame of the world behind the window, then no more drawing)
          await up(page); await win(page);
          for (const [t, name] of shots) {
            if (t) await tab(page, t); await sleep(3500);
            // (the bench's own weapon-requirement hint is not part of the window)
            await page.evaluate(() => { for (const e of document.querySelectorAll('body *')) if (!e.closest('#skillwin') && !e.children.length && /50%/.test(e.textContent || '')) (e.parentElement || e).style.visibility = 'hidden'; });
            await save(page, `${lang}_${name}.png`);
          }
        } catch (e) { console.log('      (shots', lang, String(e.message).slice(0, 100) + ')'); }
        await page?.context().close().catch(() => {});
      }
    }
  } finally { await browser.close(); srv.close(); }
}
const { pass, fail } = tally();
console.log(`\nonline_skilltree: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
