// WIZARD REWORK (Roy 27.11): the wizard's 56 skills, each really cast once on her calling (damage = hecate, support = asclepius), in
// a real browser (headless Chromium, the online dev start, the page's stand-in server js/online/jobsdev.js), in the rogue's way
// (tests/skills_rog.mjs). Serves the worktree itself on PORT.
//   ui       per calling: the skills window's records 8 / 8 / 8 / 6 / 2 (8 shared, then hers), every one with a name, a text and a
//            cell of the fourth icon sheet; no passive can be put on the bar; no retired skill in her hands
//   locks    a skill is refused under its level and allowed at it, and refused to the other calling (learnProblemV4)
//   cast     per skill (tests/skills_wiz_cases.mjs): it casts with no page error; the blows that land and the foes struck, counted
//            from the core's own events over GAME time; its own effect (a buff's stat and length, a companion, a ward...)
//   passives the eight: no cast, no slot; their effect
//   node tests/skills_wiz.mjs [damage|support] [ui|locks|cast|passives] [SKL-xxx|WIZ-x-xx-xx ...]   Env: PORT (default 9922), PW_CORE,
//   CHROMIUM, SHOTS=dir (a picture of each case with shotAt, and the draw calls its live pieces add)
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, sleep, ROOT } from './jobs_testkit.mjs';
import { WIZARD, WIZ_ID_OF } from '../js/skillsv4/rework_wiz.js';
import { OLD_PATH } from '../js/skillsv4/index.js';
import { CASES } from './skills_wiz_cases.mjs';
import fs from 'node:fs';

const argv = process.argv.slice(2), secs = ['ui', 'locks', 'cast', 'passives'].filter((s) => argv.includes(s)), onlyIds = argv.filter((a) => /^(SKL-|WIZ-)/.test(a)).map((a) => WIZ_ID_OF[a] || a), paths = ['damage', 'support'].filter((p) => argv.includes(p));
const want = (s) => !secs.length || secs.includes(s);
const PORT = +(process.env.PORT || 9922), SHOTS = process.env.SHOTS || null;
const DRAWS = [];
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 50 }).catch(() => {}); };
const BENCH = `window.__B = (() => {
  const g = __g;
  const pool = [], ev = [];
  // the core's own events, with the game time each fell at (the counts below are read from these, never from frames)
  const rec = () => { if (rec.on || !g.skillCore?.on) return; rec.on = true; g.skillCore.on((v) => { if (v.type === 'strike' || v.type === 'dotTick' || v.type === 'cc' || v.type === 'buff' || v.type === 'status') ev.push({ type: v.type, id: v.id || v.cast?.id, e: pool.indexOf(v.e), phase: v.phase || null, k: v.k || v.kind || null, t: g.time, hit: v.r === true, beu: v.beu ?? null }); }); };
  // pinned foes, reused cast after cast (no deaths, no death effects in the way)
  const foes = (spots) => {
    while (pool.length < 14) { const p = g.player, e = g.spawnEnemy('skeleton', p.pos.x + 40, p.pos.z + 40, { level: g.hero.level }); e.maxHp = e.hp = 1e9; e.keepOut = () => {};
      const log = []; const od = e.damage.bind(e); e.damage = (amt, from, op = {}) => { log.push({ a: op.crit ? amt / 1.75 : amt, crit: !!op.crit, dot: op.dot || null, t: g.time }); return od(amt, from, op); }; e.__log = log; pool.push(e); }
    const p = g.player;
    pool.forEach((e, i) => { const sp = spots[i], a = p.facing + (sp ? sp[0] : 0), d = sp ? sp[1] : 60 + i * 4;
      e._pin = { x: p.pos.x + Math.sin(a) * d, z: p.pos.z + Math.cos(a) * d }; e.pos.x = e._pin.x; e.pos.z = e._pin.z; e._sk = null; e._skq = null; e._skDR = null; e.marked = 0; e.slow = 0; e.slowT = 0; e.stunT = 0;
      e.hp = e.maxHp; e.dead = false; if (e.state !== 'spawn') { e.state = 'stagger'; e.t = 1e9; } e.__log.length = 0; e._waVuln = 0; e._waBlind = 0; e._waRev = 0; e.facing = a + Math.PI; if (e.rig?.root) e.rig.root.visible = true; });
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
  const ready = () => { const H = g.hero, p = g.player; for (const c of g.skillCore?.casts || []) c.cancel?.('bench'); H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.cancelAttack?.(); g.critBonus = -5; if (g.skillFx) g.skillFx.prophecy = { until: Infinity, crit: -5 }; p.inv = 0; g.godmode = true; H.hp = H.maxHp; g.sv4wa?.endAll?.(); const R = g.sv4wiz; if (R) R.endAll(); g.player.slow = 0; g.player.slowT = 0; for (const b of g.skillFx?.buffs || []) b.until = 0; ev.length = 0; };
  // the GL draws the live kit pieces add (shown vs hidden, the same phase of the renderer's two-frame cycle), with her standing
  // pieces outside the kit (userData.wizLook: the companions, the wings, the eclipse, the trees and gates)
  const draws = () => { const R = g.R, info = R.renderer.info, cnt = () => { info.autoReset = false; info.reset(); R.render(g.scene); const n = info.render.calls; info.autoReset = true; return n; };
    const gp = g.scene.getObjectByName('glowp'), objs = g.skillCore.kit.live.map((e) => e.obj).filter((o) => o && o.visible).concat(gp?.visible ? [gp] : [], g.scene.children.filter((o) => o.userData?.wizLook && o.visible)), hide = (v) => objs.forEach((o) => { o.visible = !v; });
    const s1 = cnt(); hide(true); const h1 = cnt(), h2 = cnt(); hide(false); const s2 = cnt();
    // the game's own per-blow hit sparks alive (hitfx.js, pooled sprites, any profession's blows), for the line
    let hx = 0; g.scene.traverseVisible((o) => { if (o.userData?.hitfx) hx++; });
    return { add: Math.max(s1 - h2, s2 - h1), view: Math.max(s1, s2), sparks: hx }; };
  rec(); return { foes, spawn, move, wear, ready, draws, pool, ev };
})();`;

