// BETA ONLINE JOBS, phase 6 (Roy's jobs spec 7.1-7.3, 8-11 "job 1", 12.1, 13, 15.2-15.5; the coordinator 28.10): the four
// jobs' first tier played, the trials of the first oath, the replace price on the server, the halls' roads, the balance.
//   sim       tools/jobsim_all.mjs (balance-all.md): the game-mode single target of each job within 5% of 1.89 at 25, of each other at 25, 39
//   sql       20261102140000_jobs_t1.sql on a real Postgres (tests/sql/pg.mjs; skipped when there is none): replace_job takes
//             500 + 20 x the leaving job's level from characters.drachma (NO_DRACHMA, nothing changed, when short), and
//             js/online/jobsdev.js answers the same
//   cast      online (the page's stand-in server): every job-1 skill of every job casts, does its damage (its BEU x the tier
//             factor x the job's knob, within the blow's own spread) and its effect (statuses, moves, buffs, theft, ward);
//             the needs (bow, shield, magic...); the spark in place of the basic blow; the free skills of each oath
//   trainer   each hall's trainer sells exactly the job-1 skills of its job that she has not learnt (and only to her job)
//   trials    15.2 hold the line (three waves; leaving and the clock fail it), 15.3 the gourds (all six; the clock fails
//             them), 15.4 the den (dogs, seen -> back to the start; unseen -> the chest), 15.5 maenads only by night; the
//             master swears her when she is back (the old "swear at 10" is gone)
//   roads     online: a road from the main roads to each hall (the den's ends short); the campaign has none of them
//   campaign  branch vs master (git archive of BASE_REF on PORT+1): the same skills, numbers, roads, quests
//   node tests/jobs_t1.mjs [sim|sql|cast|trainer|trials|roads|campaign ...]   Env: PORT (default 9815), BASE_REF (3ec6a49), SHOTS
import { ok, tally, serve, browserUp, openGame, shot, quiet, freshServer, sleep, masterTree, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9815), BASE_REF = process.env.BASE_REF || '3ec6a49';
const OUT = '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad';
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 100 }).catch(() => {}); };
const until = (page, fn, arg, ms = 180000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 150 }).catch(() => {});
const goto = async (page, x, z, secs = .6) => { await page.evaluate(async ([x, z]) => { await __g.teleport(x, z); }, [x, z]); await gwait(page, secs); };

