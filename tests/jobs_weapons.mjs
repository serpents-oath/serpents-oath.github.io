// BETA ONLINE JOBS, phase 4 (Roy's jobs spec, SerpentsOath_Jobs.md 6.1-6.5, 6.2a, 18.2; Roy 28.10): the jobs' weapons and
// off hands, the ranged basic blow, a bow with and without arrows, the starter pieces, the arrows, and the campaign as on master.
//   game      online (?mode=online&play=1, the page's stand-in server): the kinds to 300, the off hands each weapon takes, her
//             blows at range and close (a short fight on a still foe), a bow with no arrows, the job's own weapons (x.6 for
//             another job's), the starter pieces at a first oath and a tier, the six arrows (never rolled, never used up)
//   campaign  branch vs master (git archive of BASE_REF on PORT+1): the same weapon kinds, catalog, weapons and a swing
//   node tests/jobs_weapons.mjs [game|campaign ...]      Env: PORT (default 9766), BASE_REF (b802cfe), SHOTS
import { ok, near, tally, serve, browserUp, openGame, shot, quiet, freshServer, sleep, masterTree, ROOT } from './jobs_testkit.mjs';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9766), BASE_REF = process.env.BASE_REF || 'b802cfe';
const OUT = '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad';

// in the page: wear a weapon (and an off hand), and fight a still foe at a distance for a few seconds (her own blows only)
const BENCH = `window.__F = (() => {
  const g = __g;
  const wear = async (L) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; for (const id of [L.weapon, L.off].filter(Boolean)) C.resolve(id);
    if (!H.weapons.includes(L.weapon)) H.weapons.push(L.weapon); H.gear.shield = null; H.stowedShield = null; p.equip(L.weapon);
    let refused = null; if (L.off) { if (!H.gearOwned.includes(L.off)) H.gearOwned.push(L.off); if (!H.wear(L.off)) refused = H.lastRefusal || 'refused'; }
    p.wearGear(); const w = H.W; return { refused, style: w.style, reach: w.reach, ranged: !!w.ranged, shield: H.gear.shield }; };
  const fight = (c) => {
    const H = g.hero, p = g.player, prng = Math.random; Math.random = () => .5;
    for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0;
    p.cancelAttack?.(); p.atkCd = 0; p.inv = 0; p.hitT = 0; p.block = false; p.charge = -1; p.skillT = -1;
    const x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z; p.facing = 0;
    const e = g.spawnEnemy('skeleton', x0, z0 + c.dist, { level: H.level }); e.state = 'chase'; e.petT = 1e9; e.maxHp = e.hp = 1e12; e.keepOut = () => {}; e.update = () => {};
    let hits = 0; const od = e.damage.bind(e); e.damage = (a, from, o = {}) => { hits++; return od(a, from, o); };
    let wall = 0, f = 0; const dt = 1 / 60, god = g.godmode; g.godmode = true;
    try { while (wall < c.secs) { wall += dt; g.time += dt; p.pos.set(x0, y0, z0); p.update(dt, { move: { x: 0, y: 0 }, attack: f % 2 === 0, attackHeld: false, block: false, sprint: false }); for (let i = g.updaters.length - 1; i >= 0; i--) if (g.updaters[i].fn(dt) === false) g.updaters.splice(i, 1); f++; } }
    finally { g.godmode = god; Math.random = prng; }
    const dmg = 1e12 - e.hp; e.dead = true; e.rig?.root?.removeFromParent(); g.enemies.length = 0;
    return { hits, dps: Math.round(dmg / c.secs) };
  };
  return { wear, fight };
})();`;