// a wizard at level L, job tier by the level, of the calling `path`, a wand in hand, every one of her skills of it up to L hers
const TIER_OF = (L) => (L >= 200 ? 5 : L >= 150 ? 4 : L >= 80 ? 3 : L >= 40 ? 2 : 1);
async function hero(page, L, path) {
  const job = 'mage';
  await page.evaluate(async ([L]) => { const H = __g.hero; H.level = L; H.exp = 0; H.clamp?.(); }, [L]);
  await freshServer(page, { level: L, active: job, jobs: { [job]: { level: L, exp: 0, tier: TIER_OF(L), path: OLD_PATH[path], alloc: {}, frac: 0 } } });
  return page.evaluate(async ([job, L, path]) => {
    const g = __g, C = await import('/js/catalog.js'), { WIZARD } = await import('/js/skillsv4/rework_wiz.js'), H = g.hero;
    { const b = g.jobArms.baseAtLevel('wand', L), w = C.makeId(b, L, 0); await window.__B.wear(w, null); }
    g.jobs.refresh();
    { const t0 = g.time; await new Promise((res) => { const iv = setInterval(() => { if (g.time - t0 > 2.2) { clearInterval(iv); res(); } }, 50); }); }
    const learnt = [], refused = []; H.addItem('drachma', 5e9);
    const mine = WIZARD.filter((r) => r.path === null || r.path === path);
    for (const r of mine) if (r.lvl <= L && !H.skills.includes(r.id)) { const x = await g.sv4.learn(r.id); (x?.ok ? learnt : refused).push(r.spec + (x?.ok ? '' : ':' + x?.code)); }
    const other = WIZARD.filter((r) => r.path && r.path !== path)[0], wrong = await g.sv4.learn(other.id);
    return { tier: g.jobs.tier, active: g.jobs.active, path: g.jobs.path, weapon: H.weapon, learnt: learnt.length, refused, owns: mine.filter((r) => H.skills.includes(r.id)).length, wrong: wrong?.code || (wrong?.ok ? 'SOLD' : '?') };
  }, [job, L, path]);
}

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  for (const path of paths.length ? paths : ['damage', 'support']) {
    const job = 'mage';
    const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 250, w: 960, h: 540, label: 'wiz-' + path, q: '&skillsv4=1&god=1' });
    await page.waitForFunction(() => !!__g.sv4 && !!__g.sv4wa && !!__g.sv4wiz, null, { timeout: 60000 });
    await quiet(page); await page.addScriptTag({ content: BENCH });
    const a = await hero(page, 250, path);
    ok(`wizard ${path}: job 5 at 250 with a wand (the stand-in server, calling ${OLD_PATH[path]}), her 32 learnt at the trainer's rule; the other calling's refused`, a.tier === 5 && a.active === job && a.path === OLD_PATH[path] && a.owns === 32 && !a.refused.length && a.wrong === 'PATH_INVALID', a);
    await page.waitForFunction((j) => __g.sv4.V.applied === j, job, { timeout: 30000 }).catch(() => {});
    await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); }); // (out of Elaia: no skills in a town's peace)
    await gwait(page, 1); await page.evaluate(() => window.__B.spawn());
    const mine = WIZARD.filter((r) => r.path === null || r.path === path);

    // ---------------------------------------------------------------------------------------------- ui
    if (want('ui')) {
      const r = await page.evaluate(async ([job, path]) => {
        const g = __g, H = g.hero, { SKILLS } = await import('/js/weapons.js'), { SKILLS_V4 } = await import('/js/skillsv4/index.js'), I = await import('/js/skillsv4/icons.js'), { WIZARD } = await import('/js/skillsv4/rework_wiz.js'), { isAuthoredV4 } = await import('/js/skillsv4/skills/index.js');
        const { RETIRED_WIZ } = await import('/js/skillsv4/index.js'), recs = SKILLS_V4.filter((r) => r.job === job && (r.path === null || r.path === path)), by = [1, 2, 3, 4, 5].map((t) => recs.filter((r) => r.tier === t).length);
        const mine = WIZARD.filter((r) => r.path === null || r.path === path), noReg = mine.filter((r) => !SKILLS[r.id]).map((r) => r.spec), noRun = mine.filter((r) => !r.passive && !isAuthoredV4(r.id)).map((r) => r.spec);
        const noIcon = mine.filter((r) => !I.iconStyle(r.id, 48)?.wiz).map((r) => r.spec), noText = mine.filter((r) => !(SKILLS[r.id]?.name && SKILLS[r.id]?.desc)).map((r) => r.spec);
        const pas = mine.filter((r) => r.passive); let onBar = 0;
        for (const r of pas) { if (!H.skills.includes(r.id)) H.skills.push(r.id); H.assign(0, r.id); if (H.slots.includes(r.id)) onBar++; g.learnSkill?.(r.id); if (H.slots.includes(r.id)) onBar++; }
        const castPassive = pas.map((r) => g.castSkillId(r.id)).filter((x) => x === true).length;
        return { by, noReg, noRun, noIcon, noText, onBar, castPassive, retiredLive: RETIRED_WIZ.filter((r) => H.skills.includes(r.id)).length, lvl: mine.filter((r) => SKILLS[r.id] && (SKILLS[r.id].lvl ?? SKILLS[r.id].level) !== r.lvl).map((r) => r.spec + ':' + (SKILLS[r.id].lvl ?? SKILLS[r.id].level)) };
      }, [job, path]);
      ok(`${job} ${path} ui: 8 / 8 / 8 / 6 / 2 records`, r.by.join() === '8,8,8,6,2', r.by);
      ok(`${job} ${path} ui: all 32 registered, with a name and a text and a cell of the fourth icon sheet`, !r.noReg.length && !r.noIcon.length && !r.noText.length, r);
      ok(`${job} ui: every active skill has its behaviour`, !r.noRun.length, r.noRun);
      ok(`${job} ui: a passive is never on the bar and never cast`, r.onBar === 0 && r.castPassive === 0, r);
      ok(`${job} ui: no retired skill in her hands`, r.retiredLive === 0, r);
    }
    // ---------------------------------------------------------------------------------------------- locks
    if (want('locks')) {
      const r = await page.evaluate(async ([job]) => {
        const { WIZARD } = await import('/js/skillsv4/rework_wiz.js'), { learnProblemV4 } = await import('/js/skillsv4/kit.js'), { OLD_PATH } = await import('/js/skillsv4/index.js'), out = [];
        for (const r of WIZARD) { const at = (L, p) => learnProblemV4(r.id, { job, tier: r.tier, path: p, level: L, known: false, drachma: 1e12 }), mine = OLD_PATH[r.path || 'damage'], other = mine === 'hecate' ? 'asclepius' : 'hecate';
          out.push([r.spec, r.lvl, at(r.lvl - 1, mine), at(r.lvl, mine), r.path ? at(r.lvl, other) : 'none']); }
        return out;
      }, [job]);
      const bad = r.filter(([, , under, at, other]) => !under || at || !other);
      ok(`${job} locks: each of the 56 is refused one level under its unlock level and allowed at it; a calling's refused to the other`, !bad.length, bad);
    }
    // ---------------------------------------------------------------------------------------------- cast
    if (want('cast')) {
      for (const row of mine) {
        if (row.passive || (onlyIds.length && !onlyIds.includes(row.id))) continue;
        const C0 = CASES[row.spec]; if (!C0) { ok(`${path} cast ${row.spec} ${row.name.en}: a test case`, false, 'none'); continue; }
        for (const C of [C0, ...(C0.more || [])]) {
        const e0 = errors.length;
        const r = await page.evaluate(async ([id, C]) => {
          const g = __g, H = g.hero, p = g.player, B = window.__B;
          B.ready(); const fs = B.foes(C.spots || [[0, 3]]);
          if (C.pre) await new Function('g', 'B', 'fs', 'return (async () => {' + C.pre + '})()')(g, B, fs);
          const pos0 = { x: p.pos.x, z: p.pos.z, f: p.facing }, t0 = g.time, mp0 = H.mp;
          const cast = g.castSkillId(id);
          window.__pr = { fs, pos0, t0, id };
          let why; if (!cast) { const S = (await import('/js/weapons.js')).SKILLS[id]; why = { lock: g.jobs?.skillLock?.(id) || null, peace: !!g.townPeace, peaceOk: !!S?.peaceOk, unarmed: !!p.rig?.unarmed, mounted: !!p.mounted, swim: !!p.swimming, ladder: !!p.ladder, owns: H.skills.includes(id), reg: !!S, cd: H.cds[id] || 0, gcd: H.gcd || 0, mp: H.mp, mana: S?.mana, roll: p.roll, drink: p.drinkT, skillT: p.skillT, dead: !!p.dead, recast: !!g.skillFx?.recasts?.[id], state: g.state, lvl: H.level, needs: S?.needs || null, style: H.W?.style }; }
          return { cast, cd: +(H.cds[id] || 0).toFixed(2), mp: Math.round(mp0 - H.mp), why };
        }, [row.id, C]);
        if (SHOTS && C.shotAt != null) { await gwait(page, C.shotAt); await page.evaluate(() => { const cv = document.querySelector('canvas'); for (let a = cv; a && a !== document.body; a = a.parentElement) for (const el of a.parentElement?.children || []) if (el !== a && el.style && el.dataset.shotVis == null) { el.dataset.shotVis = el.style.visibility; el.style.visibility = 'hidden'; } }).catch(() => {}); await page.screenshot({ path: `${SHOTS}/${row.spec}.png` }).catch(() => {}); await page.evaluate(() => { for (const el of document.querySelectorAll('[data-shot-vis]')) { el.style.visibility = el.dataset.shotVis; delete el.dataset.shotVis; } }).catch(() => {}); } // (the picture without the HUD over her)
        if (SHOTS && C.shotAt != null && process.env.NODRAW !== '1') DRAWS.push([path + ' ' + row.spec, await page.evaluate(() => window.__B.draws()).catch(() => null)]); // (the draws its live pieces add, mid-cast)
        await gwait(page, Math.max(0, (C.wait ?? 1.6) - (SHOTS && C.shotAt != null ? C.shotAt : 0))); // (the same moment of the cast with or without a picture)
        const a = await page.evaluate(async ([id, C]) => {
          const g = __g, H = g.hero, p = g.player, B = window.__B, P = window.__pr, fs = P.fs;
          const mineEv = B.ev.filter((v) => v.id === id), strikes = mineEv.filter((v) => v.type === 'strike' && v.hit), dots = mineEv.filter((v) => v.type === 'dotTick');
          const per = fs.map((e, i) => strikes.filter((v) => v.e === i).length), perDot = fs.map((e, i) => dots.filter((v) => v.e === i).length);
          const logs = fs.map((e) => e.__log.filter((l) => !l.dot)), crits = logs.reduce((n, l) => n + l.filter((x) => x.crit).length, 0), blows = logs.reduce((n, l) => n + l.length, 0);
          const out = { strikes: strikes.length, per, dots: dots.length, perDot, struck: per.filter((n) => n > 0).length, crits, blows, moved: +Math.hypot(p.pos.x - P.pos0.x, p.pos.z - P.pos0.z).toFixed(2), casts: (g.skillCore.casts || []).filter((c) => c.id === id && !c.done).length };
          if (C.post) out.x = await new Function('g', 'B', 'fs', 'P', 'out', 'return (async () => {' + C.post + '})()')(g, B, fs, P, out);
          return out;
        }, [row.id, C]);
        const X = C.expect || {}, bad = [];
        if (r.cast === false) bad.push('did not cast');
        for (const k of ['strikes', 'struck', 'dots', 'crits']) if (X[k] != null && a[k] !== X[k]) bad.push(`${k} ${a[k]} (wants ${X[k]})`);
        if (X.per && a.per.slice(0, X.per.length).join() !== X.per.join()) bad.push(`per foe ${a.per.slice(0, X.per.length)} (wants ${X.per})`);
        if (X.perDot && a.perDot.slice(0, X.perDot.length).join() !== X.perDot.join()) bad.push(`ticks per foe ${a.perDot.slice(0, X.perDot.length)} (wants ${X.perDot})`);
        if (X.crit === 'all' && a.crits !== a.blows) bad.push(`criticals ${a.crits} of ${a.blows}`);
        if (X.crit === 'none' && a.crits) bad.push(`criticals ${a.crits}`);
        if (X.cd != null && Math.abs(r.cd - X.cd) > .06) bad.push(`cooldown ${r.cd} (wants ${X.cd})`);
        if (X.moved != null && Math.abs(a.moved - X.moved) > (X.movedTol ?? .6)) bad.push(`moved ${a.moved} m (wants ${X.moved})`);
        if (C.post && a.x && a.x !== true) bad.push('effect: ' + JSON.stringify(a.x));
        if (errors.length > e0) bad.push('page error');
        ok(`${path} cast ${row.spec} ${row.name.en}${C.label ? ' [' + C.label + ']' : ''} (L${row.lvl}): ${a.strikes} blows on ${a.struck} foes${a.dots ? ', ' + a.dots + ' ticks' : ''}${a.crits ? ', ' + a.crits + ' critical' : ''}, cd ${r.cd}`, !bad.length, { bad, r, a });
        }
      }
    }
    // ---------------------------------------------------------------------------------------------- passives
    if (want('passives')) {
      for (const row of mine.filter((r) => r.passive)) {
        const C = CASES[row.spec]; if (!C) { ok(`${path} passive ${row.spec}: a test case`, false, 'none'); continue; }
        const x = await page.evaluate(async ([id, C]) => { const g = __g, B = window.__B; B.ready(); const fs = B.foes([[0, 3]]); return new Function('g', 'B', 'fs', 'id', 'return (async () => {' + C.post + '})()')(g, B, fs, id); }, [row.id, C]);
        ok(`${path} passive ${row.spec} ${row.name.en} (L${row.lvl})`, x === true, x);
      }
    }
    ok(`${job} ${path}: no page error`, errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }
} finally { await browser.close(); srv.close(); }
// two lines: what the cast's own pieces add (the skill's budget), and the whole view at that moment. The view also holds what the
// game draws for any blow on a crowd (the struck monsters' rigs and hulls while they react, hitfx.js's sparks): with eight or more
// monsters struck in the same instant it runs past 100 whatever the profession (27.11: Calligraphy, Celestial Fall ~520-740)
if (DRAWS.length) {
  const line = DRAWS.map(([k, d]) => `${k} +${d?.add} (view ${d?.view}, ${d?.sparks} hit sparks)`).join(', ');
  ok(`draw calls mid-cast (SHOTS run): no sampled skill's own pieces add more than 30 draws`, DRAWS.every(([, d]) => d && d.add <= 30), line);
  ok(`draw calls mid-cast (SHOTS run): the whole view at most 100 (fails while a crowd is struck at once: the game's own hit reaction)`, DRAWS.every(([, d]) => d && d.view <= 100), line);
}
tally();