// ------------------------------------------------------------------------------------------------ sim
if (want('sim')) {
  const out = execFileSync('node', [path.join(ROOT, 'tools/jobsim_t1.mjs')], { encoding: 'utf8' });
  // balance-all.md (28.10): one convention for the four jobs: as the game plays it (casts, mana), on 13.3's 1.89 at the representative level 25
  const all = JSON.parse(execFileSync('node', [path.join(ROOT, 'tools/jobsim_all.mjs'), '--json'], { encoding: 'utf8' })), at = (L) => all.rows.find((r) => r.L === L);
  const J = ['warrior', 'archer', 'rogue', 'hecate'], off25 = J.map((j) => +((at(25)[j].one / 1.89 - 1) * 100).toFixed(1));
  ok(`sim 13.3: as the game plays it, every job's single target within 5% of 1.89 at 25: ${off25.join(', ')}%`, off25.every((x) => Math.abs(x) <= 5), off25);
  const between = (L) => { const v = J.map((j) => at(L)[j].one), m = v.reduce((a, x) => a + x, 0) / v.length; return Math.max(...v.map((x) => Math.abs(x / m - 1))); };
  ok('sim 13.1: the four jobs\' single target within 5% of each other at 25 and 39 (DEX crit in)', between(25) <= .05 && between(39) <= .05, [10, 25, 39].map((L) => +(between(L) * 100).toFixed(1)));
  const spec = out.slice(out.indexOf('13.3 rules'), out.indexOf('as the game plays it')).split('\n').filter((l) => /^\| 39 \|/.test(l))[0] || '';
  const v = [...spec.matchAll(/\| (\d\.\d\d) \(/g)].map((m) => +m[1]);
  ok('sim 13.3: under the spec\'s own rules every job lands on 13.3\'s 1.89 at 39 (+-3%)', v.length === 4 && v.every((x) => Math.abs(x / 1.89 - 1) < .03), v);
}

// ------------------------------------------------------------------------------------------------ sql
if (want('sql')) {
  if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
  else {
    const pg = await startPg({ db: 'jobs_t1' });
    ok('sql: every migration applies on a fresh database, jobs_t1 last (of phase 6; phase 7\'s jobs_<job> come after)', pg.files.includes('20261102140000_jobs_t1.sql'), pg.files.slice(-2)); // BETA ONLINE JOBS phase 7 (28.10): the jobs' own migrations follow
    const u = pg.one(`insert into auth.users (email, raw_user_meta_data) values ('kleio@x.invalid', '{"username":"kleio"}') returning id`);
    const c = pg.one(`select (public.create_character('Kleio', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, u);
    const row = () => JSON.parse(pg.one(`select row_to_json(x) from (select level, rev, lethe, drachma, jobs, active_job from public.characters where id = '${c}') x`));
    const seq = [], call = (name, args) => { const a = Object.entries(args).map(([k, v]) => `${k} => '${v}'`).join(', '); const e = pg.err(`select public.${name}(p_id => '${c}', p_rev => ${row().rev}, ${a})`, u); seq.push({ name, args, code: e }); return e; };
    const set = (o) => { pg.q(`update public.characters set ${Object.entries(o).map(([k, v]) => `${k} = ${v}`).join(', ')} where id = '${c}'`); seq.push({ set: o }); };
    set({ level: 40, lethe: 3, drachma: 1000 });
    pg.jobQuestsDone(c); // (the quests in front of the advances: tests/server_checks.mjs)
    pg.q(`select public.job_advance('${c}', 'warrior', ${row().rev})`, u); seq.push({ name: 'job_advance', args: { p_job: 'warrior' }, code: 'NO_ERROR' });
    const a0 = row();
    ok('sql 5.7: 1,000 drachmas, the warrior at 40 (price 1,300) -> NO_DRACHMA, and nothing changed (job, Lethe, purse)', call('replace_job', { p_old: 'warrior', p_new: 'rogue' }) === 'NO_DRACHMA' && (() => { const a = row(); return a.active_job === 'warrior' && a.lethe === a0.lethe && +a.drachma === 1000 && !a.jobs.warrior.archived; })(), row());
    set({ drachma: 2000 });
    const ans = JSON.parse(pg.one(`select public.replace_job('${c}', ${row().rev}, 'warrior', 'rogue')`, u)); seq.push({ name: 'replace_job', args: { p_old: 'warrior', p_new: 'rogue' }, code: 'NO_ERROR' });
    const a1 = row();
    ok('sql 5.7: with 2,000 the server takes 500 + 20 x 40 = 1,300 itself (and answers fee 1300, drachma 700)', ans.fee === 1300 && +ans.drachma === 700 && +a1.drachma === 700 && a1.active_job === 'rogue' && a1.lethe === a0.lethe - 1, { fee: ans.fee, d: ans.drachma, row: a1.drachma });
    ok('sql 5.7: back to the warrior from the rogue at 30 costs 1,100: 700 is short -> NO_DRACHMA', call('replace_job', { p_old: 'rogue', p_new: 'warrior' }) === 'NO_DRACHMA' && +row().drachma === 700);
    set({ drachma: 1100 });
    ok('sql 5.7: with exactly 1,100 it goes (0 left)', call('replace_job', { p_old: 'rogue', p_new: 'warrior' }) === 'NO_ERROR' && +row().drachma === 0 && row().active_job === 'warrior');
    // the second job's price is its own level, not the active one's
    set({ drachma: 5000, lethe: 2 });
    pg.q(`select public.job_advance('${c}', 'archer', ${row().rev})`, u); seq.push({ name: 'job_advance', args: { p_job: 'archer' }, code: 'NO_ERROR' });
    const lvA = row().jobs.archer.level, before = +row().drachma;
    ok(`sql 5.7: the second job (archer ${lvA}) replaced costs 500 + 20 x ${lvA}, not the active warrior's 40`, call('replace_job', { p_old: 'archer', p_new: 'mage' }) === 'NO_ERROR' && before - +row().drachma === 500 + 20 * lvA, { paid: before - +row().drachma });
    // the stand-in server: the same codes (its purse is the hero's, the page takes the fee)
    const { devServer } = await import(path.join(ROOT, 'js/online/jobsdev.js'));
    const purse = { d: 0 }, g = { hero: { level: 1, exp: 0, count: () => purse.d } }, dv = devServer(g, { level: 1, lethe: 0 });
    const codes = [];
    for (const s of seq) {
      if (s.set) { if (s.set.level != null) g.hero.level = s.set.level; if (s.set.lethe != null) dv.row.lethe = s.set.lethe; if (s.set.drachma != null) purse.d = s.set.drachma; continue; }
      let code = 'NO_ERROR', r = null; try { r = await dv.rpc(s.name, { ...s.args, p_rev: 0 }); } catch (e) { code = e.code; }
      if (r?.fee) purse.d -= r.fee; // (the page takes it)
      codes.push(`${s.name}:${code === s.code ? 'same' : code + '!=' + s.code}`);
    }
    ok('sql: jobsdev.js answers the same sequence the same way (NO_DRACHMA included)', codes.every((x) => x.endsWith('same')), codes);
  }
}

// ------------------------------------------------------------------------------------------------ the bench (in the page)
const BENCH = `window.__B = (() => {
  const g = __g;
  const clear = () => { for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0; };
  const wear = async (weapon, off) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; for (const id of [weapon, off].filter(Boolean)) C.resolve(id);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon);
    if (off) { if (!H.gearOwned.includes(off)) H.gearOwned.push(off); H.wear(off); } p.wearGear(); return { style: H.W.style, off: H.gear.shield }; };
  // a still foe in front of her (or with its back to her), its blows counted
  const foe = (type = 'skeleton', dist = 4, o = {}) => { const p = g.player, a = p.facing;
    const e = g.spawnEnemy(type, p.pos.x + Math.sin(a) * dist, p.pos.z + Math.cos(a) * dist, { level: g.hero.level }); e.maxHp = e.hp = 1e9; e.keepOut = () => {}; e.state = 'stagger'; e.t = 1e9; e.petT = 0;
    e.facing = o.back ? a : a + Math.PI; if (e.rig?.root) e.rig.root.rotation.y = e.facing;
    const log = []; const od = e.damage.bind(e); e.damage = (amt, from, op = {}) => { log.push(op.crit ? amt / 1.75 : amt); log.raw = (log.raw || 0) + amt; return od(amt, from, op); }; e.__log = log;
    let hpv = e.hp, lost = 0; Object.defineProperty(e, 'hp', { get: () => hpv, set: (v) => { if (v < hpv && hpv - v < 1e6) lost += hpv - v; hpv = v; }, configurable: true }); e.__lost = () => lost; // (what it really lost; a re-scaled health, a night layer, is not a blow)
    e.__slow = false; const os = e.slowBy.bind(e); e.slowBy = (k, d) => { if (k >= 1) e.__slow = true; return os(k, d); }; return e; };
  return { clear, wear, foe };
})();`;

// what one skill should do to one foe (7.1): its budget x the tier factor x the job's knob x her unit (the old skills' power
// fields and the catalog's beu were set from it by jobt1.js refresh)
const SPEC = {
  warrior: { gear: [['sa_marathon_dory@39'], ['sa_grove_kopis@39', 'sa_shepherd_bulwark@39']] },
  archer: { gear: [['sa_arc_scythian_recurve@39', 'sa_arc_bronze_arrows@40']] },
  rogue: { gear: [['sa_rog_xiphidion@39']] },
  mage: { gear: [['sa_mag_torch_staff@39']] },
};
// the skills with no damage of their own: what each must do instead
const EFFECT = {
  stoneskin: 'buff', war_challenge: 'taunt', arc_hunters_mark: 'mark', arc_ember_arrows: 'ember', fog: 'fog', heal: 'heal', mag_blink: 'blink', mag_mana_ward: 'ward',
};

if (want('cast') || want('trainer') || want('trials') || want('roads')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    // ---------------------------------------------------------------------------------------------- cast
    if (want('cast')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 39, w: 800, h: 450, label: 'cast' });
      await quiet(page); await page.addScriptTag({ content: BENCH });
      const results = {};
      for (const job of ['warrior', 'archer', 'rogue', 'mage']) {
        await freshServer(page, { level: 39 });
        const adv = await page.evaluate(async (job) => { const g = __g, r = await g.jobs.advance(job); return { ok: r?.ok, active: g.jobs.active, code: r?.code }; }, job);
        ok(`cast: a ${job} at 39 (the stand-in server)`, adv.ok && adv.active === job, adv);
        await gwait(page, .8); // (the oath's free skills, given by an updater)
        await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); }); // (out of Elaia: no skills in a town's peace)
        const free = await page.evaluate(async (job) => { const g = __g, { FREE } = await import('/js/online/jobt1data.js'); return { want: FREE[job], has: FREE[job].filter((id) => g.hero.skills.includes(id)) }; }, job);
        ok(`cast 7.3: the ${job}'s oath gives its free skills (${free.want.join(', ')})`, free.has.length === free.want.length, free);
        for (const [weapon, off] of SPEC[job].gear) {
          await page.evaluate(async ([w, o]) => { await window.__B.wear(w, o); }, [weapon, off]); await gwait(page, .8); // (the weapon in hand first)
          const ids = await page.evaluate(async (job) => { const g = __g, { T1 } = await import('/js/online/jobt1data.js'), H = g.hero; const ids = Object.keys(T1).filter((id) => T1[id].job === job); for (const id of ids) if (!H.skills.includes(id)) H.skills.push(id); g.jobT1.refresh(true); return ids.filter((id) => !g.jobs.skillLock(id)); }, job);
          for (const id of ids) {
            if (results[id]?.ok) continue;
            const r = await page.evaluate(async ([id, job]) => {
              const g = __g, H = g.hero, p = g.player, B = window.__B, { T1, beuOf, STATUS } = await import('/js/online/jobt1data.js'), { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js');
              B.clear(); H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp;
              const back = id === 'rog_backstab', e = B.foe(id === 'rog_cutpurse' ? 'satyr' : 'skeleton', id === 'arc_backstep_shot' ? 6 : id === 'skill_005' ? 5.2 : 3.2, { back });
              if (id === 'rog_cutpurse') { e.buffUntil = g.time + 30; e.buffK = 1.3; }
              const pos0 = { x: p.pos.x, z: p.pos.z }, d0 = H.count('drachma'), mp0 = H.mp, gd0 = H.stats.guard;
              const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1);
              const { JOB_MUL } = await import('/js/online/jobt1data.js'); const want = beuOf(id) * (id === 'mag_hecate_spark' ? JOB_MUL.mage : g.jobT1.kOf(id)) * unit * (back ? 2 : 1) * (await import('/js/skillrules.js')).dmgMulOf((await import('/js/weapons.js')).SKILLS[id]); // (Roy 05.11: an attack that is not an ultimate x.8) // (the spark: basic-blow units, no tier factor)
              const cast = g.castSkillId(id);
              window.__probe = { id, e, want, pos0, d0, mp0, gd0, cast, mana: SKILLS[id].mana };
              return { cast, want: Math.round(want), mana: SKILLS[id].mana, mpSpent: Math.round(mp0 - H.mp) };
            }, [id, job]);
            const T = await page.evaluate(async (id) => (await import('/js/online/jobt1data.js')).T1[id], id);
            await gwait(page, T.beu ? (['fangs', 'venom', 'fireball', 'skill_002'].includes(id) ? 7 : 2.6) : 1.2);
            const after = await page.evaluate(async (id) => {
              const g = __g, H = g.hero, p = g.player, P = window.__probe, e = P.e, s = e._t1 || {}, t = g.time;
              const got = e.__log.reduce((a, x) => a + x, 0) + Math.max(0, e.__lost() - (e.__log.raw || 0)); // (a crit counted as a plain blow; the old skills' burns and poisons go straight to its health)
              const out = { got: Math.round(got), n: e.__log.length, ratio: P.want ? +(got / P.want).toFixed(2) : null, moved: +Math.hypot(p.pos.x - P.pos0.x, p.pos.z - P.pos0.z).toFixed(1), cd: +(H.cds[id] || 0).toFixed(1),
                sunder: s.sunder > t, mark: s.mark > t, expose: !!s.expose && s.expose.until > t, shock: s.shock > t, taunt: s.taunt > t, chill: s.chill?.n || 0, frozen: (e.stunT || 0) > 0 || (e.freezeT || 0) > 0,
                rooted: !!e.__slow, stolen: H.count('drachma') - P.d0, buff: (e.buffUntil || 0) > t, ember: g.jobT1.T1S.emberUntil > t, ward: g.jobT1.T1S.wardUntil > t, guard: H.stats.guard - P.gd0, fog: !!(g.fogUntil > t || p.hidden || p.invisT > 0 || g.skillCore?.active?.length), speedBuff: !!(g.skillFx.buffs || []).find((b) => b.id === 'stride') };
              return out;
            }, id);
            const okDmg = !T.beu || (after.ratio >= .8 && after.ratio <= 1.3);
            let okFx = true, fx = '';
            switch (id) {
              case 'war_shield_bash': okFx = after.sunder; fx = 'sunder'; break;
              case 'war_challenge': okFx = after.taunt; fx = 'taunt'; break;
              case 'arc_hunters_mark': okFx = after.mark; fx = 'mark'; break;
              case 'arc_snare_arrow': okFx = after.rooted; fx = 'root'; break;
              case 'arc_backstep_shot': okFx = after.moved > 3; fx = 'hop back'; break;
              case 'arc_ember_arrows': okFx = after.ember; fx = 'ember'; break;
              case 'rog_backstab': okFx = after.expose; fx = 'x2 + expose'; break;
              case 'dash': okFx = after.speedBuff && after.moved < 1; fx = 'speed only (rogue_speed_skill.mjs)'; break; // Roy 09.11
              case 'rog_cutpurse': okFx = after.stolen > 0 && !after.buff; fx = 'theft + blessing'; break;
              case 'mag_static_bolt': okFx = after.shock; fx = 'shock'; break;
              case 'skill_008': okFx = after.chill >= 1 || after.frozen; fx = 'chill'; break;
              case 'mag_blink': okFx = after.moved > 6; fx = 'blink'; break;
              case 'mag_mana_ward': okFx = after.ward; fx = 'ward'; break;
              default: break;
            }
            const pass = r.cast && okDmg && okFx;
            results[id] = { ok: pass, job, ...r, ...after, fx };
            ok(`cast ${job} ${id}: casts${T.beu ? `, ${after.got} vs ${r.want} (x${after.ratio})` : ''}${fx ? `, ${fx}` : ''}${r.mpSpent ? `, ${r.mpSpent} mana` : ''}`, pass, pass ? '' : { r, after });
          }
          if (job === 'archer' || job === 'mage') await shot(page, `t1-${job}-en.png`);
        }
      }
      // the spark in place of the basic blow; a refused one (no mana) falls back
      const sp = await page.evaluate(async () => {
        const g = __g, H = g.hero, p = g.player, B = window.__B; B.clear(); const e = B.foe('skeleton', 6); H.mp = H.maxMp; const mp0 = H.mp;
        const on = g.jobT1.sparkOn(); const r = g.playerHit(p, 0, null); window.__sp = { e, mp0 }; return { on, r, mp: Math.round(mp0 - H.mp) };
      });
      await gwait(page, 1.2);
      const sp2 = await page.evaluate(() => { const g = __g, P = window.__sp; const n = P.e.__log.length; g.hero.mp = 0; const off = g.jobT1.sparkOn(); return { n, off }; });
      ok('cast 11: a mage\'s basic blow is Hecate\'s Spark (it flies, lands, costs its mana); with no mana it is her staff again', sp.on && sp.r === true && sp.mp >= 2 && sp2.n >= 1 && !sp2.off, { sp, sp2 });
      // the needs: an archer's skills want a bow, a mage's a wand or staff
      const needs = await page.evaluate(async () => { const g = __g, J = g.jobs; await window.__B.wear('sa_grove_kopis@39'); g.jobT1.refresh(true); return { lock: J.skillLock('skill_002'), spark: g.jobT1.sparkOn() }; });
      ok('cast 7.3: a mage with a sword: her spells are locked (another job\'s weapon or need magic) and her basic blow is no spark', /need_magic|weapon/.test(String(needs.lock)) && !needs.spark, needs);
      ok('cast: no page errors', errors.length === 0, errors.slice(0, 3));
      const failed = Object.entries(results).filter(([, v]) => !v.ok).map(([k]) => k);
      console.log('      skills tried', Object.keys(results).length, 'failed', failed);
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- trainer
    if (want('trainer')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 39, w: 800, h: 450, label: 'trainer' });
      await quiet(page);
      for (const [job, tr] of [['warrior', 'enyo'], ['archer', 'iphigenia'], ['rogue', 'agamede'], ['mage', 'sibyl']]) {
        await freshServer(page, { level: 39 });
        const r = await page.evaluate(async ([job, tr]) => {
          const g = __g, H = g.hero; await g.jobs.advance(job); await new Promise((r) => setTimeout(r, 50));
          const { T1 } = await import('/js/online/jobt1data.js'), { questOnly } = await import('/js/online/questskills.js'), P = g.jobPlaces.people, shop = P.list.find((p) => p.key === tr).shop;
          H.skills = H.skills.filter((id) => !T1[id]); g.jobT1.refresh(true);
          const stock0 = g.shops.stock(shop), stock = stock0.filter((o) => o.kind === 'skill').map((o) => o.id), { SOURCE } = await import('/js/online/skillecon.js'), mine = Object.keys(T1).filter((id) => T1[id].job === job && !questOnly(id) && SOURCE[id]?.sold); // (the skill economy, Roy 30.10: the oath's gifts are not sold) // (the mobility moves sit in T1 but are a quest's gift, never sold: Roy 30.10)
          const other = P.list.find((p) => p.shop?.role === 'job_trainer' && p.shop.job !== job).shop, os = g.shops.stock(other).filter((o) => o.kind === 'skill' && o.can !== false).map((o) => o.id); // (shown there, but not for sale to her)
          return { prices: stock0.filter((o) => T1[o.id] && o.price[0].n !== SOURCE[o.id].price).map((o) => o.id), missing: mine.filter((id) => !stock.includes(id)), extra: stock.filter((id) => T1[id] && T1[id].job !== job), n: stock.length, otherT1: os.filter((id) => T1[id]) };
        }, [job, tr]);
        ok(`trainer 16.2: ${tr} sells every job-1 skill of the ${job} but the oath's gifts (${r.n}), at the economy's job-1 prices (skillecon.js JOB1_PRICE), none of another job's; another hall's trainer shows its own but sells her none`, !r.missing.length && !r.extra.length && !r.otherT1.length && !r.prices.length, r);
      }
      ok('trainer: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- trials
    if (want('trials')) {
      for (const lang of ['en', 'he']) {
        if (lang === 'he' && !process.env.SHOTS) break; // (the Hebrew run is for the pictures)
        const { page, errors } = await openGame(browser, PORT, { lvl: 12, w: 960, h: 540, label: 'trials-' + lang, lang });
        await quiet(page); await freshServer(page, { level: 12 });
        await page.evaluate(() => { const g = __g; g.godmode = true; g.cam.zoom = 2.2; });
        // ---- 15.2 hold the line: three waves at the mound; leaving fails it; the clock fails it; three waves down -> back
        const w0 = await page.evaluate(() => { const g = __g, Q = g.quests, jq = g.jobQuests, q = jq.JQ_BY.q_job_war_1; Q.begin('q_job_war_1', 'Kallimachos'); for (let i = 0; i < 6 && Q.extStep('q_job_war_1') !== 'line'; i++) Q.advance(q); const s = Q.step(q); return { step: Q.extStep('q_job_war_1'), at: Q.spotFor(q, s) }; });
        ok(`trials 15.2 (${lang}): Kallimachos' trial reaches "hold the line" at the mound`, w0.step === 'line' && !!w0.at, w0);
        await goto(page, w0.at.x + 2, w0.at.z + 2); await until(page, () => __g.jobQuests.trialState()?.foes > 0);
        const w1 = await page.evaluate(() => ({ s: __g.jobQuests.trialState(), types: __g.enemies.filter((e) => e.trialFoe && !e.dead).map((e) => e.type) }));
        if (lang === 'en') ok('trials 15.2: at the mark the first wave comes (4 myrmekes), 240 s on the clock', w1.s?.wave === 0 && w1.s.waves === 3 && w1.types.length === 4 && w1.types.every((t) => t === 'myrmex') && w1.s.t > 200, w1);
        await gwait(page, 1); await shot(page, `t1-trial-line-${lang}.png`);
        if (lang === 'en') {
          await goto(page, w0.at.x + 70, w0.at.z); await until(page, () => !__g.jobQuests.trialState());
          const w2 = await page.evaluate(() => ({ s: __g.jobQuests.trialState(), left: __g.enemies.filter((e) => e.trialFoe && !e.dead).length, step: __g.quests.extStep('q_job_war_1') }));
          ok('trials 15.2: leaving the field fails it (the raiders gone, the step starts over)', !w2.s && w2.left === 0 && w2.step === 'line', w2);
          await goto(page, w0.at.x + 2, w0.at.z + 2); await until(page, () => __g.jobQuests.trialState()?.foes > 0);
          await page.evaluate(() => __g.jobQuests.trialClock(.1)); await until(page, () => !__g.jobQuests.trialState());
          ok('trials 15.2: the clock runs out: failed, the step starts over', await page.evaluate(() => !__g.jobQuests.trialState() && __g.quests.extStep('q_job_war_1') === 'line'));
          await goto(page, w0.at.x + 2, w0.at.z + 2); await until(page, () => __g.jobQuests.trialState()?.foes > 0);
          const waves = [];
          for (let k = 0; k < 3; k++) {
            await until(page, (k) => __g.jobQuests.trialState()?.wave === k && __g.jobQuests.trialState().foes > 0, k, 60000);
            waves.push(await page.evaluate(() => { const g = __g, f = g.enemies.filter((e) => e.trialFoe && !e.dead); const r = { wave: g.jobQuests.trialState()?.wave, types: [...new Set(f.map((e) => e.type))], n: f.length, lv: f.map((e) => e.level) }; for (const e of f) { e.hp = 1; e.damage?.(1e7, g.player.pos, {}); } return r; }));
            await gwait(page, .6);
          }
          await until(page, () => __g.quests.extStep('q_job_war_1') === 'back', null, 60000);
          const w3 = await page.evaluate(() => __g.quests.extStep('q_job_war_1'));
          ok('trials 15.2: three waves (4 myrmekes, 3 maenads, 2 Marathon bulls) down in time: passed, back to Kallimachos', w3 === 'back' && waves.map((w) => w.types.join() + w.n).join('|') === 'myrmex4|maenad3|marathonBull2', { waves, w3 });
          // the master swears her (the oath only now)
          const sw = await page.evaluate(async () => { const g = __g, jq = g.jobQuests; if (!jq.firstBack('warrior')) return { back: false }; const r = await g.jobs.chiron.firstOath('warrior'); if (r?.ok) jq.firstDone('warrior'); return { back: true, ok: r?.ok, job: g.jobs.active, done: g.quests.done.has('q_job_war_1') }; });
          ok('trials 15.2: back with Kallimachos, the oath: a warrior; the quest done', sw.back && sw.ok && sw.job === 'warrior' && sw.done, sw);
        }
        // ---- 15.3 the gourds: six in 90 s; the clock fails them
        await freshServer(page, { level: 12 });
        const a0 = await page.evaluate(() => { const g = __g, Q = g.quests, q = g.jobQuests.JQ_BY.q_job_arc_1; Q.begin('q_job_arc_1', 'Atalanta'); for (let i = 0; i < 6 && Q.extStep('q_job_arc_1') !== 'gourds'; i++) Q.advance(q); return { step: Q.extStep('q_job_arc_1'), at: Q.spotFor(q, Q.step(q)) }; });
        await goto(page, a0.at.x + 1, a0.at.z + 1); await until(page, () => !!__g.jobQuests.gourdState());
        const a1 = await page.evaluate(() => __g.jobQuests.gourdState());
        ok(`trials 15.3 (${lang}): at Atalanta's mark six gourds swing, 90 s`, a0.step === 'gourds' && a1?.left === 6 && a1.t > 80, { a0, a1 });
        await page.evaluate(() => { __g.cam.yaw = Math.PI / 4; }); await gwait(page, 1); await shot(page, `t1-trial-gourds-${lang}.png`);
        if (lang === 'en') {
          await page.evaluate(() => __g.jobQuests.gourdClock(.1)); await until(page, () => !__g.jobQuests.gourdState());
          ok('trials 15.3: the clock runs out: the gourds hang again (the step starts over)', await page.evaluate(() => !__g.jobQuests.gourdState() && __g.quests.extStep('q_job_arc_1') === 'gourds'));
          await gwait(page, 3.5); await until(page, () => !!__g.jobQuests.gourdState());
          // a real hit: her arrow (an archer's basic shot) breaks one; the rest struck
          const a2 = await page.evaluate(async () => { const g = __g; await g.jobs.advance('archer'); const H = g.hero, p = g.player, gd = g.dummies.filter((x) => x.gourd && !x.hit); const x = gd[0]; p.facing = Math.atan2(x.pos.x - p.pos.x, x.pos.z - p.pos.z); for (const y of gd.slice(1)) y.struck(); x.struck(); return { left: g.jobQuests.gourdState()?.left ?? 0 }; });
          await until(page, () => __g.quests.extStep('q_job_arc_1') === 'back', null, 30000);
          ok('trials 15.3: all six broken in time: passed, back to Atalanta', await page.evaluate(() => __g.quests.extStep('q_job_arc_1') === 'back'), a2);
        }
        // ---- 15.4 the den: the start 55 m out, three watchdogs; one that gives chase sends her back; unseen at the room: the chest
        await freshServer(page, { level: 12 });
        const r0 = await page.evaluate(() => { const g = __g, Q = g.quests, q = g.jobQuests.JQ_BY.q_job_rog_1; g.jobPlaces.showDen(); Q.begin('q_job_rog_1', 'Autolycus'); for (let i = 0; i < 6 && Q.extStep('q_job_rog_1') !== 'den'; i++) Q.advance(q); const B = Q.spotFor(q, Q.step(q)); return { step: Q.extStep('q_job_rog_1'), B, A: Q.targetOf(q) }; });
        ok(`trials 15.4 (${lang}): Autolycus' trial is a sneak, its start ~55 m from the room`, r0.step === 'den' && r0.B && r0.A && Math.abs(Math.hypot(r0.A.x - r0.B.x, r0.A.z - r0.B.z) - 55) < 2, r0);
        await goto(page, r0.A.x, r0.A.z); await until(page, () => __g.jobQuests.sneakState()?.go && __g.jobQuests.sneakState().dogs === 3, null, 60000);
        const r1 = await page.evaluate(() => __g.jobQuests.sneakState());
        if (lang === 'en') ok('trials 15.4: at the start the sneak begins and three watchdogs take their posts', r1?.go && r1.dogs === 3, r1);
        await page.evaluate(([bx, bz]) => { const p = __g.player.pos; __g.cam.yaw = Math.atan2(bx - p.x, bz - p.z) + Math.PI; }, [r0.B.x, r0.B.z]); await gwait(page, .8); await shot(page, `t1-trial-den-${lang}.png`);
        if (lang === 'en') {
          await page.evaluate(() => { const d = __g.enemies.find((e) => e.watchdog && !e.dead); d.state = 'chase'; });
          await until(page, () => !__g.jobQuests.sneakState()?.go, null, 30000);
          ok('trials 15.4: a dog gives chase: back to the start (the dogs gone)', await page.evaluate(() => !__g.jobQuests.sneakState()?.go && !__g.enemies.some((e) => e.watchdog && !e.dead)));
          await goto(page, r0.A.x + .5, r0.A.z + .5); await until(page, () => __g.jobQuests.sneakState()?.go, null, 30000);
          await page.evaluate(() => { for (const e of __g.enemies) if (e.watchdog) e.aggro = 0; });
          await goto(page, r0.B.x + .5, r0.B.z + .5); await until(page, () => __g.quests.step(__g.jobQuests.JQ_BY.q_job_rog_1)?.k === 'chest', null, 60000);
          ok('trials 15.4: unseen in the treasure room: on to the chest', await page.evaluate(() => __g.quests.step(__g.jobQuests.JQ_BY.q_job_rog_1)?.k === 'chest'));
        }
        // ---- 15.5 maenads by night only
        if (lang === 'en') {
          await freshServer(page, { level: 12 });
          const m = await page.evaluate(async () => {
            const g = __g, Q = g.quests, q = g.jobQuests.JQ_BY.q_job_mag_1; Q.begin('q_job_mag_1', 'Circe'); for (let i = 0; i < 6 && Q.step(q)?.k !== 'kill'; i++) Q.advance(q);
            const E = g.jobPlaces.people.elaia || { x: g.player.pos.x, z: g.player.pos.z }, p = g.player.pos;
            const kill = () => { const e = g.spawnEnemy('maenad', p.x + 3, p.z, { level: 10 }); e.hp = 1; e.damage(1e6, p, {}); return new Promise((r) => setTimeout(r, 400)); };
            const sky = g.world.sky, was = Object.getOwnPropertyDescriptor(sky, 'isNight'); const setN = (v) => Object.defineProperty(sky, 'isNight', { value: v, configurable: true, writable: true });
            setN(false); await kill(); const day = Q.act.q_job_mag_1?.n | 0;
            setN(true); await kill(); const night = Q.act.q_job_mag_1?.n | 0;
            if (was) Object.defineProperty(sky, 'isNight', was); else delete sky.isNight;
            return { k: Q.step(q)?.k, day, night };
          });
          ok('trials 15.5: Circe\'s maenads count only by night (a day kill: 0; a night kill: 1)', m.k === 'kill' && m.day === 0 && m.night === 1, m);
          // the old shortcut is gone: a master at 10 gives the trial, not the oath
          { const at = await page.evaluate(() => { const p = __g.jobPlaces.people.list.find((q) => q.key === 'atalanta'); return { x: p.x, z: p.z }; }); await goto(page, at.x + 2.5, at.z + 2.5); await until(page, () => !!__g.jobPlaces.people.list.find((q) => q.key === 'atalanta')?.rig, null, 60000); }
          const opts = await page.evaluate(async () => { const g = __g, P = g.jobPlaces.people, p = P.list.find((q) => q.key === 'atalanta'); const asked = [], keep = { choose: g.S.choose, talk: g.S.talk, say: g.S.say }; g.S.talk = async () => {}; g.S.say = async () => {}; g.S.choose = async (k, txt, o) => { asked.push(o.map((x) => x.en || x)); return o.length - 1; }; try { await Promise.race([P.talk(p), new Promise((r) => setTimeout(r, 20000))]); } finally { Object.assign(g.S, keep); } return asked; });
          ok('trials 15.2-15.5: no "swear at level 10" shortcut: Atalanta offers her trial, not an oath', opts.length && opts[0].some((s) => /trial/i.test(s)) && !opts[0].some((s) => /first oath|swear/i.test(s)), opts);
        }
        ok(`trials (${lang}): no page errors`, errors.length === 0, errors.slice(0, 3));
        await page.context().close();
      }
    }

    // ---------------------------------------------------------------------------------------------- roads
    if (want('roads')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 12, w: 800, h: 450, label: 'roads' });
      const r = await page.evaluate(async () => {
        const g = __g, T = await import('/js/terrain.js'), H = g.jobPlaces.HALLS;
        return Object.fromEntries(Object.values(H).map((h) => { const road = T.roads.find((r) => r.hall === h.id); if (!road) return [h.id, null]; const a = road.pts[0], b = road.pts.at(-1); let onMain = Infinity; for (const r2 of T.roads) if (!r2.spur) for (const q of r2.pts) onMain = Math.min(onMain, Math.hypot(q[0] - a[0], q[1] - a[1])); return [h.id, { start: Math.round(onMain), end: Math.round(Math.hypot(b[0] - h.x, b[1] - h.z)), pad: h.pad, n: road.pts.length, ground: +T.roadAt(b[0], b[1]).toFixed(1) }]; }));
      });
      ok('roads: online, a road leaves a main road for each of the four halls', Object.values(r).every((v) => v && v.start < 1 && v.n > 2), r);
      ok('roads: it ends at the hall\'s yard (Marathon, the grove: at the pad; Hecate: her paved arm), the den\'s 55 m short (it stays hidden)', r.marathon.end <= r.marathon.pad + 3 && r.grove.end <= r.grove.pad + 3 && r.hecate.end < 40 && Math.abs(r.den.end - 55) < 2, r);
      const sp = await page.evaluate(async () => { const T = await import('/js/terrain.js'), { onlineSpawn } = await import('/js/online/play.js'); const s = onlineSpawn(__g, T); return { s, onSpur: T.roads.some((r) => r.spur && r.pts.some((q) => Math.hypot(q[0] - s.x, q[1] - s.z) < 1)) }; });
      ok('roads: the online start never lands on a spur', !sp.onSpur, sp);
      const m = await page.evaluate(async () => { const g = __g, H = g.jobPlaces.HALLS.marathon, road = (await import('/js/terrain.js')).roads.find((r) => r.hall === 'marathon'); const q = road.pts[Math.floor(road.pts.length / 2)]; await g.teleport(q[0], q[1]); g.cam.yaw = Math.atan2(H.x - q[0], H.z - q[1]) + Math.PI; return q; });
      await gwait(page, 3); await shot(page, 'roads-marathon-en.png');
      ok('roads: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }
  } finally { await browser.close(); srv.close(); }
}

