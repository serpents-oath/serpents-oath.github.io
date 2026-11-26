// SKILLS V4 batch 8 (Roy 15.11): the wizard's damage jobs 4-5, SKL-144 ... SKL-159 (js/skillsv4/skills/b08.js), in a real
// browser (headless Chromium, the online dev start, the page's stand-in server js/online/jobsdev.js). Serves the worktree itself
// on PORT. Built on tests/skillsv4_b04.mjs.
//   locks    a wizard of job 5 (the damage calling) at 250: none of the 16 locked; of job 3: all 16 'tier'; of the support
//            calling: all 16 'path'; a warrior: 'job'
//   shop     the Sibyl (the wizards' hall) offers the batch's skills she does not own at priceV4; learn_v4_skill buys each
//   cast     each of the 16 casts at 250 (job 5, a wand): damage = hits beu x tierK x JOB_MUL x .8 x her unit within the blow's
//            spread (Timeglass Mark's late blow added); mana = manaFor x .5 (an ultimate 250 x .5); the cooldown by the rules;
//            each one's effect: Prism Rupture one blow, Mana Overclock's speed, Reality Fracture's two cuts, Runic Gravity's pull
//            to the centre and hold, Timeglass Mark's mark and late blow, Crystal Barrage's four volleys, Echo Chamber's echoes
//            (x1.35 inside), Codex Unbound's four blows, Genesis Ray's four pulses down its line, Starfire Crown's power and crit,
//            Olympus Fracture's two blows on both foes, Celestial Engine's seven rays on the nearest foe, Creation Ward's guard
//            and shell, Mythic Resonance's chain, Primordial Storm's six blows and slow, the new sun's four blows and stun
//   cut      a cast cut by another skill leaves none of its pose's pieces behind (only what already left her; a placed area
//            once its first blow has landed goes on by the core's rule, so Celestial Engine and Primordial Storm are cut before it)
//   draws    the GL draw calls the skill's pieces add mid-cast (kit pieces shown vs hidden, the same frame phase)
//   shots    (v4look B) each skill paused mid-cast (the ultimates at three moments), one labelled contact sheet (OUT, default the
//            scratchpad), under 400 KB
//   node tests/skillsv4_b08.mjs [locks|shop|cast|cut|draws|shots ...] [SKL-1NN ...: cast / draws / shots only these]
//   Env: PORT (default 9878), PW_CORE, CHROMIUM, OUT
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT } from './jobs_testkit.mjs';
import { writeFile, readFile, mkdir } from 'node:fs/promises';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PICK = only.filter((s) => s.startsWith('SKL-')); // (only these: the run in chunks)
const PORT = +(process.env.PORT || 9878);
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 100 }).catch(() => {}); };
const IDS = Array.from({ length: 16 }, (_, i) => 'SKL-' + (144 + i));
const BENCH = `window.__B = (() => {
  const g = __g;
  const pool = [];
  // pinned foes, reused cast after cast (no deaths, no death effects in the way)
  const foes = (spots) => {
    while (pool.length < 4) { const p = g.player, e = g.spawnEnemy('skeleton', p.pos.x + 40, p.pos.z + 40, { level: g.hero.level }); e.maxHp = e.hp = 1e9; e.keepOut = () => {};
      const log = [], cr = []; const od = e.damage.bind(e); e.damage = (amt, from, op = {}) => { log.push(op.crit ? amt / 1.75 : amt); cr.push(!!op.crit); return od(amt, from, op); }; e.__log = log; e.__crit = cr; pool.push(e); }
    const p = g.player;
    pool.forEach((e, i) => { const sp = spots[i], a = p.facing + (sp ? sp[0] : 0), d = sp ? sp[1] : 60 + i * 4;
      e._pin = { x: p.pos.x + Math.sin(a) * d, z: p.pos.z + Math.cos(a) * d }; e.pos.x = e._pin.x; e.pos.z = e._pin.z; e._sk = null; e._skq = null; e._skDR = null; e.marked = 0; e.slow = 0; e.slowT = 0; e.stunT = 0;
      e.hp = e.maxHp; e.dead = false; e.__log.length = 0; e.__crit.length = 0; e.elite = false; e.__stunned = false; e.facing = a + Math.PI; if (e.rig?.root) e.rig.root.visible = true; });
    return pool.slice(0, spots.length);
  };
  // spawn the pool once and let the rise-in finish (a foe held in 'stagger' while still in 'spawn' stays scaled to nothing)
  const spawn = async () => { foes([]); for (let k = 0; k < 200 && pool.some((e) => e.state === 'spawn'); k++) await new Promise((r) => setTimeout(r, 150));
    for (const e of pool) { e.state = 'stagger'; e.t = 1e9; e.petT = 0; } };
  g.updaters.push({ fn: () => { for (const e of pool) if (e._pin) { e.pos.x = e._pin.x; e.pos.z = e._pin.z; e.knock?.set?.(0, 0, 0); if ((e.stunT || 0) > 0) e.__stunned = true; } } });
  const move = (e, s, d) => { const p = g.player, a = p.facing + s; e._pin = { x: p.pos.x + Math.sin(a) * d, z: p.pos.z + Math.cos(a) * d }; };
  const wear = async (weapon, off) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; for (const id of [weapon, off].filter(Boolean)) C.resolve(id);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon);
    if (off) { if (!H.gearOwned.includes(off)) H.gearOwned.push(off); H.wear(off); } p.wearGear(); };
  const ready = () => { const H = g.hero, p = g.player; for (const c of g.skillCore?.casts || []) c.cancel?.('bench'); H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp; for (const b of g.skillFx?.buffs || []) b.until = 0; const S = window.__B8; if (S) { S.echo = null; S.resUntil = 0; S.resN = 0; S.resLast = null; } };
  // the GL draws the live kit pieces add (shown vs hidden, the same phase of the renderer's two-frame cycle)
  const draws = () => { const R = g.R, info = R.renderer.info, cnt = () => { info.autoReset = false; info.reset(); R.render(g.scene); const n = info.render.calls; info.autoReset = true; return n; };
    const objs = g.skillCore.kit.live.map((e) => e.obj).filter((o) => o && o.visible), hide = (v) => objs.forEach((o) => { o.visible = !v; });
    const s1 = cnt(); hide(true); const h1 = cnt(), h2 = cnt(); hide(false); const s2 = cnt(); return Math.max(s1 - h2, s2 - h1); };
  return { foes, spawn, move, wear, ready, draws, pool };
})();`;

