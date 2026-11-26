// SKILLS V4 batch 4 (Roy 15.11): the archer's jobs 4-5, SKL-064 ... SKL-079 (js/skillsv4/skills/b04.js), in a real browser
// (headless Chromium, the online dev start, the page's stand-in server js/online/jobsdev.js). Serves the worktree itself on PORT.
// Built on tests/skillsv4_b03.mjs.
//   locks    an archer of job 5 at 250: none of the 16 locked; an archer of job 3: all 16 'tier'; a warrior: 'job'
//   shop     Iphigenia (the archer's hall) offers the batch's skills she does not own at priceV4; learn_v4_skill buys each
//   cast     each of the 16 casts at 250 (job 5): damage = hits beu x tierK x JOB_MUL x .8 x her unit within the blow's spread
//            (Fatepiercer's armour arm only on an armoured foe; Sunspot Brand's burst after 6 s added); mana = manaFor x .5 (an
//            ultimate 250 x .5); the cooldown by the rules; each one's effect: Orbiting Bolts three foes once each, Celestial
//            Quiver's attack speed, Orion's Eye +35% crit on an elite and none on a normal foe, Fatepiercer through to a second
//            foe, Eclipse Field's slow and +15%, Nebula Snare's 60% slow, Constellation Lock's marks and holds on three foes,
//            Orion's Hunt down its line, Sunlance through two, Thousand Suns' six waves, Apollo's Sight's five sure crits (the
//            sixth blow on its own), Mythic Precision on the elite (x1.35, a boss / elite first), Sunspot Brand's burst, Daybreak
//            Trap's stun, Dawnfall's four bands (each foe struck once), the last sunrise's stun; nothing left in the scene after
//   cut      a cast cut by another skill leaves none of its pose's pieces behind (only what already left her)
//   draws    the GL draw calls the skill's pieces add mid-cast (kit pieces shown vs hidden, the same frame phase; the shared
//            glow draw glowp counted too, Phase C)
//   node tests/skillsv4_b04.mjs [locks|shop|cast|cut|draws ...] [SKL-0NN ...: cast / draws only these]   Env: PORT (default 9874), PW_CORE, CHROMIUM
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, sleep, ROOT } from './jobs_testkit.mjs';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PICK = only.filter((s) => s.startsWith('SKL-')); // (cast only these: the run in chunks)
const PORT = +(process.env.PORT || 9874);
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 100 }).catch(() => {}); };
const IDS = Array.from({ length: 16 }, (_, i) => 'SKL-0' + (64 + i));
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
      e.hp = e.maxHp; e.dead = false; e.__log.length = 0; e.__crit.length = 0; e.elite = false; e._b04Ecl = 0; e._b04Spot = null; e.__stunned = false; e.facing = a + Math.PI; if (e.rig?.root) e.rig.root.visible = true; });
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
  const ready = () => { const H = g.hero, p = g.player; for (const c of g.skillCore?.casts || []) c.cancel?.('bench'); H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp; for (const b of g.skillFx?.buffs || []) b.until = 0; const S = window.__B4; if (S) { S.orionUntil = 0; S.sightUntil = 0; S.sightLeft = 0; S.mythE = null; S.mythUntil = 0; } };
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
// where the foes stand for each skill ([angle off her facing, distance])
const SPOTS = { 'SKL-068': [[0, 4], [1.5, 5], [-1.5, 5]], 'SKL-069': [[0, 5], [0, 9]], 'SKL-070': [[0, 7]], 'SKL-066': [[0, 6]], 'SKL-064': [[0, 5], [.5, 6], [-.5, 6]],
  'SKL-071': [[0, 6], [0, 12]], 'SKL-072': [[0, 6], [0, 15]], 'SKL-073': [[0, 8]], 'SKL-077': [[0, 5], [1, 6]], 'SKL-075': [[0, 6]], 'SKL-076': [[0, 2], [0, 6], [0, 10], [0, 14]], 'SKL-079': [[0, 8]] };