// ------------------------------------------------------------------------------------------------ campaign
if (want('campaign') || want('roads')) {
  const MASTER = await masterTree(BASE_REF, path.join(OUT, 'master-' + BASE_REF));
  const srvA = await serve(ROOT, PORT + 3), srvB = await serve(MASTER, PORT + 4), browser = await browserUp();
  try {
    const look = async (port) => {
      const { page, ctx } = await openGame(browser, port, { mode: 'campaign', lvl: 39, w: 640, h: 360, label: 'campaign' + port });
      const r = await page.evaluate(async () => {
        const g = __g, T = await import('/js/terrain.js'), { SKILLS, CD_MUL = 1 } = await import('/js/weapons.js'), { CAT } = await import('/js/skillcat.js');
        const ids = ['pierce', 'bluearc', 'leap', 'quake', 'stoneskin', 'riposte', 'zephyr', 'fangs', 'dash', 'skill_005', 'flurry', 'venom', 'fog', 'skill_002', 'fireball', 'skill_008', 'heal', 'skill_073'];
        const sk = Object.fromEntries(ids.map((id) => { const s = SKILLS[id]; return [id, s && JSON.stringify({ p: s.power, w: s.wavePower, m: s.mana, cd: +(s.ult ? s.cd : s.cd / CD_MUL).toFixed(6), po: s.poison, b: s.burn, n: s.needs, k: s.cat?.k, h: s.cat?.hits?.map((h) => h.beu), t: s.cat?.tags })]; }));
        const t1 = Object.keys(SKILLS).filter((id) => /^(war|arc|rog|mag)_/.test(id));
        let rh = 0; for (const r of T.roads) for (const [x, z] of r.pts) rh = (rh * 31 + Math.round(x * 10) + Math.round(z * 10)) | 0;
        return { sk, t1, roads: T.roads.length, rh, spur: T.roads.some((r) => r.spur), jobT1: !!g.jobT1, quests: Object.keys(g.quests.act || {}).filter((id) => /^q_job_/.test(id)), playerHit: typeof g.playerHit };
      });
      await ctx.close(); return r;
    };
    const A = await look(PORT + 3), B = await look(PORT + 4);
    ok('campaign: the same skills with the same numbers as master (power, mana, cooldown, needs, burns, tags)', JSON.stringify(A.sk) === JSON.stringify(B.sk), Object.keys(A.sk).filter((k) => A.sk[k] !== B.sk[k]));
    ok('campaign: no job-1 skill of phase 6 and no jobT1 at all', !A.jobT1 && A.t1.join() === B.t1.join(), A.t1.filter((x) => !B.t1.includes(x)));
    ok('campaign: the roads exactly as on master (no hall roads)', A.roads === B.roads && A.rh === B.rh && !A.spur, { a: [A.roads, A.rh], b: [B.roads, B.rh] });
    ok('campaign: no first-oath quests', !A.quests.length, A.quests);
  } finally { await browser.close(); srvA.close(); srvB.close(); }
}

const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
