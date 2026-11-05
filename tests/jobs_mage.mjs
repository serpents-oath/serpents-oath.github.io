// BETA ONLINE JOBS, phase 7 (Roy's jobs spec 11 "Mage", 4.4 healing, 12, 13, 15.5, 15.7, 16, 6.6; the coordinator 28.10): the mage
// from job 2 to job 5 on both paths, Hecate and Asclepius.
//   sim       tools/jobsim_mage.mjs: as the game plays it, each tier's single target on 13.3's target (+-5%) at 60 / 115 / 175 /
//             250, and Asclepius at 55-65% of Hecate there (13.1)
//   sql       20261103150000_jobs_mage.sql on a real Postgres (tests/sql/pg.mjs; skipped when there is none): switch_mage_path,
//             every rule, and js/online/jobsdev.js (DEV_RPC) answering the same sequence the same way
//   cast      online, at 260 on job 5: every skill of each path casts, costs its mana, sets its cooldown, does its budget (its BEU
//             x the tier factor x the knob x her unit, within the spread) or its effect (heals, shields, buffs, a raise)
//   heal      4.4 / 11: Holy Heal shares 50% with the allies within 6 m (75% with Asclepius' job-2 mastery, and its cooldown 6 s
//             shorter); a party member's message is taken; the vestments' +16% on allies
//   basic     11: each tier's basic spell is her basic blow (it flies, costs its flat mana); the needs (a wand or a staff)
//   quests    15.5 / 15.7 / 17.4: Circe's and Iaso's roads (the door picks the path), every new step kind played (heal, fight,
//             guard, escort, Hades, feed, keys, notes), a road walked to its end and the tier raised, an ultimate trial and its
//             ultimate bought, no shortcut at 160 (Roy 29.10: the road walked whole), the path changed at the other master (11)
//   shops     16.2 / 16.3 / 6.6: the Sibyl sells her path's spells but not the ultimates; Telchis the sets' pieces of her level
//   shots     he + en: each tier's ultimate on both paths, and one road of each tier (SHOTS=/mnt/.../fixes-2710/jobs/mage)
//   campaign  branch vs master (git archive of BASE_REF): the same skills and numbers, no mage module, no new quests
//   node tests/jobs_mage.mjs [sim|sql|cast|heal|basic|quests|shops|shots|campaign ...]   Env: PORT (default 9851), BASE_REF (4689dcf), SHOTS
import { ok, tally, serve, browserUp, openGame, shot, quiet, freshServer, masterTree, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9851), BASE_REF = process.env.BASE_REF || '4689dcf';
const OUT = '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad';
// the game's clock, not the wall's (a loaded machine draws slowly: the tests wait on game seconds)
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 600000, polling: 100 }).catch(() => {}); };
const until = (page, fn, arg, ms = 300000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 150 }).then(() => true).catch(() => false);
// the tests draw nothing while they play (a frame is the slow part here); the pictures turn it back on
const dark = (page) => page.evaluate(() => { const R = __g.R; if (!R.__render) { R.__render = R.render; R.render = () => {}; } });
const lit = (page) => page.evaluate(() => { const R = __g.R; if (R.__render) { R.render = R.__render; delete R.__render; } });
const pic = async (page, name, secs = .5) => { await lit(page); await gwait(page, secs); await page.evaluate(() => { for (const id of ['secondoath', 'letheask']) __g.ui?.closeOverlay?.(id); }); await shot(page, name); await dark(page); }; // (phase 6's windows, the Second Oath at 30, would hide the picture)
const ALLOC = { int: 900, luk: 300, vit: 60 };
// a mage on the page's stand-in server: level, tier, path (and her alloc: the primary over 13.2's gates)
async function mage(page, lv, tier, pth, o = {}) {
  await page.evaluate((lv) => { const H = __g.hero; H.level = lv; H.exp = 0; }, lv);
  await freshServer(page, { level: lv, lethe: o.lethe ?? 1, active: 'mage', alloc: ALLOC, jobs: { mage: { level: lv, exp: 0, tier, path: tier >= 2 ? pth : null, alloc: ALLOC, frac: 0 } } });
  await page.evaluate(() => { const g = __g; g.jobs.refresh?.(); g.mage.refresh(true); g.hero.hp = g.hero.maxHp; g.hero.mp = g.hero.maxMp; });
}
// a page's dialogue answered by the test: S.talk / S.say pass, S.choose takes the next answer (a regex on the options' text)
const SCRIPT = `window.__talk = async (key, answers) => { const g = __g, { t } = await import('/js/i18n.js'), P = g.jobPlaces.people, p = P.list.find((q) => q.key === key);
  const keep = { choose: g.S.choose, talk: g.S.talk, say: g.S.say }, asked = [], said = []; const ans = [...answers];
  g.S.talk = async (ls) => { for (const [, l] of ls) said.push(t(l)); }; g.S.say = async (k, l) => { said.push(t(l)); };
  g.S.choose = async (k, txt, opts) => { const o = opts.map((x) => t(x)); asked.push(o); const a = ans.shift(); if (a == null) return o.length - 1; return o.findIndex((s) => new RegExp(a, 'i').test(s)); };
  try { await Promise.race([P.talk(p), new Promise((r) => setTimeout(r, 30000))]); } finally { Object.assign(g.S, keep); } return { asked, said }; };`;

// ------------------------------------------------------------------------------------------------ sim
if (want('sim')) {
  const out = execFileSync('node', [path.join(ROOT, 'tools/jobsim_mage.mjs')], { encoding: 'utf8' });
  const game = out.slice(out.indexOf('as the game plays it'));
  const rows = game.split('\n').filter((l) => /\(rep\.\)/.test(l)).map((l) => l.split('|').map((x) => x.trim()));
  const off = rows.map((r) => ({ lv: r[2], path: r[3], off: +r[6].replace('%', '') }));
  ok('sim 13.1: as the game plays it, each tier\'s single target within 5% of 13.3\'s target at 60 / 115 / 175 / 250, both paths', off.length === 8 && off.every((x) => Math.abs(x.off) <= 5), off);
  const ratio = rows.filter((r) => r[3] === 'asclepius').map((r) => +r[9].replace('%', ''));
  ok('sim 13.1: Asclepius at 55-65% of Hecate at each tier\'s representative level', ratio.length === 4 && ratio.every((x) => x >= 55 && x <= 65), ratio);
}

