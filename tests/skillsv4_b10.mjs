// SKILLS V4 batch 10 (Roy 15.11): the wizard's support calling, jobs 4-5 (SKL-176 ... SKL-191, js/skillsv4/skills/b10.js) in a
// real browser (headless Chromium, the online dev start, the page's stand-in server js/online/jobsdev.js). Serves the worktree
// itself on PORT. An ally is a quest figure beside her (allies.js npcAdd: its own hp, shell, guard), so the party side of every
// heal, shell and blessing is measured on someone who is not her.
//   cast     a support wizard of job 5 at 250 learns the 16 (learn_v4_skill through the stand-in, priceV4) and casts each: the lock
//            (null for her, 'job' for a warrior, 'tier' for a support wizard of job 3 / job 4 on job 5's, 'path' for a damage
//            wizard of job 5), damage of each attack within its blow's spread of beu x tierK x JOB_MUL x .8 x her unit, mana spent
//            = the record's, the cooldown by the rules, its effect on her AND on the ally (heals, shells, guard, power, crit, the
//            cleanse, the ward against death, the mark)
//   extras   Owl's Verdict striking twice on a marked foe, Solar Covenant's renewal, Halo of Ages going out with its shell, Ambrosia
//            Rain healing only who stands under it, a cut cast, nothing left in the scene after
//   shots    each skill paused mid-cast at the game's own camera distance: the draw calls its pieces add (kit pieces shown vs
//            hidden), and one labelled contact sheet (OUT, default the scratchpad) of all 16 (+ the two ultimates' second moment)
//   PORT=<port> node tests/skillsv4_b10.mjs [cast|extras|shots ...] [SKL-1NN ...]   Env: PORT (default 9861), PW_CORE, CHROMIUM, OUT
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT } from './jobs_testkit.mjs';
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2), only = args.filter((a) => !a.startsWith('SKL-')), pick = args.filter((a) => a.startsWith('SKL-')), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9861);
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/b10/skillsv4_b10.jpg';
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 50 }).catch(() => {}); };
const IDS = ['SKL-176', 'SKL-177', 'SKL-178', 'SKL-179', 'SKL-180', 'SKL-181', 'SKL-182', 'SKL-183', 'SKL-184', 'SKL-185', 'SKL-186', 'SKL-187', 'SKL-188', 'SKL-189', 'SKL-190', 'SKL-191'];
const RUN = pick.length ? IDS.filter((id) => pick.includes(id)) : IDS, ALL = RUN.length === IDS.length, has = (...ids) => ids.every((id) => RUN.includes(id));
const WAND = 'sa_mag_olive_wand@40';
const BENCH = `window.__B = (() => {
  const g = __g;
  const clear = () => { for (const e of g.enemies) { try { e.dispose(); } catch { e.dead = true; e.rig?.root?.removeFromParent(); e.bar?.removeFromParent(); } } g.enemies.length = 0; };
  const foe = (type = 'skeleton', dist = 4, side = 0) => { const p = g.player, a = p.facing + side;
    const e = g.spawnEnemy(type, p.pos.x + Math.sin(a) * dist, p.pos.z + Math.cos(a) * dist, { level: g.hero.level, spawnFx: false }); e.maxHp = e.hp = 1e9; e.keepOut = () => {}; e.state = 'stagger'; e.t = 1e9; e.petT = 0;
    e.facing = a + Math.PI; if (e.rig?.root) e.rig.root.rotation.y = e.facing;
    const log = []; const od = e.damage.bind(e); e.damage = (amt, from, op = {}) => { log.push(op.crit ? amt / 1.75 : amt); return od(amt, from, op); }; e.__log = log;
    return e; };
  // an ally beside her: a quest figure (allies.js npcAdd), half its health, nothing on it
  let friend = null;
  const ally = (dist = 2.2, side = 1.6) => { const A = g.mageAllies, p = g.player; if (friend) A.npcRemove(friend); const a = p.facing + side, x = p.pos.x + Math.sin(a) * dist, z = p.pos.z + Math.cos(a) * dist;
    friend = A.npcAdd({ id: 'b10_ally', name: { en: 'Ally' }, pos: { x, y: g.world.ground(x, z), z }, hp: 500, maxHp: 1000 }); return friend; };
  const allyReset = () => { if (!friend) return; friend.hp = 500; friend.shield = null; friend.guard = null; friend.hots = []; friend.dead = false; friend.slowT = 3; friend.dots = [{ k: 'x' }]; };
  const pin = (e) => { const x = e.pos.x, z = e.pos.z, f = e.facing; g.updaters.push({ pin: true, fn: () => { if (e.dead) return false; e.pos.x = x; e.pos.z = z; e.knock?.set?.(0, 0, 0); e.facing = f; return true; } }); };
  const unpin = () => { g.updaters = g.updaters.filter((u) => !u.pin); };
  const wear = async (weapon) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; C.resolve(weapon);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon); p.wearGear(); };
  const kitObjs = () => g.scene.children.filter((o) => o.userData?.skillKit);
  const reset = () => { const H = g.hero, p = g.player; H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.roll = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp;
    g.skillCore.cancelAll('test'); if (g.skillFx) { g.skillFx.buffs = []; H.temp = null; } const S = g.mageAllies?.S; if (S) { S.shield = null; S.hots = []; S.saves = []; S.shelter = -1; } allyReset(); };
  const gsleep = async (sec) => { const t0 = g.time; while (g.time < t0 + sec) await new Promise((r) => setTimeout(r, 30)); };
  return { clear, foe, ally, allyReset, pin, unpin, wear, kitObjs, reset, gsleep, get friend() { return friend; } };
})();`;
const job = (tier, level, path = 'asclepius') => ({ level, jobs: { mage: { level, exp: 0, tier, path: tier >= 2 ? path : null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'mage' });

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 250, w: 960, h: 540, label: 'b10', q: '&skillsv4=1&skillswa=0&god=1' });
  await page.waitForFunction(() => !!__g.sv4, null, { timeout: 60000 });
  await quiet(page); await page.addScriptTag({ content: BENCH });
  // ---- the locks: a warrior, a support wizard of job 3, of job 4, a DAMAGE wizard of job 5, then the support wizard of job 5
  await freshServer(page, { level: 150, jobs: { warrior: { level: 150, exp: 0, tier: 3, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'warrior' });
  const lkW = await page.evaluate((ids) => ids.map((id) => __g.jobs.skillLock(id)), IDS);
  const lockAs = async (j) => { await freshServer(page, j); await page.evaluate(async (w) => { await window.__B.wear(w); }, WAND); return page.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, __g.jobs.skillLock(id)])), IDS); };
  const lk3 = await lockAs(job(3, 150)), lk4 = await lockAs(job(4, 199)), lkD = await lockAs(job(5, 250, 'hecate'));
  await freshServer(page, job(5, 250)); await page.evaluate(async (w) => { await window.__B.wear(w); }, WAND);
  await gwait(page, 1);
  const lk5 = await page.evaluate((ids) => ids.map((id) => __g.jobs.skillLock(id)), IDS);
  const j4 = (id) => +id.slice(4) < 184;
  ok('locks: every b10 skill refused to a warrior (job)', lkW.every((x) => x === 'job'), lkW);
  ok('locks: a support wizard of job 3 is refused all 16 (tier)', IDS.every((id) => lk3[id] === 'tier'), lk3);
  ok('locks: a support wizard of job 4 casts job 4\'s, job 5\'s are refused (tier)', IDS.every((id) => lk4[id] === (j4(id) ? null : 'tier')), lk4);
  ok('locks: a DAMAGE wizard of job 5 is refused the support calling\'s (path)', IDS.every((id) => lkD[id] === 'path'), lkD);
  ok('locks: the support wizard of job 5 casts all 16 (null)', lk5.every((x) => x === null), lk5);
  const learn = await page.evaluate(async (ids) => {
    const g = __g, H = g.hero, { priceV4 } = await import('/js/skillsv4/kit.js'); H.addItem('drachma', 5e7); const out = {};
    for (const id of ids) { const d0 = H.count('drachma'); const r = await g.sv4.learn(id); out[id] = { ok: r.ok, code: r.code, paid: d0 - H.count('drachma'), price: priceV4(id), has: H.skills.includes(id) }; }
    return out;
  }, IDS);
  ok('learn: each bought at priceV4 or already hers (converted), and in her skills', Object.values(learn).every((x) => x.has && ((x.ok && x.paid === x.price) || (x.code === 'SKILL_KNOWN' && x.paid === 0))), learn);
  await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); });
  await gwait(page, .6);
  await page.evaluate(() => { __g.cam.zoom = .87 / 1.15; document.querySelectorAll('.toast, #toasts > *').forEach((x) => x.remove()); }); // (main.js ZOOM_OUT: the camera a game starts with)

  if (want('cast')) {
    // [distance of the foe, game seconds to wait, her health share before]
    const SET = { 'SKL-177': [5], 'SKL-182': [6], 'SKL-179': [2.5, 1.4], 'SKL-180': [5, 1.6], 'SKL-183': [3, 3.2], 'SKL-184': [6], 'SKL-188': [6, 1.6], 'SKL-191': [5, 3.4, .5],
      'SKL-178': [5, 2.1, .5], 'SKL-186': [5, 3.5, .5], 'SKL-189': [5, .8], 'SKL-176': [5, .8], 'SKL-181': [5, 1], 'SKL-185': [5, .8], 'SKL-187': [5, .8], 'SKL-190': [5, 1.2] };
    const res = {};
    for (const id of RUN) {
      const [dist = 2.2, wait = 1.2, hp = 1] = SET[id] || [];
      const r = await page.evaluate(async ([id, dist, hp]) => {
        const g = __g, H = g.hero, p = g.player, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { dmgMulOf } = await import('/js/skillrules.js');
        B.clear(); B.unpin(); if (!B.friend) B.ally(); B.reset(); H.hp = H.maxHp * hp;
        if (id === 'SKL-189') { p.slowT = 3; p.slow = .4; p.snareT = 3; p.snare = .5; }
        const s = SKILLS[id], c = s.cat, e = B.foe('skeleton', dist, 0);
        const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1);
        const beu = (c.hits || []).reduce((a, h) => a + (h.beu || 0) * (h.n || 1), 0) + (c.dot ? c.dot.beu * c.dot.n : 0);
        const want = beu * c.k * unit * dmgMulOf(s);
        const st0 = { crit: H.stats.crit, power: H.stats.power, guard: H.temp?.guard || 0 };
        const mp0 = H.mp, hp0 = H.hp;
        const cast = g.castSkillId(id), cd = +(H.cds[id] || 0).toFixed(2);
        window.__pr = { e, want, st0, hp0 };
        return { cast, cd, want: Math.round(want), mana: s.mana, mpSpent: Math.round(mp0 - H.mp) };
      }, [id, dist, hp]);
      await gwait(page, wait);
      const a = await page.evaluate(async () => {
        const g = __g, H = g.hero, p = g.player, P = window.__pr, e = P.e, t = g.time, A = g.mageAllies, F = window.__B.friend;
        const got = e.__log.reduce((x, y) => x + y, 0);
        return { got: Math.round(got), n: e.__log.length, ratio: P.want ? +(got / P.want).toFixed(2) : null,
          crit: +(H.stats.crit - P.st0.crit).toFixed(3), power: +((H.stats.power - P.st0.power) / P.st0.power).toFixed(3), guard: +((H.temp?.guard || 0) - P.st0.guard).toFixed(3),
          marked: (e.marked || 0) > t, stagger: e.state === 'stagger', shield: +((A.shieldLeft() || 0) / H.maxHp).toFixed(3), healed: +((H.hp - P.hp0) / H.maxHp).toFixed(3),
          saves: A.S.saves.map((s) => s.kind), shelter: A.S.shelter > t, slowT: +(p.slowT || 0).toFixed(2), snareT: +(p.snareT || 0).toFixed(2),
          ally: { hp: +(F.hp / F.maxHp).toFixed(3), shield: F.shield && F.shield.until > t ? +(F.shield.hp / F.maxHp).toFixed(3) : 0, guard: F.guard && F.guard.until > t ? F.guard.k : 0, slowT: F.slowT, dots: F.dots?.length ?? 0 } };
      });
      res[id] = { ...r, ...a };
      const dmg = !r.want || (a.ratio >= .8 && a.ratio <= 1.3);
      ok(`cast ${id}: casts, ${r.want ? `${a.got} vs ${r.want} (x${a.ratio}, ${a.n} hits), ` : ''}${r.mpSpent} mana of ${r.mana}, cd ${r.cd}`, r.cast !== false && dmg && r.mpSpent === r.mana && r.mpSpent > 0, res[id]);
    }
    const R = new Proxy(res, { get: (o, k) => o[k] || {} }), chk = (ids, ...a) => { if (has(...ids)) ok(...a); };
    const near = (a, b, tol = .006) => Math.abs(a - b) <= tol;
    if (ALL) ok('cooldowns: attacks 0 (the gate only), blessings and heals x.8, ultimates 100 / 120',
      ['SKL-177', 'SKL-179', 'SKL-180', 'SKL-182', 'SKL-184', 'SKL-188'].every((id) => R[id].cd <= 1.51) // (an attack waits its own pose: SKL-180's is 1.5 s)
      && [['SKL-176', 25.6], ['SKL-181', 27.2], ['SKL-185', 30.4], ['SKL-187', 36], ['SKL-189', 22.4], ['SKL-190', 32], ['SKL-178', 17.6], ['SKL-186', 20.8], ['SKL-183', 100], ['SKL-191', 120]].every(([id, v]) => Math.abs(R[id].cd - v) < .05),
      Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v.cd])));
    chk(['SKL-176'], 'SKL-176 Aegis of Wisdom: a shell of 15% on her AND on the ally, her guard +12%', near(R['SKL-176'].shield, .15) && near(R['SKL-176'].ally.shield, .15) && near(R['SKL-176'].guard, .12, .001), R['SKL-176']);
    chk(['SKL-177'], 'SKL-177 Sanctified Strike: one heavy blow', R['SKL-177'].n === 1, R['SKL-177']);
    chk(['SKL-178'], 'SKL-178 Healing Constellation: she and the ally healed 10% at once and more over time (>= 10%, <= 25%)', R['SKL-178'].healed >= .1 && R['SKL-178'].healed <= .25 && R['SKL-178'].ally.hp >= .6 && R['SKL-178'].ally.hp <= .75, R['SKL-178']);
    chk(['SKL-179'], 'SKL-179 Judgment Bell: two tolls', R['SKL-179'].n === 2, R['SKL-179']);
    chk(['SKL-180'], 'SKL-180 Blessed Geometry: three triangles', R['SKL-180'].n === 3, R['SKL-180']);
    chk(['SKL-181'], 'SKL-181 Wisdom Crown: power +15% and guard +8% on her, guard on the ally', near(R['SKL-181'].power, .15, .01) && near(R['SKL-181'].guard, .08, .001) && near(R['SKL-181'].ally.guard, .08, .001), R['SKL-181']);
    chk(['SKL-182'], 'SKL-182 Owl\'s Verdict: one blow on an unmarked foe, and it leaves it marked', R['SKL-182'].n === 1 && R['SKL-182'].marked, R['SKL-182']);
    chk(['SKL-183'], 'SKL-183 Athena\'s Sanctuary: 6 spears and the last (Roy 19.11: a job-4 skill at most 8 ticks), a shell of 20% on her and the ally, guard +15% on both', R['SKL-183'].n === 7 && near(R['SKL-183'].shield, .2) && near(R['SKL-183'].ally.shield, .2) && near(R['SKL-183'].guard, .15, .001) && near(R['SKL-183'].ally.guard, .15, .001), R['SKL-183']);
    chk(['SKL-184'], 'SKL-184 Dawnstar Lance: one heavy blow', R['SKL-184'].n === 1, R['SKL-184']);
    chk(['SKL-185'], 'SKL-185 Solar Covenant: a first shell of 8% on her and the ally, guard +10%', near(R['SKL-185'].shield, .08) && near(R['SKL-185'].ally.shield, .08) && near(R['SKL-185'].guard, .1, .001), R['SKL-185']);
    chk(['SKL-186'], 'SKL-186 Ambrosia Rain: she and the ally under it healed (>= 12% in 3.2 s), the ally\'s debuffs washed off', R['SKL-186'].healed >= .12 && R['SKL-186'].ally.hp >= .62 && R['SKL-186'].ally.slowT === 0, R['SKL-186']);
    chk(['SKL-187'], 'SKL-187 Halo of Ages: a shell of 25% on her alone (the ally none), the ward against death, guard +8%', near(R['SKL-187'].shield, .25) && R['SKL-187'].ally.shield === 0 && R['SKL-187'].saves.includes('guard') && near(R['SKL-187'].guard, .08, .001), R['SKL-187']);
    chk(['SKL-188'], 'SKL-188 Judgment of Dawn: four columns on the foe', R['SKL-188'].n === 4, R['SKL-188']);
    chk(['SKL-189'], 'SKL-189 Sanctify All: her slow and snare washed off, sheltered 3 s; the ally cleansed too', R['SKL-189'].slowT === 0 && R['SKL-189'].snareT === 0 && R['SKL-189'].shelter && R['SKL-189'].ally.slowT === 0 && R['SKL-189'].ally.dots === 0, R['SKL-189']);
    chk(['SKL-190'], 'SKL-190 Starborn Benediction: power +20% and crit +8%', near(R['SKL-190'].power, .2, .01) && near(R['SKL-190'].crit, .08, .002), R['SKL-190']);
    chk(['SKL-191'], 'SKL-191 Ambrosia Ascendant: 8 stars and the last; she healed 25%, the ally too', R['SKL-191'].n === 9 && R['SKL-191'].healed >= .245 && R['SKL-191'].ally.hp >= .745, R['SKL-191']);
  }
  if (want('extras')) { // (with ids given: only their checks; the cut and cleanup checks always)
    const X = (id) => !pick.length || pick.includes(id);
    if (X('SKL-182')) {
      const ov = await page.evaluate(async () => {
        const g = __g, H = g.hero, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { dmgMulOf } = await import('/js/skillrules.js');
        B.clear(); B.unpin(); B.reset(); const e = B.foe('skeleton', 6), s = SKILLS['SKL-182'];
        const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1), k = s.cat.k * unit * dmgMulOf(s);
        g.castSkillId('SKL-182'); await B.gsleep(1); const n1 = e.__log.length; H.gcd = 0; H.cds = {}; H.mp = H.maxMp;
        g.castSkillId('SKL-182'); await B.gsleep(1);
        const second = e.__log.slice(n1); return { n1, n2: second.length, ratio: +(second.reduce((a, b) => a + b, 0) / ((2.6 + 1.2) * k)).toFixed(2) };
      });
      ok('SKL-182 Owl\'s Verdict: on the foe it marked, the next cast strikes twice (2.6 + 1.2)', ov.n1 === 1 && ov.n2 === 2 && ov.ratio >= .8 && ov.ratio <= 1.3, ov);
    }
    if (X('SKL-185')) {
      const sc = await page.evaluate(async () => {
        const g = __g, H = g.hero, B = window.__B, A = g.mageAllies; B.clear(); B.unpin(); B.reset(); if (!B.friend) B.ally(); B.allyReset();
        g.castSkillId('SKL-185'); await B.gsleep(.7); const s1 = A.shieldLeft() / H.maxHp; await B.gsleep(3.1); const s2 = A.shieldLeft() / H.maxHp, F = B.friend;
        return { s1: +s1.toFixed(3), s2: +s2.toFixed(3), ally: +(F.shield.hp / F.maxHp).toFixed(3) };
      });
      ok('SKL-185 Solar Covenant: the shell renewed after 3 s (8% -> 16%, on the ally too)', Math.abs(sc.s1 - .08) < .006 && Math.abs(sc.s2 - .16) < .006 && Math.abs(sc.ally - .16) < .006, sc);
    }
    if (X('SKL-187')) {
      const ha = await page.evaluate(async () => {
        const g = __g, B = window.__B, A = g.mageAllies; B.clear(); B.unpin(); B.reset();
        g.castSkillId('SKL-187'); await B.gsleep(1.2); const before = B.kitObjs().length; A.S.shield.hp = 0; await B.gsleep(.4);
        return { before, after: B.kitObjs().length };
      });
      ok('SKL-187 Halo of Ages: the halo and rings go out when the shell is spent', ha.before >= 3 && ha.after === 0, ha);
    }
    if (X('SKL-186')) {
      const ar = await page.evaluate(async () => {
        const g = __g, H = g.hero, B = window.__B; B.clear(); B.unpin(); B.reset(); B.ally(7, 1.6); B.allyReset(); H.hp = H.maxHp * .5;
        g.castSkillId('SKL-186'); await B.gsleep(2.5); const F = B.friend, out = { her: +(H.hp / H.maxHp - .5).toFixed(3), ally: +(F.hp / F.maxHp).toFixed(3) }; B.ally(); return out;
      });
      ok('SKL-186 Ambrosia Rain: she under the cloud heals, the ally 7 m away does not', ar.her > .08 && ar.ally === .5, ar);
    }
    const cut = await page.evaluate(async () => {
      const g = __g, B = window.__B; B.clear(); B.reset(); B.foe('skeleton', 3); g.castSkillId('SKL-179'); await B.gsleep(.3);
      const before = B.kitObjs().length, H = g.hero; H.cds = {}; H.gcd = 0; H.mp = H.maxMp; g.castSkillId('SKL-177'); return { before, live: g.skillCore.live('SKL-179').length };
    });
    await gwait(page, pick.length ? 3 : 13); // (Solar Covenant and Halo of Ages last 12 s)
    const left = await page.evaluate(() => { window.__B.clear(); return window.__B.kitObjs().map((o) => o.type + ':' + (o.children?.length || 0)); });
    await gwait(page, .3);
    const left2 = await page.evaluate(() => window.__B.kitObjs().length);
    ok('cut: Judgment Bell cut by Sanctified Strike ends (its second toll dropped)', cut.before > 0 && cut.live === 0, cut);
    ok('cleanup: after every cast nothing of them stays in the scene', left2 === 0, left);
  }

  if (want('shots')) {
    const SHOT = { 'SKL-176': .55, 'SKL-177': .4, 'SKL-178': [.4, .9], 'SKL-179': .5, 'SKL-180': .78, 'SKL-181': [.24, .62], 'SKL-182': .4, 'SKL-183': [.95, 1.7, 2.55],
      'SKL-184': [.35, .5], 'SKL-185': .7, 'SKL-186': 1.4, 'SKL-187': .9, 'SKL-188': .75, 'SKL-189': .6, 'SKL-190': [.5, .75], 'SKL-191': [.5, 1.75, 2.72] };
    const RING = new Set(['SKL-176', 'SKL-178', 'SKL-179', 'SKL-181', 'SKL-183', 'SKL-185', 'SKL-187', 'SKL-189', 'SKL-190', 'SKL-186']);
    const ULT = new Set(['SKL-183', 'SKL-191']);
    const TILES = path.join(path.dirname(OUT), 'tiles'); await mkdir(TILES, { recursive: true });
    const draws = {};
    for (const id of RUN) {
      const times = [].concat(SHOT[id]);
      await page.evaluate(([id, ring]) => {
        const g = __g, B = window.__B; B.clear(); B.unpin(); B.reset(); g.skillCore?.kit?.clear?.();
        const spots = ring ? [[0, 3.2], [2.1, 3], [-2.1, 3], [3.14, 3.4]] : id === 'SKL-184' ? [[0, 3.5], [.06, 6], [-.05, 8.5]] : [[0, 4.5], [.4, 5.2], [-.4, 5.2]];
        for (const [a, d] of spots) B.pin(B.foe('skeleton', d, a));
      }, [id, RING.has(id)]);
      await gwait(page, .5);
      await page.evaluate((id) => { const g = __g; window.__B.reset(); window.__c0 = g.time; window.__ok = g.castSkillId(id); }, id);
      for (const T of times) {
        await page.waitForFunction((T) => __g.time - window.__c0 >= T, T, { timeout: 60000, polling: 16 });
        await page.evaluate(() => { __g.paused = true; });
        const d = await page.evaluate(() => {
          const g = __g, R = g.R, info = R.renderer.info, objs = window.__B.kitObjs().filter((o) => o.visible);
          const calls = () => { info.autoReset = false; info.reset(); R.render(g.scene); const n = info.render.calls; info.autoReset = true; return n; };
          let on = 0, off = 0; try { calls(); on = calls(); for (const o of objs) o.visible = false; calls(); off = calls(); } finally { for (const o of objs) o.visible = true; }
          return { draws: on - off, pieces: objs.length, t: +(g.time - window.__c0).toFixed(2), ok: window.__ok };
        });
        await page.evaluate(() => { document.getElementById('ui').style.visibility = 'hidden'; });
        await new Promise((r) => setTimeout(r, 250));
        const b = await page.screenshot({ clip: { x: 160, y: 20, width: 640, height: 470 }, type: 'jpeg', quality: 85 });
        await page.evaluate(() => { document.getElementById('ui').style.visibility = ''; });
        await writeFile(path.join(TILES, `${id}_${times.indexOf(T)}.jpg`), b); await writeFile(path.join(TILES, `${id}_${times.indexOf(T)}.json`), JSON.stringify(d));
        draws[id] = Math.max(draws[id] || 0, d.draws);
        console.log('      shot', id, JSON.stringify(d));
        await page.evaluate(() => { __g.paused = false; });
      }
      await gwait(page, 1.6);
    }
    ok('draws: each normal skill adds at most 3 draw calls mid-cast, an ultimate at most 6 at its peak', RUN.every((id) => draws[id] <= (ULT.has(id) ? 6 : 3)), draws);
    const tiles = [];
    for (const id of IDS) for (let n = 0; n < [].concat(SHOT[id]).length; n++) { try { const b = await readFile(path.join(TILES, `${id}_${n}.jpg`)), d = JSON.parse(await readFile(path.join(TILES, `${id}_${n}.json`), 'utf8')); tiles.push({ id, t: d.t, b: b.toString('base64') }); } catch { /* not shot yet */ } }
    const names = await page.evaluate(async (ids) => { const { BY_ID } = await import('/js/skillsv4/index.js'); return Object.fromEntries(ids.map((id) => [id, BY_ID.get(id)?.en || id])); }, IDS);
    const sheet = await page.evaluate(async ([tiles, names]) => {
      const W = 256, H = 188, C = 5, rows = Math.ceil(tiles.length / C), cv = document.createElement('canvas'); cv.width = W * C; cv.height = H * rows; const x = cv.getContext('2d');
      x.fillStyle = '#0c0a12'; x.fillRect(0, 0, cv.width, cv.height);
      for (let i = 0; i < tiles.length; i++) {
        const tl = tiles[i], im = new Image(); im.src = 'data:image/jpeg;base64,' + tl.b; await im.decode();
        const X = (i % C) * W, Y = Math.floor(i / C) * H; x.drawImage(im, X + 2, Y + 2, W - 4, H - 4);
        x.fillStyle = 'rgba(8,6,14,.78)'; x.fillRect(X + 2, Y + H - 24, W - 4, 22); x.fillStyle = '#f0e8ff'; x.font = 'bold 12px sans-serif';
        x.fillText(`${tl.id.slice(4)} ${names[tl.id]}  ${tl.t.toFixed(2)}s`, X + 8, Y + H - 8);
      }
      return cv.toDataURL('image/jpeg', .6).split(',')[1];
    }, [tiles, names]);
    const buf = Buffer.from(sheet, 'base64'); await writeFile(OUT, buf);
    console.log('      sheet tiles', tiles.length);
    ok(`shots: the contact sheet written (${Math.round(buf.length / 1024)} KB, under 400)`, buf.length < 400 * 1024, OUT);
  }
  ok('no page errors', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
} finally {
  await browser.close(); srv.close();
  const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0;
}