const WAIT = { 'SKL-071': 2.4, 'SKL-079': 3.2, 'SKL-073': 1.4, 'SKL-076': 1.4, 'SKL-078': 7, 'SKL-066': 1.6, 'SKL-075': 1.6, 'SKL-070': 1.2 };

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 250, w: 800, h: 450, label: 'b04', q: '&skillsv4=1&skillswa=0&god=1' });
  await page.waitForFunction(() => !!__g.sv4, null, { timeout: 60000 });
  await quiet(page); await page.addScriptTag({ content: BENCH });
  await page.evaluate(async () => { window.__B4 = (await import('/js/skillsv4/skills/b04.js')).B04_STATE; });
  const a = await ARCHER(page, 250, 5);
  ok('an archer of job 5 at 250, a bow and arrows (the stand-in server)', a.tier === 5 && a.active === 'archer', a);
  await page.waitForFunction(() => __g.sv4.V.applied === 'archer', null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); }); // (out of Elaia: no skills in a town's peace)
  await gwait(page, 1); await page.evaluate(() => window.__B.spawn());

  // ------------------------------------------------------------------------------------------------ locks
  if (want('locks')) {
    const r = await page.evaluate(async (ids) => { const J = __g.jobs, { SKILLS } = await import('/js/weapons.js'); return { reg: ids.filter((id) => SKILLS[id]?.v4), locks: ids.map((id) => [id, J.skillLock(id)]).filter(([, l]) => l) }; }, IDS);
    ok('locks: all 16 registered (SKILLS, the manifest record on each)', r.reg.length === 16, r.reg.length);
    ok('locks: an archer of job 5 at 250: none of the 16 locked', !r.locks.length, r.locks);
  }

  // ------------------------------------------------------------------------------------------------ shop
  if (want('shop') || want('cast') || want('cut') || want('draws') || want('crowd')) {
    const st = await page.evaluate(async (ids) => {
      const g = __g, H = g.hero, P = g.jobPlaces.people, shop = P.list.find((p) => p.key === 'iphigenia')?.shop, { priceV4 } = await import('/js/skillsv4/kit.js'), { BY_ID } = await import('/js/skillsv4/index.js');
      const sk = shop ? g.shops.stock(shop).filter((o) => o.kind === 'skill' && ids.includes(o.id)) : [];
      const owned = ids.filter((id) => H.skills.includes(id));
      H.addItem('drachma', 5e8); const out = {};
      for (const id of ids) { const d0 = H.count('drachma'); const r = await g.sv4.learn(id); out[id] = { ok: !!r.ok, code: r.code || null, paid: d0 - H.count('drachma'), price: priceV4(id) }; }
      return { offered: sk.map((o) => o.id).sort(), prices: sk.every((o) => o.price[0].n === priceV4(o.id)), owned, jobs: [...new Set(ids.map((id) => BY_ID.get(id).job))], out };
    }, IDS);
    if (want('shop')) {
      const notOwned = IDS.filter((id) => !st.owned.includes(id));
      ok('shop: Iphigenia offers the batch skills she does not own (the converted ones are hers already), at priceV4', JSON.stringify(st.offered) === JSON.stringify(notOwned) && st.prices && st.jobs.join() === 'archer', { offered: st.offered.length, notOwned: notOwned.length, owned: st.owned });
      ok('shop: learn_v4_skill buys each at its price; an owned one is SKILL_KNOWN, nothing paid', Object.entries(st.out).every(([id, x]) => (x.ok && x.paid === x.price) || (x.code === 'SKILL_KNOWN' && x.paid === 0 && st.owned.includes(id))), st.out);
    }
    await page.evaluate((ids) => { const H = __g.hero; for (const id of ids) if (!H.skills.includes(id)) H.skills.push(id); }, IDS); // (the bench: all 16 in hand)
  }

  // ------------------------------------------------------------------------------------------------ cast
  if (want('cast')) {
    const res = {};
    for (const id of (PICK.length ? PICK : IDS)) {
      const r = await page.evaluate(async ([id, spots]) => {
        const g = __g, H = g.hero, p = g.player, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { dmgMulOf, skillClass } = await import('/js/skillrules.js'), { manaFor } = await import('/js/online/jobt1data.js'), { BY_ID } = await import('/js/skillsv4/index.js'), { tierOf } = await import('/js/skillcore.js');
        B.ready(); const fs = B.foes(spots || [[0, 4.2]]), e = fs[0];
        if (id === 'SKL-077') fs[1].elite = true; // (Mythic Precision: an elite beside a normal foe)
        const s = SKILLS[id], c = s.cat, r0 = BY_ID.get(id);
        const armored = tierOf(e) === 'normal' && !!(e.T?.guard || e.T?.mimic || e.shellUntil > g.time || e.wallUntil > g.time);
        const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true, tags: c.tags }) : 1);
        const beu = (c.hits || []).filter((h) => h.cond !== 'others' && (h.cond !== 'armored' || armored)).reduce((a, h) => a + (h.beu || 0) * (h.n || 1), 0) + (c.burst ? c.burst.beu : 0);
        const want = beu * c.k * unit * dmgMulOf(s);
        const mp0 = H.mp, as0 = H.stats.atkSpeed || 0, pos0 = { x: p.pos.x, z: p.pos.z };
        const cast = g.castSkillId(id), cd = +(H.cds[id] || 0).toFixed(2);
        window.__pr = { e, want, pos0, mp0, as0, fs };
        return { cast, cd, cdRule: s.cd, dur: c.dur || 0, cls: skillClass(s), cdW: s.cdWritten ?? null, armored, want: Math.round(want), mana: s.mana, manaRule: Math.max(1, Math.round((c.ult ? 250 : manaFor(c.cost || 0, H.level, r0.tier)) * .5)), mpSpent: Math.round(mp0 - H.mp) };
      }, [id, SPOTS[id]]);
      await gwait(page, .95);
      const mid = await page.evaluate(async () => { const g = __g, H = g.hero, P = window.__pr, t = g.time, S = window.__B4, { b04Mods } = await import('/js/skillsv4/skills/b04.js');
        const el = { elite: true, pos: P.e.pos }, no = { pos: P.e.pos };
        return { atkSpeed: +((H.stats.atkSpeed || 0) - P.as0).toFixed(3), orion: [b04Mods(g, el, true, false).crit, b04Mods(g, no, true, false).crit], sight: S.sightLeft,
          marks: P.fs.map((f) => (f.marked || 0) > t), slows: P.fs.map((f) => (f.slowT > 0 ? +f.slow.toFixed(2) : 0)), ecl: (P.e._b04Ecl || 0) > t, myth: S.mythE ? P.fs.indexOf(S.mythE) : -1 }; });
      await gwait(page, WAIT[id] ?? 1.1);
      const a = await page.evaluate(async (id) => {
        const g = __g, p = g.player, P = window.__pr, e = P.e, t = g.time, S = window.__B4;
        const got = e.__log.reduce((x, y) => x + y, 0), ns = P.fs.map((f) => f.__log.length), gots = P.fs.map((f) => Math.round(f.__log.reduce((x, y) => x + y, 0)));
        let ratio2 = null, crits = null;
        const hit = (f, n = 6) => { const n0 = f.__log.length; for (let i = 0; i < n; i++) g.hitEnemy(f, 1, false, p.pos, {}); return f.__log.slice(n0).reduce((x, y) => x + y, 0); };
        if (id === 'SKL-077' && S.mythE) { const f = S.mythE, on = hit(f), u = S.mythUntil; S.mythUntil = 0; const off = hit(f); S.mythUntil = u; ratio2 = +(on / off).toFixed(2); }
        if (id === 'SKL-070') { const u = e._b04Ecl = t + 5, on = hit(e); e._b04Ecl = 0; const off = hit(e); ratio2 = +(on / off).toFixed(2); void u; }
        if (id === 'SKL-074') { const cb = g.critBonus, n0 = e.__crit.length, left0 = S.sightLeft; g.critBonus = 0; hit(e, 5); crits = { all5: e.__crit.slice(n0).every(Boolean), left0, left: S.sightLeft }; g.critBonus = cb; }
        return { got: Math.round(got), ns, gots, ratio: P.want ? +(got / P.want).toFixed(2) : null, ratio2, crits, stun: !!e.__stunned || (e.stunT || 0) > 0, // (stunned at any time since the cast)
          slow: e.slowT > 0 ? +e.slow.toFixed(2) : 0,
          spot: e._b04Spot ? e._b04Spot.n : null, casts: (g.skillCore.casts || []).filter((c) => c.id === id && !c.done).length };
      }, id);
      res[id] = { ...r, ...mid, ...a };
      const dmg = !r.want || (a.ratio >= .8 && a.ratio <= 1.25);
      ok(`cast ${id}: casts, ${r.want ? `${a.got} vs ${r.want} (x${a.ratio}), ` : ''}${r.mpSpent} mana (rule ${r.manaRule}), cd ${r.cd}`, r.cast !== false && dmg && r.mpSpent === r.mana && Math.abs(r.mana - r.manaRule) <= 1, { ...r, ...mid, ...a });
    }
    const R = res, has = (...ids) => ids.every((id) => R[id]), CI = Object.keys(R), cdOk = (id) => { const x = R[id]; if (x.cls === 'ult') return x.cd === x.cdW; if (x.cls === 'attack') return x.cdRule === 0 && x.cd <= x.dur + .01; // (an attack: no cooldown; the slot only waits out its own cast)
      return x.cd > 0 && Math.abs(x.cd - x.cdW * .8) < .02; };
    ok('cast: the cooldowns by the rules (an attack 0: only its own cast, a blessing / no-damage control x.8, the ultimates 110 / 120)', CI.every(cdOk) && (!R['SKL-071'] || R['SKL-071'].cd === 110) && (!R['SKL-079'] || R['SKL-079'].cd === 120), Object.fromEntries(CI.map((id) => [id, [R[id].cls, R[id].cd]])));
    if (has('SKL-068')) ok('cast SKL-068 Orbiting Bolts: the three foes struck once each', R['SKL-068'].ns.every((n) => n === 1), R['SKL-068'].ns);
    if (has('SKL-065')) ok('cast SKL-065 Celestial Quiver: her attack speed +20%', Math.abs(R['SKL-065'].atkSpeed - .2) < .005, R['SKL-065'].atkSpeed);
    if (has('SKL-067')) ok('cast SKL-067 Orion\'s Eye: +35% crit on an elite, none on a normal foe', R['SKL-067'].orion[0] === .35 && R['SKL-067'].orion[1] === 0, R['SKL-067'].orion);
    if (has('SKL-069')) ok('cast SKL-069 Fatepiercer: through to the second foe', R['SKL-069'].ns[1] >= 1, R['SKL-069'].ns);
    if (has('SKL-070')) ok('cast SKL-070 Eclipse Field: the foe under it slowed 35%, darkened, her blows on it x1.15', R['SKL-070'].slows[0] === .35 && R['SKL-070'].ecl && R['SKL-070'].ratio2 >= 1.13 && R['SKL-070'].ratio2 <= 1.17, R['SKL-070']);
    if (has('SKL-066')) ok('cast SKL-066 Nebula Snare: the trap opens on the foe: slowed 60%', R['SKL-066'].slow === .6, R['SKL-066']);
    if (has('SKL-064')) ok('cast SKL-064 Constellation Lock: the three foes marked and held', R['SKL-064'].marks.every(Boolean) && R['SKL-064'].slows.every((s) => s === 1), R['SKL-064']);
    if (has('SKL-071', 'SKL-072')) ok('cast SKL-071 Orion\'s Hunt / SKL-072 Sunlance: both foes on the line struck', R['SKL-071'].ns.every((n) => n >= 1) && R['SKL-072'].ns.every((n) => n === 1), [R['SKL-071'].ns, R['SKL-072'].ns]);
    if (has('SKL-073')) ok('cast SKL-073 Thousand Suns: six waves on the foe', R['SKL-073'].ns[0] === 6, R['SKL-073'].ns);
    if (has('SKL-074')) ok('cast SKL-074 Apollo\'s Sight: five charges, the next five skill blows all critical, then none left', R['SKL-074'].sight === 5 && R['SKL-074'].crits?.all5 && R['SKL-074'].crits.left === 0, R['SKL-074']);
    if (has('SKL-077')) ok('cast SKL-077 Mythic Precision: the elite chosen over the nearer normal foe; her blows on it x1.35', R['SKL-077'].myth === 1 && R['SKL-077'].ratio2 >= 1.33 && R['SKL-077'].ratio2 <= 1.37, R['SKL-077']);
    if (has('SKL-078')) ok('cast SKL-078 Sunspot Brand: the brand, then its burst (two blows on the foe)', R['SKL-078'].ns[0] === 2 && R['SKL-078'].spot === null, R['SKL-078']);
    if (has('SKL-075')) ok('cast SKL-075 Daybreak Trap: the trap springs: its blow lands and the foe is stunned', R['SKL-075'].ns[0] === 1 && R['SKL-075'].stun, R['SKL-075']);
    if (has('SKL-076')) ok('cast SKL-076 Dawnfall: four foes, one in each band, each struck once', R['SKL-076'].ns.every((n) => n === 1), R['SKL-076'].ns);
    if (has('SKL-079')) ok('cast SKL-079 Apollo\'s Last Sunrise: five rays and the column (six blows), the foe stunned', R['SKL-079'].ns[0] === 6 && R['SKL-079'].stun, R['SKL-079']);
    ok('cast: every cast over (none left running; the traps and Eclipse Field (its 6 s field) still out)', CI.filter((id) => !['SKL-066', 'SKL-075', 'SKL-070'].includes(id)).every((id) => !R[id].casts), Object.fromEntries(CI.map((id) => [id, R[id].casts])));
    const after = await page.evaluate(async () => { const g = __g; for (let i = 0; i < 60 && (g.skillCore.casts || []).some((c) => !c.done); i++) await new Promise((r) => setTimeout(r, 250)); g.skillCore.reset?.(); let n = 0; g.scene.traverse((o) => { if (o.userData?.skillKit && o.parent) n++; }); return { n }; });
    ok('cast: nothing of the casts left in the scene after the core\'s reset', after.n === 0, after);
    console.log('      cast', JSON.stringify(res));
  }

  // ------------------------------------------------------------------------------------------------ crowd
  // the role rule (curve.js AOE_K, skillcore.js strike): a v4 cast deals its damage in full on the first foe it strikes and
  // crowdK of it on every other one (Thousand Suns on two foes: six waves each, the second foe's share = the archer's crowdK)
  if (want('crowd')) {
    const cr = await page.evaluate(async () => {
      const g = __g, B = window.__B, { crowdK } = await import('/js/skillsv4/curve.js'); B.ready(); const fs = B.foes([[0, 8], [.25, 8.6]]);
      const cast = g.castSkillId('SKL-073'); window.__cr = { fs, want: crowdK('archer', g.hero.level), entry: (await import('/js/weapons.js')).SKILLS['SKL-073'].cat.crowdK };
      return cast;
    });
    await gwait(page, 2);
    const r = await page.evaluate(() => { const P = window.__cr, n = P.fs.map((f) => f.__log.length), sum = P.fs.map((f) => f.__log.reduce((x, y) => x + y, 0));
      return { n, ratio: +(Math.min(...sum) / Math.max(...sum)).toFixed(3), want: +P.want.toFixed(3), entry: P.entry }; });
    ok(`crowd: SKL-073 on two foes, the second takes crowdK (${r.want}) of the first`, cr !== false && r.n.every((x) => x === 6) && r.entry === r.want && Math.abs(r.ratio - r.want) < .06, r);
  }

  // ------------------------------------------------------------------------------------------------ cut
  if (want('cut')) {
    const cut = [];
    for (const [id, at] of [['SKL-071', .6], ['SKL-079', .8], ['SKL-065', .3], ['SKL-068', .4], ['SKL-073', .5], ['SKL-074', .15]]) {
      const r = await page.evaluate(async ([id, at]) => {
        const g = __g, B = window.__B; B.ready(); B.foes([[0, 6]]);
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
    for (const [id, ts] of [['SKL-071', [1.3, 1.66, 1.78]], ['SKL-079', [1.6, 2.1, 2.72]], ['SKL-073', [.9, 1.05]], ['SKL-076', [.8, 1.2]], ['SKL-064', [.7]], ['SKL-068', [.75]], ['SKL-070', [1.2]], ['SKL-078', [.5]],
      ['SKL-065', [.55]], ['SKL-066', [.5]], ['SKL-067', [.6]], ['SKL-069', [.6]], ['SKL-072', [.6]], ['SKL-074', [.6]], ['SKL-075', [.5]], ['SKL-077', [.7]]]
      .filter(([id]) => !PICK.length || PICK.includes(id))) {
      await page.evaluate(([id]) => { const g = __g, B = window.__B; B.ready(); B.foes(id === 'SKL-076' ? [[0, 2], [0, 6], [0, 10], [0, 14]] : [[0, 6], [.5, 7], [-.5, 7], [1.2, 5]]); window.__c0 = g.time; g.castSkillId(id); }, [id]);
      D[id] = 0;
      for (const T of ts) {
        await page.waitForFunction((T) => __g.time - window.__c0 >= T, T, { timeout: 240000, polling: 16 });
        const n = await page.evaluate(() => { __g.paused = true; const n = window.__B.draws(); __g.paused = false; return n; });
        D[id] = Math.max(D[id], n);
      }
      await gwait(page, 1);
    }
    const ults = ['SKL-071', 'SKL-079'];
    ok('draws: an ultimate at its peak <= 6, any other skill <= 3 (GL draw calls its pieces add)', Object.entries(D).every(([id, n]) => n <= (ults.includes(id) ? 6 : 3)), D);
    console.log('      draws', JSON.stringify(D));
  }

  if (want('locks')) { // (last: the job record changes)
    await ARCHER(page, 250, 3);
    const t3 = await page.evaluate((ids) => ids.map((id) => [id, __g.jobs.skillLock(id)]), IDS);
    ok('locks: an archer of job 3: all 16 \'tier\'', t3.every(([, l]) => l === 'tier'), t3);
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
