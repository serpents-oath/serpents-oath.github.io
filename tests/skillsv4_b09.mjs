// SKILLS V4 batch 9 (Roy 15.11): the wizard's support calling, jobs 2-3 (SKL-160 ... SKL-175, js/skillsv4/skills/b09.js) in a
// real browser (headless Chromium, the online dev start, the page's stand-in server js/online/jobsdev.js). Serves the worktree
// itself on PORT.
//   cast     a support wizard of job 3 at 149 learns the 16 (learn_v4_skill through the stand-in, priceV4) and casts each with a
//            hurt ally beside her (a friendly figure of the allies layer, js/online/jobs/allies.js npcAdd, at half health): the
//            lock (null for her, 'job' for a warrior, 'tier' for a lower job, 'path' for the damage calling), damage within the
//            blow's spread, mana spent = the record's, the cooldown by the rules, and its effect ON THE ALLY (heal, heal over
//            time, shield, damage ward, cleanse) and on her (heal, shelter, mana back), the mark on a foe, the step's distance
//   extras   the shield and the ward really take the blows, Future Wound's burst comes even when another skill cuts in, a lone
//            caster's single-target skills fall on herself, cleanup
//   shots    each skill paused mid-cast: the draw calls its pieces add (kit pieces shown vs hidden), and one labelled contact
//            sheet (OUT, default the scratchpad) of all 16 (+ the second moments of the staged ones)
//   PORT=<port> node tests/skillsv4_b09.mjs [cast|extras|shots ...] [SKL-1NN ...]   Env: PORT (default 9851), PW_CORE, CHROMIUM, OUT, FX2D=0
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT } from './jobs_testkit.mjs';
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2), only = args.filter((a) => !a.startsWith('SKL-')), pick = args.filter((a) => a.startsWith('SKL-')), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9851);
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/b09/skillsv4_b09.jpg';
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 50 }).catch(() => {}); };
const IDS = ['SKL-160', 'SKL-161', 'SKL-162', 'SKL-163', 'SKL-164', 'SKL-165', 'SKL-166', 'SKL-167', 'SKL-168', 'SKL-169', 'SKL-170', 'SKL-171', 'SKL-172', 'SKL-173', 'SKL-174', 'SKL-175'];
const RUN = pick.length ? IDS.filter((id) => pick.includes(id)) : IDS, ALL = RUN.length === IDS.length, has = (...ids) => ids.every((id) => RUN.includes(id));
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
  // the hurt ally: a friendly figure of the allies layer 2.5 m to her left, at half its health, slowed and burning
  let ally = null;
  const allyOn = () => { const A = g.mageAllies, p = g.player, a = p.facing + Math.PI / 2;
    if (!ally) ally = A.npcAdd({ id: 'b9ally', name: { en: 'Ally' }, pos: { x: 0, y: p.pos.y, z: 0 }, hp: 500, maxHp: 1000 });
    ally.pos.x = p.pos.x + Math.sin(a) * 2.5; ally.pos.z = p.pos.z + Math.cos(a) * 2.5; ally.pos.y = p.pos.y;
    Object.assign(ally, { hp: 500, dead: false, gone: false, shield: null, guard: null, hots: [], slowT: 5, dots: [{ k: 'burn' }], inv: 0 }); return ally; };
  const allyOff = () => { if (ally) { g.mageAllies.npcRemove(ally); ally = null; } };
  const reset = () => { const H = g.hero, p = g.player, A = g.mageAllies; for (const c of g.skillCore?.casts || []) c.cancel?.('bench');
    H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.roll = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp;
    if (A) { A.S.shield = null; A.S.mana.length = 0; A.S.hots.length = 0; A.S.shelter = -1; } };
  const gsleep = async (sec) => { const t0 = g.time; while (g.time < t0 + sec) await new Promise((r) => setTimeout(r, 30)); };
  return { clear, foe, pin, unpin, wear, kitObjs, reset, gsleep, allyOn, allyOff, get ally() { return ally; } };
})();`;
const job = (tier, level, path) => ({ level, jobs: { mage: { level, exp: 0, tier, path, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'mage' });
const WAND = async (page, L) => page.evaluate(async (L) => { const g = __g, C = await import('/js/catalog.js'), b = g.jobArms.baseAtLevel('wand', L), id = C.makeId(b, L, 0); await window.__B.wear(id); g.jobs.refresh?.(); return id; }, L);

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 149, w: 960, h: 540, label: 'b09', q: '&skillsv4=1&skillswa=0&god=1' + (process.env.FX2D === '0' ? '&fx2d=0' : '') });
  await page.waitForFunction(() => !!__g.sv4 && !!__g.mageAllies, null, { timeout: 60000 });
  await quiet(page); await page.addScriptTag({ content: BENCH });
  // ---- the locks: a warrior; a wizard of job 1; one of the damage calling (job 2); the support calling of job 2; then of job 3
  await freshServer(page, { level: 149, jobs: { warrior: { level: 149, exp: 0, tier: 3, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'warrior' });
  const lkW = await page.evaluate((ids) => ids.map((id) => __g.jobs.skillLock(id)), IDS);
  await freshServer(page, job(1, 39, null)); await WAND(page, 39);
  const lk1 = await page.evaluate((ids) => ids.map((id) => __g.jobs.skillLock(id)), IDS);
  await freshServer(page, job(2, 79, 'hecate')); await WAND(page, 79);
  const lkD = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, __g.jobs.skillLock(id)])), IDS);
  await freshServer(page, job(2, 79, 'asclepius')); await WAND(page, 79);
  const lk2 = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, __g.jobs.skillLock(id)])), IDS);
  await freshServer(page, job(3, 149, 'asclepius')); const wand = await WAND(page, 149);
  await gwait(page, 1);
  const lk3 = await page.evaluate((ids) => ids.map((id) => __g.jobs.skillLock(id)), IDS);
  ok('locks: every b09 skill refused to a warrior (job)', lkW.every((x) => x === 'job'), lkW);
  ok('locks: a wizard of job 1 is refused all 16 (tier)', lk1.every((x) => x === 'tier'), lk1);
  ok('locks: the damage calling of job 2: job 2\'s refused (path), job 3\'s (tier or path)', IDS.every((id) => (+id.slice(4) < 168 ? lkD[id] === 'path' : ['tier', 'path'].includes(lkD[id]))), lkD);
  ok('locks: the support calling of job 2 casts job 2\'s, job 3\'s are refused (tier)', IDS.every((id) => lk2[id] === (+id.slice(4) >= 168 ? 'tier' : null)), lk2);
  ok(`locks: the support wizard of job 3 casts all 16 (null; ${wand})`, lk3.every((x) => x === null), lk3);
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
    // [distance of the foe, its side, game seconds to wait]
    const SET = { 'SKL-161': [6, 0, 1], 'SKL-168': [6, 0, 1.2], 'SKL-170': [5], 'SKL-173': [5, 0, 2], 'SKL-164': [3, 0, 1], 'SKL-167': [3, 0, 2.6], 'SKL-175': [3, 0, 3],
      'SKL-166': [3, 0, 2.2], 'SKL-172': [3, 0, 1.4], 'SKL-162': [3, 0, 1.4], 'SKL-163': [3, 0, 1.2], 'SKL-169': [3, 0, 1.2], 'SKL-174': [3, 0, 1.2] };
    const res = {};
    for (const id of RUN) {
      const [dist = 3, side = 0, wait = 1.2] = SET[id] || [];
      const r = await page.evaluate(async ([id, dist, side]) => {
        const g = __g, H = g.hero, p = g.player, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { dmgMulOf } = await import('/js/skillrules.js');
        B.clear(); B.unpin(); B.reset();
        const s = SKILLS[id], c = s.cat, e = B.foe('skeleton', dist, side); B.pin(e); const al = B.allyOn();
        H.hp = H.maxHp * .8; p.slowT = 4; p.slow = .3;
        const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1);
        const beu = (c.hits || []).reduce((a, h) => a + (h.beu || 0) * (h.n || 1), 0) + (c.dot ? c.dot.beu * c.dot.n : 0);
        const want = beu * c.k * unit * dmgMulOf(s);
        const pos0 = { x: p.pos.x, z: p.pos.z }, mp0 = H.mp, hp0 = H.hp;
        const cast = g.castSkillId(id), cd = +(H.cds[id] || 0).toFixed(2);
        window.__pr = { e, al, want, pos0, hp0 };
        return { cast, cd, want: Math.round(want), mana: s.mana, mpSpent: Math.round(mp0 - H.mp) };
      }, [id, dist, side]);
      await gwait(page, wait);
      const a = await page.evaluate(() => {
        const g = __g, H = g.hero, p = g.player, P = window.__pr, e = P.e, al = P.al, A = g.mageAllies, t = g.time, now = g.skillFx?.now?.() ?? t;
        const got = e.__log.reduce((x, y) => x + y, 0);
        return { got: Math.round(got), n: e.__log.length, ratio: P.want ? +(got / P.want).toFixed(2) : null, moved: +Math.hypot(p.pos.x - P.pos0.x, p.pos.z - P.pos0.z).toFixed(1),
          allyHp: Math.round(al.hp), allyShield: al.shield && al.shield.until > t ? Math.round(al.shield.hp) : 0, allyGuard: al.guard && al.guard.until > t ? al.guard.k : 0,
          allyHots: al.hots?.length || 0, allyClean: !(al.slowT > 0) && !al.dots?.length, selfHeal: +((H.hp - P.hp0) / H.maxHp).toFixed(3), selfClean: !(p.slowT > 0),
          selfShield: Math.round(A.shieldLeft()), selfMana: A.S.mana.length, shelter: A.S.shelter > t, ward: (g.skillFx?.buffs || []).some((b) => /sv4_165/.test(b.id)),
          marked: (e.marked || 0) > now };
      });
      res[id] = { ...r, ...a };
      const dmg = !r.want || (a.ratio >= .8 && a.ratio <= 1.3);
      ok(`cast ${id}: casts, ${r.want ? `${a.got} vs ${r.want} (x${a.ratio}, ${a.n} hits), ` : ''}${r.mpSpent} mana of ${r.mana}, cd ${r.cd}`, r.cast !== false && dmg && r.mpSpent === r.mana && r.mpSpent > 0, res[id]);
    }
    const R = new Proxy(res, { get: (o, k) => o[k] || {} }), chk = (ids, ...a) => { if (has(...ids)) ok(...a); };
    chk(['SKL-160'], 'SKL-160 Grace Step: a pure step of about 5 m, cooldown 4 (the pure moves\' fixed one)', R['SKL-160'].moved > 3.5 && !R['SKL-160'].got && Math.abs(R['SKL-160'].cd - 4) < .05, R['SKL-160']);
    chk(['SKL-161', 'SKL-168'], 'SKL-161 Radiant Dart / SKL-168 Oracle Bolt: one blow each, no cooldown beyond the gate', R['SKL-161'].n === 1 && R['SKL-168'].n === 1 && R['SKL-161'].cd < 1.5 && R['SKL-168'].cd < 1.5, [R['SKL-161'], R['SKL-168']]);
    chk(['SKL-162'], 'SKL-162 Aegis Petal: the ally (not her) is shielded by 20% of its health', R['SKL-162'].allyShield === 200 && R['SKL-162'].selfShield === 0, R['SKL-162']);
    chk(['SKL-163'], 'SKL-163 Purity Seal: the most hurt ally cleansed (slow and burn off)', R['SKL-163'].allyClean, R['SKL-163']);
    chk(['SKL-164'], 'SKL-164 Harmony Pulse: the foe struck, the ally +6% (500 -> 560) and she +6%', R['SKL-164'].n === 1 && R['SKL-164'].allyHp === 560 && R['SKL-164'].selfHeal >= .059, R['SKL-164']);
    chk(['SKL-165'], 'SKL-165 Sunlit Ward: the ally\'s blows 25% weaker, her ward blessing on', R['SKL-165'].allyGuard === .25 && R['SKL-165'].ward, R['SKL-165']);
    chk(['SKL-166'], 'SKL-166 Ambrosia Drop: the most hurt ally heals over time (ticks landed)', R['SKL-166'].allyHp > 500 && R['SKL-166'].allyHp < 740, R['SKL-166']);
    chk(['SKL-167'], 'SKL-167 Chalice of Dawn: the foe takes the burst, the ally +30% at once (and more over time), she too', R['SKL-167'].n === 1 && R['SKL-167'].allyHp >= 800 && R['SKL-167'].selfHeal >= .15, R['SKL-167']);
    chk(['SKL-169'], 'SKL-169 Prophetic Mend: the ally missing 50% heals 25% (500 -> 750)', R['SKL-169'].allyHp === 750, R['SKL-169']);
    chk(['SKL-170'], 'SKL-170 Omen Seal: the foe marked (every blow on it x1.25), no damage of its own', R['SKL-170'].marked && !R['SKL-170'].got, R['SKL-170']);
    chk(['SKL-171'], 'SKL-171 Clear Vision: she and the ally both cleansed', R['SKL-171'].allyClean && R['SKL-171'].selfClean, R['SKL-171']);
    chk(['SKL-172'], 'SKL-172 Star Blessing: her mana flows back over time', R['SKL-172'].selfMana > 0, R['SKL-172']);
    chk(['SKL-173'], 'SKL-173 Future Wound: the cut and, later, the foretold burst', R['SKL-173'].n === 2, R['SKL-173']);
    chk(['SKL-174'], 'SKL-174 Oracle\'s Mercy: the ally +15% (500 -> 650) and a 10% shield', R['SKL-174'].allyHp === 650 && R['SKL-174'].allyShield === 100, R['SKL-174']);
    chk(['SKL-175'], 'SKL-175 Delphic Revelation: 5 beams + the great one on the foe; she and the ally shielded 15%', R['SKL-175'].n === 6 && R['SKL-175'].allyShield === 150 && R['SKL-175'].selfShield > 0, R['SKL-175']);
    if (ALL) ok('cooldowns: the attacks 0 (the gate only), Grace Step 4, the support skills as the rules say, ultimates 90 / 100',
      ['SKL-161', 'SKL-164', 'SKL-168', 'SKL-173'].every((id) => R[id].cd < 1.5) && Math.abs(R['SKL-167'].cd - 90) < .05 && Math.abs(R['SKL-175'].cd - 100) < .05
      && ['SKL-162', 'SKL-163', 'SKL-165', 'SKL-166', 'SKL-169', 'SKL-170', 'SKL-171', 'SKL-172', 'SKL-174'].every((id) => R[id].cd > 5),
      Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v.cd])));
  }
  if (want('extras')) {
    // the shields and the ward are real: a 100 blow on the warded ally takes 75; on the shielded ally the shield takes it first
    const sw = await page.evaluate(async () => { const g = __g, B = window.__B, A = g.mageAllies; B.clear(); B.reset(); const al = B.allyOn(); al.slowT = 0; al.dots = [];
      g.castSkillId('SKL-165'); await B.gsleep(.9); const h0 = al.hp; A.hurtNpc(al, 100); const ward = h0 - al.hp;
      B.reset(); B.allyOn(); g.castSkillId('SKL-162'); await B.gsleep(1.1); const s0 = al.shield?.hp || 0, h1 = al.hp; A.hurtNpc(al, 100);
      return { ward: Math.round(ward), shieldTook: Math.round(s0 - (al.shield?.hp || 0)), hpLost: Math.round(h1 - al.hp) }; });
    ok('Sunlit Ward / Aegis Petal: a 100 blow on the warded ally takes 75; on the shielded one the shield takes all 100', sw.ward === 75 && sw.shieldTook === 100 && sw.hpLost === 0, sw);
    // alone (no ally near): the single-target ones fall on herself
    const solo = await page.evaluate(async () => { const g = __g, B = window.__B, A = g.mageAllies, H = g.hero; B.clear(); B.reset(); B.allyOff();
      g.castSkillId('SKL-162'); await B.gsleep(1.1); const sh = A.shieldLeft(); B.reset(); H.hp = H.maxHp * .5; const h0 = H.hp; g.castSkillId('SKL-169'); await B.gsleep(1);
      return { shield: +(sh / H.maxHp).toFixed(2), mend: +((H.hp - h0) / H.maxHp).toFixed(2) }; });
    ok('alone: Aegis Petal shields her (20%), Prophetic Mend heals her half of what she misses (25%)', solo.shield === .2 && solo.mend >= .24 && solo.mend <= .27, solo);
    // Future Wound cut by Radiant Dart: the cut, the dart and the foretold burst all land
    const fw = await page.evaluate(async () => { const g = __g, B = window.__B, H = g.hero; B.clear(); B.reset(); const e = B.foe('skeleton', 5); B.pin(e);
      g.castSkillId('SKL-173'); await B.gsleep(.6); H.cds = {}; H.gcd = 0; g.player.skillT = -1; g.castSkillId('SKL-161'); await B.gsleep(1.8); B.unpin(); return { n: e.__log.length, live: g.skillCore.live('SKL-173').length }; });
    ok('cut: Future Wound cut by Radiant Dart still bursts (3 blows on the foe), and ends', fw.n === 3 && fw.live === 0, fw);
    // Harmony Pulse (coordinator 16.11): an attack, no cooldown, every cast strikes; its group heal at most once every 3 s
    const hp = await page.evaluate(async () => { const g = __g, B = window.__B, H = g.hero, { HARMONY } = await import('/js/skillsv4/skills/b09.js');
      B.clear(); B.reset(); const al = B.allyOn(); const e = B.foe('skeleton', 3); B.pin(e); HARMONY.next = -1e9; const out = [];
      for (const wait of [0, .9, 3.2]) { await B.gsleep(wait); H.cds = {}; H.gcd = 0; g.player.skillT = -1; H.mp = H.maxMp; al.hp = al.maxHp * .5; const n0 = e.__log.length;
        const cast = g.castSkillId('SKL-164') !== false; await B.gsleep(.7); out.push({ cast, hit: e.__log.length > n0, healed: +((al.hp - al.maxHp * .5) / al.maxHp).toFixed(3) }); }
      B.unpin(); B.allyOff(); return { out }; });
    ok('Harmony Pulse: strikes on every cast; heals the group on the first, not on the second 1.6 s later, again after 3 s', hp.out.every((x) => x.cast && x.hit) && hp.out[0].healed >= .055 && hp.out[1].healed === 0 && hp.out[2].healed >= .055, hp);
    await page.waitForFunction(() => !__g.skillCore.kit.live.length, null, { timeout: 240000, polling: 250 }).catch(() => {}); // (every cast and its pieces over)
    const left = await page.evaluate(() => { window.__B.clear(); window.__B.allyOff(); return window.__B.kitObjs().map((o) => o.type + ':' + (o.children?.length || 0)); });
    await gwait(page, .3);
    const left2 = await page.evaluate(() => window.__B.kitObjs().length);
    ok('cleanup: after every cast nothing of them stays in the scene', left2 === 0, left);
    // Phase C (option 2, Roy 18.11): the batch's look is the soft glow: a cast lights the shared glow draw (glow.js GLOWP) and its
    // kit pieces carry no sprite (its flashes, rings and trails are glow particles; the 2D layer draws nothing for a v4 cast)
    const glow = await page.evaluate(async () => { const g = __g, { SMOOTH } = await import('/js/skillkit.js'), { GLOWP } = await import('/js/skillsv4/glow.js'), B = window.__B;
      const H = g.hero; H.cds = {}; H.gcd = 0; g.player.skillT = -1; H.mp = H.maxMp; const ok = g.castSkillId('SKL-175') !== false; let lit = false, sprites = 0;
      for (let i = 0; i < 30; i++) { await B.gsleep(.1); const P = GLOWP.get(); lit = lit || !!(P && P.mesh.visible && P.mesh.parent); sprites = Math.max(sprites, B.kitObjs().filter((o) => o.isSprite).length); }
      return { smooth: SMOOTH.on, ok, lit, sprites }; });
    ok('glow (Phase C): Delphic Revelation lights the shared glow draw, none of its pieces a sprite', glow.smooth && glow.ok && glow.lit && glow.sprites === 0, glow);
  }

  if (want('shots')) {
    const SHOT = { 'SKL-160': .18, 'SKL-161': .23, 'SKL-162': .6, 'SKL-163': .45, 'SKL-164': .4, 'SKL-165': .7, 'SKL-166': .38, 'SKL-167': [1.0, 1.55],
      'SKL-168': .34, 'SKL-169': .45, 'SKL-170': .6, 'SKL-171': .48, 'SKL-172': .46, 'SKL-173': [.35, 1.62], 'SKL-174': .5, 'SKL-175': [1.35, 2.2] };
    const RING = new Set(['SKL-162', 'SKL-163', 'SKL-164', 'SKL-165', 'SKL-166', 'SKL-167', 'SKL-169', 'SKL-171', 'SKL-172', 'SKL-174', 'SKL-175']);
    const TILES = path.join(path.dirname(OUT), 'tiles'); await mkdir(TILES, { recursive: true });
    const draws = {};
    for (const id of RUN) {
      const times = [].concat(SHOT[id]);
      await page.evaluate(([id, ring]) => {
        const g = __g, B = window.__B; B.clear(); B.unpin(); B.reset(); B.allyOff(); g.skillCore?.kit?.clear?.();
        const spots = ring ? [[0, 3], [2.1, 3], [-2.1, 3], [3.14, 3.4]] : id === 'SKL-173' ? [[0, 3.4], [.5, 4.2], [-.5, 4.2]] : [[0, 5], [.35, 6], [-.35, 6]]; // (Future Wound: its foe near enough for the clock and the burst to be in the frame)
        for (const [a, d] of spots) B.pin(B.foe('skeleton', d, a));
      }, [id, RING.has(id)]);
      await gwait(page, .5);
      await page.evaluate((id) => { const g = __g; window.__B.reset(); g.hero.hp = g.hero.maxHp * .5; window.__c0 = g.time; window.__ok = g.castSkillId(id); }, id);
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
        const b = await page.screenshot({ clip: { x: 240, y: 60, width: 480, height: 330 }, type: 'jpeg', quality: 85 });
        await page.evaluate(() => { document.getElementById('ui').style.visibility = ''; });
        await writeFile(path.join(TILES, `${id}_${times.indexOf(T)}.jpg`), b); await writeFile(path.join(TILES, `${id}_${times.indexOf(T)}.json`), JSON.stringify(d));
        draws[id] = Math.max(draws[id] || 0, d.draws);
        console.log('      shot', id, JSON.stringify(d));
        await page.evaluate(() => { __g.paused = false; });
      }
      await gwait(page, 1.6);
    }
    const ult = new Set(['SKL-167', 'SKL-175']);
    ok('draws: each normal skill adds at most 3 draw calls mid-cast, an ultimate at most 6 at its peak', RUN.every((id) => draws[id] <= (ult.has(id) ? 6 : 3)), draws);
    // the contact sheet: 7 columns, labelled, one JPEG (from every tile on disk: shots of the ids in pieces add up)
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