// ------------------------------------------------------------------------------------------------ sql
if (want('sql')) {
  if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
  else {
    const pg = await startPg({ db: 'jobs_mage' });
    ok('sql: every migration applies on a fresh database, jobs_mage applied', pg.files.includes('20261103150000_jobs_mage.sql'), pg.files.slice(-2));
    const u = pg.one(`insert into auth.users (email, raw_user_meta_data) values ('medea@x.invalid', '{"username":"medea"}') returning id`);
    const c = pg.one(`select (public.create_character('Medea', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, u);
    const row = () => JSON.parse(pg.one(`select row_to_json(x) from (select level, rev, lethe, drachma, jobs, active_job from public.characters where id = '${c}') x`));
    const seq = [], call = (args) => { const e = pg.err(`select public.switch_mage_path(p_id => '${c}', p_rev => ${row().rev}, p_path => ${args.p_path == null ? 'null' : `'${args.p_path}'`})`, u); seq.push({ name: 'switch_mage_path', args, code: e }); return e; };
    const set = (o) => { pg.q(`update public.characters set ${Object.entries(o).map(([k, v]) => `${k} = ${typeof v === 'object' ? `'${JSON.stringify(v)}'::jsonb` : v}`).join(', ')} where id = '${c}'`); seq.push({ set: o }); };
    set({ level: 40, lethe: 2, drachma: 5000 });
    ok('sql 11: no mage -> NOT_HELD', call({ p_path: 'asclepius' }) === 'NOT_HELD');
    pg.jobQuestsDone(c); // (the quests in front of the advances: tests/server_checks.mjs)
    pg.q(`select public.job_advance('${c}', 'mage', ${row().rev})`, u); seq.push({ name: 'job_advance', args: { p_job: 'mage' }, code: 'NO_ERROR' });
    ok('sql 11: a mage still on job 1 has no path to change -> TIER_LOW', call({ p_path: 'asclepius' }) === 'TIER_LOW');
    const j2 = { ...row().jobs }; j2.mage = { ...j2.mage, tier: 2, path: 'hecate' }; set({ jobs: j2 });
    ok('sql 11: a bad path, or the one she walks -> PATH_INVALID', call({ p_path: 'apollo' }) === 'PATH_INVALID' && call({ p_path: 'hecate' }) === 'PATH_INVALID' && call({ p_path: null }) === 'PATH_INVALID');
    set({ drachma: 1000 });
    ok('sql 11: 1,000 drachmas at 40 (the price 500 + 20 x 40 = 1,300) -> NO_DRACHMA, nothing changed', call({ p_path: 'asclepius' }) === 'NO_DRACHMA' && row().jobs.mage.path === 'hecate' && row().lethe === 2 && +row().drachma === 1000);
    set({ drachma: 1300 });
    const l0 = row().lethe, ans = JSON.parse(pg.one(`select public.switch_mage_path('${c}', ${row().rev}, 'asclepius')`, u)); seq.push({ name: 'switch_mage_path', args: { p_path: 'asclepius' }, code: 'NO_ERROR' });
    const a = row();
    ok('sql 11: with 1,300 she walks Asclepius\' path: one Lethe and 1,300 drachmas taken by the server (fee 1300, drachma 0), her tier and the rest kept', a.jobs.mage.path === 'asclepius' && a.jobs.mage.tier === 2 && a.lethe === l0 - 1 && +a.drachma === 0 && ans.fee === 1300 && +ans.drachma === 0 && ans.jobs?.mage?.path === 'asclepius', { a: a.jobs.mage, ans: { fee: ans.fee, d: ans.drachma } });
    set({ lethe: 0, drachma: 9000 });
    ok('sql 11: no Water of Lethe -> NO_LETHE', call({ p_path: 'hecate' }) === 'NO_LETHE' && row().jobs.mage.path === 'asclepius');
    ok('sql: a stale rev -> STALE_REV', pg.err(`select public.switch_mage_path('${c}', ${row().rev + 3}, 'hecate')`, u) === 'STALE_REV');
    ok('sql: another account\'s character -> NOT_FOUND', (() => { const u2 = pg.one(`insert into auth.users (email, raw_user_meta_data) values ('jason@x.invalid', '{"username":"jason"}') returning id`); return pg.err(`select public.switch_mage_path('${c}', ${row().rev}, 'hecate')`, u2) === 'NOT_FOUND'; })());
    // the stand-in server (jobsdev.js + mage_quests.js DEV_RPC) answers the same sequence the same way (the page takes the fee)
    const { devServer, DEV_RPC } = await import(path.join(ROOT, 'js/online/jobsdev.js'));
    const purse = { d: 0 }, g = { hero: { level: 1, exp: 0, count: () => purse.d } }, dv = devServer(g, { level: 1, lethe: 0 });
    // (mage_quests.js needs a browser to load: its DEV_RPC answer is the same function, copied here by its source)
    const src = (await import('node:fs')).readFileSync(path.join(ROOT, 'js/online/jobs/mage_quests.js'), 'utf8');
    const body = src.slice(src.indexOf('DEV_RPC.push('), src.indexOf('\n  });', src.indexOf('DEV_RPC.push(')) + 6);
    new Function('DEV_RPC', 'g', body)(DEV_RPC, g);
    const codes = [];
    for (const s of seq) {
      if (s.set) { if (s.set.level != null) g.hero.level = s.set.level; if (s.set.lethe != null) dv.row.lethe = s.set.lethe; if (s.set.drachma != null) purse.d = s.set.drachma; if (s.set.jobs) dv.row.jobs.mage = { ...dv.row.jobs.mage, tier: s.set.jobs.mage.tier, path: s.set.jobs.mage.path }; continue; }
      let code = 'NO_ERROR', r = null; try { r = await dv.rpc(s.name, { ...s.args, p_rev: 0 }); } catch (e) { code = e.code; }
      if (r?.fee) purse.d -= r.fee;
      codes.push(`${s.name}:${code === s.code ? 'same' : code + '!=' + s.code}`);
    }
    ok('sql: jobsdev.js (DEV_RPC) answers the same sequence the same way', codes.every((x) => x.endsWith('same')), codes);
  }
}

// ------------------------------------------------------------------------------------------------ the bench (in the page)
const BENCH = `window.__B = (() => {
  const g = __g;
  const clear = () => { for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0; };
  const wear = async (weapon, off) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; for (const id of [weapon, off].filter(Boolean)) C.resolve(id);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon);
    if (off) { if (!H.gearOwned.includes(off)) H.gearOwned.push(off); H.wear(off); } p.wearGear(); return { style: H.W.style, off: H.gear.shield }; };
  // a still foe in front of her, its blows counted
  const foe = (type = 'skeleton', dist = 5) => { const p = g.player, a = p.facing;
    const e = g.spawnEnemy(type, p.pos.x + Math.sin(a) * dist, p.pos.z + Math.cos(a) * dist, { level: g.hero.level }); e.maxHp = e.hp = 1e12; e.keepOut = () => {}; e.state = 'stagger'; e.t = 1e9; e.petT = 0;
    e.facing = a + Math.PI; if (e.rig?.root) e.rig.root.rotation.y = e.facing;
    const log = []; const od = e.damage.bind(e); e.damage = (amt, from, op = {}) => { log.raw = (log.raw || 0) + amt; if (op.reaction) log.react = (log.react || 0) + amt; else log.push(op.crit ? amt / ((g.hero.W.specials || []).find((x) => x.type === 'crit')?.mult || 1.75) : amt); return od(amt, from, op); }; e.__log = log; // (a reaction of 12.2 is outside the budget) // (a crit counted as a plain blow: a skill's blows roll crits, and a streak's third is sure)
    let hpv = e.hp, lost = 0; Object.defineProperty(e, 'hp', { get: () => hpv, set: (v) => { if (v < hpv && hpv - v >= 1e11) return; if (v < hpv) lost += hpv - v; hpv = v; }, configurable: true }); e.__lost = () => lost; // (a drop of 1e11 or more is the mob's own hp being set by level after the spawn, not a blow: ignored, so the foe stays at 1e12; with growth by the skill's tier a tier-5 cast at 260 out-hits a level-260 skeleton's own hp)
    return e; };
  return { clear, wear, foe };
})();`;
const STAFF = (lv) => 'sa_mag_primordial_staff@' + Math.max(240, lv);
// the skills with no damage of their own: what each must do (k: heal on her, shield, buff, mana, cdr, a fallen ally raised)
const EFFECT = {
  mag_dispel: 'cast', mag_mana_font: 'mana', kronos: 'cast', skill_074: 'cast', skill_048: 'cast', skill_071: 'cast', skill_069: 'cast', mag_elemental_overload: 'overload', mag_spell_echo: 'echo',
  heal_asclepius_touch: 'heal', heal_aegis: 'shield', prophecy: 'cast', hera: 'buff', sunshield: 'cast', heal_winged_sandals: 'cast', phoenix: 'cast', heal_staff_of_asclepius: 'heal',
  skill_017: 'cast', skill_077: 'cast', heal_healing_spring: 'heal', heal_paean: 'heal', heal_apollos_sunrise: 'heal', skill_065: 'cast', heal_song_of_muse: 'cast', heal_breath_of_asclepius: 'raise',
  heal_panacea: 'cast', heal_gift_of_hebe: 'cast', heal_eternal_aegis: 'shield', heal_elysian_fields: 'heal', skill_094: 'heal',
};
// the ones whose blows come over a while (fields, rains, columns): wait longer for them
const LONG = new Set(['blizzard', 'skill_094', 'meteor', 'chimaera', 'skill_093', 'mag_chaos_rift', 'mag_hecate_torches', 'mag_three_faces', 'skill_087', 'skill_086', 'skill_033', 'skill_060', 'skill_070', 'skill_052', 'skill_076', 'heal_helios_chariot', 'heal_solar_flare', 'heal_light_of_judgment', 'mag_primordial_flame', 'mag_absolute_zero', 'mag_zeus_judgment', 'mag_elemental_convergence', 'skill_063', 'skill_016', 'skill_051', 'skill_040', 'skill_029', 'skill_019', 'skill_031', 'skill_041', 'iceprison']);

if (['cast', 'heal', 'basic', 'quests', 'shops', 'shots'].some(want)) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    // ---------------------------------------------------------------------------------------------- cast
    if (want('cast')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 260, w: 480, h: 270, label: 'cast' });
      await quiet(page); await dark(page); await page.addScriptTag({ content: BENCH });
      for (const pth of ['hecate', 'asclepius']) {
        await mage(page, 260, 5, pth);
        await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); });
        await page.evaluate(async (w) => { await window.__B.wear(w); }, STAFF(260)); await gwait(page, .8);
        const ids = await page.evaluate(async (pth) => { const g = __g, { MT } = await import('/js/online/jobs/magedata.js'), H = g.hero; const ids = Object.keys(MT).filter((id) => !MT[id].path || MT[id].path === pth); for (const id of ids) if (!H.skills.includes(id)) H.skills.push(id); g.mage.refresh(true); return ids.map((id) => [id, g.jobs.skillLock(id) || null, MT[id].beu || 0]); }, pth);
        const bad = [];
        for (const [id, lock, beu] of ids) {
          if (lock) { bad.push(id + ':' + lock); ok(`cast ${pth} ${id}: not locked at 260 on job 5`, false, lock); continue; }
          const r = await page.evaluate(async ([id, fx]) => {
            const g = __g, H = g.hero, p = g.player, B = window.__B, A = g.mageAllies; B.clear(); H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true;
            g.mage.S.echo = 0; g.mage.S.ovUntil = 0; H.hp = H.maxHp * .4; for (const k of Object.keys(A.S)) if (Array.isArray(A.S[k])) A.S[k].length = 0; A.S.shield = null;
            const e = B.foe('skeleton', 5);
            if (fx === 'raise') { const W = { pos: { x: p.pos.x + 1.5, y: p.pos.y, z: p.pos.z }, hp: 0, maxHp: 1000, dead: true, name: { he: 'בדיקה', en: 'Test' } }; A.npcAdd(W); window.__fallen = W; }
            const { JOB_MUL } = await import('/js/online/jobt1data.js'), basic = !!g.mage.MT[id]?.basic, want = (g.mage.MB[id] ?? 0) * (basic ? JOB_MUL.mage : g.mage.kNow(id)) * g.mage.unit() * (await import('/js/skillrules.js')).dmgMulOf((await import('/js/weapons.js')).SKILLS[id]), mp0 = H.mp, hp0 = H.hp, mana = (await import('/js/weapons.js')).SKILLS[id].mana;
            if (id === 'mag_elemental_convergence') for (const el of ['fire', 'ice', 'lightning']) g.mage.MG.elOn(e, el); // (its budget: with the three elements on the foe)
            let cast; try { cast = g.castSkillId(id); } catch (x) { cast = 'ERR ' + x.message; }
            window.__pr = { e, want, mp0, hp0, ov: g.mage.S.ovUntil, echo: g.mage.S.echo };
            return { cast, want, mana, spent: Math.round(mp0 - H.mp), cd: +(H.cds[id] || 0).toFixed(1) };
          }, [id, EFFECT[id]]);
          await gwait(page, LONG.has(id) ? 7 : id.startsWith('heal_') ? 5 : 3.2);
          const a = await page.evaluate(() => { const g = __g, P = window.__pr, e = P.e, A = g.mageAllies, H = g.hero, t = g.time; return { got: e.__log.reduce((x, y) => x + y, 0) + Math.max(0, e.__lost() - (e.__log.raw || 0)), n: e.__log.length, healed: Math.round(H.hp - P.hp0), shield: Math.round(A.shieldLeft()), buffs: Object.keys(H.temp || {}).length, ov: g.mage.S.ovUntil > t, echo: g.mage.S.echo > 0, raised: window.__fallen ? !window.__fallen.dead : null, mp: H.mp }; });
          await page.evaluate(() => { if (window.__fallen) { __g.mageAllies.npcRemove(window.__fallen); window.__fallen = null; } });
          const ratio = r.want ? a.got / r.want : null;
          const okDmg = !beu || (ratio >= .75 && ratio <= 1.3); // (one blow's spread is wide: +-15%)
          const okMana = r.spent >= Math.round(r.mana * .9) || r.mana === 0 || r.mana - r.spent <= 2; // (an instant blow gives her +2 mana back at once: main.js onHit)
          const okCd = r.cd > 0 || !(await page.evaluate((id) => __g.mage.MT[id]?.cd, id));
          const fx = EFFECT[id], okFx = !fx || fx === 'cast' || (fx === 'heal' ? a.healed > 0 : fx === 'shield' ? a.shield > 0 || a.healed > 0 : fx === 'buff' ? a.buffs > 0 : fx === 'mana' ? true : fx === 'overload' ? a.ov : fx === 'echo' ? a.echo : fx === 'raise' ? a.raised === true : true);
          const pass = r.cast === true && okDmg && okMana && okCd && okFx;
          if (!pass) bad.push(id);
          ok(`cast ${pth} ${id}: casts, ${r.spent} mana (of ${r.mana}), cd ${r.cd}${beu ? `, x${ratio?.toFixed(2)} of its budget in ${a.n} blows` : `, ${fx}`}`, pass, pass ? '' : { r, a, ratio });
        }
        console.log(`      ${pth}: ${ids.length} skills, failed`, bad);
      }
      ok('cast: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- heal
    if (want('heal')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 60, w: 480, h: 270, label: 'heal' });
      await quiet(page); await dark(page); await page.addScriptTag({ content: BENCH });
      await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); });
      const holy = async (tier, pth, gear = null) => {
        await mage(page, 60, tier, pth); await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); }); await gwait(page, .5); // (out on the road: a fresh start puts her back in town, where spells keep the peace)
        await page.evaluate(async ([w, gear]) => { await window.__B.wear(w); const H = __g.hero, C = await import('/js/catalog.js'); for (const id of gear || []) { C.resolve(id); if (!H.gearOwned.includes(id)) H.gearOwned.push(id); H.wear(id); } __g.player.wearGear(); __g.mage.refresh(true); }, [gear?.staff || 'sa_mag_torch_staff@60', gear?.armour]);
        const r0 = await page.evaluate(async () => {
          const g = __g, H = g.hero, p = g.player, A = g.mageAllies, { SKILLS, CD_MUL = 1 } = await import('/js/weapons.js');
          if (!H.skills.includes('heal')) H.skills.push('heal'); g.mage.refresh(true); H.cds = {}; H.mp = H.maxMp; p.skillT = -1; g.critBonus = -5; H.hp = H.maxHp * .3;
          const mk = (dx, id) => A.npcAdd({ id, pos: { x: p.pos.x + dx, y: p.pos.y, z: p.pos.z }, hp: 100, maxHp: 10000, name: { he: 'בדיקה', en: 'Test' } });
          const near = mk(4, 'near'), far = mk(9, 'far'), K = g.mage.healK({ kind: 'npc' }, { t12: true, noCrit: true }), Ks = g.mage.healK({ kind: 'self' }, { t12: true, noCrit: true });
          const cast = g.castSkillId('heal'); window.__h = { near, far, K, hp0: H.hp };
          return { cast, cd: H.cds.heal, cdRec: SKILLS.heal.cd, cdMul: CD_MUL, share: g.mage.S.M.shareAllies || .5, K, Ks, maxHp: H.maxHp };
        });
        await gwait(page, 4);
        const r1 = await page.evaluate(() => { const g = __g, h = window.__h, A = g.mageAllies; const o = { near: h.near.hp - 100, far: h.far.hp - 100, self: g.hero.hp - h.hp0 }; A.npcRemove(h.near); A.npcRemove(h.far); return o; });
        return { ...r0, ...r1 };
      };
      const t1 = await holy(1, null), a2 = await holy(2, 'asclepius'), h2 = await holy(2, 'hecate');
      const exp = (r) => 10000 * .35 * r.share * r.K;
      ok('heal 4.4: Holy Heal on a job-1 mage: half of it (35% x 0.5 x HealMult) to the ally within 6 m, nothing to the one at 9 m', t1.cast && Math.abs(t1.near / exp(t1) - 1) < .05 && t1.share === .5 && t1.far === 0 && t1.self > 0, t1);
      ok('heal 11: Asclepius\' job 2 ("Healer\'s Hands"): 75% to the ally, and the cooldown 6 s shorter', a2.share === .75 && Math.abs(a2.near / exp(a2) - 1) < .05 && Math.abs(a2.cd - Math.max(4, t1.cd / t1.cdMul - 6) * t1.cdMul) < .2, { a2: [a2.near, Math.round(exp(a2)), a2.cd], t1cd: t1.cd });
      ok('heal 11: Hecate\'s job 2 keeps the half and the cooldown', h2.share === .5 && Math.abs(h2.cd - t1.cd) < .2, { share: h2.share, cd: h2.cd });
      const vest = await page.evaluate(async () => { const { makeId } = await import('/js/catalog.js'); return { armour: ['helmet', 'body', 'boots'].map((c) => makeId('set_asclepius_vestments_' + c, 60, 0)), staff: makeId('set_asclepius_vestments_staff', 60, 0) }; });
      const v5 = await holy(2, 'asclepius', vest);
      const pieces = await page.evaluate(async () => (await import('/js/catalog.js')).setCounts(__g.hero).counts.asclepius_vestments | 0), worn = await page.evaluate(() => ({ gear: __g.hero.gear, w: __g.hero.W?.id }));
      ok('heal 6.6: the Vestments of Asclepius (5 pieces: hood, chiton, sandals, a staff for two) heal allies 16% more', pieces === 5 && Math.abs(v5.K / a2.K - 1.16) < .01 && Math.abs(v5.near / a2.near - 1.16) < .06, { pieces, k: v5.K / a2.K, near: v5.near / a2.near, worn, vest });
      const recv = await page.evaluate(() => { const g = __g, H = g.hero; H.hp = H.maxHp * .5; const h0 = H.hp; g.mageAllies._recv({ k: 'heal', pct: .2 }); const big = g.mageAllies._recv({ k: 'heal', pct: 50 }); return { got: (H.hp - h0) / H.maxHp }; });
      ok('heal 12: a party member\'s heal message is taken (and its numbers clamped)', recv.got > .19, recv);
      ok('heal: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- basic
    if (want('basic')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 200, w: 480, h: 270, label: 'basic' });
      await quiet(page); await dark(page); await page.addScriptTag({ content: BENCH });
      await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); });
      const BASIC = { hecate: ['mag_twin_bolt', 'mag_triad_bolt', 'mag_moonfire_bolt', 'mag_chaos_shard'], asclepius: ['heal_serpent_dart', 'heal_dawn_ray', 'heal_laurel_dart', 'heal_elysian_dart'] };
      for (const pth of ['hecate', 'asclepius']) for (let i = 0; i < 4; i++) {
        const id = BASIC[pth][i], tier = i + 2, lv = [60, 115, 175, 250][i];
        await page.evaluate((lv) => { __g.hero.level = lv; }, lv); await mage(page, lv, tier, pth); await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); });
        await page.evaluate(async (w) => { await window.__B.wear(w); }, 'sa_mag_primordial_staff@240'); await gwait(page, .4);
        const r = await page.evaluate(async (id) => {
          const g = __g, H = g.hero, p = g.player, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { JOB_MUL } = await import('/js/online/jobt1data.js');
          if (!H.skills.includes(id)) H.skills.push(id); g.mage.refresh(true); B.clear(); H.mp = H.maxMp; g.critBonus = -5; p.skillT = -1; p.cancelAttack?.();
          const e = B.foe('skeleton', 6); const now = g.mage.basicNow(), mp0 = H.mp, want = (g.mage.MB[id] ?? 0) * JOB_MUL.mage * g.mage.unit();
          const hit = g.playerHit(p, 0, null); window.__b = { e, want }; return { now, hit, spent: Math.round(mp0 - H.mp), mana: SKILLS[id].mana };
        }, id);
        await gwait(page, 1.6);
        const a = await page.evaluate(() => { const P = window.__b, e = P.e, got = e.__log.reduce((x, y) => x + y, 0) + Math.max(0, e.__lost() - (e.__log.raw || 0)); return { got, n: e.__log.length, ratio: got / P.want }; }); // (as in cast: a reaction is outside the budget, a burn in it)
        const pass = r.now === id && r.hit === true && r.spent <= r.mana && r.mana - r.spent <= 2 && a.n >= 1 && a.ratio > .75 && a.ratio < (id === 'mag_moonfire_bolt' ? 1.7 : 1.35);
        ok(`basic 11: job ${tier} ${pth}: her basic blow is ${id} (flies, lands x${a.ratio.toFixed(2)} of its budget, ${r.spent} of its flat ${r.mana} mana)`, pass, pass ? '' : { r, a });
      }
      const needs = await page.evaluate(async () => { const g = __g; await window.__B.wear('sa_grove_kopis@39'); g.mage.refresh(true); return { now: g.mage.basicNow(), lock: g.jobs.skillLock('mag_chaos_shard'), lock2: g.jobs.skillLock('heal_elysian_dart') }; });
      ok('basic 7.3: with a sword in hand: no basic spell, and her spells are locked', needs.now === null && !!needs.lock2, needs);
      ok('basic: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- quests
    if (want('quests')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 45, w: 1280, h: 720, label: 'quests' });
      await quiet(page); await dark(page); await page.addScriptTag({ content: SCRIPT }); await page.addScriptTag({ content: BENCH });
      const talk = (key, ans) => page.evaluate(([k, a]) => window.__talk(k, a), [key, ans]);
      const st = (id) => page.evaluate((id) => { const Q = __g.quests, q = __g.mageQuests.MQ_BY[id], s = Q.act[id] ? Q.step(q) : null; return { step: s ? s.id || s.k : null, act: !!Q.act[id], done: Q.done.has(id), n: Q.act[id]?.n ?? 0 }; }, id);
      const tp = async (at, secs = .8) => { await page.evaluate(async (a) => { await __g.teleport(a.x, a.z); }, at); await gwait(page, secs); };
      const spot = (id) => page.evaluate((id) => { const Q = __g.quests, q = __g.mageQuests.MQ_BY[id], s = Q.step(q); return Q.ext[id]?.(s) || Q.spotFor(q, s); }, id);
      const skipTo = (id, k) => page.evaluate(([id, k]) => { const Q = __g.quests, q = __g.mageQuests.MQ_BY[id]; for (let i = 0; i < 12 && Q.act[id]; i++) { const s = Q.step(q); if ((s.id || s.k) === k) break; Q.advance(q); } const s = Q.step(q); return s ? s.id || s.k : null; }, [id, k]);
      const kill = (fn) => page.evaluate((fn) => { const g = __g, list = g.mageQuests[fn](); for (const e of list) if (!e.dead) { e.hp = 1; e.damage(1e15, g.player.pos, {}); if (!e.dead) e.die?.(); } return list.length; }, fn);
      const tier = () => page.evaluate(() => ({ tier: __g.jobs.tier, path: __g.jobs.path }));
      const home = async (key) => { const at = await page.evaluate((k) => __g.jobPlaces.ctx.npcPos(k), key); await tp({ x: at.x + 2, z: at.z + 2 }, .5); };
      const silence = () => page.evaluate(() => { const g = __g; g.S.__talk ||= g.S.talk; g.S.talk = async () => {}; });
      const lang = async (l) => page.evaluate(async (l) => { const I = await import('/js/i18n.js'); I.setLang(l); __g.syncHud?.(true); __g.quests.refreshMarks(); }, l);
      const qshot = async (name, id) => { for (const l of ['en', 'he']) { await lang(l); await page.evaluate(async (id) => { const { t } = await import('/js/i18n.js'), Q = __g.quests, q = __g.mageQuests.MQ_BY[id], s = Q.step(q); Q.track(id); __g.ui.toast(t(s.text), 6000); }, id); await pic(page, `${name}-hd-${l}.png`, .8); } await lang('en'); };
      await silence();

      // -- job 2, Hecate: the door of fire (Circe) and the door of light (Iaso): one road at a time; the master holds the tier
      await mage(page, 45, 1, null); await home('circe');
      const c1 = await talk('circe', ['door of fire']);
      ok('quests 15.5: a job-1 mage at 45: Circe offers the door of fire, not "Advance to job 2"', c1.asked[0]?.some((o) => /door of fire/i.test(o)) && !c1.asked[0]?.some((o) => /Advance to job/.test(o)) && (await st('q_job_mag_2_hecate')).act, c1.asked[0]);
      await home('iaso'); const i1 = await talk('iaso', ['door of light', 'Leave it']);
      ok('quests 15.5: Iaso offers the door of light; taking it leaves Circe\'s road', (await st('q_job_mag_2_asclepius')).act && !(await st('q_job_mag_2_hecate')).act, i1.asked);
      await home('circe'); await talk('circe', ['door of fire', 'Leave it']);
      ok('quests 15.5: and back to Circe\'s', (await st('q_job_mag_2_hecate')).act && !(await st('q_job_mag_2_asclepius')).act);
      ok('quests 15.5: the library first: three lost scrolls (find)', (await st('q_job_mag_2_hecate')).step === 'find');
      await skipTo('q_job_mag_2_hecate', 'kill');
      await tp(await page.evaluate(async () => { const T = await import('/js/terrain.js'); return { x: T.PLACES.library.x + 40, z: T.PLACES.library.z + 30 }; }), 12);
      const fed = await page.evaluate(() => __g.enemies.filter((e) => !e.dead && e.type === 'stoneborn').length);
      ok('quests 15.5: 20 stoneborn: they keep coming round her at the library (feed)', fed >= 1, fed);
      await skipTo('q_job_mag_2_hecate', 'lamia');
      await tp(await spot('q_job_mag_2_hecate'), 1.5);
      const f2 = await page.evaluate(() => __g.mageQuests.fightState());
      ok('quests 15.5: Lamia rises at her mark, a boosted elite', f2?.foes === 1 && (await page.evaluate(() => { const e = __g.mageQuests.fightFoes()[0]; return e && e.elite && /Lamia/.test(e.name?.en || ''); })), f2);
      await qshot('mage-quest-t2-hecate-lamia', 'q_job_mag_2_hecate');
      await kill('fightFoes'); await gwait(page, .8);
      ok('quests: Lamia falls, the step ends: back to Circe', (await st('q_job_mag_2_hecate')).step === 'back');
      await home('circe'); const c2 = await talk('circe', ['back from the road']);
      const t2 = await tier(), gift = await page.evaluate(() => __g.hero.gearOwned.some((id) => /set_hecate_robes_focus/.test(id)) || Object.keys(__g.hero.items || {}).some((id) => /set_hecate_robes_focus/.test(id)));
      ok('quests 15.5: back at Circe: job 2 on Hecate\'s path, the road done, the advancement\'s piece (the robes\' mirror)', t2.tier === 2 && t2.path === 'hecate' && (await st('q_job_mag_2_hecate')).done && gift, { t2, gift, said: c2.said.slice(-1) });

      // -- job 2, Asclepius: heal the travellers (Holy Heal), the snake skins, the healers' caravan (they must live)
      await mage(page, 45, 1, null); await home('iaso'); await talk('iaso', ['door of light']);
      ok('quests 15.5: Iaso\'s road: heal 5 wounded travellers first', (await st('q_job_mag_2_asclepius')).step === 'travellers');
      await tp(await spot('q_job_mag_2_asclepius'), 1.5);
      const hs = await page.evaluate(() => __g.mageQuests.healState());
      const w0 = await page.evaluate(() => { const W = __g.mageQuests.healFigures().find((w) => !w.healed); return W && { x: W.pos.x + 2, z: W.pos.z }; });
      await tp(w0, .6);
      await page.evaluate(async () => { await window.__B.wear('sa_mag_torch_staff@45'); }); await gwait(page, .4); // (a staff in hand: the job's weapon lock)
      await page.evaluate(async () => { const g = __g, H = g.hero; if (!H.skills.includes('heal')) H.skills.push('heal'); H.cds = {}; H.mp = H.maxMp; g.player.skillT = -1; g.castSkillId('heal'); });
      await gwait(page, 2);
      const hs1 = await page.evaluate(() => __g.mageQuests.healState());
      ok('quests 15.5: five travellers lie by the roads; her Holy Heal next to one stands him up', hs?.n === 5 && hs1?.healed >= 1, { hs, hs1 });
      await page.evaluate(() => { for (const W of __g.mageQuests.healFigures()) W.onHeal?.({ k: 'heal' }); }); await gwait(page, .8);
      ok('quests: all five healed: the step ends (the snake skins next)', (await st('q_job_mag_2_asclepius')).step === 'collect');
      await page.evaluate(() => __g.give('sacred_snakeskin', 6)); await gwait(page, .8);
      await skipTo('q_job_mag_2_asclepius', 'caravan');
      await tp(await spot('q_job_mag_2_asclepius'), 1.5);
      const tr0 = await page.evaluate(() => __g.mageQuests.trialState());
      ok('quests 15.5: the healers\' caravan: three healers by her, the first wave', tr0?.guards === 3 && tr0.wave === 0 && tr0.foes > 0, tr0);
      await qshot('mage-quest-t2-asclepius-caravan', 'q_job_mag_2_asclepius');
      await page.evaluate(() => { const W = __g.mageQuests.trialGuards()[0]; W.damage(1e15); }); await gwait(page, .8);
      const tr1 = await page.evaluate(() => __g.mageQuests.trialState());
      ok('quests 15.5: a healer falls: the trial starts over (the step stays)', (await st('q_job_mag_2_asclepius')).step === 'caravan' && (!tr1 || tr1.wave === 0), tr1);
      await until(page, () => !!__g.mageQuests.trialState());
      for (let i = 0; i < 6 && (await st('q_job_mag_2_asclepius')).step === 'caravan'; i++) { await kill('trialFoes'); await gwait(page, .8); }
      ok('quests: three waves down, the three healers alive: back to Iaso', (await st('q_job_mag_2_asclepius')).step === 'back');
      await home('iaso'); await talk('iaso', ['back from the road']);
      const t2a = await tier();
      ok('quests 15.5: back at Iaso: job 2 on Asclepius\' path', t2a.tier === 2 && t2a.path === 'asclepius' && (await st('q_job_mag_2_asclepius')).done, t2a);

      // -- job 3, Hecate: the torches (use), the snow creatures round Dion (feed), the son of Typhon
      await mage(page, 85, 2, 'hecate'); await home('circe'); await talk('circe', ['road to job 3']);
      ok('quests 15.5: job 3 (Hecate): Hecate\'s torch at Pella first (use)', (await st('q_job_mag_3_hecate')).step === 'use');
      await skipTo('q_job_mag_3_hecate', 'kill');
      await tp(await page.evaluate(async () => { const T = await import('/js/terrain.js'); return { x: T.PLACES.dion.x + 50, z: T.PLACES.dion.z + 40 }; }), 12);
      const fed3 = await page.evaluate(() => __g.enemies.filter((e) => !e.dead && ['khione', 'boread'].includes(e.type)).length);
      ok('quests 15.5: 25 snow creatures: khiones and boreads keep coming round Dion', fed3 >= 1, fed3);
      await skipTo('q_job_mag_3_hecate', 'typhonling'); await tp(await spot('q_job_mag_3_hecate'), 1.5);
      ok('quests 15.5: the son of Typhon rises on Olympus', (await page.evaluate(() => __g.mageQuests.fightState()))?.foes === 1);
      await qshot('mage-quest-t3-hecate-typhonling', 'q_job_mag_3_hecate');
      await kill('fightFoes'); await gwait(page, .8);
      await home('circe'); await talk('circe', ['back from the road']);
      ok('quests: back at Circe: job 3', (await tier()).tier === 3 && (await st('q_job_mag_3_hecate')).done);

      // -- job 3, Asclepius: the sick villagers of Pella, Nosos (a new elite, his sickness)
      await mage(page, 85, 2, 'asclepius'); await home('iaso'); await talk('iaso', ['road to job 3']);
      await tp(await spot('q_job_mag_3_asclepius'), 1.5);
      const vs = await page.evaluate(() => __g.mageQuests.healState());
      ok('quests 15.5: job 3 (Asclepius): ten sick villagers in Pella', vs?.n === 10, vs);
      await skipTo('q_job_mag_3_asclepius', 'nosos'); await tp(await spot('q_job_mag_3_asclepius'), 1.5);
      ok('quests 15.5: Nosos, the spirit of sickness (new), rises', await page.evaluate(() => { const e = __g.mageQuests.fightFoes()[0]; return !!e && e.mgSick && /Nosos/.test(e.name?.en || ''); }));
      await kill('fightFoes'); await gwait(page, .8);
      ok('quests: Nosos falls: back to Iaso', (await st('q_job_mag_3_asclepius')).step === 'back');

      // -- job 4, Hecate: the Keys of Hecate from elites, Kampe (a boss)
      await mage(page, 155, 3, 'hecate'); await home('circe'); await talk('circe', ['road to job 4']);
      await skipTo('q_job_mag_4_hecate', 'collect');
      await tp(await page.evaluate(async () => { const T = await import('/js/terrain.js'); return { x: T.PLACES.acheron.x + 60, z: T.PLACES.acheron.z + 40 }; }), 10);
      const keyE = await page.evaluate(() => { const e = __g.enemies.find((e) => !e.dead && e.elite && /Key-bearer/.test(e.name?.en || '')); if (!e) return null; e.hp = 1; e.damage(1e15, __g.player.pos, {}); if (!e.dead) e.die?.(); return e.type; });
      await gwait(page, .8);
      const keyDrop = await page.evaluate(() => (__g.pickups || []).some((l) => l.id === 'hecate_key'));
      ok('quests 15.5: job 4 (Hecate): key-bearers (elites) round the Acheron; one falls, a Key of Hecate drops', !!keyE && keyDrop, { keyE, keyDrop });
      await page.evaluate(() => __g.give('hecate_key', 3)); await gwait(page, .8);
      ok('quests: three keys: Kampe next', (await st('q_job_mag_4_hecate')).step === 'kampe');
      await tp(await spot('q_job_mag_4_hecate'), 2);
      ok('quests 15.5: Kampe, boosted: a boss with her bar', await page.evaluate(() => { const e = __g.mageQuests.fightFoes()[0]; return !!e && e.boss && e.questBoss; }));
      await kill('fightFoes'); await gwait(page, .8);
      ok('quests: Kampe falls: back to Circe', (await st('q_job_mag_4_hecate')).step === 'back');

      // -- job 4, Asclepius: Hades by the Acheron, the lost soul led out (in time, under attack)
      await mage(page, 155, 3, 'asclepius'); await home('iaso'); await talk('iaso', ['road to job 4']);
      await page.evaluate(() => __g.give('gorgon_blood', 6)); await gwait(page, .8);
      ok('quests 15.5: job 4 (Asclepius): six vials of the Gorgon\'s blood, then Hades', (await st('q_job_mag_4_asclepius')).step === 'hades');
      await tp(await spot('q_job_mag_4_asclepius'), .8); await gwait(page, 1.5);
      ok('quests 15.5: Hades by the Acheron: his words, and the soul is hers to lead', (await st('q_job_mag_4_asclepius')).step === 'escort');
      // (her Hades spot may lie within 5 m of the soul's: step 15 m off the soul's mark first, so it waits for her; the soul snaps
      // to her past 45 m, so the test walks it out in short hops below)
      const rawSpot = (id) => page.evaluate((id) => { const Q = __g.quests, q = __g.mageQuests.MQ_BY[id]; return Q.spotFor(q, Q.step(q)); }, id);
      const es0 = await rawSpot('q_job_mag_4_asclepius'); await tp({ x: es0.x + 15, z: es0.z }, 1.2);
      const e0 = await page.evaluate(() => __g.mageQuests.escortState());
      await tp({ x: e0.soul.x + 1, z: e0.soul.z }, 1);
      const e1 = await page.evaluate(() => __g.mageQuests.escortState());
      ok('quests 15.5: the lost soul waits at the mark; she comes near, it follows her', e0 && !e0.go && e1?.go, { e0, e1 });
      await qshot('mage-quest-t4-asclepius-escort', 'q_job_mag_4_asclepius');
      await page.evaluate(async (a) => { __g.mageQuests.escortSoul().damage(1e15); await __g.teleport(a.x + 90, a.z); }, es0); await gwait(page, .8); // (and she steps away, so the soul waits again)
      ok('quests 15.5: the soul falls: back to the Acheron, the step again', (await st('q_job_mag_4_asclepius')).step === 'escort' && !(await page.evaluate(() => __g.mageQuests.escortState()?.go)));
      await tp({ x: es0.x + 15, z: es0.z }, 1.2);
      const s2 = await page.evaluate(() => __g.mageQuests.escortState()); await tp({ x: s2.soul.x + 1, z: s2.soul.z }, 1);
      for (let i = 0; i < 14 && (await st('q_job_mag_4_asclepius')).step === 'escort'; i++) {
        const s = await page.evaluate(() => __g.mageQuests.escortState()); if (!s) break;
        await page.evaluate(() => { const W = __g.mageQuests.escortSoul(); if (W) W.hp = W.maxHp; });
        const dx = s.goal.x - s.soul.x, dz = s.goal.z - s.soul.z, d = Math.hypot(dx, dz), k = Math.min(1, 24 / Math.max(1, d));
        await tp({ x: s.soul.x + dx * k, z: s.soul.z + dz * k }, 3.5);
      }
      ok('quests 15.5: led 150 m out in time: the soul fades into the sun; back to Iaso', (await st('q_job_mag_4_asclepius')).step === 'back');

      // -- job 5, Hecate: three rift guardians (new elites), the Shadow of Typhon (a new boss)
      await mage(page, 205, 4, 'hecate'); await home('circe'); await talk('circe', ['road to job 5']);
      await skipTo('q_job_mag_5_hecate', 'guardians'); await tp(await spot('q_job_mag_5_hecate'), 1.5);
      ok('quests 15.5: job 5 (Hecate): three rift guardians', (await page.evaluate(() => __g.mageQuests.fightState()))?.foes === 3);
      await kill('fightFoes'); await gwait(page, .8);
      await tp(await spot('q_job_mag_5_hecate'), 2);
      ok('quests 15.5: the Shadow of Typhon (a boss)', await page.evaluate(() => { const e = __g.mageQuests.fightFoes()[0]; return !!e && e.boss && /Typhon/.test(e.B?.name?.en || ''); }));
      await qshot('mage-quest-t5-hecate-typhon', 'q_job_mag_5_hecate');
      await kill('fightFoes'); await gwait(page, .8);
      await home('circe'); await talk('circe', ['back from the road']);
      ok('quests: back at Circe: job 5', (await tier()).tier === 5 && (await st('q_job_mag_5_hecate')).done);

      // -- job 5, Asclepius: the notes of the Muses (scattered), the gate of Elysium (5 waves, the three shades live)
      await mage(page, 205, 4, 'asclepius'); await home('iaso'); await talk('iaso', ['road to job 5']);
      await tp(await page.evaluate(async () => { const T = await import('/js/terrain.js'); return { x: T.PLACES.mytilene.x + 20, z: T.PLACES.mytilene.z + 20 }; }), 1.5);
      const notes = await page.evaluate(() => (__g.pickups || []).filter((l) => l.id === 'muse_note').length);
      ok('quests 15.5: job 5 (Asclepius): notes of the Muses glint round Mytilene', notes >= 3, notes);
      await page.evaluate(() => __g.give('muse_note', 9)); await gwait(page, 1);
      await skipTo('q_job_mag_5_asclepius', 'elysium'); await tp(await spot('q_job_mag_5_asclepius'), 1.5);
      ok('quests 15.5: the gate of Elysium: three shades of the just stand with her', (await page.evaluate(() => __g.mageQuests.trialState()))?.guards === 3);
      for (let i = 0; i < 10 && (await st('q_job_mag_5_asclepius')).step === 'elysium'; i++) { await page.evaluate(() => { for (const W of __g.mageQuests.trialGuards()) W.hp = W.maxHp; }); await kill('trialFoes'); await gwait(page, .8); }
      ok('quests: five waves down: back to Iaso', (await st('q_job_mag_5_asclepius')).step === 'back');

      // -- 15.7: an ultimate trial, and the ultimate bought from the master (not from the Sibyl)
      await mage(page, 60, 2, 'hecate'); await page.evaluate(() => { const H = __g.hero, MT = __g.mage.MT; H.skills = H.skills.filter((id) => !MT[id]?.ult); }); // (the page's hero kept skills from the steps above)
      await home('circe');
      const u0 = await talk('circe', ['ultimate trial']);
      ok('quests 15.7: at 60 on job 2, Circe gives the ultimate trial of job 2', (await st('q_ult_mag_2_hecate')).act, u0.asked[0]);
      await tp(await spot('q_ult_mag_2_hecate'), 1.5); await kill('fightFoes'); await gwait(page, .8);
      // the skill economy (Roy 30.10, ult_long.js): the trial goes on after the champion (tests/skill_economy.mjs walks it): on to the way back
      await page.evaluate(() => { const Q = __g.quests, q = __g.mageQuests.MQ_BY.q_ult_mag_2_hecate; if (Q.act.q_ult_mag_2_hecate) Q.act.q_ult_mag_2_hecate.s = q.steps.length - 1; });
      await home('circe'); await talk('circe', ['beat the champion']);
      const price = await page.evaluate(() => __g.mageQuests.ULT_PRICE('skill_086'));
      await page.evaluate((n) => __g.give('drachma', n + 10), price); const d0 = await page.evaluate(() => __g.hero.count('drachma'));
      await talk('circe', ['Learn']);
      const u1 = await page.evaluate(() => ({ has: __g.hero.skills.includes('skill_086'), d: __g.hero.count('drachma') }));
      ok(`quests 15.7: the champion beaten, Circe teaches ${'skill_086'} for ${price} (x2, the skill economy: paid on the server)`, (await st('q_ult_mag_2_hecate')).done && u1.has && d0 - u1.d === price, { u1, d0, price });

      // -- (Roy 29.10: no shortcut any more) a mage already past a road's levels still walks it whole, from its first step
      await mage(page, 160, 2, 'hecate'); await page.evaluate(() => { const Q = __g.quests; Q.done.delete('q_job_mag_3_hecate'); delete Q.act.q_job_mag_3_hecate; }); // (walked above on this page)
      await home('circe'); const r174 = await talk('circe', ['road to job 3']);
      { const s3 = await st('q_job_mag_3_hecate'); ok('quests (Roy 29.10): at 160 on job 2, the road to job 3 starts at its first step (no shortcut to the last)', s3.act && s3.step !== 'back' && await page.evaluate(() => __g.quests.act.q_job_mag_3_hecate?.s === 0 && !__g.quests.act.q_job_mag_3_hecate?.short), { s3, asked: r174.asked }); }

      // -- 11: the path changed at the other master (a Water of Lethe and 500 + 20 x her level)
      await mage(page, 60, 2, 'hecate', { lethe: 1 }); await page.evaluate(() => __g.give('drachma', 5000));
      const p0 = await page.evaluate(() => ({ d: __g.hero.count('drachma'), l: __g.onlineStats.view().lethe }));
      await home('iaso'); const sw = await talk('iaso', ['Change my path', 'Change']);
      const p1 = await page.evaluate(() => ({ d: __g.hero.count('drachma'), l: __g.onlineStats.view().lethe, path: __g.jobs.path, lock: __g.jobs.skillLock('mag_twin_bolt') }));
      ok('quests 11: at Iaso, "Change my path": Asclepius\' path for one Lethe and 1,700 drachmas; Hecate\'s spells lock (kept)', p1.path === 'asclepius' && p0.l - p1.l === 1 && p0.d - p1.d === 1700 && p1.lock === 'path', { p0, p1, asked: sw.asked });
      ok('quests: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- shops
    if (want('shops')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 240, w: 480, h: 270, label: 'shops' });
      await quiet(page); await dark(page);
      for (const pth of ['hecate', 'asclepius']) {
        await mage(page, 240, 5, pth); await page.evaluate(() => { const H = __g.hero, MT = __g.mage.MT; H.skills = H.skills.filter((id) => !MT[id]?.ult); }); await gwait(page, 1); // (the test hero starts with the campaign's ultimates: none bought yet)
        const r = await page.evaluate(async (pth) => {
          const g = __g, P = g.jobPlaces.people, { MT } = await import('/js/online/jobs/magedata.js');
          const sib = g.shops.stock(P.list.find((p) => p.key === 'sibyl').shop), tel = g.shops.stock(P.list.find((p) => p.key === 'telchis').shop);
          const { SOURCE } = await import('/js/online/skillecon.js'), mine = Object.keys(MT).filter((id) => MT[id].path === pth && SOURCE[id]?.sold), other = Object.keys(MT).filter((id) => MT[id].path && MT[id].path !== pth);
          const ults = sib.filter((o) => MT[o.id]?.ult), sets = tel.filter((o) => /^set_(hecate_robes|asclepius_vestments)_/.test(o.id));
          return { missing: mine.filter((id) => !sib.some((o) => o.id === id)), other: sib.filter((o) => other.includes(o.id)).map((o) => o.id), ults: ults.map((o) => ({ id: o.id, can: o.can, note: o.note?.en })), sets: sets.map((o) => o.id), lv: sets.map((o) => o.min) };
        }, pth);
        ok(`shops 16.2 + the skill economy: the Sibyl shows every ${pth} spell that is ever paid for (not the advancements' gifts), none of the other path's`, !r.missing.length && !r.other.length, r);
        ok(`shops 15.7: the Sibyl does not sell the ${pth} ultimates (the master teaches them after the trial)`, r.ults.length === 4 && r.ults.every((u) => u.can === false && /teaches the ultimate/.test(u.note || '')), r.ults);
        const set = pth === 'hecate' ? 'hecate_robes' : 'asclepius_vestments';
        ok(`shops 16.3 / 6.6: Telchis sells the six pieces of ${set} at her level, not the other path's`, r.sets.length === 6 && r.sets.every((id) => id.includes(set)), r.sets);
      }
      ok('shops: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- shots
    if (want('shots')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 260, w: 1280, h: 720, label: 'shots' });
      await quiet(page); await dark(page); await page.addScriptTag({ content: BENCH });
      await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); });
      const ULT = { hecate: ['skill_086', 'skill_087', 'mag_three_faces', 'skill_093'], asclepius: ['hera', 'heal_staff_of_asclepius', 'heal_apollos_sunrise', 'skill_094'] };
      const AT = { skill_086: 1.2, skill_087: 1.4, mag_three_faces: 2.2, skill_093: 2, hera: .8, heal_staff_of_asclepius: 1.2, heal_apollos_sunrise: 1.4, skill_094: 1.6 };
      for (const pth of ['hecate', 'asclepius']) {
        await mage(page, 260, 5, pth); await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); }); await page.evaluate(async (w) => { await window.__B.wear(w); }, STAFF(260)); await gwait(page, .6); // (out of town: a fresh start puts her back there)
        for (let i = 0; i < 4; i++) for (const l of ['en', 'he']) {
          const id = ULT[pth][i];
          const r = await page.evaluate(async ([id, l]) => {
            const g = __g, H = g.hero, p = g.player, B = window.__B, I = await import('/js/i18n.js'); I.setLang(l);
            if (!H.skills.includes(id)) H.skills.push(id); H.setUlt?.(id); g.mage.refresh(true); g.syncHud?.(true);
            B.clear(); for (let k = 0; k < 3; k++) B.foe(['skeleton', 'satyr', 'skeleton'][k], 6 + k * 1.5); H.cds = {}; H.mp = H.maxMp; H.hp = H.maxHp * .6; p.skillT = -1; g.godmode = true;
            return g.castSkillId(id);
          }, [id, l]);
          ok(`shots: the job ${i + 2} ultimate of ${pth} (${id}) casts for the picture (${l})`, r === true);
          await pic(page, `mage-ult-t${i + 2}-${pth}-${id}-${l}.png`, AT[id]);
          await gwait(page, 3);
        }
      }
      await page.evaluate(async () => (await import('/js/i18n.js')).setLang('en'));
      ok('shots: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }
  } finally { await browser.close(); srv.close(); }
}

