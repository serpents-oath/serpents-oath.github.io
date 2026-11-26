// SKILLS V4 batch 5 (Roy 15.11): the rogue's jobs 1-3 (SKL-080 ... SKL-103, js/skillsv4/skills/b05.js) in a real browser (headless
// Chromium, the online dev start, the page's stand-in server js/online/jobsdev.js). Serves the worktree itself on PORT.
//   cast     a rogue of job 3 at 150 learns the 24 (learn_v4_skill through the stand-in, priceV4) and casts each: the lock (null for
//            her, 'job' for a warrior, 'tier' for a rogue of a lower job), damage of each attack within its blow's spread of
//            (beu + dot) x tierK x JOB_MUL x .8 x her unit, mana spent = the record's, the cooldown by the rules, its effect
//            (behind -> +50% and expose, poison + slow, bleed stacks, mark, root by the trap, speed / crit / attack speed up, the
//            crit ranks, evasion, weaken, the dash), nothing left in the scene after, a cut cast leaves nothing, no page error
//   extras   the whole-batch checks: Backcut from behind, the crit ranks, the evasion rate, the bleed stacks, a cut cast, cleanup
//   shots    each skill paused mid-cast: the draw calls its pieces add (kit pieces shown vs hidden, the shared glow draw glowp
//            included; Phase C: every skill lights glow pieces), and one labelled contact
//            sheet (OUT, default the scratchpad) of all 24 (+ the two ultimates' second moment)
//   PORT=<port> node tests/skillsv4_b05.mjs [cast|shots ...] [SKL-0NN ...]   (ids: cast / shoot only those; the whole-batch checks need all)   Env: PORT (default 9851), PW_CORE, CHROMIUM, OUT, FX2D=0 (the game's 2D layer off: only this batch's pieces)
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT } from './jobs_testkit.mjs';
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2), only = args.filter((a) => !a.startsWith('SKL-')), pick = args.filter((a) => a.startsWith('SKL-')), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9851);
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/b05/skillsv4_b05.jpg';
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 50 }).catch(() => {}); };
const IDS = ['SKL-080', 'SKL-081', 'SKL-082', 'SKL-083', 'SKL-084', 'SKL-085', 'SKL-086', 'SKL-087', 'SKL-088', 'SKL-089', 'SKL-090', 'SKL-091', 'SKL-092', 'SKL-093', 'SKL-094', 'SKL-095', 'SKL-096', 'SKL-097', 'SKL-098', 'SKL-099', 'SKL-100', 'SKL-101', 'SKL-102', 'SKL-103'];
const RUN = pick.length ? IDS.filter((id) => pick.includes(id)) : IDS, ALL = RUN.length === IDS.length, has = (...ids) => ids.every((id) => RUN.includes(id));
const BENCH = `window.__B = (() => {
  const g = __g;
  const clear = () => { for (const e of g.enemies) { try { e.dispose(); } catch { e.dead = true; e.rig?.root?.removeFromParent(); e.bar?.removeFromParent(); } } g.enemies.length = 0; };
  const foe = (type = 'skeleton', dist = 4, side = 0, away = false) => { const p = g.player, a = p.facing + side;
    const e = g.spawnEnemy(type, p.pos.x + Math.sin(a) * dist, p.pos.z + Math.cos(a) * dist, { level: g.hero.level, spawnFx: false }); e.maxHp = e.hp = 1e9; e.keepOut = () => {}; e.state = 'stagger'; e.t = 1e9; e.petT = 0;
    e.facing = away ? a : a + Math.PI; if (e.rig?.root) e.rig.root.rotation.y = e.facing;
    const log = []; const od = e.damage.bind(e); e.damage = (amt, from, op = {}) => { log.push(op.crit ? amt / 1.75 : amt); return od(amt, from, op); }; e.__log = log;
    return e; };
  const pin = (e) => { const x = e.pos.x, z = e.pos.z, f = e.facing; g.updaters.push({ pin: true, fn: () => { if (e.dead) return false; e.pos.x = x; e.pos.z = z; e.knock?.set?.(0, 0, 0); e.facing = f; return true; } }); };
  const unpin = () => { g.updaters = g.updaters.filter((u) => !u.pin); };
  const wear = async (weapon) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; C.resolve(weapon);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon); p.wearGear(); };
  const kitObjs = () => g.scene.children.filter((o) => o.userData?.skillKit);
  const reset = () => { const H = g.hero, p = g.player; H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.roll = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp; };
  const gsleep = async (sec) => { const t0 = g.time; while (g.time < t0 + sec) await new Promise((r) => setTimeout(r, 30)); };
  return { clear, foe, pin, unpin, wear, kitObjs, reset, gsleep };
})();`;
const job = (tier, level) => ({ level, jobs: { rogue: { level, exp: 0, tier, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'rogue' });

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 150, w: 960, h: 540, label: 'b05', q: '&skillsv4=1&skillswa=0&god=1' + (process.env.FX2D === '0' ? '&fx2d=0' : '') });
  await page.waitForFunction(() => !!__g.sv4, null, { timeout: 60000 });
  await quiet(page); await page.addScriptTag({ content: BENCH });
  // ---- the locks: a warrior, then a rogue of job 1, then the rogue of job 3 who casts
  await freshServer(page, { level: 150, jobs: { warrior: { level: 150, exp: 0, tier: 3, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'warrior' });
  const lkW = await page.evaluate((ids) => ids.map((id) => __g.jobs.skillLock(id)), IDS);
  await freshServer(page, job(1, 39));
  await page.evaluate(async () => { await window.__B.wear('sa_rog_harbor_shiv@40'); });
  const lk1 = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, __g.jobs.skillLock(id)])), IDS);
  await freshServer(page, job(3, 150));
  await page.evaluate(async () => { await window.__B.wear('sa_rog_harbor_shiv@40'); });
  await gwait(page, 1);
  const lk3 = await page.evaluate((ids) => ids.map((id) => __g.jobs.skillLock(id)), IDS);
  ok('locks: every b05 skill refused to a warrior (job)', lkW.every((x) => x === 'job'), lkW);
  ok('locks: a rogue of job 1 casts job 1\'s, job 2-3\'s are refused (tier)', IDS.every((id) => { const t = +id.slice(4) >= 88 ? 'tier' : null; return lk1[id] === t; }), lk1);
  ok('locks: the rogue of job 3 casts all 24 (null)', lk3.every((x) => x === null), lk3);
  // ---- learn the 24 at the trainer's price (the stand-in); a converted one is hers already (SKILL_KNOWN, nothing paid)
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
    // [distance of the foe, its side, game seconds to wait, foe's back to her]
    const SET = { 'SKL-084': [4], 'SKL-086': [3, 0, 3.2], 'SKL-082': [2.2, 0, 3], 'SKL-087': [5, 0, 1.4], 'SKL-091': [2.2], 'SKL-094': [6], 'SKL-095': [3, 0, 2.3], 'SKL-099': [2.4, 0, 1.5], 'SKL-101': [5], 'SKL-103': [3, 0, 2.6], 'SKL-096': [2.2, 0, 1.4], 'SKL-089': [2.2, 0, 1.2], 'SKL-088': [9], 'SKL-092': [12] };
    const res = {};
    for (const id of RUN) {
      const [dist = 2.2, side = 0, wait = 1.2, away = false] = SET[id] || [];
      const r = await page.evaluate(async ([id, dist, side, away]) => {
        const g = __g, H = g.hero, p = g.player, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { dmgMulOf } = await import('/js/skillrules.js');
        B.clear(); B.unpin(); B.reset();
        const s = SKILLS[id], c = s.cat, e = B.foe('skeleton', dist, side, away);
        const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1);
        const beu = (c.hits || []).reduce((a, h) => a + (h.beu || 0) * (h.n || 1), 0) + (c.dot ? c.dot.beu * c.dot.n : 0);
        const want = beu * c.k * unit * dmgMulOf(s);
        const st0 = { speed: H.stats.speed, crit: H.stats.crit, atkSpeed: H.stats.atkSpeed, power: H.stats.power };
        const pos0 = { x: p.pos.x, z: p.pos.z }, mp0 = H.mp;
        const cast = g.castSkillId(id), cd = +(H.cds[id] || 0).toFixed(2);
        window.__pr = { e, want, pos0, st0 };
        return { cast, cd, cdW: s.cdWritten ?? null, want: Math.round(want), mana: s.mana, mpSpent: Math.round(mp0 - H.mp) };
      }, [id, dist, side, away]);
      if (id === 'SKL-092') { // the trap: no foe near when it is laid; one walks onto it
        await gwait(page, .8);
        await page.evaluate(() => { const g = __g, c = g.skillCore.live('SKL-092')[0], P = c?.point; const e = window.__pr.e; if (P) { e.pos.x = P.x + .5; e.pos.z = P.z; } window.__pr.trapAt = P; });
      }
      await gwait(page, wait);
      const a = await page.evaluate(async (id) => {
        const g = __g, H = g.hero, p = g.player, P = window.__pr, e = P.e, t = g.time, core = g.skillCore, { B05 } = await import('/js/skillsv4/skills/b05.js');
        const got = e.__log.reduce((x, y) => x + y, 0);
        return { got: Math.round(got), n: e.__log.length, ratio: P.want ? +(got / P.want).toFixed(2) : null, moved: +Math.hypot(p.pos.x - P.pos0.x, p.pos.z - P.pos0.z).toFixed(1),
          speed: +(H.stats.speed - P.st0.speed).toFixed(3), crit: +(H.stats.crit - P.st0.crit).toFixed(3), atkSpeed: +(H.stats.atkSpeed - P.st0.atkSpeed).toFixed(3), power: +(H.stats.power - P.st0.power).toFixed(3),
          poison: core.statusOn(e, 'poison').length, bleed: core.statusOn(e, 'bleed').length, slow: +(e.slow || 0).toFixed(2), slowT: +(e.slowT || 0).toFixed(2), marked: (e.marked || 0) > t,
          expose: !!(e._t1?.expose?.until > t), weak: e._skWeak?.until > t ? +e._skWeak.amt.toFixed(2) : 0, evade: +(B05.EVADE.until - t).toFixed(1), hooked: p._b05Weak === p.damage, trap: !!P.trapAt };
      }, id);
      res[id] = { ...r, ...a };
      const dmg = !r.want || (a.ratio >= .8 && a.ratio <= 1.3);
      ok(`cast ${id}: casts, ${r.want ? `${a.got} vs ${r.want} (x${a.ratio}, ${a.n} hits), ` : ''}${r.mpSpent} mana of ${r.mana}, cd ${r.cd}`, r.cast !== false && dmg && r.mpSpent === r.mana && r.mpSpent > 0, res[id]);
    }
    const R = new Proxy(res, { get: (o, k) => o[k] || {} }), chk = (ids, ...a) => { if (has(...ids)) ok(...a); };
    if (ALL) ok('cooldowns: attacks 0 (the gate only), blessings x.8, the trap x.8, Shade Slip 4 (pure move), ultimates 90 / 100',
      ['SKL-080', 'SKL-081', 'SKL-084', 'SKL-082', 'SKL-086', 'SKL-087', 'SKL-093', 'SKL-089', 'SKL-091', 'SKL-094', 'SKL-097', 'SKL-101', 'SKL-096', 'SKL-102', 'SKL-099'].every((id) => R[id].cd < 1.5)
      && [['SKL-083', 8], ['SKL-085', 16], ['SKL-090', 20.8], ['SKL-098', 17.6], ['SKL-100', 22.4], ['SKL-092', 11.2], ['SKL-088', 4], ['SKL-095', 90], ['SKL-103', 100]].every(([id, v]) => Math.abs(R[id].cd - v) < .05),
      Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v.cd])));
    chk(['SKL-083'], 'SKL-083 Shadow Haste: +20% speed', Math.abs(R['SKL-083'].speed - .2) < .01, R['SKL-083']);
    chk(['SKL-085'], 'SKL-085 Silent Edge: crit up', R['SKL-085'].crit > .1, R['SKL-085']);
    chk(['SKL-090'], 'SKL-090 Assassin\'s Focus: crit and power up', R['SKL-090'].crit > .1 && R['SKL-090'].power > 0, R['SKL-090']);
    chk(['SKL-098'], 'SKL-098 Blade Fever: attack speed up', R['SKL-098'].atkSpeed > .1, R['SKL-098']);
    chk(['SKL-100'], 'SKL-100 Nightglass: the evasion runs ~6 s', R['SKL-100'].evade > 4.5, R['SKL-100']);
    chk(['SKL-082'], 'SKL-082 Venom Kiss: poisoned (its 4 ticks counted in the damage) and slowed', R['SKL-082'].n >= 3 && R['SKL-082'].slow > 0, R['SKL-082']);
    chk(['SKL-086'], 'SKL-086 Bleeding Thread: bleeds (the ticks in the damage)', R['SKL-086'].n >= 3, R['SKL-086']);
    chk(['SKL-087'], 'SKL-087 Dagger Rain: two waves (Roy 19.11: a job-1 skill at most 2 ticks)', R['SKL-087'].n === 2, R['SKL-087']);
    chk(['SKL-089', 'SKL-096'], 'SKL-089 Razor Waltz: four stabs; SKL-096 Sevenfold Cut: six (Roy 19.11: a job-3 skill at most 6 ticks)', R['SKL-089'].n === 4 && R['SKL-096'].n === 6, [R['SKL-089'].n, R['SKL-096'].n]);
    chk(['SKL-094'], 'SKL-094 Marked for Night: the foe marked (takes x1.25)', R['SKL-094'].marked, R['SKL-094']);
    chk(['SKL-092'], 'SKL-092 Sable Trap: laid, and the foe that walked onto it is held (root)', R['SKL-092'].trap && R['SKL-092'].slow >= 1 && R['SKL-092'].slowT > 0, R['SKL-092']);
    chk(['SKL-102'], 'SKL-102 Soul Nick: the foe weakened 25%, her side hooked', R['SKL-102'].weak === .25 && R['SKL-102'].hooked, R['SKL-102']);
    chk(['SKL-088'], 'SKL-088 Shade Slip: moves her about 6 m, no damage', R['SKL-088'].moved > 4.5 && !R['SKL-088'].got, R['SKL-088']);
    chk(['SKL-095', 'SKL-103'], 'SKL-095 / SKL-103: the ultimates deal their whole budget (3 cuts + guillotine; the blades\' 4 beats + plunge; Roy 19.11, the tick caps)', R['SKL-095'].n === 4 && R['SKL-103'].n === 5, [R['SKL-095'].n, R['SKL-103'].n]);

    if (has('SKL-102')) { // the weaken is real: the same blow from the weakened foe takes 25% less off her
      const wk = await page.evaluate(() => {
        const g = __g, H = g.hero, p = g.player, e = window.__pr.e; if (!e || e.dead) return null; const keep = e._skWeak; g.godmode = false; p.inv = 0;
        const hit = (w) => { e._skWeak = w; H.hp = H.maxHp; p.hurtUntil = -1; p.damage(100, { x: e.pos.x, y: e.pos.y, z: e.pos.z }, { pierce: true }); return H.maxHp - H.hp; };
        const full = hit(null), soft = hit({ amt: .25, until: g.time + 5 }); e._skWeak = keep; g.godmode = true; H.hp = H.maxHp; return { full: +full.toFixed(1), soft: +soft.toFixed(1) };
      });
      ok('SKL-102 Soul Nick: a blow from the weakened foe takes 25% less off her', wk && wk.full > 0 && Math.abs(wk.soft / wk.full - .75) < .03, wk);
    }
  }
  if (want('extras')) {
    {
    // behind: Backcut on a foe with its back to her: x1.5 and exposed
    const bk = await page.evaluate(async () => {
      const g = __g, H = g.hero, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { dmgMulOf } = await import('/js/skillrules.js');
      B.clear(); B.unpin(); B.reset(); const s = SKILLS['SKL-080'], e = B.foe('skeleton', 2, 0, true);
      window.__bk = { e, want: 1.5 * s.cat.k * skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1) * dmgMulOf(s) * 1.5 };
      return g.castSkillId('SKL-080');
    });
    await gwait(page, .8);
    const bk2 = await page.evaluate(() => { const P = window.__bk, got = P.e.__log.reduce((a, b) => a + b, 0); return { ratio: +(got / P.want).toFixed(2), expose: !!(P.e._t1?.expose?.until > __g.time) }; });
    ok('SKL-080 Backcut from behind: x1.5 and the foe exposed', bk && bk2.ratio >= .8 && bk2.ratio <= 1.3 && bk2.expose, bk2);
    // the crit ranks: Assassin's Focus running, Silent Edge refused (a weaker blessing never overwrites a stronger one)
    const rk = await page.evaluate(async () => {
      const g = __g, B = window.__B; B.clear(); B.reset(); let refused = false; const off = g.skillCore.on((ev) => { if (ev.type === 'buff' && ev.refused) refused = true; });
      g.castSkillId('SKL-090'); await B.gsleep(.8); B.reset(); g.castSkillId('SKL-085'); await B.gsleep(.8); off();
      const b = (g.skillFx.buffs || []).find((x) => x.id === 'grp:crit'); return { refused, skill: b?.skill };
    });
    ok('crit ranks: Silent Edge refused while Assassin\'s Focus holds', rk.refused && rk.skill === 'SKL-090', rk);
    // the evasion: 40% of the blows asked miss while it holds
    const ev = await page.evaluate(async () => { const g = __g, B = window.__B; B.clear(); B.reset(); g.castSkillId('SKL-100'); await B.gsleep(.6); let n = 0; for (let i = 0; i < 400; i++) if (g.jobs.evade({ x: g.player.pos.x + 1, y: 0, z: g.player.pos.z }, {})) n++; return n / 400; });
    ok('SKL-100 Nightglass: about 40% of blows evaded while it lasts', ev > .3 && ev < .5, ev);
    // bleeding stacks: two casts, two stacks
    const bs = await page.evaluate(async () => { const g = __g, B = window.__B; B.clear(); B.reset(); const e = B.foe('skeleton', 3); g.castSkillId('SKL-086'); await B.gsleep(.8); B.reset(); g.castSkillId('SKL-086'); await B.gsleep(.6); return g.skillCore.statusOn(e, 'bleed').length; });
    ok('SKL-086 Bleeding Thread: the bleeding stacks (2 casts, 2 stacks)', bs === 2, bs);
    // a cut cast leaves nothing: Sevenfold Cut cut by Twin Prick after .2 s; then, everything ended, no piece left in the scene
    const cut = await page.evaluate(async () => {
      const g = __g, B = window.__B; B.clear(); B.reset(); B.foe('skeleton', 2.2); g.castSkillId('SKL-096'); const t0 = g.time; while (g.time < t0 + .2) await new Promise((r) => setTimeout(r, 30));
      const before = B.kitObjs().length, H = g.hero; H.cds = {}; H.gcd = 0; H.mp = H.maxMp; g.castSkillId('SKL-081'); const live96 = g.skillCore.live('SKL-096').length; return { before, live96 };
    });
    await gwait(page, 7);
    const left = await page.evaluate(() => { window.__B.clear(); return window.__B.kitObjs().map((o) => o.type + ':' + (o.children?.length || 0)); });
    await gwait(page, .3);
    const left2 = await page.evaluate(() => window.__B.kitObjs().length);
    ok('cut: Sevenfold Cut cut by Twin Prick ends (its pending blows dropped)', cut.before > 0 && cut.live96 === 0, cut);
    ok('cleanup: after every cast nothing of them stays in the scene', left2 === 0, left);
    }
  }

  if (want('shots')) {
    const SHOT = { 'SKL-080': .23, 'SKL-081': .3, 'SKL-082': .25, 'SKL-083': .3, 'SKL-084': .24, 'SKL-085': .36, 'SKL-086': .3, 'SKL-087': .5, 'SKL-088': .2, 'SKL-089': .5, 'SKL-090': .42, 'SKL-091': .22,
      'SKL-092': .55, 'SKL-093': .36, 'SKL-094': .4, 'SKL-095': [1.0, 1.5], 'SKL-096': .5, 'SKL-097': .4, 'SKL-098': .32, 'SKL-099': .5, 'SKL-100': .36, 'SKL-101': .36, 'SKL-102': .42, 'SKL-103': [1.15, 1.88] };
    const RING = new Set(['SKL-099', 'SKL-103', 'SKL-083', 'SKL-085', 'SKL-090', 'SKL-098', 'SKL-100']);
    const TILES = path.join(path.dirname(OUT), 'tiles'); await mkdir(TILES, { recursive: true });
    const draws = {}, glows = {}; // (Phase C: the draws count the shared glow draw, glowp, too)
    for (const id of RUN) {
      const times = [].concat(SHOT[id]);
      await page.evaluate(([id, ring]) => {
        const g = __g, B = window.__B; B.clear(); B.unpin(); B.reset(); g.skillCore?.kit?.clear?.(); // (a buff's wisp left by the skill before is not this one's)
        const spots = ring ? [[0, 2.6], [2.1, 2.4], [-2.1, 2.4], [3.14, 2.8]] : id === 'SKL-087' || id === 'SKL-092' ? [[0, 4.5], [.35, 5.2], [-.35, 5]] : id === 'SKL-101' ? [[0, 4], [.8, 5], [-.8, 5]] : [[0, 2.2], [.5, 3.2], [-.5, 3.2]];
        for (const [a, d] of spots) B.pin(B.foe('skeleton', d, a));
      }, [id, RING.has(id)]);
      await gwait(page, .5);
      await page.evaluate((id) => { const g = __g; window.__B.reset(); window.__c0 = g.time; window.__ok = g.castSkillId(id); }, id);
      for (const T of times) {
        await page.waitForFunction((T) => __g.time - window.__c0 >= T, T, { timeout: 60000, polling: 16 });
        await page.evaluate(() => { __g.paused = true; });
        const d = await page.evaluate(() => {
          const g = __g, R = g.R, info = R.renderer.info, gp = g.scene.getObjectByName('glowp'), objs = window.__B.kitObjs().filter((o) => o.visible).concat(gp?.visible ? [gp] : []), pn = performance.now;
          const calls = () => { info.autoReset = false; info.reset(); R.render(g.scene); const n = info.render.calls; info.autoReset = true; return n; };
          let on = 0, off = 0; try { calls(); on = calls(); for (const o of objs) o.visible = false; calls(); off = calls(); } finally { for (const o of objs) o.visible = true; }
          return { draws: on - off, pieces: objs.length, glow: !!gp?.visible, t: +(g.time - window.__c0).toFixed(2), ok: window.__ok };
        });
        await page.evaluate(() => { document.getElementById('ui').style.visibility = 'hidden'; });
        await new Promise((r) => setTimeout(r, 250));
        const b = await page.screenshot({ clip: { x: 240, y: 70, width: 480, height: 330 }, type: 'jpeg', quality: 85 });
        await page.evaluate(() => { document.getElementById('ui').style.visibility = ''; });
        await writeFile(path.join(TILES, `${id}_${times.indexOf(T)}.jpg`), b); await writeFile(path.join(TILES, `${id}_${times.indexOf(T)}.json`), JSON.stringify(d));
        draws[id] = Math.max(draws[id] || 0, d.draws);
        if (d.glow) glows[id] = true;
        console.log('      shot', id, JSON.stringify(d));
        await page.evaluate(() => { __g.paused = false; });
      }
      await gwait(page, 1.6);
    }
    const ult = new Set(['SKL-095', 'SKL-103']);
    ok('glow: every skill lights glow pieces mid-cast (the shared glow draw, glowp, Phase C soft glow)', RUN.every((id) => glows[id]), Object.fromEntries(RUN.map((id) => [id, !!glows[id]])));
    ok('draws: each normal skill adds at most 3 draw calls mid-cast, an ultimate at most 6 at its peak (the shared glow draw included)', RUN.every((id) => draws[id] <= (ult.has(id) ? 6 : 3)), draws);
    // the contact sheet: 7 x 4 tiles, labelled, one JPEG (from every tile on disk: shots of the ids in pieces add up)
    const tiles = [];
    for (const id of IDS) for (let n = 0; n < [].concat(SHOT[id]).length; n++) { try { const b = await readFile(path.join(TILES, `${id}_${n}.jpg`)), d = JSON.parse(await readFile(path.join(TILES, `${id}_${n}.json`), 'utf8')); tiles.push({ id, t: d.t, b: b.toString('base64') }); } catch { /* not shot yet */ } }
    const names = await page.evaluate(async (ids) => { const { BY_ID } = await import('/js/skillsv4/index.js'); return Object.fromEntries(ids.map((id) => [id, BY_ID.get(id)?.en || id])); }, IDS);
    const sheet = await page.evaluate(async ([tiles, names]) => {
      const W = 264, H = 182, C = 7, rows = Math.ceil(tiles.length / C), cv = document.createElement('canvas'); cv.width = W * C; cv.height = H * rows; const x = cv.getContext('2d');
      x.fillStyle = '#0c0a12'; x.fillRect(0, 0, cv.width, cv.height);
      for (let i = 0; i < tiles.length; i++) {
        const tl = tiles[i], im = new Image(); im.src = 'data:image/jpeg;base64,' + tl.b; await im.decode();
        const X = (i % C) * W, Y = Math.floor(i / C) * H; x.drawImage(im, X + 2, Y + 2, W - 4, H - 4);
        x.fillStyle = 'rgba(8,6,14,.78)'; x.fillRect(X + 2, Y + H - 24, W - 4, 22); x.fillStyle = '#f0e8ff'; x.font = 'bold 12px sans-serif';
        x.fillText(`${tl.id.slice(4)} ${names[tl.id]}  ${tl.t.toFixed(2)}s`, X + 8, Y + H - 8);
      }
      return cv.toDataURL('image/jpeg', .66).split(',')[1];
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
