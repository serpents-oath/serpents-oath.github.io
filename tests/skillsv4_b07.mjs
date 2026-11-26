// SKILLS V4 batch 7 (Roy 15.11): the wizard's job 1 (shared by both callings) and the damage calling's jobs 2-3 (SKL-120 ...
// SKL-143 but 126, js/skillsv4/skills/b07.js) in a real browser (headless Chromium, the online dev start, the page's stand-in
// server js/online/jobsdev.js). Serves the worktree itself on PORT.
//   cast     a damage wizard of job 3 at 150 learns the 23 (learn_v4_skill through the stand-in, priceV4) and casts each: the lock
//            (null for her, 'job' for a warrior, 'tier' for a wizard of job 1 on jobs 2-3, 'path' for a support wizard of job 3 on
//            jobs 2-3 while job 1 stays hers), damage of each attack within its blow's spread of (beu + dot) x tierK x JOB_MUL
//            x .8 x her unit, mana spent = the record's, the cooldown by the rules, its effect (shields, the party mend, slow,
//            root, mark, burn, power / crit / cast speed up, the dash, pulses counted)
//   extras   Heat Engine's stoking (+6% -> +18%), Ember Shield's lash, Charge Reservoir's release, Cloudbreaker stripping a
//            shell, Stormheart's bolts, Ash Prison's slow after the root, a cut cast, nothing left in the scene after
//   shots    each skill paused mid-cast: the draw calls its pieces add (kit pieces shown vs hidden), and one labelled contact
//            sheet (OUT, default the scratchpad) of all 23 (+ the two ultimates' second moment)
//   PORT=<port> node tests/skillsv4_b07.mjs [cast|extras|shots ...] [SKL-1NN ...]   Env: PORT (default 9857), PW_CORE, CHROMIUM, OUT
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT } from './jobs_testkit.mjs';
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2), only = args.filter((a) => !a.startsWith('SKL-')), pick = args.filter((a) => a.startsWith('SKL-')), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9857);
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/b07/skillsv4_b07.jpg';
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 50 }).catch(() => {}); };
const IDS = ['SKL-120', 'SKL-121', 'SKL-122', 'SKL-123', 'SKL-124', 'SKL-125', 'SKL-127', 'SKL-128', 'SKL-129', 'SKL-130', 'SKL-131', 'SKL-132', 'SKL-133', 'SKL-134', 'SKL-135', 'SKL-136', 'SKL-137', 'SKL-138', 'SKL-139', 'SKL-140', 'SKL-141', 'SKL-142', 'SKL-143'];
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
  const pin = (e) => { const x = e.pos.x, z = e.pos.z, f = e.facing; g.updaters.push({ pin: true, fn: () => { if (e.dead) return false; e.pos.x = x; e.pos.z = z; e.knock?.set?.(0, 0, 0); e.facing = f; return true; } }); };
  const unpin = () => { g.updaters = g.updaters.filter((u) => !u.pin); };
  const wear = async (weapon) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; C.resolve(weapon);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon); p.wearGear(); };
  const kitObjs = () => g.scene.children.filter((o) => o.userData?.skillKit);
  const reset = () => { const H = g.hero, p = g.player; H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.roll = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp;
    g.skillCore.cancelAll('test'); if (g.skillFx) { g.skillFx.buffs = []; H.temp = null; } if (g.mageAllies?.S) { g.mageAllies.S.shield = null; g.mageAllies.S.hots = []; } if (g.sv4Hurt) g.sv4Hurt.list.length = 0; };
  const gsleep = async (sec) => { const t0 = g.time; while (g.time < t0 + sec) await new Promise((r) => setTimeout(r, 30)); };
  return { clear, foe, pin, unpin, wear, kitObjs, reset, gsleep };
})();`;
const job = (tier, level, path = 'hecate') => ({ level, jobs: { mage: { level, exp: 0, tier, path: tier >= 2 ? path : null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'mage' });
const unitJs = `const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1);`;

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 150, w: 960, h: 540, label: 'b07', q: '&skillsv4=1&skillswa=0&god=1' });
  await page.waitForFunction(() => !!__g.sv4, null, { timeout: 60000 });
  await quiet(page); await page.addScriptTag({ content: BENCH });
  // ---- the locks: a warrior, a wizard of job 1, a SUPPORT wizard of job 3, then the damage wizard of job 3 who casts
  await freshServer(page, { level: 150, jobs: { warrior: { level: 150, exp: 0, tier: 3, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'warrior' });
  const lkW = await page.evaluate((ids) => ids.map((id) => __g.jobs.skillLock(id)), IDS);
  await freshServer(page, job(1, 39)); await page.evaluate(async (w) => { await window.__B.wear(w); }, WAND);
  const lk1 = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, __g.jobs.skillLock(id)])), IDS);
  await freshServer(page, job(3, 150, 'asclepius')); await page.evaluate(async (w) => { await window.__B.wear(w); }, WAND);
  const lkS = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, __g.jobs.skillLock(id)])), IDS);
  await freshServer(page, job(3, 150)); await page.evaluate(async (w) => { await window.__B.wear(w); }, WAND);
  await gwait(page, 1);
  const lk3 = await page.evaluate((ids) => ids.map((id) => __g.jobs.skillLock(id)), IDS);
  const j1 = (id) => +id.slice(4) < 128;
  ok('locks: every b07 skill refused to a warrior (job)', lkW.every((x) => x === 'job'), lkW);
  ok('locks: a wizard of job 1 casts job 1\'s, jobs 2-3\'s are refused (tier)', IDS.every((id) => lk1[id] === (j1(id) ? null : 'tier')), lk1);
  ok('locks: a SUPPORT wizard of job 3 casts the shared job 1, the damage calling\'s are refused (path)', IDS.every((id) => lkS[id] === (j1(id) ? null : 'path')), lkS);
  ok('locks: the damage wizard of job 3 casts all 23 (null)', lk3.every((x) => x === null), lk3);
  const learn = await page.evaluate(async (ids) => {
    const g = __g, H = g.hero, { priceV4 } = await import('/js/skillsv4/kit.js'); H.addItem('drachma', 5e7); const out = {};
    for (const id of ids) { const d0 = H.count('drachma'); const r = await g.sv4.learn(id); out[id] = { ok: r.ok, code: r.code, paid: d0 - H.count('drachma'), price: priceV4(id), has: H.skills.includes(id) }; }
    return out;
  }, IDS);
  ok('learn: each bought at priceV4 or already hers (converted), and in her skills', Object.values(learn).every((x) => x.has && ((x.ok && x.paid === x.price) || (x.code === 'SKILL_KNOWN' && x.paid === 0))), learn);
  await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); });
  await gwait(page, .6);
  await page.evaluate(() => { __g.cam.zoom = .72; document.querySelectorAll('.toast, #toasts > *').forEach((x) => x.remove()); });

  if (want('cast')) {
    // [distance of the foe, game seconds to wait, her health share before]
    const SET = { 'SKL-120': [5], 'SKL-123': [4], 'SKL-124': [5, 3], 'SKL-127': [5], 'SKL-128': [10], 'SKL-130': [4, 1], 'SKL-131': [5, 1.4], 'SKL-132': [5, 3.6], 'SKL-135': [5, 4.3],
      'SKL-136': [7], 'SKL-138': [5, 1.3], 'SKL-139': [5, 1.2], 'SKL-141': [6], 'SKL-142': [2.2, 3.2], 'SKL-143': [4, 3.2], 'SKL-122': [2.2, 2.8, .5], 'SKL-134': [2.2, 1.4] };
    const res = {};
    for (const id of RUN) {
      const [dist = 2.2, wait = 1.2, hp = 1] = SET[id] || [];
      const r = await page.evaluate(async ([id, dist, hp]) => {
        const g = __g, H = g.hero, p = g.player, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { dmgMulOf } = await import('/js/skillrules.js');
        B.clear(); B.unpin(); B.reset(); H.hp = H.maxHp * hp;
        const s = SKILLS[id], c = s.cat, e = B.foe('skeleton', dist, 0);
        const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1);
        const beu = (c.hits || []).reduce((a, h) => a + (h.beu || 0) * (h.n || 1), 0) + (c.dot ? c.dot.beu * c.dot.n : 0);
        const want = beu * c.k * unit * dmgMulOf(s);
        const st0 = { speed: H.stats.speed, crit: H.stats.crit, atkSpeed: H.stats.atkSpeed, power: H.stats.power, guard: H.temp?.guard || 0 };
        const pos0 = { x: p.pos.x, z: p.pos.z }, mp0 = H.mp, hp0 = H.hp;
        const cast = g.castSkillId(id), cd = +(H.cds[id] || 0).toFixed(2);
        window.__pr = { e, want, pos0, st0, hp0 };
        return { cast, cd, want: Math.round(want), mana: s.mana, mpSpent: Math.round(mp0 - H.mp) };
      }, [id, dist, hp]);
      await gwait(page, wait);
      const a = await page.evaluate(async () => {
        const g = __g, H = g.hero, p = g.player, P = window.__pr, e = P.e, t = g.time, core = g.skillCore;
        const got = e.__log.reduce((x, y) => x + y, 0);
        return { got: Math.round(got), n: e.__log.length, ratio: P.want ? +(got / P.want).toFixed(2) : null, moved: +Math.hypot(p.pos.x - P.pos0.x, p.pos.z - P.pos0.z).toFixed(1),
          crit: +(H.stats.crit - P.st0.crit).toFixed(3), atkSpeed: +(H.stats.atkSpeed - P.st0.atkSpeed).toFixed(3), power: +(H.stats.power - P.st0.power).toFixed(3), guard: +((H.temp?.guard || 0) - P.st0.guard).toFixed(3),
          burn: core.statusOn(e, 'burn').length, slow: +(e.slow || 0).toFixed(2), slowT: +(e.slowT || 0).toFixed(2), marked: (e.marked || 0) > t, stun: +(e.stunT || 0).toFixed(2),
          shield: Math.round(g.mageAllies?.shieldLeft?.() || 0), maxHp: H.maxHp, healed: +((H.hp - P.hp0) / H.maxHp).toFixed(3) };
      });
      res[id] = { ...r, ...a };
      const dmg = !r.want || (a.ratio >= .8 && a.ratio <= 1.3);
      ok(`cast ${id}: casts, ${r.want ? `${a.got} vs ${r.want} (x${a.ratio}, ${a.n} hits), ` : ''}${r.mpSpent} mana of ${r.mana}, cd ${r.cd}`, r.cast !== false && dmg && r.mpSpent === r.mana && r.mpSpent > 0, res[id]);
    }
    const R = new Proxy(res, { get: (o, k) => o[k] || {} }), chk = (ids, ...a) => { if (has(...ids)) ok(...a); };
    if (ALL) ok('cooldowns: attacks 0 (the gate only), blessings and Ash Prison x.8, Flame Blink 4 (pure move), ultimates 90 / 100',
      ['SKL-120', 'SKL-122', 'SKL-123', 'SKL-124', 'SKL-127', 'SKL-131', 'SKL-132', 'SKL-134', 'SKL-136', 'SKL-138', 'SKL-139', 'SKL-141'].every((id) => R[id].cd < 1.5)
      && [['SKL-121', 17.6], ['SKL-125', 16], ['SKL-129', 19.2], ['SKL-130', 11.2], ['SKL-133', 17.6], ['SKL-137', 20.8], ['SKL-140', 14.4], ['SKL-142', 24], ['SKL-128', 4], ['SKL-135', 90], ['SKL-143', 100]].every(([id, v]) => Math.abs(R[id].cd - v) < .05),
      Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v.cd])));
    chk(['SKL-121'], 'SKL-121 Mana Veil: a shell of 10% of her health and guard +10%', Math.abs(R['SKL-121'].shield - R['SKL-121'].maxHp * .1) <= 2 && Math.abs(R['SKL-121'].guard - .1) < .001, R['SKL-121']);
    chk(['SKL-122'], 'SKL-122 Runic Circle: one blow, the foe held (root), and she is mended ~5%', R['SKL-122'].n === 1 && R['SKL-122'].healed >= .045, R['SKL-122']);
    chk(['SKL-123'], 'SKL-123 Icy Shard: slowed 25%', Math.abs(R['SKL-123'].slow - .25) < .01, R['SKL-123']);
    chk(['SKL-124'], 'SKL-124 Cinder Mark: marked, and its burn ticks counted in the damage', R['SKL-124'].marked && R['SKL-124'].n >= 3, R['SKL-124']);
    chk(['SKL-125'], 'SKL-125 Spell Focus: power up', R['SKL-125'].power > 0, R['SKL-125']);
    chk(['SKL-127'], 'SKL-127 Novice Convergence: one heavy blow, slowed 30%', R['SKL-127'].n === 1 && Math.abs(R['SKL-127'].slow - .3) < .01, R['SKL-127']);
    chk(['SKL-128'], 'SKL-128 Flame Blink: moves her about 7 m, no damage', R['SKL-128'].moved > 5.5 && !R['SKL-128'].got, R['SKL-128']);
    chk(['SKL-129'], 'SKL-129 Heat Engine: power up', R['SKL-129'].power > 0, R['SKL-129']);
    chk(['SKL-130'], 'SKL-130 Ash Prison: the foe held fast (root), no damage', R['SKL-130'].slow >= 1 && R['SKL-130'].slowT > 0 && !R['SKL-130'].got, R['SKL-130']);
    chk(['SKL-131', 'SKL-132', 'SKL-134'], 'pulses: Inferno Ribbon 4, Scorch Field 3 (Roy 19.11: a job-2 skill at most 4 ticks), Furnace Pulse 3', R['SKL-131'].n === 4 && R['SKL-132'].n === 3 && R['SKL-134'].n === 3, [R['SKL-131'].n, R['SKL-132'].n, R['SKL-134'].n]);
    chk(['SKL-133'], 'SKL-133 Ember Shield: a shell of 12% of her health and guard +10%', Math.abs(R['SKL-133'].shield - R['SKL-133'].maxHp * .12) <= 2 && Math.abs(R['SKL-133'].guard - .1) < .001, R['SKL-133']);
    chk(['SKL-135'], 'SKL-135 Prometheus\' Wrath: the blow and the burn', R['SKL-135'].n >= 3, R['SKL-135']);
    chk(['SKL-137'], 'SKL-137 Static Crown: crit +12% and casting speed +10%', Math.abs(R['SKL-137'].crit - .12) < .005 && Math.abs(R['SKL-137'].atkSpeed - .1) < .005, R['SKL-137']);
    chk(['SKL-138', 'SKL-139'], 'beats: Storm Drum 4, Lightning Loom 3', R['SKL-138'].n === 4 && R['SKL-139'].n === 3, [R['SKL-138'].n, R['SKL-139'].n]);
    chk(['SKL-141'], 'SKL-141 Cloudbreaker: marked', R['SKL-141'].marked, R['SKL-141']);
    chk(['SKL-142'], 'SKL-142 Stormheart: guard +10% and its bolts strike the foe near her (about one a second)', Math.abs(R['SKL-142'].guard - .1) < .001 && R['SKL-142'].n >= 2, R['SKL-142']);
    chk(['SKL-143'], 'SKL-143 Wrath of Zeus: five pillars and the last, and the foe stunned', R['SKL-143'].n === 6 && R['SKL-143'].stun !== 0, R['SKL-143']);
  }
  if (want('extras')) { // (with ids given: only their checks; the cleanup check always)
    const X = (id) => !pick.length || pick.includes(id);
    if (X('SKL-129')) {
    // Heat Engine: +6%, then three other skills landing stoke it to +18% (a fourth does nothing)
    const he = await page.evaluate(async () => {
      const g = __g, H = g.hero, B = window.__B; B.clear(); B.unpin(); B.reset(); B.foe('skeleton', 5);
      const base = H.stats.power - (H.temp?.power || 0); g.castSkillId('SKL-129'); await B.gsleep(.7); const p0 = (H.temp?.power || 0) / base;
      for (let i = 0; i < 4; i++) { H.gcd = 0; H.cds = {}; H.mp = H.maxMp; g.castSkillId('SKL-120'); await B.gsleep(.9); }
      return { p0: +p0.toFixed(3), p4: +(((H.temp?.power || 0)) / base).toFixed(3) };
    });
    ok('SKL-129 Heat Engine: +6% at once, stoked to +18% by three skills landing (a fourth adds nothing)', Math.abs(he.p0 - .06) < .003 && Math.abs(he.p4 - .18) < .005, he);
    }
    if (X('SKL-133')) {
    // Ember Shield: a blow from a foe close by lashes it back once
    const es = await page.evaluate(async () => {
      const g = __g, H = g.hero, p = g.player, B = window.__B; B.clear(); B.unpin(); B.reset(); const e = B.foe('skeleton', 1.6);
      g.castSkillId('SKL-133'); await B.gsleep(.6); const n0 = e.__log.length; g.godmode = false; p.inv = 0; p.hurtUntil = -1;
      p.damage(50, { x: e.pos.x, y: e.pos.y, z: e.pos.z }, {}); g.godmode = true; H.hp = H.maxHp; await B.gsleep(.3);
      return { lashes: e.__log.length - n0 };
    });
    ok('SKL-133 Ember Shield: a blow from a foe close by is lashed back', es.lashes === 1, es);
    }
    if (X('SKL-140')) {
    // Charge Reservoir: the next skill blow that lands sets it free (a heavy extra bolt of 2.4 x k), then it is spent
    const cr = await page.evaluate(async () => {
      const g = __g, H = g.hero, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js');
      B.clear(); B.unpin(); B.reset(); const e = B.foe('skeleton', 5);
      const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1);
      g.castSkillId('SKL-140'); await B.gsleep(.8); H.gcd = 0; H.mp = H.maxMp; g.castSkillId('SKL-120'); await B.gsleep(.9);
      const n1 = e.__log.length, big = Math.max(...e.__log); H.gcd = 0; H.mp = H.maxMp; g.castSkillId('SKL-120'); await B.gsleep(.9);
      const want = 2.4 * SKILLS['SKL-140'].cat.k * unit, buff = (g.skillFx.buffs || []).some((b) => b.id === 'grp:reservoir' && b.until > g.skillFx.now());
      return { n1, n2: e.__log.length, ratio: +(big / want).toFixed(2), buff };
    });
    ok('SKL-140 Charge Reservoir: the next blow releases one heavy bolt (~2.4 x k), then it is spent', cr.n1 === 2 && cr.n2 === 3 && cr.ratio >= .8 && cr.ratio <= 1.3 && !cr.buff, cr);
    }
    if (X('SKL-141')) {
    // Cloudbreaker: a foe in its shell is stripped before the blow, and takes the blow in full
    const cb = await page.evaluate(async () => {
      const g = __g, H = g.hero, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { dmgMulOf } = await import('/js/skillrules.js');
      B.clear(); B.unpin(); B.reset(); const e = B.foe('skeleton', 6); e.shellUntil = g.time + 30; e.wallUntil = g.time + 30;
      const s = SKILLS['SKL-141'], unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1), want = 2.2 * s.cat.k * unit * dmgMulOf(s);
      g.castSkillId('SKL-141'); await B.gsleep(1);
      return { shell: e.shellUntil > g.time, wall: e.wallUntil > g.time, ratio: +(e.__log.reduce((a, b) => a + b, 0) / want).toFixed(2), marked: e.marked > g.time };
    });
    ok('SKL-141 Cloudbreaker: shell and shield wall stripped, the blow lands in full, marked', !cb.shell && !cb.wall && cb.ratio >= .8 && cb.ratio <= 1.3 && cb.marked, cb);
    }
    if (X('SKL-130')) {
    // Ash Prison: held, then slowed 40% when the bars crumble
    const ap = await page.evaluate(async () => {
      const g = __g, B = window.__B; B.clear(); B.unpin(); B.reset(); const e = B.foe('skeleton', 4); B.pin(e);
      g.castSkillId('SKL-130'); await B.gsleep(1); const a = { slow: e.slow, t: +e.slowT.toFixed(2) }; await B.gsleep(1.3); B.unpin(); return { held: a, after: { slow: e.slow, t: +e.slowT.toFixed(2) } };
    });
    ok('SKL-130 Ash Prison: held (root), then slowed 40% after the bars crumble', ap.held.slow >= 1 && Math.abs(ap.after.slow - .4) < .01 && ap.after.t > 3, ap);
    }
    // a cut cast leaves nothing: Storm Drum cut by Ember Bolt; then everything ended, no piece left
    const cut = await page.evaluate(async () => {
      const g = __g, B = window.__B; B.clear(); B.reset(); B.foe('skeleton', 5); g.castSkillId('SKL-138'); await B.gsleep(.3);
      const before = B.kitObjs().length, H = g.hero; H.cds = {}; H.gcd = 0; H.mp = H.maxMp; g.castSkillId('SKL-120'); return { before, live: g.skillCore.live('SKL-138').length };
    });
    await gwait(page, 4);
    const left = await page.evaluate(() => { window.__B.clear(); return window.__B.kitObjs().map((o) => o.type + ':' + (o.children?.length || 0)); });
    await gwait(page, .3);
    const left2 = await page.evaluate(() => window.__B.kitObjs().length);
    ok('cut: Storm Drum cut by Ember Bolt ends (its pending beats dropped)', cut.before > 0 && cut.live === 0, cut);
    ok('cleanup: after every cast nothing of them stays in the scene', left2 === 0, left);
  }

  if (want('shots')) {
    const SHOT = { 'SKL-120': .34, 'SKL-121': .33, 'SKL-122': .57, 'SKL-123': .22, 'SKL-124': .5, 'SKL-125': .3, 'SKL-127': .3, 'SKL-128': .2, 'SKL-129': .42, 'SKL-130': .7, 'SKL-131': .62,
      'SKL-132': 1.1, 'SKL-133': .33, 'SKL-134': .8, 'SKL-135': [.55, 1.38], 'SKL-136': .33, 'SKL-137': .4, 'SKL-138': .76, 'SKL-139': .52, 'SKL-140': .6, 'SKL-141': .57, 'SKL-142': .98, 'SKL-143': [1.25, 2.1] };
    const RING = new Set(['SKL-121', 'SKL-122', 'SKL-125', 'SKL-129', 'SKL-133', 'SKL-134', 'SKL-137', 'SKL-140', 'SKL-142']);
    const FAR = new Set(['SKL-130', 'SKL-132', 'SKL-135', 'SKL-143', 'SKL-131', 'SKL-138', 'SKL-141', 'SKL-124', 'SKL-136', 'SKL-120', 'SKL-127']);
    const TILES = path.join(path.dirname(OUT), 'tiles'); await mkdir(TILES, { recursive: true });
    const draws = {};
    for (const id of RUN) {
      const times = [].concat(SHOT[id]);
      await page.evaluate(([id, ring, far]) => {
        const g = __g, B = window.__B; B.clear(); B.unpin(); B.reset(); g.skillCore?.kit?.clear?.();
        const spots = ring ? [[0, 2.6], [2.1, 2.4], [-2.1, 2.4], [3.14, 2.8]] : id === 'SKL-139' ? [[0, 3.6], [.5, 4.4], [-.5, 4.4], [.15, 5.4]] : far ? [[0, 4], [.35, 4.6], [-.35, 4.6]] : [[0, 2.2], [.5, 3.2], [-.5, 3.2]];
        for (const [a, d] of spots) B.pin(B.foe('skeleton', d, a));
        if (id === 'SKL-140') { g.hero.mp = g.hero.maxMp; }
      }, [id, RING.has(id), FAR.has(id)]);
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
        const b = await page.screenshot({ clip: { x: 180, y: 30, width: 600, height: 440 }, type: 'jpeg', quality: 85 });
        await page.evaluate(() => { document.getElementById('ui').style.visibility = ''; });
        await writeFile(path.join(TILES, `${id}_${times.indexOf(T)}.jpg`), b); await writeFile(path.join(TILES, `${id}_${times.indexOf(T)}.json`), JSON.stringify(d));
        draws[id] = Math.max(draws[id] || 0, d.draws);
        console.log('      shot', id, JSON.stringify(d));
        await page.evaluate(() => { __g.paused = false; });
      }
      await gwait(page, 1.6);
    }
    const ult = new Set(['SKL-135', 'SKL-143']);
    ok('draws: each normal skill adds at most 3 draw calls mid-cast, an ultimate at most 6 at its peak', RUN.every((id) => draws[id] <= (ult.has(id) ? 6 : 3)), draws);
    const tiles = [];
    for (const id of IDS) for (let n = 0; n < [].concat(SHOT[id]).length; n++) { try { const b = await readFile(path.join(TILES, `${id}_${n}.jpg`)), d = JSON.parse(await readFile(path.join(TILES, `${id}_${n}.json`), 'utf8')); tiles.push({ id, t: d.t, b: b.toString('base64') }); } catch { /* not shot yet */ } }
    const names = await page.evaluate(async (ids) => { const { BY_ID } = await import('/js/skillsv4/index.js'); return Object.fromEntries(ids.map((id) => [id, BY_ID.get(id)?.en || id])); }, IDS);
    const sheet = await page.evaluate(async ([tiles, names]) => {
      const W = 250, H = 182, C = 5, rows = Math.ceil(tiles.length / C), cv = document.createElement('canvas'); cv.width = W * C; cv.height = H * rows; const x = cv.getContext('2d');
      x.fillStyle = '#0c0a12'; x.fillRect(0, 0, cv.width, cv.height);
      for (let i = 0; i < tiles.length; i++) {
        const tl = tiles[i], im = new Image(); im.src = 'data:image/jpeg;base64,' + tl.b; await im.decode();
        const X = (i % C) * W, Y = Math.floor(i / C) * H; x.drawImage(im, X + 2, Y + 2, W - 4, H - 4);
        x.fillStyle = 'rgba(8,6,14,.78)'; x.fillRect(X + 2, Y + H - 24, W - 4, 22); x.fillStyle = '#f0e8ff'; x.font = 'bold 12px sans-serif';
        x.fillText(`${tl.id.slice(4)} ${names[tl.id]}  ${tl.t.toFixed(2)}s`, X + 8, Y + H - 8);
      }
      return cv.toDataURL('image/jpeg', .62).split(',')[1];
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
