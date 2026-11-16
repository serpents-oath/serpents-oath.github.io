// WEAPONS 200 phase 1 (Roy 16.11): the switch in a real browser (headless Chromium, the online dev start with the page's stand-in
// server js/online/jobsdev.js). Serves the worktree itself on PORT.
//   off   ?weapons200=0 (ON by default since Roy 16.11): only js/weapons200/flags.js loads, no 'sa_wpn_' base in the catalog, no g.weapons200, no page error
//   on    ?weapons200=1: all 200 registered as catalog bases (window, kind it plays as), each id resolves to a weapon / off-hand record
//         whose stats are data.js's (the corrected rule), rolled and dropped, their arrows never (wsys item 1; basesAt at every level, the drops), the
//         placeholders' models build, the icons render; grant + equip a sword, a two-hander, two one-handers at 70 (today's rule),
//         a shield; held: the frame's draw calls with a WPN item in hand = with today's item of the kind in hand; a part that
//         flickers goes live and comes back to the merge after 90 quiet frames (rigbatch.js)
//   node tests/weapons200_wiring.mjs [off|on]   Env: PORT (default 9871), PW_CORE, CHROMIUM, SHOTS (pictures; none when unset)
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';
import { writeFile } from 'node:fs/promises';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9871);
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  if (want('off')) {
    const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 20, w: 640, h: 360, label: 'off', q: '&weapons200=0' });
    const r = await page.evaluate(async () => {
      const C = await import('/js/catalog.js');
      const mods = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /weapons200\//.test(n)).map((n) => n.replace(/^.*\/js\//, ''));
      return { api: !!__g.weapons200, bases: C.BASE_IDS.filter((b) => b.startsWith('sa_wpn_')).length, mods };
    });
    ok('off: no g.weapons200, no sa_wpn_ base', !r.api && r.bases === 0, r);
    ok('off: only the switch module of js/weapons200 loads (flags.js)', r.mods.length === 1 && /flags\.js$/.test(r.mods[0]), r.mods);
    ok('off: no page errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }
  if (want('on')) {
    const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 70, w: 800, h: 450, label: 'on', q: '&weapons200=1&god=1' });
    await page.waitForFunction(() => !!__g.weapons200, null, { timeout: 60000 });
    await quiet(page);
    const r = await page.evaluate(async () => {
      const g = __g, W = g.weapons200, C = await import('/js/catalog.js'), { WEAPONS, GEAR, makeWeapon, iconFor } = await import('/js/weapons.js'), D = await import('/js/drops.js');
      const bad = [], statBad = [];
      for (const row of W.rows) {
        const id = C.makeId(row.base, row.lvl, 0); C.resolve(id);
        const x = WEAPONS[id] || GEAR[id], P = C.parseId(id);
        if (!x || !P || P.def.lvl !== row.lvl || P.def.max !== row.max || P.def.spec !== row.id) { bad.push(row.id); continue; }
        if (WEAPONS[id] && row.cat === P.def.cat && Math.abs(WEAPONS[id].dmg - row.st.power) > Math.max(.15, row.st.power * 2e-3)) statBad.push([row.id, WEAPONS[id].dmg, row.st.power]);
        if (GEAR[id] && row.cat === 'shield' && row.st.guard && Math.abs((GEAR[id].bonus.guard || 0) - row.st.guard) > 1e-3) statBad.push([row.id, 'guard']);
      }
      let rolled = 0, rolledArrows = 0; for (let L = 1; L <= 300; L++) { rolled += C.basesAt(L).filter((d) => d.w200).length; rolledArrows += C.basesAt(L).filter((d) => d.w200 && d.cat === 'arrows').length; }
      let dropped = 0; const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
      for (let i = 0; i < 4000; i++) for (const [id] of D.killDrops(1 + (i % 300), rnd, true, 300)) if (/^sa_wpn_/.test(id)) dropped++;
      let models = 0, modelErr = [], want = 0; for (const row of W.rows.filter((r) => r.hands !== 'off')) { want++; try { const m = makeWeapon(C.makeId(row.base, row.lvl)); if (m.right) models++; } catch (e) { modelErr.push(row.id + ' ' + e.message); } }
      const icons = await Promise.all(['WPN-0001', 'WPN-0064', 'WPN-0081', 'WPN-0105', 'WPN-0143', 'WPN-0178', 'WPN-0200'].map((w) => iconFor(C.makeId(W.baseOf(w), W.byId.get(w).lvl))));
      return { n: W.registered, bad, statBad, rolled, rolledArrows, dropped, models, want, modelErr: modelErr.slice(0, 3), icons: icons.filter((u) => typeof u === 'string' && u.length > 100).length };
    });
    ok('on: 200 registered; every id resolves with its window and spec', r.n === 200 && !r.bad.length, r.bad.slice(0, 5));
    ok('on: the stats in play are data.js\'s (the corrected rule)', !r.statBad.length, r.statBad.slice(0, 5));
    // (wsys item 1, Roy 16.11: with the switch on the 200 ARE the game's weapons: rolled and dropped; their counted arrows never)
    ok('on: rolled and dropped, the arrows never (basesAt 1-300, 4000 elite kills)', r.rolled > 0 && r.rolledArrows === 0 && r.dropped > 0, { rolled: r.rolled, rolledArrows: r.rolledArrows, dropped: r.dropped });
    ok('on: every weapon model builds (placeholder of its kind)', r.models === r.want && r.want === 143 && !r.modelErr.length, r);
    ok('on: icons render (7 of the kinds)', r.icons === 7, r.icons);

    // grant and hold; draw calls with a WPN item vs today's item of the same kind
    // the HERO's own draws: her rig as the rig batch drew it this frame (rigbatch.js: merged proxies, depth-only shadows among
    // them, plus every visible part it could not merge), read once the merge has settled. The whole frame's draw calls ride along
    // (they move with the world around her, so only her own count is compared)
    const calls = async () => page.evaluate(async () => { const g = __g, RB = await import('/js/rigbatch.js'), root = g.player.rig.root;
      for (let i = 0; i < 40 && !root.userData.rb?.ready; i++) await new Promise((q) => setTimeout(q, 50));
      const read = () => { const w = RB.rigBatchWhy(root) || {}; return [w, Object.entries(w.why || {}).filter(([k]) => k !== 'merged' && k !== 'hidden').reduce((a, [, n]) => a + n, 0)]; };
      let [w, un] = read(); for (let i = 0; i < 80 && un; i++) { await new Promise((q) => setTimeout(q, 50)); [w, un] = read(); } // (a part just put in hand merges a moment later)
      return { calls: (w.proxies || 0) + un, proxies: w.proxies || 0, unmerged: un, why: un ? w.why : undefined, w: g.hero.weapon, off: g.hero.gear.shield }; });
    const hold = (main, off) => page.evaluate(async ([main, off]) => { const g = __g, H = g.hero, p = g.player, C = await import('/js/catalog.js');
      H.noLocks = true; // (the MAX code, cheats.js, re-set each frame: the job's stat needs are not what this checks)
      // (each hold changes her hands' pose twice: in the town the item is in her hand for a frame, then slung on her back. rigbatch.js
      // leaves a part that changes more than 6 times in 90 frames to draw by itself, for good; at play speed 90 frames are half a
      // second, but this headless page on a busy machine runs 1-2 frames a second, so 90 frames spanned the holds before and the
      // hands went "live" at the 4th or 5th hold, whatever was held. Each hold starts with the flip history of a player's pace.)
      g.player.rig.root.userData.rb?.flips?.clear();
      for (const id of [main, off].filter(Boolean)) { C.resolve(id); if (!H.weapons.includes(id) && C.catOf(id) !== 'shield') H.weapons.push(id); }
      H.gear.shield = null; H.stowedShield = null; p.equip(main);
      if (off) { if (C.catOf(off) === 'shield') { if (!H.gearOwned.includes(off)) H.gearOwned.push(off); H.wear(off, 'shield'); } else { H.spare[off] = (H.spare[off] | 0) + 1; H.equipOff(off); } }
      p.wearGear?.(); await new Promise((q) => setTimeout(q, 1200)); return { w: H.weapon, off: H.gear.shield, W: H.W.dmg, why: H.lastRefusal, job: g.jobs?.active ?? null }; }, [main, off]);
    const job = await page.evaluate(async () => { const J = __g.jobs; if (J && !J.active) await J.advance('warrior'); return J?.active ?? null; });
    const ids = await page.evaluate(() => { const W = __g.weapons200; return {
      w1: W.grant('WPN-0011', 70), w2: W.grant('WPN-0043', 70), sh: W.grant('WPN-0070', 70), w1b: W.grant('WPN-0011', 70) }; });
    ok('on: grant puts them in her satchel in a dev start (warrior job for the level-70 grips)', !!ids.w1 && !!ids.w2 && !!ids.sh && job === 'warrior', { ids, job });
    const today = await page.evaluate(async () => { const C = await import('/js/catalog.js'), W = __g.weapons200, R = W.rules, reg = await import('/js/weapons200/registry.js');
      const ph = (w) => { const r = W.byId.get(w); const b = reg.placeholderBase(r, new Proxy(C.BASES, { get: (o, k) => (o[k]?.w200gone ? { ...o[k], retired: false } : o[k]) }), C.BASE_IDS); /* (wsys item 1 retires today's weapons: the look the 200 were registered with) */ const id = C.makeId(b, 70); C.resolve(id); return id; }; const b = C.baseFor('sword1', 70), b2 = C.baseFor('sword2', 70); const a = C.makeId(b, 70), a2 = C.makeId(b2, 70); C.resolve(a); C.resolve(a2); return { s1: a, s2: a2, sh: C.makeId(C.baseFor('shield', 70), 70), p1: ph('WPN-0011'), p2: ph('WPN-0043'), psh: ph('WPN-0070') }; });
    const res = {};
    const h0 = await hold(today.s1, today.sh); res.todaySwordShield = await calls();
    const h1 = await hold(ids.w1, ids.sh); res.wpnSwordShield = await calls();
    await hold(today.s2); res.today2H = await calls();
    const h2 = await hold(ids.w2); res.wpn2H = await calls();
    const h3 = await hold(ids.w1, ids.w1); res.wpnDual = await calls();
    await hold(today.p1, today.psh); res.phSwordShield = await calls(); await hold(today.p2); res.ph2H = await calls(); await hold(today.p1, today.p1); res.phDual = await calls();
    console.log('      draw calls', JSON.stringify(res));
    ok('on: a WPN sword + WPN shield held (level 70), as today\'s sword + shield', h1.w === ids.w1 && h1.off === ids.sh && h0.off === today.sh, { h0, h1 });
    ok('on: a WPN two-hander held; two copies of a WPN one-hander in both hands at 70 (today\'s dual rule)', h2.w === ids.w2 && h3.off === ids.w1, { h2, h3 });
    const c = (k) => res[k].calls;
    // (her merged rig is 6 or 7 draws whatever she holds: the shadow proxy comes and goes with the merge's timing, so the bound is
    // the larger of today's item of the kind and the placeholder the WPN item is drawn as)
    const top = (...k) => Math.max(...k.map(c));
    ok('on: her draws with WPN items in hand: every part merged, no more than today\'s items or the placeholders (sword + shield, two-hander, dual)',
      ['wpnSwordShield', 'wpn2H', 'wpnDual'].every((k) => !res[k].unmerged) && c('wpnSwordShield') <= top('todaySwordShield', 'phSwordShield') && c('wpn2H') <= top('today2H', 'ph2H') && c('wpnDual') <= top('phDual', 'todaySwordShield'), res);
    // rigbatch.js: a part changed more than 6 times in 90 frames draws by itself (live); 90 quiet frames later it is merged again
    // (a burst of quick swaps no longer leaves her hands 3 draws more for good). Her right hand's skin swaps material 8 frames
    // running, then rests: live and unmerged at once, none of them after the quiet frames (real frames: slow on a busy machine)
    const lq = await page.evaluate(async () => { const g = __g, RB = await import('/js/rigbatch.js'), root = g.player.rig.root, sk = g.player.rig.hands?.R.skin;
      if (!sk) return { err: 'no hand' };
      const raf = () => new Promise((q) => requestAnimationFrame(q)), m0 = sk.material, m1 = m0.clone(), un = () => { const w = RB.rigBatchWhy(root) || {}; return { live: w.live, un: Object.entries(w.why || {}).filter(([k]) => k !== 'merged' && k !== 'hidden').reduce((a, [, n]) => a + n, 0) }; };
      for (let i = 0; i < 10; i++) { sk.material = i % 2 ? m0 : m1; await raf(); await raf(); }
      sk.material = m0; await raf(); await raf(); const during = un();
      const t0 = performance.now(); let after = un(), frames = 0; while ((after.live || after.un) && performance.now() - t0 < 400000) { await raf(); frames++; if (!(frames % 10)) after = un(); }
      after = un(); m1.dispose(); return { during, after, frames, s: Math.round((performance.now() - t0) / 1000) }; });
    ok('on: a part swapped 10 times running goes live (drawn by itself), and is merged again after 90 quiet frames', !lq.err && lq.during.live > 0 && lq.during.un > 0 && !lq.after.live && !lq.after.un, lq);
    if (process.env.SHOTS) { await hold(ids.w2); await page.getByText('Later', { exact: true }).click({ timeout: 2000 }).catch(() => {}); await sleep(800); await writeFile(process.env.SHOTS + '/weapons200_held.png', await page.screenshot({ type: 'png' })); }
    ok('on: no page errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