// ------------------------------------------------------------------------------------------------ game
if (want('game')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page, errors } = await openGame(browser, PORT, { lvl: 40, label: 'weapons' });
    await quiet(page); await freshServer(page); await page.addScriptTag({ content: BENCH });
    // ---- the kinds and the generator to 300 (6.1)
    const kinds = await page.evaluate(async () => {
      const g = __g, C = await import('/js/catalog.js'), A = g.jobArms, out = {};
      for (const k of ['dagger', 'bow', 'greatbow', 'wand', 'staff', 'arrows', 'charm', 'focus']) { const lo = Math.min(...A.NAMED.filter((x) => x.cat === k && !x.reward).map((x) => x.lvl)); out[k] = { cat: !!C.CATS[k], from: lo, at: [10, 60, 150, 250, 300].filter((L) => L >= lo).map((L) => !!A.baseAtLevel(k, L)) }; }
      let arrowsRolled = 0, kinds2 = new Set(); for (let i = 0; i < 1500; i++) { const id = C.rollItem(10 + (i % 290), Math.random); const c = C.catOf(id); kinds2.add(c); if (c === 'arrows') arrowsRolled++; }
      const arrows = A.NAMED.filter((x) => x.cat === 'arrows').map((x) => x.lvl).sort((a, b) => a - b);
      return { out, arrowsRolled, rolled: ['dagger', 'bow', 'greatbow', 'wand', 'staff', 'charm', 'focus'].filter((k) => kinds2.has(k)), arrows };
    });
    ok('game 6.1: five new weapon kinds and three off hands, a piece of each at every level from its first one to 300', Object.entries(kinds.out).every(([k, v]) => v.cat && (k === 'arrows' || v.at.every(Boolean))), kinds.out);
    ok('game 6.1: the generator rolls them (to 300); arrows are never rolled (6.2a)', kinds.rolled.length === 7 && kinds.arrowsRolled === 0, { rolled: kinds.rolled, arrows: kinds.arrowsRolled });
    ok('game 6.2a: six arrows, at 1, 30, 80, 140, 200, 260', kinds.arrows.join() === '1,30,80,140,200,260', kinds.arrows);

    // ---- the off hands (6.1): each weapon takes its own
    const offs = await page.evaluate(async () => {
      const F = window.__F, r = {};
      r.bowArrows = (await F.wear({ weapon: 'sa_arc_shepherd_bow@40', off: 'sa_arc_bronze_arrows@40' })).refused;
      r.bowCharm = (await F.wear({ weapon: 'sa_arc_shepherd_bow@40', off: 'sa_rog_knucklebone_charm@40' })).refused;
      r.daggerCharm = (await F.wear({ weapon: 'sa_rog_harbor_shiv@40', off: 'sa_rog_knucklebone_charm@40' })).refused;
      r.wandFocus = (await F.wear({ weapon: 'sa_mag_olive_wand@40', off: 'sa_mag_orphic_tablet@40' })).refused;
      r.wandArrows = (await F.wear({ weapon: 'sa_mag_olive_wand@40', off: 'sa_arc_bronze_arrows@40' })).refused;
      r.staffFocus = (await F.wear({ weapon: 'sa_mag_torch_staff@40', off: 'sa_mag_orphic_tablet@40' })).refused;
      return r;
    });
    ok('game 6.1: a bow takes arrows, a dagger a charm, a wand a focus; not each other\'s; a staff none', !offs.bowArrows && offs.bowCharm && !offs.daggerCharm && !offs.wandFocus && offs.wandArrows && offs.staffFocus, offs);

    // ---- an archer: the first oath's starter pieces, the bow with and without arrows (6.2a, 18.2)
    const arc = await page.evaluate(async () => {
      const g = __g, J = g.jobs, H = g.hero, C = await import('/js/catalog.js');
      const r = await J.advance('archer'); await new Promise((res) => setTimeout(res, 300));
      const { JOB_SKILLS } = await import('/js/online/jobskills.js'), { SKILLS } = await import('/js/weapons.js');
      const bowSkill = 'arc_double_shot'; if (!SKILLS[bowSkill]) { SKILLS[bowSkill] = { ...SKILLS.zephyr, id: bowSkill }; window.__lent = bowSkill; } // (the archer's bow skills come in phase 6: one lent the numbers of an existing skill for the lock's sake)
      return { ok: r.ok, weapon: H.weapon, wc: C.catOf(H.weapon), off: H.gear.shield, oc: C.catOf(H.gear.shield), style: H.W.style, ranged: !!H.W.ranged, arrowsOn: J.arrowsOn(), bowSkill, lock: bowSkill ? J.skillLock(bowSkill) : 'none' };
    });
    ok('game 6.2/18.2: the first oath as an archer hands her the Shepherd\'s Bow and bronze arrows, held at once', arc.ok && arc.wc === 'bow' && arc.oc === 'arrows' && arc.ranged && arc.arrowsOn, arc);
    ok('game 6.2a: with arrows her bow skills are free', arc.bowSkill && arc.lock === null, arc);
    const shoot = await page.evaluate(async () => { const F = window.__F, H = __g.hero, off = H.gear.shield, n0 = H.count(off) + H.gearOwned.filter((x) => x === off).length; const far = F.fight({ dist: 10, secs: 6 }); const close = F.fight({ dist: 1.7, secs: 4 }); return { far, close, same: H.gear.shield === off && H.count(off) + H.gearOwned.filter((x) => x === off).length === n0 }; });
    ok('game 6.1/18.2: with arrows the bow shoots: a foe 10 m away is hit by her basic blows', shoot.far.hits > 3 && shoot.far.dps > 0, shoot.far);
    ok('game 6.2a/18.2: the arrows never run out (still on, the same count after the fight)', shoot.same, shoot);
    await shot(page, 'bow-with-arrows-en.png');
    const bare = await page.evaluate(async () => {
      const g = __g, H = g.hero, J = g.jobs, F = window.__F; const off = H.gear.shield; H.gear.shield = null; g.player.wearGear();
      const W = H.W, far = F.fight({ dist: 10, secs: 4 }), close = F.fight({ dist: 1.7, secs: 4 });
      const { SKILLS } = await import('/js/weapons.js'), bs = 'arc_double_shot'; if (!H.skills.includes(bs)) H.skills.push(bs);
      const r = { style: W.style, reach: W.reach, far, close, lock: J.skillLock(bs), cast: g.castSkillId?.(bs) };
      H.skills = H.skills.filter((x) => x !== bs); if (window.__lent) delete SKILLS[window.__lent];
      H.wear(off); g.player.wearGear(); return r;
    });
    ok('game 6.2a/18.2: a bow with no arrows hits close (style bowmelee, reach 2.2) and not at 10 m', bare.style === 'bowmelee' && near(bare.reach, 2.2, .01) && bare.far.hits === 0 && bare.close.hits > 3, bare);
    ok('game 6.2a/18.2: and no bow skills (locked "arrows", not cast)', bare.lock === 'arrows' && bare.cast === false, { lock: bare.lock, cast: bare.cast });

    // ---- the job's own weapons; another job's at x.6 (decision 7: no lock, x.6, no stats, no skills)
    const own = await page.evaluate(async () => {
      const g = __g, J = g.jobs, H = g.hero, F = window.__F, B = await import('/js/online/balance.js');
      const fitsBow = J.weaponFits(H.weapon, 'archer'), fitsSword = J.weaponFits('village_blade', 'archer'), has = ['warrior', 'archer', 'rogue', 'mage'].map((j) => J.jobHasWeapons(j));
      await F.wear({ weapon: 'village_blade' }); const b = H.bonus.power || 0, mul = J.hitMul({}), offJob = J.offJob(), wantOff = .6 * (B.levelPower(H.level) + b) / (g.onlineStats.power() + b);
      await F.wear({ weapon: 'sa_arc_shepherd_bow@40', off: 'sa_arc_bronze_arrows@40' });
      return { fitsBow, fitsSword, has, mul, wantOff, offJob };
    });
    ok('game 6.1: every job now has its own weapons; the bow is the archer\'s, a sword is not ("any weapon counts" is gone)', own.has.every(Boolean) && own.fitsBow && !own.fitsSword, own);
    ok('game 6.1 (decision 7): another job\'s weapon: x.6 of the level\'s power, no stats', own.offJob && near(own.mul, own.wantOff, 1e-6), own);

    // ---- a tier (18.2 "a starter item at every advancement"): the job's main kind at the tier's level
    const tier = await page.evaluate(async () => {
      const g = __g, J = g.jobs, H = g.hero, S = g.onlineStats, C = await import('/js/catalog.js'), B = await import('/js/online/balance.js');
      const given = [], give0 = g.give; g.give = (id, n, q) => { given.push(id); return give0(id, n, q); };
      await S.spend({ dex: B.ADVANCE_PRIMARY[2] + 5 }); const r = await J.advance('archer'); g.give = give0;
      const got = given.map((id) => ({ id, cat: C.catOf(id), lvl: C.parseId(id)?.lvl, owned: H.weapons.includes(id) }));
      return { ok: r.ok || r.code, tier: J.tier, got, need: B.TIER_LEVEL[2] };
    });
    ok('game 18.2: advancing to job 2 hands her a bow of the tier\'s level', tier.ok === true && tier.tier === 2 && tier.got.some((x) => (x.cat === 'bow' || x.cat === 'greatbow') && x.lvl === tier.need && x.owned), tier);

    // ---- a wand at range, a staff close (the mage's basic blows)
    const mage = await page.evaluate(async () => { const F = window.__F; const w = await F.wear({ weapon: 'sa_mag_olive_wand@40', off: 'sa_mag_orphic_tablet@40' }); const wf = F.fight({ dist: 6, secs: 5 }); const s = await F.wear({ weapon: 'sa_mag_torch_staff@40' }); const sc = F.fight({ dist: 1.7, secs: 5 }); const d = await F.wear({ weapon: 'sa_rog_harbor_shiv@40', off: 'sa_rog_knucklebone_charm@40' }); const dc = F.fight({ dist: 1.7, secs: 5 }); return { w, wf, s, sc, d, dc }; });
    ok('game 6.1: a wand throws its orb 6 m; a staff and a dagger hit close', mage.w.ranged && mage.wf.hits > 3 && mage.sc.hits > 3 && mage.d.style === 'dagger' && mage.dc.hits > 3, { wand: mage.wf, staff: mage.sc, dagger: mage.dc });
    // ---- the arrows' quest (15.8) and Teucer's recipes
    const aq = await page.evaluate(async () => { const g = __g, Q = await import('/js/quests.js'), q = Q.QUESTS.find((x) => x.id === 'q_arrows_scythian'), C = await import('/js/catalog.js'); return { q: !!q, reward: q?.reward.items?.[0]?.[0], cat: C.catOf(q?.reward.items?.[0]?.[0]), stubs: g.jobQuests?.STUB_QUESTS?.map((s) => s.id) }; });
    ok('game 15.8: "Scythian Arrows" is a quest whose reward is the arrows; the later three are written down (stubs)', aq.q && aq.cat === 'arrows' && aq.stubs?.length === 3, aq);
    ok('game: no page errors', !errors.length, errors.slice(0, 3));
  } finally { await browser.close(); srv.close(); }
}