const MAGE = async (page, L, tier, path = 'hecate') => {
  await page.evaluate(async ([L]) => { const H = __g.hero; H.level = L; H.exp = 0; H.clamp?.(); }, [L]);
  await freshServer(page, { level: L, active: 'mage', jobs: { mage: { level: L, exp: 0, tier, path, alloc: { int: 0 }, frac: 0 } } });
  return page.evaluate(async ([L]) => {
    const g = __g, C = await import('/js/catalog.js'), b = g.jobArms.baseAtLevel('wand', L), wand = C.makeId(b, L, 0);
    await window.__B.wear(wand); g.jobs.refresh();
    return { tier: g.jobs.tier, active: g.jobs.active, path: g.jobs.path, wand };
  }, [L]);
};
// where the foes stand for each skill ([angle off her facing, distance])
const SPOTS = { 'SKL-144': [[0, 6]], 'SKL-146': [[0, 6], [.15, 6.8]], 'SKL-147': [[0, 8], [.3, 9.5], [-.3, 9.5]], 'SKL-150': [[0, 7], [.2, 7.5]], 'SKL-148': [[0, 8]],
  'SKL-149': [[0, 6]], 'SKL-151': [[0, 8]], 'SKL-152': [[0, 5], [0, 10]], 'SKL-154': [[0, 4], [0, 9]], 'SKL-155': [[0, 6], [.9, 9]], 'SKL-157': [[0, 8]], 'SKL-159': [[0, 8]] };
