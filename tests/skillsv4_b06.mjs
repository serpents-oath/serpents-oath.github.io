// SKILLS V4 batch 6 (Roy 16.11): the rogue's jobs 4-5 (SKL-104 ... SKL-119, js/skillsv4/skills/b06.js) in a real browser (headless
// Chromium, the online dev start, the page's stand-in server js/online/jobsdev.js). Serves the worktree itself on PORT.
//   cast     a rogue of job 5 at 250 learns the 16 (learn_v4_skill through the stand-in, priceV4) and casts each: the lock (null for
//            her, 'job' for a warrior, 'tier' for a rogue of a lower job), damage of each attack within its blow's spread of
//            beu x tierK x JOB_MUL x .8 x her unit, mana spent = the record's, the cooldown by the rules, its effect (the slow, the
//            shell broken, the dash, the blows each chain lands), no page error
//   extras   the whole-batch checks: Wraith Guard's three sure dodges, Nightfall Oath's fourth blow, Nyx's Mantle's echo, a cut cast, cleanup
//   shots    each skill paused mid-cast: the draw calls its pieces add (kit pieces shown vs hidden, the shared glow draw glowp
//            included; Phase C: every skill lights glow pieces), and one labelled contact
//            sheet (OUT, default the scratchpad) of all 16 (+ the second moments of the staged ones)
//   PORT=<port> node tests/skillsv4_b06.mjs [cast|extras|shots ...] [SKL-1NN ...]   (ids: cast / shoot only those; the whole-batch checks need all)   Env: PORT (default 9851), PW_CORE, CHROMIUM, OUT, FX2D=0
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT } from './jobs_testkit.mjs';
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2), only = args.filter((a) => !a.startsWith('SKL-')), pick = args.filter((a) => a.startsWith('SKL-')), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9851);
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/b06/skillsv4_b06.jpg';
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 50 }).catch(() => {}); };
const IDS = ['SKL-104', 'SKL-105', 'SKL-106', 'SKL-107', 'SKL-108', 'SKL-109', 'SKL-110', 'SKL-111', 'SKL-112', 'SKL-113', 'SKL-114', 'SKL-115', 'SKL-116', 'SKL-117', 'SKL-118', 'SKL-119'];
const RUN = pick.length ? IDS.filter((id) => pick.includes(id)) : IDS, ALL = RUN.length === IDS.length, has = (...ids) => ids.every((id) => RUN.includes(id));
const BENCH = `window.__B = (() => {
  const g = __g; let B6 = null; import('/js/skillsv4/skills/b06.js').then((m) => { B6 = m.B06; });
  const clear = () => { for (const e of g.enemies) { try { e.dispose(); } catch { e.dead = true; e.rig?.root?.removeFromParent(); e.bar?.removeFromParent(); } } g.enemies.length = 0; };
  const foe = (type = 'skeleton', dist = 4, side = 0, away = false) => { const p = g.player, a = p.facing + side;
    const e = g.spawnEnemy(type, p.pos.x + Math.sin(a) * dist, p.pos.z + Math.cos(a) * dist, { level: g.hero.level, spawnFx: false }); e.maxHp = e.hp = 1e9; e.keepOut = () => {}; e.state = 'stagger'; e.t = 1e9; e.petT = 0;
    e.facing = away ? a : a + Math.PI; if (e.rig?.root) e.rig.root.rotation.y = e.facing;
    const log = [], crits = []; const od = e.damage.bind(e); e.damage = (amt, from, op = {}) => { log.push(op.crit ? amt / 1.75 : amt); crits.push(!!op.crit); return od(amt, from, op); }; e.__log = log; e.__crits = crits;
    return e; };
  const pin = (e) => { const x = e.pos.x, z = e.pos.z, f = e.facing; g.updaters.push({ pin: true, fn: () => { if (e.dead) return false; e.pos.x = x; e.pos.z = z; e.knock?.set?.(0, 0, 0); e.facing = f; return true; } }); };
  const unpin = () => { g.updaters = g.updaters.filter((u) => !u.pin); };
  const wear = async (weapon) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; C.resolve(weapon);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon); p.wearGear(); };
  const kitObjs = () => g.scene.children.filter((o) => o.userData?.skillKit);
  const reset = () => { const H = g.hero, p = g.player; H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.roll = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp;
    if (B6) { B6.WRAITH_S.until = -1; B6.WRAITH_S.n = 0; B6.OATH.until = -1; B6.OATH.n = 0; B6.MANTLE.until = -1; B6.MANTLE.n = 0; } };
  const gsleep = async (sec) => { const t0 = g.time; while (g.time < t0 + sec) await new Promise((r) => setTimeout(r, 30)); };
  return { clear, foe, pin, unpin, wear, kitObjs, reset, gsleep };
})();`;
const job = (tier, level) => ({ level, jobs: { rogue: { level, exp: 0, tier, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'rogue' });

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 250, w: 960, h: 540, label: 'b06', q: '&skillsv4=1&skillswa=0&god=1' + (process.env.FX2D === '0' ? '&fx2d=0' : '') });
  await page.waitForFunction(() => !!__g.sv4, null, { timeout: 60000 });
  await quiet(page); await page.addScriptTag({ content: BENCH });
  // ---- the locks: a warrior, a rogue of job 3, of job 4, then the rogue of job 5 who casts
  await freshServer(page, { level: 250, jobs: { warrior: { level: 250, exp: 0, tier: 5, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'warrior' });
  const lkW = await page.evaluate((ids) => ids.map((id) => __g.jobs.skillLock(id)), IDS);
  await freshServer(page, job(3, 149));
  await page.evaluate(async () => { await window.__B.wear('sa_rog_harbor_shiv@40'); });
  const lk3 = await page.evaluate((ids) => ids.map((id) => __g.jobs.skillLock(id)), IDS);
  await freshServer(page, job(4, 199));
  await page.evaluate(async () => { await window.__B.wear('sa_rog_harbor_shiv@40'); });
  const lk4 = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, __g.jobs.skillLock(id)])), IDS);
  await freshServer(page, job(5, 250));
  await page.evaluate(async () => { await window.__B.wear('sa_rog_harbor_shiv@40'); });
  await gwait(page, 1);
  const lk5 = await page.evaluate((ids) => ids.map((id) => __g.jobs.skillLock(id)), IDS);
  ok('locks: every b06 skill refused to a warrior (job)', lkW.every((x) => x === 'job'), lkW);
  ok('locks: a rogue of job 3 is refused all 16 (tier)', lk3.every((x) => x === 'tier'), lk3);
  ok('locks: a rogue of job 4 casts job 4\'s, job 5\'s are refused (tier)', IDS.every((id) => lk4[id] === (+id.slice(4) >= 112 ? 'tier' : null)), lk4);
  ok('locks: the rogue of job 5 casts all 16 (null)', lk5.every((x) => x === null), lk5);
  // ---- learn the 16 at the trainer's price (the stand-in); a converted one is hers already (SKILL_KNOWN, nothing paid)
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
    const SET = { 'SKL-104': [2.5], 'SKL-105': [2.2, 0, 1.4], 'SKL-108': [4, 0, 1.6], 'SKL-109': [2.2, 0, 1], 'SKL-111': [3.5, 0, 3.6], 'SKL-112': [2.2], 'SKL-113': [2.2, 0, 1.8],
      'SKL-115': [5, 0, 1.8], 'SKL-116': [3, 0, 1.8], 'SKL-117': [5, 0, 2.4], 'SKL-118': [2.2, 0, 1.8], 'SKL-119': [3, 0, 3.6] };
    const res = {};
    for (const id of RUN) {
      const [dist = 2.2, side = 0, wait = 1.2, away = false] = SET[id] || [];
      const r = await page.evaluate(async ([id, dist, side, away]) => {
        const g = __g, H = g.hero, p = g.player, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { dmgMulOf } = await import('/js/skillrules.js');
        B.clear(); B.unpin(); B.reset();
        const s = SKILLS[id], c = s.cat, e = B.foe('skeleton', dist, side, away);
        if (id === 'SKL-106') e.shellUntil = g.time + 30; // (Hollow Point breaks it; the damage is then the whole blow)
        const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1);
        const beu = (c.hits || []).reduce((a, h) => a + (h.beu || 0) * (h.n || 1), 0) + (c.dot ? c.dot.beu * c.dot.n : 0);
        const want = beu * c.k * unit * dmgMulOf(s);
        const pos0 = { x: p.pos.x, z: p.pos.z }, mp0 = H.mp;
        const cast = g.castSkillId(id), cd = +(H.cds[id] || 0).toFixed(2);
        window.__pr = { e, want, pos0 };
        return { cast, cd, cdW: s.cdWritten ?? null, want: Math.round(want), mana: s.mana, mpSpent: Math.round(mp0 - H.mp) };
      }, [id, dist, side, away]);
      await gwait(page, wait);
      const a = await page.evaluate(async (id) => {
        const g = __g, p = g.player, P = window.__pr, e = P.e, t = g.time, { B06 } = await import('/js/skillsv4/skills/b06.js');
        const got = e.__log.reduce((x, y) => x + y, 0);
        return { got: Math.round(got), n: e.__log.length, ratio: P.want ? +(got / P.want).toFixed(2) : null, moved: +Math.hypot(p.pos.x - P.pos0.x, p.pos.z - P.pos0.z).toFixed(1),
          slow: +(e.slow || 0).toFixed(2), slowT: +(e.slowT || 0).toFixed(2), shell: (e.shellUntil || 0) > t,
          wraith: B06.WRAITH_S.until > t ? B06.WRAITH_S.n : 0, oath: B06.OATH.until > t, mantle: B06.MANTLE.until > t };
      }, id);
      res[id] = { ...r, ...a };
      const dmg = !r.want || (a.ratio >= .8 && a.ratio <= 1.3);
      ok(`cast ${id}: casts, ${r.want ? `${a.got} vs ${r.want} (x${a.ratio}, ${a.n} hits), ` : ''}${r.mpSpent} mana of ${r.mana}, cd ${r.cd}`, r.cast !== false && dmg && r.mpSpent === r.mana && r.mpSpent > 0, res[id]);
    }
    const R = new Proxy(res, { get: (o, k) => o[k] || {} }), chk = (ids, ...a) => { if (has(...ids)) ok(...a); };
    if (ALL) ok('cooldowns: attacks 0 (the gate only), blessings x.8, ultimates 110 / 120',
      ['SKL-104', 'SKL-105', 'SKL-106', 'SKL-108', 'SKL-109', 'SKL-112', 'SKL-113', 'SKL-115', 'SKL-116', 'SKL-117', 'SKL-118'].every((id) => R[id].cd < (id === 'SKL-117' ? 1.85 : 1.5)) // (an attack waits its own pose: SKL-117's is 1.8 s)
      && [['SKL-107', 24], ['SKL-110', 25.6], ['SKL-114', 32], ['SKL-111', 110], ['SKL-119', 120]].every(([id, v]) => Math.abs(R[id].cd - v) < .05),
      Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v.cd])));
    chk(['SKL-104'], 'SKL-104 Styx Sever: the foe slowed', R['SKL-104'].slow > 0 && R['SKL-104'].slowT > 0, R['SKL-104']);
    chk(['SKL-106'], 'SKL-106 Hollow Point: the shell broken, the whole blow lands', !R['SKL-106'].shell && R['SKL-106'].ratio >= .8, R['SKL-106']);
    chk(['SKL-109'], 'SKL-109 Styx Passage: through the foe, about 4.5 m', R['SKL-109'].moved > 3.5 && R['SKL-109'].n === 1, R['SKL-109']);
    chk(['SKL-107'], 'SKL-107 Wraith Guard: three charges held', R['SKL-107'].wraith === 3, R['SKL-107']);
    chk(['SKL-110'], 'SKL-110 Nightfall Oath: the oath holds', R['SKL-110'].oath, R['SKL-110']);
    chk(['SKL-114'], 'SKL-114 Nyx\'s Mantle: the shadows hold', R['SKL-114'].mantle, R['SKL-114']);
    chk(['SKL-108'], 'SKL-108 Obsidian Rain: two blows, the foe slowed', R['SKL-108'].n === 2 && R['SKL-108'].slow > 0, R['SKL-108']);
    chk(['SKL-113'], 'SKL-113 Void Thousand Cuts: twelve blows', R['SKL-113'].n === 12, R['SKL-113']);
    chk(['SKL-115'], 'SKL-115 Ghostblade Choir: five blades', R['SKL-115'].n === 5, R['SKL-115']);
    chk(['SKL-116'], 'SKL-116 Phantom Pursuit: four blows (one foe: all on it)', R['SKL-116'].n === 4, R['SKL-116']);
    chk(['SKL-117'], 'SKL-117 Dagger Eclipse: three cuts and the collapse', R['SKL-117'].n === 4, R['SKL-117']);
    chk(['SKL-118'], 'SKL-118 Last Shadow: through, back, and the shadow\'s cut', R['SKL-118'].n === 3, R['SKL-118']);
    chk(['SKL-111', 'SKL-119'], 'SKL-111 / SKL-119: the ultimates deal their whole budget (3 crossings + oar; 8 stars + night)', R['SKL-111'].n === 4 && R['SKL-119'].n === 9, [R['SKL-111'].n, R['SKL-119'].n]);
  }
  if (want('extras')) {
    // Wraith Guard: the first three blows asked are dodged for sure, then the charges are spent
    const wr = await page.evaluate(async () => { const g = __g, B = window.__B, { B06 } = await import('/js/skillsv4/skills/b06.js'); B.clear(); B.reset(); g.castSkillId('SKL-107'); await B.gsleep(.7);
      const from = { x: g.player.pos.x + 1, y: 0, z: g.player.pos.z }, got = []; for (let i = 0; i < 3; i++) got.push(!!g.jobs.evade(from, {})); return { got, left: B06.WRAITH_S.n }; });
    ok('SKL-107 Wraith Guard: three sure dodges, then spent', wr.got.every(Boolean) && wr.left === 0, wr);
    // Nightfall Oath: with no chance roll ever a crit (Math.random held at .999: skills.js resets g.critBonus each frame), the 4th,
    // 8th and 12th of Void Thousand Cuts' blows are criticals, no other
    const oa = await page.evaluate(async () => { const g = __g, B = window.__B, rnd = Math.random; B.clear(); B.reset(); const e = B.foe('skeleton', 2.2); B.pin(e); g.castSkillId('SKL-110'); await B.gsleep(.8);
      const H = g.hero; H.cds = {}; H.gcd = 0; H.mp = H.maxMp; g.player.skillT = -1; Math.random = () => .999;
      try { g.castSkillId('SKL-113'); await B.gsleep(1.8); } finally { Math.random = rnd; } B.unpin(); return e.__crits.map((x, i) => x ? i + 1 : 0).filter(Boolean); });
    ok('SKL-110 Nightfall Oath: every fourth skill blow a sure critical (4, 8, 12)', JSON.stringify(oa) === '[4,8,12]', oa);
    // Nyx's Mantle: a blow of hers is echoed by a shadow (30% of it)
    const mn = await page.evaluate(async () => { const g = __g, B = window.__B; B.clear(); B.reset(); const e = B.foe('skeleton', 2.2); B.pin(e); g.castSkillId('SKL-114'); await B.gsleep(.9);
      const H = g.hero; H.cds = {}; H.gcd = 0; H.mp = H.maxMp; g.player.skillT = -1; g.castSkillId('SKL-112'); await B.gsleep(1); B.unpin(); return e.__log.map(Math.round); });
    ok('SKL-114 Nyx\'s Mantle: the blow echoed by a shadow (about 30%)', mn.length === 2 && Math.abs(mn[1] / mn[0] - .3) < .06, mn);
    // a cut cast leaves nothing: Void Thousand Cuts cut by Night Sovereign after .3 s; then, everything ended, no piece left in the scene
    const cut = await page.evaluate(async () => {
      const g = __g, B = window.__B; B.clear(); B.reset(); B.foe('skeleton', 2.2); g.castSkillId('SKL-113'); const t0 = g.time; while (g.time < t0 + .3) await new Promise((r) => setTimeout(r, 30));
      const before = B.kitObjs().length, H = g.hero; H.cds = {}; H.gcd = 0; H.mp = H.maxMp; g.castSkillId('SKL-112'); const live = g.skillCore.live('SKL-113').length; return { before, live };
    });
    await gwait(page, 13);
    const left = await page.evaluate(() => { window.__B.clear(); return window.__B.kitObjs().map((o) => o.type + ':' + (o.children?.length || 0)); });
    await gwait(page, .3);
    const left2 = await page.evaluate(() => window.__B.kitObjs().length);
    ok('cut: Void Thousand Cuts cut by Night Sovereign ends (its pending blows dropped)', cut.before > 0 && cut.live === 0, cut);
    ok('cleanup: after every cast (the blessings run out) nothing of them stays in the scene', left2 === 0, left);
  }

  if (want('shots')) {
    const SHOT = { 'SKL-104': .32, 'SKL-105': .55, 'SKL-106': .25, 'SKL-107': .45, 'SKL-108': [.5, .7], 'SKL-109': .3, 'SKL-110': .5, 'SKL-111': [1.2, 2.6],
      'SKL-112': .33, 'SKL-113': .6, 'SKL-114': .55, 'SKL-115': [.35, .6], 'SKL-116': .45, 'SKL-117': [.8, 1.5], 'SKL-118': [.25, 1.0], 'SKL-119': [1.4, 2.4] };
    const RING = new Set(['SKL-105', 'SKL-113', 'SKL-116', 'SKL-119', 'SKL-107', 'SKL-110', 'SKL-114']);
    const TILES = path.join(path.dirname(OUT), 'tiles'); await mkdir(TILES, { recursive: true });
    const draws = {}, glows = {}; // (Phase C: the draws count the shared glow draw, glowp, too)
    for (const id of RUN) {
      const times = [].concat(SHOT[id]);
      await page.evaluate(([id, ring]) => {
        const g = __g, B = window.__B; B.clear(); B.unpin(); B.reset(); g.skillCore?.kit?.clear?.(); // (a buff's wisp left by the skill before is not this one's)
        const spots = ring ? [[0, 2.6], [2.1, 2.4], [-2.1, 2.4], [3.14, 2.8]] : id === 'SKL-108' || id === 'SKL-117' || id === 'SKL-115' ? [[0, 4.5], [.35, 5.2], [-.35, 5]] : id === 'SKL-111' ? [[0, 3.5], [.3, 4.2], [-.3, 4.2]] : [[0, 2.2], [.5, 3.2], [-.5, 3.2]];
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
    const ult = new Set(['SKL-111', 'SKL-119']);
    ok('glow: every skill lights glow pieces mid-cast (the shared glow draw, glowp, Phase C soft glow)', RUN.every((id) => glows[id]), Object.fromEntries(RUN.map((id) => [id, !!glows[id]])));
    ok('draws: each normal skill adds at most 3 draw calls mid-cast, an ultimate at most 6 at its peak (the shared glow draw included)', RUN.every((id) => draws[id] <= (ult.has(id) ? 6 : 3)), draws);
    // the contact sheet: 7 x 4 tiles at most, labelled, one JPEG (from every tile on disk: shots of the ids in pieces add up)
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