// ------------------------------------------------------------------------------------------------ campaign
if (want('campaign')) {
  const base = await masterTree(BASE_REF, path.join(OUT, 'master-' + BASE_REF));
  const s1 = await serve(ROOT, PORT), s2 = await serve(base, PORT + 1), browser = await browserUp();
  try {
    const probe = async (port, label) => {
      const { page, errors, ctx } = await openGame(browser, port, { mode: 'campaign', lvl: 40, label });
      await quiet(page);
      const r = await page.evaluate(async () => {
        const g = __g, H = g.hero, C = await import('/js/catalog.js'), W = await import('/js/weapons.js'), R = await import('/js/rpg.js');
        let seq = ''; let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 60; i++) seq += C.rollItem(5 + i * 3, rnd) + ',';
        return { cats: Object.keys(C.CATS).sort().join(), bases: C.BASE_IDS.length, weapons: Object.keys(W.WEAPONS).length, gear: Object.keys(W.GEAR).length, gearIds: Object.keys(W.GEAR).sort().join(), skills: Object.keys(W.SKILLS).length, arms: !!g.jobArms,
          W: JSON.stringify({ ...H.W, specials: undefined }), swing: JSON.stringify([1, 1.6].map((k) => R.swingDamage(H, k, () => .5))), seq };
      });
      r.errors = errors.length; await ctx.close(); return r;
    };
    const b = await probe(PORT, 'campaign-branch'), m = await probe(PORT + 1, 'campaign-master');
    ok('campaign: no job weapons (the same weapon kinds as master, no jobArms)', b.cats === m.cats && !b.arms && !/bow|wand|dagger|staff/.test(b.cats), b.cats);
    // (GEAR also holds the online creator's two outfits since 55313c6, Roy 29.10: defined in weapons.js, never the campaign's;
    // OUTFITS, the catalog and the rolls below stay master's)
    const ONLINE_OUTFITS = ['dark_chiton', 'leather_chiton'], bGear = b.gearIds.split(',').filter((k) => !ONLINE_OUTFITS.includes(k)).join();
    ok('campaign: the same catalog, weapons, gear and 155 skills as master', b.bases === m.bases && b.weapons === m.weapons && bGear === m.gearIds && b.skills === 155 && m.skills === 155, { b: [b.bases, b.weapons, b.gear], m: [m.bases, m.weapons, m.gear] });
    ok('campaign: the generator rolls exactly what master rolls (60 seeded rolls)', b.seq === m.seq);
    ok('campaign: her weapon and a swing exactly as on master', b.W === m.W && b.swing === m.swing, b.W === m.W ? b.swing : { b: b.W, m: m.W });
    ok('campaign: no page errors (branch)', !b.errors);
  } finally { await browser.close(); s1.close(); s2.close(); }
}

const { pass, fail } = tally();
console.log(`JOBS WEAPONS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