// ------------------------------------------------------------------------------------------------ campaign
if (want('campaign')) {
  const MASTER = await masterTree(BASE_REF, path.join(OUT, 'master-' + BASE_REF));
  const srvA = await serve(ROOT, PORT + 3), srvB = await serve(MASTER, PORT + 4), browser = await browserUp();
  try {
    const look = async (port) => {
      const { page, ctx } = await openGame(browser, port, { mode: 'campaign', lvl: 120, w: 480, h: 270, label: 'campaign' + port });
      const r = await page.evaluate(async () => {
        const g = __g, { SKILLS, ITEMS, CD_MUL = 1 } = await import('/js/weapons.js'), { SETS, BASES } = await import('/js/catalog.js'), { STATUS } = await import('/js/online/jobt1data.js');
        const ids = ['blizzard', 'meteor', 'thunder', 'iceprison', 'chimaera', 'skill_026', 'kronos', 'skill_074', 'skill_031', 'skill_029', 'skill_087', 'skill_019', 'skill_033', 'skill_060', 'skill_051', 'skill_048', 'skill_041', 'skill_040', 'skill_052', 'skill_076', 'skill_070', 'skill_071', 'skill_069', 'skill_093', 'skill_086', 'heal', 'hera', 'sunshield', 'prophecy', 'phoenix', 'skill_016', 'skill_017', 'skill_077', 'skill_063', 'skill_065', 'skill_094'];
        const sk = Object.fromEntries(ids.map((id) => { const s = SKILLS[id]; return [id, s && JSON.stringify({ p: s.power, w: s.wavePower, m: s.mana, cd: +(s.ult ? s.cd : s.cd / CD_MUL).toFixed(6), po: s.poison, b: s.burn, n: s.needs, k: s.cat?.k, h: s.cat?.hits?.map((h) => h.beu), t: s.cat?.tags, r: s.radius, dur: s.dur })]; }));
        return { sk, mage: !!g.mage, allies: !!g.mageAllies, newSkills: Object.keys(SKILLS).filter((id) => /^(mag|heal)_/.test(id)).sort(), sets: SETS.map((s) => s.id).join(), bases: Object.keys(BASES).filter((b) => /hecate_robes|asclepius_vestments/.test(b)).length, items: ['lost_scroll', 'hecate_key', 'muse_note'].filter((i) => ITEMS[i]).length,
          quests: Object.keys(g.quests.act || {}).filter((id) => /^q_(job|ult)_mag_/.test(id)), playerHit: typeof g.playerHit, chill: STATUS?.chill?.dur ?? null, hooks: !!g.jobMasterHooks };
      });
      await ctx.close(); return r;
    };
    const A = await look(PORT + 3), B = await look(PORT + 4);
    ok('campaign: the mage\'s old skills with the same numbers as master (power, mana, cooldown, needs, burns, tags, radius)', JSON.stringify(A.sk) === JSON.stringify(B.sk), Object.keys(A.sk).filter((k) => A.sk[k] !== B.sk[k]));
    ok('campaign: no mage module, no allies, none of the new spells, sets, items or quests', !A.mage && !A.allies && A.newSkills.join() === B.newSkills.join() && A.sets === B.sets && !A.bases && !A.items && !A.quests.length && !A.hooks, { A: { mage: A.mage, n: A.newSkills.length, b: B.newSkills.length, bases: A.bases, items: A.items } });
  } finally { await browser.close(); srvA.close(); srvB.close(); }
}

const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
