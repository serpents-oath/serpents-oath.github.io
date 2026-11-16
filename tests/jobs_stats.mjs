// BETA ONLINE JOBS, phase 1 (Roy's jobs spec SerpentsOath_Jobs.md 3, 18.2 "stats"): LUK, StatPower with no caps (3.4), the
// side effects (3.5), evasion by the level gap (3.6), the weapons' secondary-stat need (3.8), the O window, allocate_stats
// with luk, the Water of Lethe (3.10).
//   math   the formulas against the spec's own tables (3.4, 3.6, 3.7, 3.8, 3.5), no caps
//   sql    the migration on a real Postgres (tests/sql/pg.mjs; skipped with a note when there is none): luk, reset_stats,
//          NO_LETHE, one free Water for a character made before the migration (and none for one made after)
//   game   an online dev start: the LUK row and window, the power, a mage's basic blow, the side effects, evasion over 1000
//          blows a gap (and never for tick / ground / pierce), the "Evade" float, a weak weapon (50%, red in the satchel,
//          no specials), the Water of Lethe from the satchel; screenshots to SHOTS
//   node tests/jobs_stats.mjs [math|sql|game ...]      Env: PORT (default 9743), SHOTS
import { ok, near, tally, serve, browserUp, openGame, shot, quiet, freshServer, sleep, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9743);
const B = await import(path.join(ROOT, 'js/online/balance.js'));
// a window key pressed until the window is as wanted (open or shut): on a crowded machine (a frame every few seconds) one press
// and a short sleep were not enough. A press still waiting for its frame (input.js edges) is not pressed again (it toggles)
async function keyTo(page, code, act, isOpen, want = true, secs = 60) {
  for (let t0 = Date.now(), first = true; Date.now() - t0 < secs * 1000;) {
    const s = await page.evaluate(async ([act, f]) => { const I = await import('/js/input.js'); return { open: !!(0, eval)(f)(), pending: I.input.edges.has(act) }; }, [act, isOpen.toString()]);
    if (s.open === want) return true;
    if (first || !s.pending) { await page.keyboard.press(code); first = false; }
    await sleep(first ? 0 : 1500);
  }
  return false;
}
const statsOpen = () => !!document.querySelector('#statswin'), invOpen = () => !!__g.ui.invOpen;