const WAIT = { 'SKL-150': 4.4, 'SKL-148': 1.2, 'SKL-151': 2.4, 'SKL-155': 3.2, 'SKL-157': 2.2, 'SKL-159': 3.2, 'SKL-146': 1, 'SKL-154': .8, 'SKL-147': 1 };

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 250, w: 800, h: 450, label: 'b08', q: '&skillsv4=1&skillswa=0&god=1' });
  await page.waitForFunction(() => !!__g.sv4, null, { timeout: 60000 });
  await quiet(page); await page.addScriptTag({ content: BENCH });
  await page.evaluate(async () => { window.__B8 = (await import('/js/skillsv4/skills/b08.js')).B08_STATE; });
  const a = await MAGE(page, 250, 5);
  ok('a wizard of job 5 (the damage calling) at 250, a wand (the stand-in server)', a.tier === 5 && a.active === 'mage', a);
  await page.waitForFunction(() => __g.sv4.V.applied === 'mage', null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); }); // (out of Elaia: no skills in a town's peace)
  await gwait(page, 1); await page.evaluate(() => window.__B.spawn());

  // ------------------------------------------------------------------------------------------------ locks
  if (want('locks')) {
    const r = await page.evaluate(async (ids) => { const J = __g.jobs, { SKILLS } = await import('/js/weapons.js'); return { reg: ids.filter((id) => SKILLS[id]?.v4), locks: ids.map((id) => [id, J.skillLock(id)]).filter(([, l]) => l) }; }, IDS);
    ok('locks: all 16 registered (SKILLS, the manifest record on each)', r.reg.length === 16, r.reg.length);
    ok('locks: a wizard of job 5 (damage) at 250: none of the 16 locked', !r.locks.length, r.locks);
  }

  // ------------------------------------------------------------------------------------------------ shop
  if (want('shop') || want('cast') || want('cut') || want('draws') || want('haste') || want('shots')) {
    const st = await page.evaluate(async (ids) => {
      const g = __g, H = g.hero, P = g.jobPlaces.people, shop = P.list.find((p) => p.key === 'sibyl')?.shop, { priceV4 } = await import('/js/skillsv4/kit.js'), { BY_ID } = await import('/js/skillsv4/index.js');
      const sk = shop ? g.shops.stock(shop).filter((o) => o.kind === 'skill' && ids.includes(o.id)) : [];
      const owned = ids.filter((id) => H.skills.includes(id));
      H.addItem('drachma', 5e8); const out = {};
      for (const id of ids) { const d0 = H.count('drachma'); const r = await g.sv4.learn(id); out[id] = { ok: !!r.ok, code: r.code || null, paid: d0 - H.count('drachma'), price: priceV4(id) }; }
      return { offered: sk.map((o) => o.id).sort(), prices: sk.every((o) => o.price[0].n === priceV4(o.id)), owned, jobs: [...new Set(ids.map((id) => BY_ID.get(id).job))], out };
    }, IDS);
    if (want('shop')) {
      const notOwned = IDS.filter((id) => !st.owned.includes(id));
      ok('shop: the Sibyl offers the batch skills she does not own (the converted ones are hers already), at priceV4', JSON.stringify(st.offered) === JSON.stringify(notOwned) && st.prices && st.jobs.join() === 'mage', { offered: st.offered.length, notOwned: notOwned.length, owned: st.owned });
      ok('shop: learn_v4_skill buys each at its price; an owned one is SKILL_KNOWN, nothing paid', Object.entries(st.out).every(([id, x]) => (x.ok && x.paid === x.price) || (x.code === 'SKILL_KNOWN' && x.paid === 0 && st.owned.includes(id))), st.out);
    }
    await page.evaluate((ids) => { const H = __g.hero; for (const id of ids) if (!H.skills.includes(id)) H.skills.push(id); }, IDS); // (the bench: all 16 in hand)
  }

  // ------------------------------------------------------------------------------------------------ cast
  if (want('cast')) {
    const res = {};
    for (const id of (PICK.length ? PICK : IDS)) {
      const r = await page.evaluate(async ([id, spots]) => {
        const g = __g, H = g.hero, p = g.player, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { dmgMulOf, skillClass } = await import('/js/skillrules.js'), { manaFor } = await import('/js/online/jobt1data.js'), { BY_ID } = await import('/js/skillsv4/index.js');
        B.ready(); const fs = B.foes(spots || [[0, 4.2]]), e = fs[0];
        if (id === 'SKL-147') for (const f of fs) f._pin = null; // (Runic Gravity: free to be dragged)
        const s = SKILLS[id], c = s.cat, r0 = BY_ID.get(id);
        const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true, tags: c.tags }) : 1);
        const beu = (c.hits || []).filter((h) => h.cond !== 'others').reduce((a, h) => a + (h.beu || 0) * (h.n || 1), 0) + (c.burst ? c.burst.beu : 0);
        const want = beu * c.k * unit * dmgMulOf(s);
        const mp0 = H.mp, as0 = H.stats.atkSpeed || 0;
        const cast = g.castSkillId(id), cd = +(H.cds[id] || 0).toFixed(2);
        const ctr = c.tgt === 'point' ? g.skillCore.casts.find((x) => x.id === id && !x.done)?.point : null;
        window.__pr = { e, want, mp0, as0, fs, ctr, d0: ctr ? fs.map((f) => Math.hypot(f.pos.x - ctr.x, f.pos.z - ctr.z)) : null };
        return { cast, cd, cdRule: s.cd, dur: c.dur || 0, cls: skillClass(s), cdW: s.cdWritten ?? null, want: Math.round(want), mana: s.mana, manaRule: Math.max(1, Math.round((c.ult ? 250 : manaFor(c.cost || 0, H.level, r0.tier)) * .5)), mpSpent: Math.round(mp0 - H.mp), d0: window.__pr.d0 };
      }, [id, SPOTS[id]]);
      await gwait(page, .95);
      const mid = await page.evaluate(async () => { const g = __g, H = g.hero, P = window.__pr, t = g.time, S = window.__B8, T = H.temp || {};
        return { atkSpeed: +((H.stats.atkSpeed || 0) - P.as0).toFixed(3), power: +(T.power || 0).toFixed(1), crit: T.crit || 0, guard: T.guard || 0, shell: Math.round(g.mageAllies?.shieldLeft?.() || 0),
          marks: P.fs.map((f) => (f.marked || 0) > t), held: P.fs.map((f) => (f.slowT > 0 ? +f.slow.toFixed(2) : 0)), echo: S.echo ? { left: S.echo.left, on: S.echo.until > t } : null, res: S.resUntil > t,
          d1: P.ctr ? P.fs.map((f) => Math.hypot(f.pos.x - P.ctr.x, f.pos.z - P.ctr.z)) : null }; });
      await gwait(page, WAIT[id] ?? 1.1);
      const a = await page.evaluate(async (id) => {
        const g = __g, p = g.player, P = window.__pr, e = P.e, S = window.__B8;
        const got = e.__log.reduce((x, y) => x + y, 0), ns = P.fs.map((f) => f.__log.length), gots = P.fs.map((f) => Math.round(f.__log.reduce((x, y) => x + y, 0)));
        let ratio2 = null, chain = null;
        const hit = (f, n = 4) => { const n0 = f.__log.length; for (let i = 0; i < n; i++) g.hitEnemy(f, 1, false, p.pos, {}); return f.__log.slice(n0).reduce((x, y) => x + y, 0); };
        if (id === 'SKL-149' && S.echo) { const on = hit(e, 4), E = S.echo; S.echo = null; const off = hit(e, 4); S.echo = E; ratio2 = +(on / off).toFixed(2); }
        if (id === 'SKL-158') { const { b08Res } = await import('/js/skillsv4/skills/b08.js'), em = (cid) => g.skillCore.emit('windup', { cast: { id: cid } });
          em('SKL-144'); em('SKL-146'); em('SKL-148'); const three = b08Res(g); em('SKL-148'); const reset = b08Res(g); for (const x of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) em(x); chain = { three: +three.toFixed(2), reset: +reset.toFixed(2), max: +b08Res(g).toFixed(2) }; }
        return { got: Math.round(got), ns, gots, ratio: P.want ? +(got / P.want).toFixed(2) : null, ratio2, chain, stun: !!e.__stunned || (e.stunT || 0) > 0, slow: e.slowT > 0 ? +e.slow.toFixed(2) : 0,
          casts: (g.skillCore.casts || []).filter((c) => c.id === id && !c.done).length };
      }, id);
      res[id] = { ...r, ...mid, ...a };
      const dmg = !r.want || (a.ratio >= .8 && a.ratio <= 1.25);
      ok(`cast ${id}: casts, ${r.want ? `${a.got} vs ${r.want} (x${a.ratio}), ` : ''}${r.mpSpent} mana (rule ${r.manaRule}), cd ${r.cd}`, r.cast !== false && dmg && r.mpSpent === r.mana && Math.abs(r.mana - r.manaRule) <= 1, { ...r, ...mid, ...a });
    }
    const R = res, has = (...ids) => ids.every((id) => R[id]), CI = Object.keys(R), cdOk = (id) => { const x = R[id]; if (x.cls === 'ult') return x.cd === x.cdW; if (x.cls === 'attack') return x.cdRule === 0 && x.cd <= x.dur + .01; // (an attack: no cooldown; the slot only waits out its own cast)
      return x.cd > 0 && Math.abs(x.cd - x.cdW * .8) < .02; };
    ok('cast: the cooldowns by the rules (an attack 0: only its own cast, a blessing x.8, the ultimates 110 / 120)', CI.every(cdOk) && (!R['SKL-151'] || R['SKL-151'].cd === 110) && (!R['SKL-159'] || R['SKL-159'].cd === 120), Object.fromEntries(CI.map((id) => [id, [R[id].cls, R[id].cd]])));
    if (has('SKL-144')) ok('cast SKL-144 Prism Rupture: one blow on the foe', R['SKL-144'].ns[0] === 1, R['SKL-144'].ns);
    if (has('SKL-145')) ok('cast SKL-145 Mana Overclock: her attack / cast speed +25%', Math.abs(R['SKL-145'].atkSpeed - .25) < .005, R['SKL-145'].atkSpeed);
    if (has('SKL-146')) ok('cast SKL-146 Reality Fracture: two cuts on the foe and on the one beside it', R['SKL-146'].ns.every((n) => n === 2), R['SKL-146'].ns);
    if (has('SKL-147')) ok('cast SKL-147 Runic Gravity: the three foes dragged to within 2 m of the centre, held, struck once', R['SKL-147'].d0 && R['SKL-147'].d1.every((d, i) => d < Math.max(2, R['SKL-147'].d0[i] - 1)) && R['SKL-147'].held.every((s) => s === 1) && R['SKL-147'].ns.every((n) => n === 1), R['SKL-147']);
    if (has('SKL-150')) ok('cast SKL-150 Timeglass Mark: marked, then the late blow on it and on the foe beside it', R['SKL-150'].marks[0] && R['SKL-150'].ns[0] === 2 && R['SKL-150'].ns[1] === 1, R['SKL-150']);
    if (has('SKL-148')) ok('cast SKL-148 Crystal Barrage: four volleys on the foe', R['SKL-148'].ns[0] === 4, R['SKL-148'].ns);
    if (has('SKL-149')) ok('cast SKL-149 Echo Chamber: the chamber holds; her blows inside x1.35', R['SKL-149'].echo?.on && R['SKL-149'].ratio2 >= 1.33 && R['SKL-149'].ratio2 <= 1.37, R['SKL-149']);
    if (has('SKL-151')) ok('cast SKL-151 Codex Unbound: three circles and the column (four blows)', R['SKL-151'].ns[0] === 4, R['SKL-151'].ns);
    if (has('SKL-152')) ok('cast SKL-152 Genesis Ray: four pulses on both foes down its line', R['SKL-152'].ns.every((n) => n === 4), R['SKL-152'].ns);
    if (has('SKL-153')) ok('cast SKL-153 Starfire Crown: her power up and +10% crit', R['SKL-153'].power > 0 && Math.abs(R['SKL-153'].crit - .1) < .001, R['SKL-153']);
    if (has('SKL-154')) ok('cast SKL-154 Olympus Fracture: two blows on both foes along the crack', R['SKL-154'].ns.every((n) => n === 2), R['SKL-154'].ns);
    if (has('SKL-155')) ok('cast SKL-155 Celestial Engine: seven rays, all on the foe nearest it', R['SKL-155'].ns[0] === 7 && R['SKL-155'].ns[1] === 0, R['SKL-155'].ns);
    if (has('SKL-156')) ok('cast SKL-156 Creation Ward: 20% guard and a shell', Math.abs(R['SKL-156'].guard - .2) < .001 && R['SKL-156'].shell > 0, R['SKL-156']);
    if (has('SKL-158')) ok('cast SKL-158 Mythic Resonance: three unlike spells x1.18, the same one again back to x1.06, at most x1.30', R['SKL-158'].res && R['SKL-158'].chain?.three === 1.18 && R['SKL-158'].chain.reset === 1.06 && R['SKL-158'].chain.max === 1.3, R['SKL-158']);
    if (has('SKL-157')) ok('cast SKL-157 Primordial Storm: six blows on the foe, slowed 30%', R['SKL-157'].ns[0] === 6 && R['SKL-157'].held[0] === .3, R['SKL-157']);
    if (has('SKL-159')) ok('cast SKL-159 Birth of a New Sun: three flares and the burst (four blows), the foe stunned', R['SKL-159'].ns[0] === 4 && R['SKL-159'].stun, R['SKL-159']);
    ok('cast: every cast over (none left running; Echo Chamber\'s 6 s field still out)', CI.filter((id) => !['SKL-149', 'SKL-150'].includes(id)).every((id) => !R[id].casts), Object.fromEntries(CI.map((id) => [id, R[id].casts])));
    const after = await page.evaluate(async () => { const g = __g; for (let i = 0; i < 60 && (g.skillCore.casts || []).some((c) => !c.done); i++) await new Promise((r) => setTimeout(r, 250)); g.skillCore.reset?.(); let n = 0; g.scene.traverse((o) => { if (o.userData?.skillKit && o.parent) n++; }); return { n }; });
    ok('cast: nothing of the casts left in the scene after the core\'s reset', after.n === 0, after);
    console.log('      cast', JSON.stringify(res));
  }

  // ------------------------------------------------------------------------------------------------ haste
  // Mana Overclock's attack speed shortens an attack's own wait too (js/skillsv4/online.js haste: the cast's wait / (1 + atkSpeed))
  if (want('haste')) {
    const h = await page.evaluate(async () => {
      const g = __g, H = g.hero, B = window.__B, { tickBuffs } = await import('/js/skillbook.js');
      const once = (as) => { B.ready(); tickBuffs(g.skillFx); B.foes([[0, 6]]); if (as) g.skillCore.buff({ id: 'SKL-145' }, { atkSpeed: as, dur: 5, group: 'mag_overclock', rank: 1 });
        const t = H.temp?.atkSpeed || 0, cast = g.castSkillId('SKL-144'); return { cast, as: t, wait: +(H.cds['SKL-144'] || 0).toFixed(3) }; };
      const plain = once(0), fast = once(.25); B.ready(); tickBuffs(g.skillFx); return { plain, fast };
    });
    ok('haste: under +25% attack speed the wait of an attack (SKL-144) is /1.25', h.plain.cast !== false && h.fast.cast !== false && h.fast.as === .25 && h.plain.wait > 0 && Math.abs(h.fast.wait - h.plain.wait / 1.25) < .01, h);
  }

  // ------------------------------------------------------------------------------------------------ cut
  if (want('cut')) {
    const cut = [];
    for (const [id, at] of [['SKL-151', .8], ['SKL-159', 1.2], ['SKL-145', .3], ['SKL-153', .3], ['SKL-155', .5], ['SKL-157', .45], ['SKL-158', .3]]) {
      const r = await page.evaluate(async ([id, at]) => {
        const g = __g, B = window.__B; B.ready(); B.foes([[0, 6]]);
        g.castSkillId(id); const c = g.skillCore.casts.find((x) => x.id === id && !x.done), t0 = g.time;
        while (g.time - t0 < at) await new Promise((r) => setTimeout(r, 30));
        const before = c.owned.filter((x) => !x.dead).length; g.hero.gcd = 0; g.hero.cds = {};
        const cut = g.castSkillId('SKL-144');
        const kept = c.owned.filter((x) => !x.dead && !x.launched).length;
        return { id, cut, before, kept, interrupted: !!c.interrupted, done: c.done };
      }, [id, at]);
      cut.push(r);
    }
    ok('cut: a cast cut by Prism Rupture keeps none of its pose\'s pieces (only what already left her)', cut.every((r) => r.cut && r.interrupted && r.kept === 0), cut);
  }

  // ------------------------------------------------------------------------------------------------ draws
  if (want('draws')) {
    const D = {};
    for (const [id, ts] of [['SKL-151', [1.3, 1.9, 2.3]], ['SKL-159', [1.6, 2.4, 2.95]], ['SKL-155', [1.2, 2]], ['SKL-157', [1, 1.6]], ['SKL-148', [.7, .9]], ['SKL-149', [.7, 2]],
      ['SKL-147', [.6, .75]], ['SKL-146', [.6, 1.06]], ['SKL-144', [.3, .5]], ['SKL-145', [.4]], ['SKL-150', [.5]], ['SKL-152', [.55]], ['SKL-153', [.4, .65]], ['SKL-154', [.9]], ['SKL-156', [.4]], ['SKL-158', [.4]]]
      .filter(([id]) => !PICK.length || PICK.includes(id))) {
      await page.evaluate(([id]) => { const g = __g, B = window.__B; B.ready(); B.foes([[0, 6], [.5, 7], [-.5, 7], [1.2, 5]]); window.__c0 = g.time; g.castSkillId(id); }, [id]);
      D[id] = 0;
      for (const T of ts) {
        await page.waitForFunction((T) => __g.time - window.__c0 >= T, T, { timeout: 240000, polling: 16 });
        const n = await page.evaluate(() => { __g.paused = true; const n = window.__B.draws(); __g.paused = false; return n; });
        D[id] = Math.max(D[id], n);
      }
      await gwait(page, 1);
    }
    const ults = ['SKL-151', 'SKL-159'];
    ok('draws: an ultimate at its peak <= 6, any other skill <= 3 (GL draw calls its pieces add)', Object.entries(D).every(([id, n]) => n <= (ults.includes(id) ? 6 : 3)), D);
    console.log('      draws', JSON.stringify(D));
  }


  // ------------------------------------------------------------------------------------------------ shots (v4look B)
  if (want('shots')) {
    const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/vw/b08/skillsv4_b08.jpg';
    const SH = { 'SKL-144': [.5], 'SKL-145': [.4], 'SKL-146': [.6], 'SKL-147': [.6], 'SKL-150': [.7, 4.45], 'SKL-148': [.85], 'SKL-149': [.75], 'SKL-151': [1.0, 1.4, 2.3],
      'SKL-152': [.55], 'SKL-153': [.4], 'SKL-154': [.9], 'SKL-155': [1.2], 'SKL-156': [.35], 'SKL-158': [.4], 'SKL-157': [1.2], 'SKL-159': [1.3, 2.2, 2.95] };
    const TILES = OUT.replace(/[^/]*$/, 'tiles'); await mkdir(TILES, { recursive: true }); // (each tile kept: a run of a few ids adds to the sheet of all)
    for (const id of IDS.filter((id) => !PICK.length || PICK.includes(id))) {
      await page.evaluate(([id]) => { const g = __g, B = window.__B; B.ready(); B.foes([[0, 6], [.5, 7], [-.5, 7], [1.2, 5]]); document.querySelectorAll('.toast, #toasts > *').forEach((x) => x.remove()); window.__c0 = g.time; g.castSkillId(id); }, [id]);
      for (const T of SH[id]) {
        await page.waitForFunction((T) => __g.time - window.__c0 >= T, T, { timeout: 240000, polling: 16 });
        const t = await page.evaluate(() => { __g.paused = true; document.getElementById('ui').style.visibility = 'hidden'; return +(__g.time - window.__c0).toFixed(2); });
        await new Promise((r) => setTimeout(r, 250));
        const b = await page.screenshot({ clip: { x: 125, y: 15, width: 550, height: 400 }, type: 'jpeg', quality: 85 });
        await page.evaluate(() => { document.getElementById('ui').style.visibility = ''; __g.paused = false; });
        await writeFile(`${TILES}/${id}_${SH[id].indexOf(T)}.jpg`, b); await writeFile(`${TILES}/${id}_${SH[id].indexOf(T)}.json`, JSON.stringify({ t }));
        console.log('      shot', id, t);
      }
      await gwait(page, 1.4);
    }
    const tiles = [];
    for (const id of IDS) for (let n = 0; n < SH[id].length; n++) { try { const b = await readFile(`${TILES}/${id}_${n}.jpg`), d = JSON.parse(await readFile(`${TILES}/${id}_${n}.json`, 'utf8')); tiles.push({ id, t: d.t, b: b.toString('base64') }); } catch { /* not shot yet */ } }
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
    ok(`shots: the contact sheet written (${tiles.length} tiles, ${Math.round(buf.length / 1024)} KB, under 400)`, buf.length < 400 * 1024, OUT);
  }

  if (want('locks')) { // (last: the job record changes)
    await MAGE(page, 250, 3);
    const t3 = await page.evaluate((ids) => ids.map((id) => [id, __g.jobs.skillLock(id)]), IDS);
    ok('locks: a wizard of job 3: all 16 \'tier\'', t3.every(([, l]) => l === 'tier'), t3);
    await MAGE(page, 250, 5, 'asclepius');
    const sp = await page.evaluate((ids) => ids.map((id) => [id, __g.jobs.skillLock(id)]), IDS);
    ok('locks: a wizard of the support calling: all 16 \'path\'', sp.every(([, l]) => l === 'path'), sp);
    await freshServer(page, { level: 250, active: 'warrior', jobs: { warrior: { level: 250, exp: 0, tier: 5, path: null, alloc: {}, frac: 0 } } });
    await gwait(page, 1);
    const w = await page.evaluate((ids) => ids.map((id) => [id, __g.jobs.skillLock(id)]), IDS);
    ok('locks: a warrior: every one of the 16 \'job\'', w.every(([, l]) => l === 'job'), w);
  }

  ok('no page errors', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
} finally {
  await browser.close(); srv.close();
  const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0;
}
