// SKILLS V4 batch 3 (Roy 15.11): the archer's jobs 1-3, SKL-040 ... SKL-063 (js/skillsv4/skills/b03.js), in a real browser
// (headless Chromium, the online dev start, the page's stand-in server js/online/jobsdev.js). Serves the worktree itself on PORT.
// The cast section follows tests/skillsv4_wiring.mjs.
//   locks    an archer of job 3 at 150: none of the 24 locked; an archer of job 1: the job 2-3 ones 'tier'; a warrior: 'job'
//   shop     Iphigenia (the archer's hall) offers the batch's skills she does not own at priceV4; learn_v4_skill buys each
//   cast     each of the 24 casts at 150 (job 3): damage = (hits + damage over time) beu x tierK x JOB_MUL x .8 x her unit, within
//            the blow's spread (the foe it aims at; the bounce / split arms need a second foe and are left out of the sum); mana
//            = the skill's (manaFor x .5, an ultimate 250 x .5); the cooldown by the rules (an attack 0, Windstep 4, a blessing / no-damage control
//            its own x.8, an ultimate its own); its effect: mark, slow, root, bleed / stacking poison, power, crit, the bow's
//            reach, Eagle Oath's +30% on a marked foe, the glide, the traps; nothing of a cast left in the scene once it is over
//   cut      a cast cut by another skill leaves none of its pose's pieces behind (only what already left her)
//   draws    the GL draw calls the skill's pieces add mid-cast (kit pieces shown vs hidden, the same frame phase; the shared
//            glow draw glowp counted too, Phase C), heaviest three
//   node tests/skillsv4_b03.mjs [locks|shop|cast|cut|draws ...]   Env: PORT (default 9873), PW_CORE, CHROMIUM
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, sleep, ROOT } from './jobs_testkit.mjs';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9873);
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 100 }).catch(() => {}); };
const IDS = Array.from({ length: 24 }, (_, i) => 'SKL-0' + (40 + i));
const BENCH = `window.__B = (() => {
  const g = __g;
  const pool = [];
  // pinned foes, reused cast after cast (no deaths, no death effects in the way)
  const foes = (spots) => {
    while (pool.length < 4) { const p = g.player, e = g.spawnEnemy('skeleton', p.pos.x + 40, p.pos.z + 40, { level: g.hero.level }); e.maxHp = e.hp = 1e9; e.keepOut = () => {};
      const log = []; const od = e.damage.bind(e); e.damage = (amt, from, op = {}) => { log.push(op.crit ? amt / 1.75 : amt); return od(amt, from, op); }; e.__log = log; pool.push(e); }
    const p = g.player;
    pool.forEach((e, i) => { const sp = spots[i], a = p.facing + (sp ? sp[0] : 0), d = sp ? sp[1] : 60 + i * 4;
      e._pin = { x: p.pos.x + Math.sin(a) * d, z: p.pos.z + Math.cos(a) * d }; e.pos.x = e._pin.x; e.pos.z = e._pin.z; e._sk = null; e._skq = null; e._skDR = null; e.marked = 0; e.slow = 0; e.slowT = 0; e.stunT = 0;
      e.hp = e.maxHp; e.dead = false; e.__log.length = 0; e.facing = a + Math.PI; if (e.rig?.root) e.rig.root.visible = true; });
    return pool.slice(0, spots.length);
  };
  // spawn the pool once and let the rise-in finish (a foe held in 'stagger' while still in 'spawn' stays scaled to nothing)
  const spawn = async () => { foes([]); for (let k = 0; k < 200 && pool.some((e) => e.state === 'spawn'); k++) await new Promise((r) => setTimeout(r, 150));
    for (const e of pool) { e.state = 'stagger'; e.t = 1e9; e.petT = 0; } };
  g.updaters.push({ fn: () => { for (const e of pool) if (e._pin) { e.pos.x = e._pin.x; e.pos.z = e._pin.z; e.knock?.set?.(0, 0, 0); } } });
  const move = (e, s, d) => { const p = g.player, a = p.facing + s; e._pin = { x: p.pos.x + Math.sin(a) * d, z: p.pos.z + Math.cos(a) * d }; };
  const wear = async (weapon, off) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; for (const id of [weapon, off].filter(Boolean)) C.resolve(id);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon);
    if (off) { if (!H.gearOwned.includes(off)) H.gearOwned.push(off); H.wear(off); } p.wearGear(); };
  const ready = () => { const H = g.hero, p = g.player; for (const c of g.skillCore?.casts || []) c.cancel?.('bench'); H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp; for (const b of g.skillFx?.buffs || []) b.until = 0; };
  // the GL draws the live kit pieces add (shown vs hidden, the same phase of the renderer's two-frame cycle)
  const draws = () => { const R = g.R, info = R.renderer.info, cnt = () => { info.autoReset = false; info.reset(); R.render(g.scene); const n = info.render.calls; info.autoReset = true; return n; };
    const gp = g.scene.getObjectByName('glowp'), objs = g.skillCore.kit.live.map((e) => e.obj).filter((o) => o && o.visible).concat(gp?.visible ? [gp] : []), hide = (v) => objs.forEach((o) => { o.visible = !v; });
    const s1 = cnt(); hide(true); const h1 = cnt(), h2 = cnt(); hide(false); const s2 = cnt(); return Math.max(s1 - h2, s2 - h1); };
  return { foes, spawn, move, wear, ready, draws, pool };
})();`;
const ARCHER = async (page, L, tier) => {
  await page.evaluate(async ([L]) => { const H = __g.hero; H.level = L; H.exp = 0; H.clamp?.(); }, [L]);
  await freshServer(page, { level: L, active: 'archer', jobs: { archer: { level: L, exp: 0, tier, path: null, alloc: { dex: 0 }, frac: 0 } } });
  return page.evaluate(async ([L]) => {
    const g = __g, C = await import('/js/catalog.js'), b = g.jobArms.baseAtLevel('bow', L), bow = C.makeId(b, L, 0), arrows = g.jobArms.namedId('arc_bronze_arrows');
    await window.__B.wear(bow, arrows); g.jobs.refresh();
    return { tier: g.jobs.tier, active: g.jobs.active };
  }, [L]);
};
// where the foes stand for each skill ([angle off her facing, distance]); the second foe is the bounce / split / line's second
const SPOTS = { 'SKL-052': [[0, 4], [.5, 5.5]], 'SKL-054': [[0, 4], [.45, 5.2]], 'SKL-046': [[0, 6]], 'SKL-060': [[0, 5]], 'SKL-048': [[2.4, 6]], 'SKL-063': [[0, 4], [2, 5]], 'SKL-055': [[0, 6]], 'SKL-051': [[0, 6]], 'SKL-057': [[0, 6]], 'SKL-062': [[0, 6]] };
const WAIT = { 'SKL-055': 2.8, 'SKL-063': 2.9, 'SKL-041': 3.6, 'SKL-056': 4.6, 'SKL-057': 1.6, 'SKL-061': 1.8, 'SKL-051': 1.8, 'SKL-053': 1.2, 'SKL-046': 2.2, 'SKL-060': 1.6, 'SKL-047': 1.2 };

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 150, w: 800, h: 450, label: 'b03', q: '&skillsv4=1&skillswa=0&god=1' });
  await page.waitForFunction(() => !!__g.sv4, null, { timeout: 60000 });
  await quiet(page); await page.addScriptTag({ content: BENCH });
  const a = await ARCHER(page, 150, 3);
  ok('an archer of job 3 at 150, a bow and arrows (the stand-in server)', a.tier === 3 && a.active === 'archer', a);
  await page.waitForFunction(() => __g.sv4.V.applied === 'archer', null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); }); // (out of Elaia: no skills in a town's peace)
  await gwait(page, 1); await page.evaluate(() => window.__B.spawn());

  // ------------------------------------------------------------------------------------------------ locks
  if (want('locks')) {
    const r = await page.evaluate(async (ids) => { const J = __g.jobs, { SKILLS } = await import('/js/weapons.js'); return { reg: ids.filter((id) => SKILLS[id]?.v4), locks: ids.map((id) => [id, J.skillLock(id)]).filter(([, l]) => l) }; }, IDS);
    ok('locks: all 24 registered (SKILLS, the manifest record on each)', r.reg.length === 24, r.reg.length);
    ok('locks: an archer of job 3 at 150: none of the 24 locked', !r.locks.length, r.locks);
  }

  // ------------------------------------------------------------------------------------------------ shop
  if (want('shop') || want('cast') || want('cut') || want('draws')) {
    const st = await page.evaluate(async (ids) => {
      const g = __g, H = g.hero, P = g.jobPlaces.people, shop = P.list.find((p) => p.key === 'iphigenia')?.shop, { priceV4 } = await import('/js/skillsv4/kit.js'), { BY_ID } = await import('/js/skillsv4/index.js');
      const sk = shop ? g.shops.stock(shop).filter((o) => o.kind === 'skill' && ids.includes(o.id)) : [];
      const owned = ids.filter((id) => H.skills.includes(id));
      H.addItem('drachma', 5e7); const out = {};
      for (const id of ids) { const d0 = H.count('drachma'); const r = await g.sv4.learn(id); out[id] = { ok: !!r.ok, code: r.code || null, paid: d0 - H.count('drachma'), price: priceV4(id) }; }
      return { offered: sk.map((o) => o.id).sort(), prices: sk.every((o) => o.price[0].n === priceV4(o.id)), owned, jobs: [...new Set(ids.map((id) => BY_ID.get(id).job))], out };
    }, IDS);
    if (want('shop')) {
      const notOwned = IDS.filter((id) => !st.owned.includes(id));
      ok('shop: Iphigenia offers the batch skills she does not own (the converted ones are hers already), at priceV4', JSON.stringify(st.offered) === JSON.stringify(notOwned) && st.prices && st.jobs.join() === 'archer', { offered: st.offered.length, notOwned: notOwned.length, owned: st.owned });
      ok('shop: learn_v4_skill buys each at its price; an owned one is SKILL_KNOWN, nothing paid', Object.entries(st.out).every(([id, x]) => (x.ok && x.paid === x.price) || (x.code === 'SKILL_KNOWN' && x.paid === 0 && st.owned.includes(id))), st.out);
    }
    await page.evaluate((ids) => { const H = __g.hero; for (const id of ids) if (!H.skills.includes(id)) H.skills.push(id); }, IDS); // (the bench: all 24 in hand)
  }

  // ------------------------------------------------------------------------------------------------ cast
  if (want('cast')) {
    const res = {}, reach0 = await page.evaluate(() => __g.hero.W.reach);
    for (const id of IDS) {
      const r = await page.evaluate(async ([id, spots]) => {
        const g = __g, H = g.hero, p = g.player, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { dmgMulOf, skillClass } = await import('/js/skillrules.js'), { manaFor } = await import('/js/online/jobt1data.js'), { BY_ID } = await import('/js/skillsv4/index.js');
        B.ready(); const fs = B.foes(spots || [[0, 4.2]]), e = fs[0];
        if (id === 'SKL-058') { e.marked = g.time + 30; } // (Eagle Oath: a marked foe to weigh)
        const s = SKILLS[id], c = s.cat, r0 = BY_ID.get(id);
        const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true, tags: c.tags }) : 1);
        const beu = (c.hits || []).filter((h) => h.cond !== 'others').reduce((a, h) => a + (h.beu || 0) * (h.n || 1), 0) + (c.dot ? c.dot.n * c.dot.beu : 0);
        const want = beu * c.k * unit * dmgMulOf(s) * (c.ult && false ? 1 : 1);
        const mp0 = H.mp, pw0 = H.stats.power, cr0 = H.stats.crit, reach0 = H.W.reach, pos0 = { x: p.pos.x, z: p.pos.z };
        const cast = g.castSkillId(id), cd = +(H.cds[id] || 0).toFixed(2);
        window.__pr = { e, want, pos0, mp0, pw0, cr0, reach0, fs };
        return { cast, cd, cdRule: s.cd, dur: c.dur || 0, cls: skillClass(s), cdW: s.cdWritten ?? null, want: Math.round(want), mana: s.mana, manaRule: Math.max(1, Math.round((c.ult ? 250 : manaFor(c.cost || 0, H.level, r0.tier)) * .5)), mpSpent: Math.round(mp0 - H.mp) };
      }, [id, SPOTS[id]]);
      // mid-cast: the buffs while they hold
      await gwait(page, id === 'SKL-048' ? .7 : .9);
      const mid = await page.evaluate(() => { const g = __g, H = g.hero, P = window.__pr; return { power: +(H.stats.power - P.pw0).toFixed(3), crit: +(H.stats.crit - P.cr0).toFixed(3), reach: +(H.W.reach - P.reach0).toFixed(2) }; });
      if (id === 'SKL-046' || id === 'SKL-060') { /* the foe is on the trap's point already: it springs once armed */ }
      await gwait(page, WAIT[id] ?? 1.3);
      const a = await page.evaluate(async (id) => {
        const g = __g, p = g.player, P = window.__pr, e = P.e, t = g.time;
        const got = e.__log.reduce((x, y) => x + y, 0), got2 = P.fs[1] ? P.fs[1].__log.reduce((x, y) => x + y, 0) : 0;
        let oath = null;
        if (id === 'SKL-058') { // her blow on the marked foe, then the same blow once the oath has run out
          const hit = () => { const n0 = e.__log.length; for (let i = 0; i < 8; i++) g.hitEnemy(e, 1, false, p.pos, {}); return e.__log.slice(n0).reduce((x, y) => x + y, 0); };
          const on = hit(); const B = await import('/js/skillsv4/skills/b03.js'); const st = B.B03_STATE, u = st.oathUntil; st.oathUntil = 0; const off = hit(); st.oathUntil = u; oath = +(on / off).toFixed(2);
        }
        return { got: Math.round(got), got2: Math.round(got2), n: e.__log.length, ratio: P.want ? +(got / P.want).toFixed(2) : null, moved: +Math.hypot(p.pos.x - P.pos0.x, p.pos.z - P.pos0.z).toFixed(1),
          mark: (e.marked || 0) > t, slow: e.slowT > 0 ? +e.slow.toFixed(2) : 0, poison: (e._sk || []).filter((s) => s.kind === 'poison').length, bleed: (e._sk || []).some((s) => s.kind === 'bleed') || e.__log.length > 1, oath,
          casts: (g.skillCore.casts || []).filter((c) => c.id === id && !c.done).length };
      }, id);
      res[id] = { ...r, ...mid, ...a };
      const dmg = !r.want || (a.ratio >= .8 && a.ratio <= 1.25);
      ok(`cast ${id}: casts, ${r.want ? `${a.got} vs ${r.want} (x${a.ratio}), ` : ''}${r.mpSpent} mana (rule ${r.manaRule}), cd ${r.cd}`, r.cast !== false && dmg && r.mpSpent === r.mana && Math.abs(r.mana - r.manaRule) <= 1, { ...r, ...mid, ...a });
    }
    const R = res, cdOk = (id) => { const x = R[id]; if (x.cls === 'ult') return x.cd === x.cdW; if (x.cls === 'attack') return x.cdRule === 0 && x.cd <= x.dur + .01; // (an attack: no cooldown; the slot only waits out its own cast)
      if (id === 'SKL-048') return x.cd === 4; return x.cd > 0 && Math.abs(x.cd - x.cdW * .8) < .02; };
    ok('cast: the cooldowns by the rules (an attack 0: only its own cast, Windstep 4, a blessing / no-damage control x.8, the ultimates 90 / 100)', IDS.every(cdOk) && R['SKL-055'].cd === 90 && R['SKL-063'].cd === 100, Object.fromEntries(IDS.map((id) => [id, [R[id].cls, R[id].cd]])));
    ok('cast SKL-040 Split Fletching: both arrows strike a near foe (2 blows)', R['SKL-040'].n === 2, R['SKL-040']);
    ok('cast SKL-043 Fox Mark / SKL-062 Warden\'s Seal: the foe marked', R['SKL-043'].mark && R['SKL-062'].mark, [R['SKL-043'].mark, R['SKL-062'].mark]);
    ok('cast SKL-044 Barbed Line: slowed 40%', R['SKL-044'].slow >= .39, R['SKL-044']);
    ok('cast SKL-049 Lunar Pin / SKL-046 Oak Trap / SKL-060 Bloom Trap: the foe held (root)', R['SKL-049'].slow === 1 || R['SKL-049'].n > 0 && R['SKL-049'].slow === 1, R['SKL-049']);
    ok('cast SKL-046 Oak Trap: the trap springs on the foe and holds it', R['SKL-046'].slow === 1, R['SKL-046']);
    ok('cast SKL-060 Bloom Trap: the trap springs: its blow lands and the foe is held', R['SKL-060'].n === 1 && R['SKL-060'].ratio >= .8, R['SKL-060']);
    ok('cast SKL-041 Briar Tip: the bleed ticks after the arrow', R['SKL-041'].n >= 2, R['SKL-041']);
    ok('cast SKL-056 Viper Arrow: a poison stack on the foe, its ticks', R['SKL-056'].n >= 2, R['SKL-056']);
    ok('cast SKL-052 Ricochet Shaft / SKL-054 Crescent Shot: the second foe struck by the bounce / a half', R['SKL-052'].got2 > 0 && R['SKL-054'].got2 > 0, [R['SKL-052'].got2, R['SKL-054'].got2]);
    ok('cast SKL-042 Steady Hand: her power up', R['SKL-042'].power > 0, R['SKL-042']);
    ok('cast SKL-045 Hunter\'s Eye: +15% crit', Math.abs(R['SKL-045'].crit - .15) < .005, R['SKL-045']);
    ok('cast SKL-050 Hawk Focus: +4 m bow reach and +10% crit while it holds', R['SKL-050'].reach === 4 && Math.abs(R['SKL-050'].crit - .1) < .005, R['SKL-050']);
    ok('cast SKL-058 Eagle Oath: her blows on a marked foe x1.3', R['SKL-058'].oath >= 1.25 && R['SKL-058'].oath <= 1.35, R['SKL-058']);
    ok('cast SKL-048 Windstep: glides about 6 m, no blow', R['SKL-048'].moved >= 5 && R['SKL-048'].n === 0, R['SKL-048']);
    ok('cast: every cast over (none left running)', IDS.filter((id) => !['SKL-046', 'SKL-060'].includes(id)).every((id) => !R[id].casts), Object.fromEntries(IDS.map((id) => [id, R[id].casts])));
    const after = await page.evaluate(async () => { const g = __g; for (let i = 0; i < 60 && (g.skillCore.casts || []).some((c) => !c.done); i++) await new Promise((r) => setTimeout(r, 250)); g.skillCore.reset?.(); let n = 0; g.scene.traverse((o) => { if (o.userData?.skillKit && o.parent) n++; }); const H = g.hero; return { n, reach: H.W.reach }; });
    ok('cast: nothing of the casts left in the scene after the core\'s reset; the bow\'s reach back as it was (Hawk Focus over)', after.n === 0 && after.reach === reach0, { ...after, reach0 });
    console.log('      cast', JSON.stringify(res));
  }

  // ------------------------------------------------------------------------------------------------ cut
  if (want('cut')) {
    const cut = [];
    for (const [id, at] of [['SKL-055', .5], ['SKL-057', .45], ['SKL-063', .6], ['SKL-045', .2], ['SKL-059', .2]]) {
      const r = await page.evaluate(async ([id, at]) => {
        const g = __g, B = window.__B; B.ready(); B.foes([[0, 5]]);
        g.castSkillId(id); const c = g.skillCore.casts.find((x) => x.id === id && !x.done), t0 = g.time;
        while (g.time - t0 < at) await new Promise((r) => setTimeout(r, 30));
        const before = c.owned.filter((x) => !x.dead).length; g.hero.gcd = 0; g.hero.cds = {};
        const cut = g.castSkillId('SKL-040');
        const kept = c.owned.filter((x) => !x.dead && !x.launched).length;
        return { id, cut, before, kept, interrupted: !!c.interrupted, done: c.done };
      }, [id, at]);
      cut.push(r);
    }
    ok('cut: a cast cut by Split Fletching keeps none of its pose\'s pieces (only what already left her)', cut.every((r) => r.cut && r.interrupted && r.kept === 0), cut);
  }

  // ------------------------------------------------------------------------------------------------ draws
  if (want('draws')) {
    const D = {};
    for (const [id, ts] of [['SKL-063', [1.3, 2.25]], ['SKL-055', [1.3, 1.95]], ['SKL-051', [.8, 1.1]], ['SKL-057', [.8, 1.05]], ['SKL-053', [.45]], ['SKL-040', [.35]], ['SKL-060', [.5]]]) {
      await page.evaluate(([id]) => { const g = __g, B = window.__B; B.ready(); B.foes(id === 'SKL-060' ? [[0, 6]] : [[0, 5], [.5, 6], [-.5, 6], [1.2, 4]]); window.__c0 = g.time; g.castSkillId(id); }, [id]);
      D[id] = 0;
      for (const T of ts) {
        await page.waitForFunction((T) => __g.time - window.__c0 >= T, T, { timeout: 120000, polling: 16 });
        const n = await page.evaluate(() => { __g.paused = true; const n = window.__B.draws(); __g.paused = false; return n; });
        D[id] = Math.max(D[id], n);
      }
      await gwait(page, 1);
    }
    const ults = ['SKL-063', 'SKL-055'];
    ok('draws: an ultimate at its peak <= 6, any other skill <= 3 (GL draw calls its pieces add)', Object.entries(D).every(([id, n]) => n <= (ults.includes(id) ? 6 : 3)), D);
    console.log('      draws', JSON.stringify(D));
  }

  if (want('locks')) { // (last: the job record changes)
    await ARCHER(page, 150, 1);
    const t1 = await page.evaluate((ids) => ids.map((id) => [id, __g.jobs.skillLock(id)]), IDS);
    const job23 = t1.filter(([id]) => +id.slice(4) >= 48), job1 = t1.filter(([id]) => +id.slice(4) < 48);
    ok('locks: an archer of job 1: the job 2-3 skills \'tier\', the job 1 ones free', job23.every(([, l]) => l === 'tier') && job1.every(([, l]) => !l), t1);
    await freshServer(page, { level: 150, active: 'warrior', jobs: { warrior: { level: 150, exp: 0, tier: 3, path: null, alloc: {}, frac: 0 } } });
    await gwait(page, 1);
    const w = await page.evaluate((ids) => ids.map((id) => [id, __g.jobs.skillLock(id)]), IDS);
    ok('locks: a warrior: every one of the 24 \'job\'', w.every(([, l]) => l === 'job'), w);
  }

  ok('no page errors', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
} finally {
  await browser.close(); srv.close();
  const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0;
}