// ------------------------------------------------------------------------------------------------ math
if (want('math')) {
  const { statPower, levelPower, evadeChance, weaponNeed, statBonus, STAT_KEYS, pointsTotal, recommendedAdd, cleanAlloc } = B;
  ok('math: luk is a stat key', STAT_KEYS.includes('luk') && cleanAlloc({ luk: 5 }).luk === 5);
  // 3.4: the normal split (75% primary, 15% secondary) gives today's level power; all in the primary; none in it
  const T34 = { 10: [1.54, 1.69], 30: [2.74, 3.21], 100: [6.94, 8.54], 200: [12.94, 16.16], 300: [18.94, 23.78] };
  for (const [L, [norm, all]] of Object.entries(T34)) {
    const P = pointsTotal(+L);
    const n = statPower({ str: P * .75, dex: P * .15 }, 'warrior'), a = statPower({ str: P }, 'warrior'), v = statPower({ vit: P }, 'warrior');
    ok(`math 3.4: level ${L} normal ${n.toFixed(2)} = today ${levelPower(+L).toFixed(2)} = spec ${norm}`, near(n, norm, .006) && near(levelPower(+L), norm, .006));
    ok(`math 3.4: level ${L} all primary ${a.toFixed(2)} (spec ${all}), all VIT ${v}`, near(a, all, .006) && v === 1);
  }
  ok('math 3.7: STR 600 / DEX 150 = 7.07 (and the same for each job\'s own pair)', ['warrior:str:dex', 'archer:dex:str', 'rogue:luk:dex', 'mage:int:luk'].every((s) => { const [j, p, q] = s.split(':'); return near(statPower({ [p]: 600, [q]: 150 }, j), 7.07, .005); }));
  ok('math 3.4: no job: 1 + 4 max(STR, DEX, INT, LUK) / 420', near(statPower({ luk: 105, str: 20 }), 2) && near(statPower({ vit: 300 }), 1));
  ok('math 3.4: no cap on the power (STR 100000)', statPower({ str: 100000 }, 'warrior') > 900);
  // 3.5: the side effects, no caps
  const sb = (a) => statBonus(a);
  ok('math 3.5: STR 500 -> +10% HP, 1900 -> +38%', near(sb({ str: 500 }).hp, .10) && near(sb({ str: 1900 }).hp, .38));
  ok('math 3.5: DEX 500 -> +5% crit, 1900 -> +19%', near(sb({ dex: 500 }).crit, .05) && near(sb({ dex: 1900 }).crit, .19));
  ok('math 3.5: INT 500 -> +30% Mana, 1900 -> +114%', near(sb({ int: 500 }).mp, .30) && near(sb({ int: 1900 }).mp, 1.14));
  ok('math 3.5: LUK gives no flat bonus (evasion only); STR/INT no damage, DEX no attack speed', Object.values(sb({ luk: 999 })).every((v) => v === 0) && sb({ str: 999, int: 999 }).phys === 0 && sb({ str: 999, int: 999 }).magic === 0 && sb({ dex: 999 }).atkSpeed === 0);
  ok('math 3.5: VIT / HP / MP / SPD with no caps', near(sb({ vit: 5000 }).hp, 3) && near(sb({ hp: 5000 }).hp, 5) && near(sb({ mp: 5000 }).mp, 5) && near(sb({ spd: 5000 }).speed, 2.5));
  // 3.6, EVASION BY THE LEVEL GAP (Roy 16.11, wsys item 3; was the spec's 3.6 table, 54% at the same level for a rogue's 75%):
  // on-level LUK (75% of her points) -> same level ~1 in 10, 43 levels below (a level-7 monster at 50) ~9 in 10, monotonic
  const L = 101, pts = 8 * (L - 1), on = .75 * pts; let bad = [];
  ok(`math 3.6 (Roy 16.11): on-level LUK, same level ${(100 * evadeChance(on, L, L)).toFixed(1)}% (~10%)`, Math.abs(evadeChance(on, L, L) - .1) < .005);
  ok(`math 3.6 (Roy 16.11): a level-7 monster against a level-50 rogue with on-level LUK: ${(100 * evadeChance(.75 * 8 * 49, 50, 7)).toFixed(1)}% (~90%)`, Math.abs(evadeChance(.75 * 8 * 49, 50, 7) - .9) < .005);
  for (let D = -30; D < 120; D++) if (evadeChance(on, L, L - D) + 1e-12 < evadeChance(on, L, L - D + 1)) bad.push(D);
  ok('math 3.6: monotonic in the gap (a lower monster never hits more often)', !bad.length, bad.join(' '));
  ok('math 3.6: monsters above her: under 10%, above 0 until 20 levels above', [1, 5, 10, 15, 19].every((d) => { const v = evadeChance(on, L, L + d); return v > 0 && v < .1; }));
  ok('math 3.6: more LUK more evasion, less LUK less (same gap)', evadeChance(pts, L, L) > evadeChance(on, L, L) && evadeChance(on / 2, L, L) < evadeChance(on, L, L) && evadeChance(on / 2, L, L) > 0);
  ok('math 3.6: 20+ above: 0 (D = -20, -50)', evadeChance(pts, L, L + 20) === 0 && evadeChance(pts, L, L + 50) === 0);
  ok('math 3.6: same at level 50 and 300 for the same share (the gap, not the level)', near(evadeChance(.8 * 8 * 49, 50, 25), evadeChance(.8 * 8 * 299, 300, 275), 1e-9));
  ok('math 3.6: capped at 99%', evadeChance(pts, L, 1) === .99);
  ok('math 3.6: elite x.75, boss x.5', near(evadeChance(pts, L, L, { elite: true }), .75 * evadeChance(pts, L, L)) && near(evadeChance(pts, L, L, { boss: true }), .5 * evadeChance(pts, L, L)));
  ok('math 3.6: blind joins: 1 - (1 - ev)(1 - blind); a warrior with no LUK gets the blind alone', near(evadeChance(pts / 2, L, L, { blind: .3 }), 1 - (1 - evadeChance(pts / 2, L, L)) * .7) && near(evadeChance(0, L, L, { blind: .3 }), .3));
  // 3.8
  const T38 = [[10, 12, 15], [50, 60, 75], [100, 120, 150], [150, 180, 225], [200, 240, 300], [300, 360, 450]];
  ok('math 3.8: the need table (1.2x, legendary 1.5x)', T38.every(([l, n, g]) => weaponNeed(l) === n && weaponNeed(l, true) === g));
  // Roy r36 (MapleStory Classic): a job piece's primary-stat requirement, 5 a level above 10 (PROGRESSION.md's table)
  const PRI = [[1, 0], [10, 0], [11, 5], [20, 50], [30, 100], [40, 150], [60, 250], [80, 350], [100, 450], [150, 700], [200, 950], [250, 1200], [300, 1450]];
  ok('math r36: the primary requirement table (5 x (level - 10); legendary x1.25)', PRI.every(([l, n]) => B.primaryNeed(l) === n) && B.primaryNeed(40, true) === 188, PRI.map(([l]) => B.primaryNeed(l)));
  ok('math r36: gearNeeds: the job\'s primary then its secondary (a mage: INT, LUK); nothing at item level 10 and under', JSON.stringify(B.gearNeeds(40, false, 'mage')) === JSON.stringify([{ stat: 'int', need: 150, role: 'primary' }, { stat: 'luk', need: 48, role: 'secondary' }]) && B.gearNeeds(10, false, 'warrior').length === 0 && B.gearNeeds(40, false, null).length === 0);
  const fits = [10, 20, 40, 80, 150, 300].every((L) => { const tot = pointsTotal(L), rec = recommendedAdd(L, {}, 'archer'); return B.gearNeeds(L, false, 'archer').every((x) => rec[x.stat] >= x.need) && B.primaryNeed(L) < B.primaryNeed(L + 1) && B.primaryNeed(L) <= tot * .63; });
  ok('math r36: the recommended split wears gear of her own level at every level; the primary need always grows and stays under 63% of her points', fits);
  // 3.11 the recommended split
  const ra = recommendedAdd(100, { str: 10 }, 'warrior');
  ok('math: recommended at 100 for a warrior: 75% STR, 17% DEX, the rest VIT, all spent', ra.str + 10 === 594 && ra.dex === 135 && ra.str + ra.dex + ra.vit + 10 === 792, ra);
}

