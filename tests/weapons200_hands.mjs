// WEAPONS 200 phase 2 (the coordinator's decisions 16.11): the hand rules and how the holds play, in a real browser (the online dev
// start, ?weapons200=1, level 180; js/weapons200/hands.js, play.js). Serves the worktree itself on PORT.
//   rules  a two-hander beside a shield (the heavy shield): 179 no, 180 yes, the mastery stance, .95 x the two-hander in both hands;
//          two two-handers: 179 no, 180 yes ('dual2h', 1.05 x); two daggers: 109 no, 110 yes; the wizard: wand + orb from 40 (not on
//          the support path), WPN staff + book from 40 one-handed (not on the damage path), a WPN wand never with today's focus; a
//          today-only hold (today's two-hander + today's shield at 70, today's daggers at 70) keeps today's answer
//   play   held at 180: two WPN two-handers play 'dual2h' (the pair's anim, 1.05 x); a WPN crossbow with WPN arrows plays 'crossbow';
//          every shot takes one arrow, the last one takes the quiver off; an empty quiver cannot be worn; a WPN shield stops an
//          unguarded blow (the chance forced) and today's shield never does; the orb circles her hand and the book's pages turn,
//          with her rig's draws as with today's focus; the item card's lines
//   PORT=9898 node tests/weapons200_hands.mjs [rules|play]   Env: PORT (default 9898), PW_CORE, CHROMIUM
import { ok, tally, serve, browserUp, openGame, quiet, ROOT } from './jobs_testkit.mjs';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9898);
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 180, w: 640, h: 360, label: 'hands', q: '&weapons200=1&god=1' });
  await page.waitForFunction(() => !!__g.weapons200?.hands, null, { timeout: 60000 });
  await quiet(page);
  if (want('rules')) {
    const r = await page.evaluate(async () => {
      const C = await import('/js/catalog.js'), W = __g.weapons200, R = W.rules;
      const id = (w, l) => { const x = C.makeId(W.baseOf(w), l ?? W.byId.get(w).lvl); C.resolve(x); return x; };
      const today = (cat, l) => { const x = C.makeId(C.baseFor(cat, l), l); C.resolve(x); return x; };
      const s2 = id('WPN-0060'), s2b = id('WPN-0061'), sh = id('WPN-0075'), dg = id('WPN-0135'), dgb = id('WPN-0136'), wand = id('WPN-0157'), staff = id('WPN-0179'), orb = id('WPN-0168'), book = id('WPN-0190');
      const t2 = today('sword2', 70), tsh = today('shield', 70), tdg = today('dagger', 70);
      const J = __g.jobs, setPath = (p) => { Object.defineProperty(J, 'path', { configurable: true, get: () => p }); };
      const o = {};
      o.heavy = [C.shieldAllowed(s2, 179, sh), C.shieldAllowed(s2, 180, sh), C.stanceOf(s2, sh, 180), C.stanceOf(s2, sh, 179)];
      o.todayHeavy = [C.shieldAllowed(t2, 70, tsh), C.stanceOf(t2, tsh, 70)];
      o.dual2h = [C.offWeaponRule(s2, s2b, 179), C.offWeaponRule(s2, s2b, 180), C.stanceOf(s2, s2b, 180), C.gripModeOf(s2, s2b, 180), C.isOffWeapon(s2b), C.isOffWeapon(t2)];
      o.dagger = [C.offWeaponRule(dg, dgb, 109), C.offWeaponRule(dg, dgb, 110).ok, C.gripModeOf(dg, dgb, 110)];
      o.job = J.active;
      setPath(null);
      o.wiz = { orb39: C.shieldAllowed(wand, 39, orb), orb40: C.shieldAllowed(wand, 40, orb), book40: C.shieldAllowed(staff, 40, book), bookStance: C.stanceOf(staff, book, 40), staffAlone: C.stanceOf(staff, null, 40),
        bookTodayStaff: C.shieldAllowed(today('staff', 40), 40, book), orbOnStaff: C.shieldAllowed(staff, 40, orb), wandFocus: C.shieldAllowed(wand, 40, today('focus', 40)), grip: [C.gripModeOf(wand, orb, 40), C.gripModeOf(staff, book, 40)] };
      setPath('asclepius'); o.wiz.orbSupport = C.shieldAllowed(wand, 40, orb); o.wiz.bookSupport = C.shieldAllowed(staff, 40, book);
      setPath('hecate'); o.wiz.bookDamage = C.shieldAllowed(staff, 40, book); o.wiz.orbDamage = C.shieldAllowed(wand, 40, orb);
      delete J.path;
      // the heavy shield's factor: .95 x the two-hander in both hands, in the mastery rhythm
      const k2 = C.sustained('sword2', 180), km = C.sustained('sword2', 180, 'mastery');
      o.heavyK = [W.hands.gripMul({ weapon: s2, gear: { shield: sh } }, 'mastery'), C.MASTERY_DMG * .95 * k2 / km, W.hands.gripMul({ weapon: t2, gear: { shield: tsh } }, 'mastery')];
      o.dualK = C.DUAL_GRIP.dual2h;
      return o;
    });
    console.log('      ', JSON.stringify(r));
    ok('rules: the heavy shield (a WPN two-hander + a WPN shield): 179 no, 180 yes, mastery at 180', r.heavy[0] === false && r.heavy[1] === true && r.heavy[2] === 'mastery' && r.heavy[3] === 'two', r.heavy);
    ok('rules: today\'s two-hander + today\'s shield at 70: today\'s answer (allowed, mastery)', r.todayHeavy[0] === true && r.todayHeavy[1] === 'mastery', r.todayHeavy);
    ok('rules: the heavy shield deals .95 x the two-hander in both hands (in the mastery rhythm); today\'s hold: today\'s factor', Math.abs(r.heavyK[0] - r.heavyK[1]) < 1e-9 && r.heavyK[2] === undefined, r.heavyK);
    ok('rules: two WPN two-handers: 179 refused (w200Dual2h), 180 allowed, stance dual, DUAL_TWO_HANDED; today\'s two-hander is no off weapon',
      !r.dual2h[0].ok && r.dual2h[0].why === 'w200Dual2h' && r.dual2h[1].ok && r.dual2h[2] === 'dual' && r.dual2h[3] === 'DUAL_TWO_HANDED' && r.dual2h[4] && !r.dual2h[5], r.dual2h);
    ok('rules: two WPN daggers: 109 refused (w200Dagger), 110 allowed (no job or a rogue)', !r.dagger[0].ok && r.dagger[0].why === 'w200Dagger' && r.dagger[1] && r.dagger[2] === 'DUAL_DAGGER', { ...r.dagger, job: r.job });
    ok('rules: the wizard: wand + orb 39 no, 40 yes; WPN staff + book 40 yes, one-handed; the staff alone two-handed', !r.wiz.orb39 && r.wiz.orb40 && r.wiz.book40 && r.wiz.bookStance === 'one' && r.wiz.staffAlone !== 'one', r.wiz);
    ok('rules: the wizard\'s paths: no orb on the support path, no book on the damage path; each on its own', !r.wiz.orbSupport && r.wiz.bookSupport && !r.wiz.bookDamage && r.wiz.orbDamage, r.wiz);
    ok('rules: a book only beside a WPN staff, an orb only beside a wand, a WPN wand not with today\'s focus; the grips named', !r.wiz.bookTodayStaff && !r.wiz.orbOnStaff && !r.wiz.wandFocus && r.wiz.grip[0] === 'WAND_AND_ORB' && r.wiz.grip[1] === 'STAFF_AND_BOOK', r.wiz);
    ok('rules: dual 2H K = 1.05 (the pair at the two-hander\'s pace)', Math.abs(r.dualK - 1.05) < 1e-3, r.dualK);
  }
  if (want('play')) {
    const calls = async () => page.evaluate(async () => { const RB = await import('/js/rigbatch.js'), root = __g.player.rig.root;
      for (let i = 0; i < 40 && !root.userData.rb?.ready; i++) await new Promise((q) => setTimeout(q, 50));
      const read = () => { const w = RB.rigBatchWhy(root) || {}; return [w, Object.entries(w.why || {}).filter(([k]) => k !== 'merged' && k !== 'hidden').reduce((a, [, n]) => a + n, 0)]; };
      let [w, un] = read(); for (let i = 0; i < 80 && un; i++) { await new Promise((q) => setTimeout(q, 50)); [w, un] = read(); }
      return { calls: (w.proxies || 0) + un, proxies: w.proxies || 0, unmerged: un, why: un ? w.why : undefined }; });
    const hold = (main, off) => page.evaluate(async ([main, off]) => { const g = __g, H = g.hero, p = g.player, C = await import('/js/catalog.js');
      H.noLocks = true;
      for (const id of [main, off].filter(Boolean)) { C.resolve(id); if (!H.weapons.includes(id) && !C.CATS[C.catOf(id)]?.hands?.toString().includes('off') && C.catOf(id) !== 'shield') H.weapons.push(id); }
      H.gear.shield = null; H.stowedShield = null; p.equip(main);
      if (off) { if (!C.isOffWeapon(off)) { if (!H.gearOwned.includes(off)) H.gearOwned.push(off); H.wear(off, 'shield'); } else { H.spare[off] = (H.spare[off] | 0) + 1; H.equipOff(off); } }
      p.wearGear?.(); await new Promise((q) => setTimeout(q, 1200)); const W = H.W; return { w: H.weapon, off: H.gear.shield, style: W.style, dmg: W.dmg, anim: p.rig.style, why: H.lastRefusal }; }, [main, off]);
    const ids = await page.evaluate(async () => { const C = await import('/js/catalog.js'), W = __g.weapons200, id = (w) => { const x = C.makeId(W.baseOf(w), W.byId.get(w).lvl); C.resolve(x); return x; };
      const today = (cat, l) => { const x = C.makeId(C.baseFor(cat, l), l); C.resolve(x); return x; };
      return { s2: id('WPN-0060'), s2b: id('WPN-0061'), xb: id('WPN-0086'), arr: W.grant('WPN-0116', 40), arr2: id('WPN-0117'), sh: id('WPN-0075'), tsh: today('shield', 70), t1: today('sword1', 70), wand: id('WPN-0157'), orb: id('WPN-0168'), staff: id('WPN-0179'), book: id('WPN-0190'), tWand: today('wand', 40), tOrb: C.makeId('sa_mag_selene_orb', 40), tBook: C.makeId('sa_mag_sibylline_book', 90) }; });
    const one = await hold(ids.s2); const two = await hold(ids.s2, ids.s2b);
    ok('play: two WPN two-handers at 180: style dual2h, the pair\'s anim, 1.05 x the two-hander alone', two.off === ids.s2b && two.style === 'dual2h' && two.anim === 'dual' && Math.abs(two.dmg / one.dmg - 1.05) < .01, { one, two });
    const xb = await hold(ids.xb, ids.arr);
    const shots = await page.evaluate(async ([arr, arr2]) => { const g = __g, H = g.hero, C = await import('/js/catalog.js'), b = C.parseId(arr).base, n0 = H.w200arrows[b];
      for (let i = 0; i < 3; i++) g.onArrowShot(g.player);
      const n3 = H.w200arrows[b]; H.w200arrows[b] = 1; g.onArrowShot(g.player); const off = H.gear.shield;
      const empty = C.shieldAllowed(H.weapon, H.level, arr), never = C.shieldAllowed(H.weapon, H.level, arr2);
      const save = H.toJSON().w200arrows; return { n0, n3, off, empty, never, save }; }, [ids.arr, ids.arr2]);
    ok('play: a WPN crossbow with WPN arrows plays \'crossbow\' (the greatbow\'s anim)', xb.off === ids.arr && xb.style === 'crossbow' && xb.anim === 'greatbow', xb);
    ok('play: one arrow a shot (500 -> 497), the last shot takes the quiver off; an empty or never-stocked quiver cannot be worn; the save carries the count',
      shots.n0 === 500 && shots.n3 === 497 && shots.off === null && shots.empty === false && shots.never === false && JSON.stringify(shots.save).includes(':0'), shots);
    const blk = await page.evaluate(async ([s1, sh, tsh]) => { const g = __g, H = g.hero, p = g.player, C = await import('/js/catalog.js'), rnd = Math.random;
      const tryHit = async (shield) => { if (!H.gearOwned.includes(shield)) H.gearOwned.push(shield); H.wear(shield, 'shield'); p.wearGear(); p.block = false; p.inv = 0; p.hurtUntil = -9; g.godmode = false; H.temp = H.temp || {};
        const from = { x: p.pos.x + Math.sin(p.facing + 2) * 2, y: p.pos.y, z: p.pos.z + Math.cos(p.facing + 2) * 2 };
        Math.random = () => 0; try { return p.damage(5, from, {}); } finally { Math.random = rnd; g.godmode = true; } };
      p.equip(s1); return { wpn: await tryHit(sh), today: await tryHit(tsh), stance: H.equip.stance }; }, [ids.t1, ids.sh, ids.tsh]);
    ok('play: a WPN shield stops an unguarded blow from the side (chance forced); today\'s shield does not', blk.wpn === 'blocked' && blk.today !== 'blocked', blk);
    // (game time, not the wall clock: the headless page draws a few frames a second)
    const later = (s) => page.evaluate(async (s) => { const g = __g, t0 = g.time; for (let i = 0; i < 600 && g.time < t0 + s; i++) await new Promise((q) => setTimeout(q, 50)); }, s);
    const today = async (main, off) => { await hold(main, off); await later(1); return calls(); }; // (today's wand with today's orb / book focus)
    const orbRef = await today(ids.tWand, ids.tOrb);
    const o = await hold(ids.wand, ids.orb); await later(1); const orbCalls = await calls();
    const node = (n) => page.evaluate((n) => { const r = __g.player.rig.root, ps = []; r.traverse((x) => { if (x.name === n) ps.push(x); }); return ps.map((x) => [...x.position.toArray(), x.rotation.z]); }, n);
    const o1 = await node('w200orb'); await later(.4); const o2 = await node('w200orb');
    ok('play: wand + orb held; the orb circles (its node moves in game time)', o.off === ids.orb && o1.length === 1 && Math.hypot(o1[0][0] - o2[0][0], o1[0][2] - o2[0][2]) > .005, { o, o1, o2 });
    ok('play: her draws with the circling orb: every part merged, no more than with today\'s orb focus', !orbCalls.unmerged && orbCalls.calls <= orbRef.calls, { orbRef, orbCalls });
    const bookRef = await today(ids.tWand, ids.tBook);
    const b = await hold(ids.staff, ids.book); await later(1); const bookCalls = await calls();
    const p1 = await node('w200page'); await later(.4); const p2 = await node('w200page');
    ok('play: WPN staff + book held one-handed; the pages turn; draws no more than with today\'s book focus', b.off === ids.book && p1.length === 3 && p1.some((v, i) => Math.abs(v[3] - p2[i][3]) > .01) && !bookCalls.unmerged && bookCalls.calls <= bookRef.calls, { b, p1, p2, bookRef, bookCalls });
    const ui = await page.evaluate(async ([s2, arr]) => { const U = await import('/js/ui.js'); return [U.UI_HANDS.lines({ id: s2 }, 180), U.UI_HANDS.lines({ id: s2 }, 100), U.UI_HANDS.lines({ id: arr }, 180), U.UI_HANDS.lines({ id: 'nope' }, 180)]; }, [ids.s2, ids.arr]);
    ok('play: the item card\'s lines: a two-hander\'s mastery / dual lines met at 180, not at 100; a quiver\'s count; null for any other item',
      ui[0].filter((l) => l.cls === 'ok').length === 2 && ui[1].filter((l) => l.cls === 'warn').length === 2 && ui[2].some((l) => /Arrows: 0 of 500/.test(l.t.en)) && ui[3] === null, ui);
  }
  ok('no page errors', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