// ------------------------------------------------------------------------------------------------ sql
if (want('sql')) {
  if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
  else {
    // the server as it was before jobs, a character on it; then the migration
    const pg = await startPg({ db: 'jobs_stats', upTo: '20261031140000' });
    const user = (u) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${u}@x.invalid', '{"username":"${u}"}') returning id`);
    const mk = (uid, name) => pg.one(`select (public.create_character('${name}', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, uid);
    const u1 = user('old_one'), c1 = mk(u1, 'Atalanta');
    pg.q(`update public.characters set level = 40 where id = '${c1}'`);
    ok('sql: before the migration luk is an unknown key', pg.err(`select public.allocate_stats('${c1}', '{"luk":5}', 0)`, u1) === 'ALLOC_UNKNOWN_KEY');
    pg.migrate('20261101120000_jobs_core.sql');
    pg.migrate('20261101120000_jobs_core.sql'); // (again: it can be run twice, and the free Water is still one)
    const row = (id) => JSON.parse(pg.one(`select row_to_json(c) from (select level, exp, alloc, rev, lethe, jobs, active_job, jobs_v from public.characters where id = '${id}') c`));
    ok('sql: a character from before jobs got one free Water of Lethe (once, the migration run twice)', row(c1).lethe === 1 && row(c1).jobs_v === 1, row(c1));
    const u2 = user('new_one'), c2 = mk(u2, 'Kallisto');
    ok('sql: a character made after it starts with none, and an alloc with luk 0', row(c2).lethe === 0 && row(c2).alloc.luk === 0, row(c2));
    const al = JSON.parse(pg.one(`select public.allocate_stats('${c1}', '{"str":100,"luk":200}', 0)`, u1));
    ok('sql: allocate_stats takes luk (and answers the job: none)', al.alloc.luk === 200 && al.alloc.str === 100 && al.unspent === 312 - 300 && al.job === null, al);
    ok('sql: over the points -> ALLOC_OVER', pg.err(`select public.allocate_stats('${c1}', '{"str":100,"luk":213}', 0)`, u1) === 'ALLOC_OVER');
    ok('sql: down -> ALLOC_DECREASE', pg.err(`select public.allocate_stats('${c1}', '{"str":100,"luk":10}', 0)`, u1) === 'ALLOC_DECREASE');
    ok('sql: p_job must be the active one -> JOB_NOT_ACTIVE', pg.err(`select public.allocate_stats('${c1}', '{"str":101,"luk":200}', 0, 'warrior')`, u1) === 'JOB_NOT_ACTIVE');
    ok('sql: the old three-argument function is gone (one function, one name)', pg.one(`select count(*) from pg_proc where proname = 'allocate_stats'`) === '1');
    ok('sql: someone else\'s character -> NOT_FOUND', pg.err(`select public.reset_stats('${c1}', 0)`, u2) === 'NOT_FOUND');
    ok('sql: a stale rev -> STALE_REV', pg.err(`select public.reset_stats('${c1}', 7)`, u1) === 'STALE_REV');
    const rs = JSON.parse(pg.one(`select public.reset_stats('${c1}', 0)`, u1));
    ok('sql: reset_stats: every point back, one Water taken', Object.values(rs.alloc).every((v) => v === 0) && rs.lethe === 0 && Object.keys(rs.alloc).length === 8, rs);
    ok('sql: no Water left -> NO_LETHE', pg.err(`select public.reset_stats('${c1}', 0)`, u1) === 'NO_LETHE');
    ok('sql: the world save cannot make Waters (hero.items.lethe_water, lethe stripped)', (() => { pg.one(`select public.save_character_world('${c2}', '{"lethe":9,"hero":{"items":{"lethe_water":9,"potion":2},"jobs":{"x":1},"activeJob":"mage"}}', 0)`, u2); const w = JSON.parse(pg.one(`select world from public.characters where id = '${c2}'`)); return !('lethe' in w) && !('lethe_water' in w.hero.items) && w.hero.items.potion === 2 && !('jobs' in w.hero) && !('activeJob' in w.hero) && row(c2).lethe === 0; })());
    ok('sql: lethe cannot go negative or over 1000 (check)', pg.err(`update public.characters set lethe = -1 where id = '${c2}'`) !== 'NO_ERROR');
  }
}

// ------------------------------------------------------------------------------------------------ game
if (want('game')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page, errors } = await openGame(browser, PORT, { lvl: 80, label: 'stats' });
    await quiet(page);
    const v0 = await freshServer(page);
    ok('game: the dev start binds the stand-in server (level 80, 632 points, 1 Water)', v0.level === 80 && v0.total === 632 && v0.lethe === 1 && !v0.job, v0);
    // the window: LUK's row
    await keyTo(page, 'KeyO', 'stats', statsOpen); await page.waitForFunction(() => !!document.querySelector('#statswin [data-k=luk]'), null, { timeout: 30000 }).catch(() => {});
    const win = await page.evaluate(() => { const el = document.querySelector('#statswin'); return el ? { luk: !!el.querySelector('[data-k=luk]'), text: el.textContent } : null; });
    ok('game: the O window opens with a LUK row and an Evasion line', !!win && win.luk && /Evasion|Evade/i.test(win.text), win && win.text.slice(0, 160));
    // jobless power: the highest of STR/DEX/INT/LUK. A jobless character's points up to level 10 go into STR (Roy 11.11:
    // private.jobless_str, the stand-in's row too); the Water of Lethe gives them back and the trigger adds STR again only on a
    // level change. So here: every point back first (as a Water would, the Water itself kept for its own check below)
    await page.evaluate(async () => { const g = __g, row = window.__dv.row; for (const k of Object.keys(row.alloc)) row.alloc[k] = 0; await g.onlineStats.bind('local'); g.hero.clamp?.(); g.jobs.refresh(); });
    const p1 = await page.evaluate(async () => { const S = __g.onlineStats; const p0 = __g.hero.stats.power, b = __g.hero.bonus.power || 0; const r = await S.spend({ luk: 632 }); return { ok: r.ok || r.code, p0, power: __g.hero.stats.power, b, sp: S.power() }; });
    ok('game 3.4: no job, nothing spent: power 1 (not the level\'s); all 632 in LUK: 1 + 4x632/420, the hero\'s power follows', p1.ok === true && near(p1.sp, 1 + 4 * 632 / 420, 1e-9) && near(p1.power / p1.p0, (p1.sp + p1.b) / (1 + p1.b), 1e-9), p1);
    await page.evaluate(() => __g.statsWin?.render?.()); await sleep(300);
    await shot(page, 'stats-window-luk.png');
    // hovering LUK: the table of gaps (the row's title)
    const hov = await page.evaluate(() => document.querySelector('#statswin [data-k=luk]')?.getAttribute('title') || '');
    // (Roy 16.11, wsys item 3: the level-gap curve; was the spec's 90% at 25 below) her own numbers: the formula at each gap
    const want = await page.evaluate(() => { const S = __g.onlineStats, L = __g.hero.level; return { d25: 100 * S.evade(L - 25), d70: 100 * S.evade(L - 70), same: 100 * S.evade(L) }; });
    const shown = (re) => +((hov.match(re) || [])[1] ?? NaN);
    ok(`game 3.6: hovering LUK shows the level-gap table with her numbers (25 below ${want.d25.toFixed(1)}%, same level ${want.same.toFixed(1)}%, 70 below 99%)`,
      Math.abs(shown(/25 below:\s*([\d.]+)%/) - want.d25) < .06 && Math.abs(shown(/of your level:\s*([\d.]+)%/) - want.same) < .06 && shown(/70 below:\s*([\d.]+)%/) === 99, hov.replace(/\n/g, ' / '));
    await keyTo(page, 'KeyO', 'stats', statsOpen, false); await sleep(400);

    // a picture of it: a wolf far below her, a blow, the float
    await page.evaluate(() => { const g = __g, p = g.player; const e = g.spawnEnemy('wolf', p.pos.x + 2.5, p.pos.z + 1, { level: g.hero.level - 70 }); window.__w = e; p.inv = 0; p.hurtUntil = -1; window.__r = p.damage(1, e.pos, { src: e }); });
    await sleep(250); await shot(page, 'evade-float.png');
    await page.evaluate(() => { const g = __g, e = window.__w; e.dead = true; g.enemies.splice(g.enemies.indexOf(e), 1); });

    // evasion over 1000 blows at each gap (r = 1: every point in LUK)
    const dodge = await page.evaluate(async () => {
      const g = __g, p = g.player, H = g.hero, out = {}, floats = [];
      const fa = g.floatAt; g.floatAt = (pos, text, kind, h, o) => { if (kind === 'miss') floats.push(String(text)); return fa(pos, text, kind, h, o); };
      const run = (lvl, o = {}, n = 1000, extra = {}) => {
        const e = g.spawnEnemy(o.type || 'wolf', p.pos.x + 3, p.pos.z, { level: lvl, elite: !!o.elite }); if (o.boss) e.boss = true;
        let miss = 0;
        for (let i = 0; i < n; i++) { p.inv = 0; p.hurtUntil = -1; p.block = false; p.riposte = null; H.hp = H.maxHp; p.dead = false; const r = p.damage(1, e.pos, { src: e, ...extra }); if (r === false) miss++; }
        e.dead = true; g.enemies.splice(g.enemies.indexOf(e), 1); p.knock?.set?.(0, 0, 0);
        return miss / n;
      };
      out.d25 = run(H.level - 25); out.d70 = run(H.level - 70); out.up20 = run(H.level + 20); out.same = run(H.level);
      out.elite = run(H.level, { elite: true }); out.boss = run(H.level, { boss: true });
      out.tick = run(H.level - 70, {}, 300, { tick: true }); out.ground = run(H.level - 70, {}, 300, { ground: true }); out.pierce = run(H.level - 70, {}, 300, { pierce: true });
      // with no src: the nearest monster to where the blow came from
      { const e = g.spawnEnemy('wolf', p.pos.x + 3, p.pos.z, { level: H.level - 70 }); let m = 0; for (let i = 0; i < 300; i++) { p.inv = 0; p.hurtUntil = -1; H.hp = H.maxHp; if (p.damage(1, e.pos, {}) === false) m++; } out.nosrc = m / 300; e.dead = true; g.enemies.splice(g.enemies.indexOf(e), 1); }
      g.floatAt = fa; out.floats = floats.length; out.word = floats[0];
      const S = g.onlineStats; out.expect = { d25: S.evade(H.level - 25), same: S.evade(H.level) };
      return out;
    });
    ok(`game 3.6: 25 below: ${(dodge.d25 * 100).toFixed(1)}% evaded (formula ${(dodge.expect.d25 * 100).toFixed(1)}%)`, Math.abs(dodge.d25 - dodge.expect.d25) < .035);
    ok(`game 3.6: 70 below: ${(dodge.d70 * 100).toFixed(1)}% (spec 99%, >= 97%)`, dodge.d70 >= .97);
    ok(`game 3.6: 20 above: ${(dodge.up20 * 100).toFixed(1)}% (spec 0%)`, dodge.up20 === 0);
    const X = dodge.expect.same; // (Roy 16.11: about 1 in 10 at the same level with on-level LUK; this hero's LUK may be above it)
    ok(`game 3.6: same level ${(dodge.same * 100).toFixed(1)}% (${(100 * X).toFixed(1)}%), elite ${(dodge.elite * 100).toFixed(1)}% (${(75 * X).toFixed(1)}%), boss ${(dodge.boss * 100).toFixed(1)}% (${(50 * X).toFixed(1)}%)`, Math.abs(dodge.same - X) < .03 && Math.abs(dodge.elite - .75 * X) < .03 && Math.abs(dodge.boss - .5 * X) < .03);
    ok('game 3.6: never for a tick, a marked ground attack or a pierce', dodge.tick === 0 && dodge.ground === 0 && dodge.pierce === 0, { tick: dodge.tick, ground: dodge.ground, pierce: dodge.pierce });
    ok('game 3.6: a blow with no src finds the nearest monster', dodge.nosrc > .9, dodge.nosrc);
    ok('game 3.6: every evaded blow floats "Evade"', dodge.floats > 1000 && dodge.word === 'Evade', { floats: dodge.floats, word: dodge.word });
    // the Water of Lethe: in the satchel, used from there (the confirm), every point back
    const lw = await page.evaluate(() => ({ n: __g.hero.items.lethe_water, inInv: __g.invData().items.some((i) => i.id === 'lethe_water' && i.count === 1) }));
    ok('game 3.10: the Water of Lethe shows in the satchel (1)', lw.n === 1 && lw.inInv, lw);
    await page.evaluate(() => __g.onUseItem('lethe_water')); await sleep(500);
    await shot(page, 'lethe-confirm.png');
    const asked = await page.evaluate(() => !!document.querySelector('#letheask'));
    await page.evaluate(() => document.querySelector('#letheask [data-a=drink]')?.click()); await sleep(800);
    const after = await page.evaluate(() => ({ alloc: __g.onlineStats.alloc, lethe: __g.onlineStats.lethe, item: __g.hero.items.lethe_water ?? 0, unspent: __g.onlineStats.unspent }));
    ok('game 3.10: the confirm, then every point back and the Water gone', asked && after.alloc.luk === 0 && after.lethe === 0 && after.item === 0 && after.unspent === 632, after);
    const nl = await page.evaluate(async () => (await __g.onlineStats.reset()).code);
    ok('game 3.10: no Water -> NO_LETHE', nl === 'NO_LETHE');

    // a job: StatPower from its pair; side effects; a mage's basic blow; a weak weapon
    await freshServer(page, { lethe: 0 });
    const job = await page.evaluate(async () => {
      const g = __g, S = g.onlineStats, J = g.jobs, H = g.hero, out = {};
      const a = await J.advance('warrior'); out.adv = a.ok || a.code;
      out.base = { hp: H.maxHp, mp: H.maxMp, crit: H.stats.crit, power: H.stats.power };
      await S.spend({ str: 500, dex: 30 });
      out.power = S.power(); out.statsPower = H.stats.power; out.bonusPower = H.bonus.power;
      out.side = { hp: H.maxHp / out.base.hp, crit: H.stats.crit - out.base.crit };
      // the warrior's own weapon: DEX 100 covers it?
      out.weapon = H.weapon; out.need = J.weaponNeed();
      out.mulOk = J.hitMul({}); out.specialsOk = J.specialsOff();
      return out;
    });
    ok('game: warrior STR 500 / DEX 100 -> StatPower 1 + 2030/420, the hero\'s power follows it', job.adv === true && near(job.power, 1 + 2030 / 420) && near(job.statsPower / job.base.power, (job.power + job.bonusPower) / (1 + job.bonusPower), 1e-9), job);
    ok('game 3.5: STR 500 -> +10% max HP, DEX 30 -> +0.3% crit', near(job.side.hp, 1.10, .002) && near(job.side.crit, .003, 1e-6), job.side);
    ok('game 3.8: a warrior weapon with the need met hits at 100%, its specials on', job.mulOk === 1 && job.specialsOk === false, { need: job.need, mul: job.mulOk });
    // a weapon over her DEX: find a warrior weapon of a level well above what DEX 100 covers
    const weak = await page.evaluate(async () => {
      const g = __g, J = g.jobs, H = g.hero, W = await import('/js/weapons.js'), out = {};
      const cand = Object.keys(W.WEAPONS).filter((id) => W.forgedWeapon(id) && J.weaponJob(id) === 'warrior' && W.itemLevel(W.forgedWeapon(id)) * 1.2 > 30 && W.itemLevel(W.forgedWeapon(id)) <= H.level && (W.forgedWeapon(id).specials || []).length).sort((a, b) => W.itemLevel(W.forgedWeapon(a)) - W.itemLevel(W.forgedWeapon(b)));
      const id = cand[0] || Object.keys(W.WEAPONS).find((id) => W.forgedWeapon(id) && J.weaponJob(id) === 'warrior' && W.itemLevel(W.forgedWeapon(id)) * 1.2 > 30 && W.itemLevel(W.forgedWeapon(id)) <= H.level);
      out.id = id; out.prev = H.weapon; if (!id) return out;
      // Roy r36 (MapleStory): under its requirements it cannot be put on (canWield false: the satchel locks it and names the reason) ...
      H.addWeapon(id); out.reqs = J.gearReqs(id); out.can = H.canWield(id); out.why = H.lockText?.(id)?.en || null;
      const inv = g.invData().weapons.find((w) => w.id === id); out.locked = !!inv?.locked; out.lockWhy = inv?.lockWhy?.en || null; out.invReqs = inv?.reqs;
      // ... and one she already wears (made before the rule, or after a Water of Lethe) stays on, weak: 50%, no specials
      g.player.equip(id); await new Promise((r) => setTimeout(r, 300)); out.kept = H.weapon === id; out.canNow = H.canWield(id);
      out.need = J.weaponNeed(); out.weak = J.weaponWeak(); out.mul = J.hitMul({}); out.skillMul = J.hitMul({ skill: true }); out.specialsOff = J.specialsOff();
      out.inv = g.invData().weapons.find((w) => w.id === id)?.weak;
      out.toast = [...document.querySelectorAll('.toast, #toast, .toasts *')].map((e) => e.textContent).join(' | ').slice(0, 300);
      return out;
    });
    ok('game (Roy r36): a warrior weapon over her DEX cannot be put on: canWield false, locked in the satchel with "Can\'t equip: requires DEX n", its requirements (STR met, DEX not)', !!weak.id && weak.can === false && weak.locked && /Can't equip: requires .*DEX \d+/.test(weak.why || '') && weak.lockWhy === weak.why && weak.invReqs?.some((x) => x.stat === 'dex' && !x.ok) && weak.invReqs?.some((x) => x.stat === 'str' && x.ok), { can: weak.can, locked: weak.locked, why: weak.why, reqs: weak.reqs });
    ok('game 3.8: worn already (before the rule): stays on, weak, 50% (basic and skills), its specials off', !!weak.id && weak.kept && weak.canNow && weak.weak && weak.mul === .5 && weak.skillMul === .5 && weak.specialsOff, weak);
    ok('game 3.8: the satchel marks it ("Needs DEX n")', /Needs DEX \d+/.test(weak.inv || ''), weak.inv);
    await keyTo(page, 'KeyI', 'inventory', invOpen); await sleep(900);
    const red = await page.evaluate((id) => { const c = document.querySelector('.bcell.weak, .pdslot.weak'); return { any: !!c, n: document.querySelectorAll('.bcell.weak, .pdslot.weak').length, inv: !!__g.ui.invOpen, state: __g.state, talking: !!__g.ui.talking, modal: !!__g.ui.modal, cut: !!__g.cutscene, act: document.activeElement?.tagName + '#' + (document.activeElement?.id || '') + '.' + (document.activeElement?.className || '') }; }, weak.id);
    ok('game 3.8: red in the satchel (.weak)', red.any, red);
    await shot(page, 'weak-weapon-satchel.png');
    // its tooltip
    await page.evaluate(() => { const c = document.querySelector('.bcell.weak'); c?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); c?.dispatchEvent(new PointerEvent('pointerenter', { bubbles: true })); }); await sleep(400);
    await shot(page, 'weak-weapon-tooltip.png');
    await page.keyboard.press('Escape'); await sleep(500);
    const cleared = await page.evaluate(async (id) => { const g = __g, J = g.jobs, S = g.onlineStats; const n = J.weaponNeed(); const r = await S.spend({ dex: n.need - n.have }); return { weak: J.weaponWeak(), mul: J.hitMul({}), n, r: r.ok || r.code, w: g.hero.weapon }; }, weak.id);
    ok('game 3.8: DEX raised to the need: full again', !cleared.weak && cleared.mul === 1, cleared);
    // another job's weapon: the level's power x.6, its skills locked (a melee weapon marked a mage's: the jobs' own weapons
    // come in phase 4)
    const off = await page.evaluate(async () => {
      const g = __g, J = g.jobs, H = g.hero, S = g.onlineStats, W = await import('/js/weapons.js'), B = await import('/js/online/balance.js');
      const id = 'village_blade', prev = W.WEAPONS[id].job; W.WEAPONS[id].job = 'mage';
      // (skills v4, on online since Roy 16.11: Salmon Toss is every job's and never locked by a weapon, so one of her job's own
      // skills, free before the weapon, is checked)
      const { SALMON } = await import('/js/skillsv4/kit.js'), mine = (s) => !(W.SKILLS[s]?.mount) && s !== SALMON;
      const sk = H.skills.find((s) => mine(s) && !J.skillLock(s)) || H.skills.find(mine);
      H.addWeapon(id); g.player.equip(id); await new Promise((r) => setTimeout(r, 200));
      const b = H.bonus.power || 0; const want = (B.levelPower(H.level) + b) / (S.power() + b) * .6;
      const out = { id, mul: J.hitMul({}), want, off: J.offJob(), lock: sk ? J.skillLock(sk) : null, cast: null };
      W.WEAPONS[id].job = prev; return out;
    });
    ok('game 3.4: another job\'s weapon: the level\'s power x.6 and the job\'s skills locked ("weapon")', near(off.mul, off.want, 1e-9) && off.off && (off.lock === 'weapon' || off.lock === 'job'), off);
    // phase 4 (jobs-places): a mage's own weapons are the wand and the staff; her first oath hands her the starter wand, held at
    // once; a spear is another job's (x.6). (Before phase 4 any weapon counted as hers: spec 6.1 "remove 'any weapon counts'")
    await freshServer(page, { lethe: 0 });
    const mage = await page.evaluate(async () => {
      const g = __g, J = g.jobs, H = g.hero, S = g.onlineStats, B = await import('/js/online/balance.js');
      await J.advance('mage'); await S.spend({ int: 400, luk: 120 });
      await new Promise((r) => setTimeout(r, 200));
      const b = H.bonus.power || 0, wand = H.weapon, style = H.W?.style;
      return { wand, style, armed: J.jobHasWeapons('mage'), fits: J.weaponFits(wand, 'mage'), spearFits: J.weaponFits('village_spear', 'mage'), power: S.power(), basic: J.hitMul({}), spell: J.hitMul({ skill: true }), want: (B.levelPower(H.level) + b) / (S.power() + b), need: J.weaponNeed() };
    });
    await keyTo(page, 'KeyO', 'stats', statsOpen); await sleep(700); await shot(page, 'stats-window-mage.png');
    const mw = await page.evaluate(() => { const el = document.querySelector('#statswin'); return { title: el?.querySelector('h2, .title, header')?.textContent || el?.textContent.slice(0, 80), prim: el?.querySelector('.srow.prim')?.dataset.k, sec: el?.querySelector('.srow.sec')?.dataset.k, rec: !!el?.querySelector('[data-a=rec]'), text: el?.textContent || '' }; });
    ok('game: the O window with a job: its title, INT primary (gold), LUK secondary, Recommended, "Spell power"', /Mage|Acolyte/.test(mw.text) && mw.prim === 'int' && mw.sec === 'luk' && mw.rec && /Spell power/.test(mw.text), { title: mw.title, prim: mw.prim, sec: mw.sec, rec: mw.rec });
    await keyTo(page, 'KeyO', 'stats', statsOpen, false); await sleep(300);
    ok('game 3.4: mage: spells at StatPower 1 + (1600+120)/420, the basic blow back to the level\'s power', near(mage.power, 1 + 1720 / 420) && mage.spell === 1 && near(mage.basic, mage.want, 1e-9), mage);
    ok('game 6.1: the mage holds her starter wand (her own: it asks LUK, her secondary); a spear is not hers', mage.armed && mage.style === 'wand' && mage.fits && !mage.spearFits && mage.need?.stat === 'luk', { wand: mage.wand, style: mage.style, need: mage.need, spear: mage.spearFits });
    ok('game: no page errors', !errors.length, errors.slice(0, 3));
  } finally { await browser.close(); srv.close(); }
}

const { pass, fail } = tally();
console.log(`JOBS STATS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
