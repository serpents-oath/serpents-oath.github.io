// Roy 29.10: the admin /drop command and the EXP potion (js/admindrop.js, js/exppotion.js, cheats.js, online/layer.js,
// server/supabase/migrations/20261105130000_exp_potion.sql).
//   sql:      on a plain local Postgres (tests/sql/pg.mjs; skipped without one): the doubled bucket while a potion runs, the
//             window's 2-hour ceiling and 4-hour daily budget, another player's character refused, report_progress taking a
//             doubled quest lump only inside the window
//   campaign: /drop's parse (count before or after, grade, @level), matching (English, Hebrew, id, part of a name, any case),
//             ambiguity (suggestions, nothing drops), the count, a weapon at a grade and level, the Codes field ("/?",
//             "/drop exp potion 5"), the drop lying at her feet and coming to her; the potion: Use tab, x2 EXP, the HUD tile,
//             stacking to 2 h and a refused fifth, play time stopping while paused, running out, never in a shop's or a
//             kill's loot; a real save and reload (Continue) keeps the time left
//   online:   offline play (?mode=online): no Codes field; the chat's /drop with the server saying "not admin" is refused and
//             drops nothing, with "admin" it drops; /? lists /drop; the time left rides the online world save (onlineSave)
//   PORT=9731 node tests/admin_drop.mjs [sql|campaign|online]     SHOTS=/dir/ saves screenshots (he + en)
// Prints one line per check and "ADMIN DROP: n passed, m failed"; exits 1 on any failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const PORT = +(process.env.PORT || 9731), SHOTS = process.env.SHOTS || '';
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
const BASE = `http://localhost:${PORT}/index.html`;
const DEV = 'play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11';

// ================================================================== sql
if (want('sql')) {
  process.env.PG_USER ||= 'pgdrop'; process.env.PG_PORT ||= '9748'; // (its own cluster: other tests use pgt)
  const { startPg, pgAvailable } = await import('./sql/pg.mjs');
  if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
  else {
    const pg = await startPg({ db: 'exp_potion_test' });
    const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
    const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
    const ua = user('potiona'), ub = user('potionb');
    const A = pg.one(`select (public.create_character('Phaidra', '${LOOK}'::jsonb)).id`, ua);
    const B = pg.one(`select (public.create_character('Ismene', '${LOOK}'::jsonb)).id`, ub);
    const J = (sql, u) => JSON.parse(pg.one(sql, u));
    const cap0 = +pg.one('select private.progress_cap(40)', ua), rate0 = +pg.one('select private.progress_rate(40)', ua);
    ok('sql: no potion: the bucket is 5 x need(60) (4.5 before 20261120140000_quest_exp_low_boost.sql) and 5 x killExp(60) a second', cap0 === 5 * 188347 && rate0 === 5 * (10 + 6 * 60), { cap0, rate0 });
    ok('sql: another player\'s character is refused', pg.err(`select public.exp_potion_boost('${B}', 1800)`, ua) === 'NOT_FOUND');
    ok('sql: signed out is refused', pg.err(`select public.exp_potion_boost('${A}', 1800)`) === 'NOT_SIGNED_IN');
    ok('sql: a negative time is refused', pg.err(`select public.exp_potion_boost('${A}', -5)`, ua) === 'SECONDS_INVALID');
    const r1 = J(`select public.exp_potion_boost('${A}', 1800)`, ua);
    ok('sql: a potion: 30 minutes granted', r1.left === 1800 && r1.granted === 1800 && r1.budget_left === 14400 - 1800, r1);
    ok('sql: while it runs the bucket doubles (cap and rate)', +pg.one('select private.progress_cap(40)', ua) === 2 * cap0 && +pg.one('select private.progress_rate(40)', ua) === 2 * rate0);
    ok('sql: only for that account (the other player\'s bucket is as it was)', +pg.one('select private.progress_cap(40)', ub) === cap0);
    const r2 = J(`select public.exp_potion_boost('${A}', 1800)`, ua);
    ok('sql: said again with the same time left (a reload): nothing more is granted', r2.granted === 0 && r2.left === 1800, r2);
    const r3 = J(`select public.exp_potion_boost('${A}', 99999)`, ua);
    ok('sql: never more than 2 hours ahead', r3.left === 7200 && r3.granted === 5400, r3);
    pg.q(`update private.exp_boost set until = now() - interval '1 hour' where character_id = '${A}'`); // (the window ran out)
    ok('sql: a window over (and its 2-minute grace): the bucket is back to normal', +pg.one('select private.progress_cap(40)', ua) === cap0);
    const r4 = J(`select public.exp_potion_boost('${A}', 7200)`, ua);
    ok('sql: the daily budget: 4 hours in 24 (7,200 s were used, 7,200 more granted)', r4.granted === 7200 && r4.budget_left === 0, r4);
    pg.q(`update private.exp_boost set until = now() - interval '1 hour' where character_id = '${A}'`);
    const r5 = J(`select public.exp_potion_boost('${A}', 1800)`, ua);
    ok('sql: budget spent: nothing more today (a forged client cannot keep it doubled)', r5.granted === 0 && r5.left === 0, r5);
    pg.q(`update private.exp_boost set day_start = now() - interval '25 hours' where character_id = '${A}'`);
    const r6 = J(`select public.exp_potion_boost('${A}', 1800)`, ua);
    ok('sql: a day later the budget is back', r6.granted === 1800, r6);
    // report_progress: a lump of 1.5 x cap at level 40 (two of the richest quests, doubled): refused without, taken with
    const lump = Math.round(cap0 * 1.5);
    const target = (u) => pg.one(`select level || ',' || (${lump} + c.cum - e.cum) from private.exp_curve e, (select cum from private.exp_curve where level = 40) c where e.cum <= c.cum + ${lump} order by e.level desc limit 1`, u).split(',').map(Number);
    for (const [u, c] of [[ua, A], [ub, B]]) pg.q(`update public.characters set level = 40, exp = 0 where id = '${c}'`);
    const [lv, ex] = target(ua);
    ok('sql: no potion: the doubled quest lump is refused (PROGRESS_TOO_FAST)', pg.err(`select public.report_progress('${B}', ${lv}, ${ex}, 0)`, ub) === 'PROGRESS_TOO_FAST');
    const rp = J(`select public.report_progress('${A}', ${lv}, ${ex}, 0)`, ua);
    ok('sql: with a potion running the same report is taken', rp.level === lv && rp.exp === ex, { lv, ex, got: [rp.level, rp.exp] });
  }
}

const { chromium } = await import(PW);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
async function boot(q, { lang = 'en', clear = false } = {}) {
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  if (clear) { await page.goto(BASE); await page.evaluate((l) => { localStorage.clear(); localStorage.setItem('serpents-oath-lang', l); }, lang); }
  await page.goto(`${BASE}?${q}&lang=${lang}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1500);
  await page.evaluate(() => { __g.godmode = true; });
  return { page, errors };
}
const openUse = (page) => page.evaluate(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  if (!__g.ui.invOpen) __g.ui.invBtn.click();
  for (let i = 0; i < 50 && !document.querySelector('#inventory .tab'); i++) await sleep(100);
  document.querySelector('#inventory .tab[data-tab="use"]')?.click(); await sleep(300);
  return [...document.querySelectorAll('#inventory .bcell[data-k]')].map((b) => b.dataset.k);
});
const shot = async (page, name) => { if (SHOTS) { await page.screenshot({ path: SHOTS + name }); console.log('shot', SHOTS + name); } };

// ================================================================== campaign
if (want('campaign')) {
  const { page, errors } = await boot(DEV);
  const u = await page.evaluate(async () => {
    const A = await import('/js/admindrop.js'), W = await import('/js/weapons.js'), RPG = await import('/js/rpg.js');
    const P = (s) => A.parseDrop(s), f = (s) => { const r = A.findItem(s); return r.pick ? r.pick.id : { amb: r.total, ids: r.list.map((e) => e.id) }; };
    return {
      p1: P('exp potion 5'), p2: P('5 exp potion'), p3: P('argive sword epic @60'), p4: P('wolf pelt x3'), p5: P('sword lvl 70 legendary 2'), p6: P(''),
      en: f('exp potion'), up: f('EXP POTION'), he: f('שיקוי ניסיון'), id: f('exp_potion'), part: f('exp pot'), glued: f('exppotion'), heal: f('healing'),
      amb: f('potion'), sword: f('sword'), none: f('xyzzy plover'), argive: f('argive sword'), mount: f('bronze warhorse'), heId: f('חרב ארד ארגוס'),
      exp: W.ITEMS.exp_potion && { kind: W.ITEMS.exp_potion.kind, name: W.ITEMS.exp_potion.name, color: W.ITEMS.exp_potion.color, stack: W.ITEMS.exp_potion.stack, noSell: W.ITEMS.exp_potion.noSell },
      // never rolled: every monster's loot for a long run of kills, a boss's drops, the shops' stock
      loot: (() => { const R = __g.hero; let seen = 0; for (let i = 0; i < 3000; i++) for (const [id] of (RPG.lootFor('wolf', 40, Math.random, i % 7 === 0, 40) || [])) if (id === 'exp_potion') seen++; return seen; })(),
    };
  });
  ok('parse: count after the name', u.p1.name === 'exp potion' && u.p1.count === 5, u.p1);
  ok('parse: count before the name', u.p2.name === 'exp potion' && u.p2.count === 5, u.p2);
  ok('parse: grade and @level', u.p3.name === 'argive sword' && u.p3.grade === 1 && u.p3.level === 60, u.p3);
  ok('parse: x3', u.p4.name === 'wolf pelt' && u.p4.count === 3, u.p4);
  ok('parse: lvl N, a grade, then a count', u.p5.name === 'sword' && u.p5.level === 70 && u.p5.grade === 2 && u.p5.count === 2, u.p5);
  ok('parse: nothing', u.p6.name === '' && u.p6.count === null);
  ok('match: English name', u.en === 'exp_potion', u.en);
  ok('match: any case', u.up === 'exp_potion', u.up);
  ok('match: Hebrew name', u.he === 'exp_potion', u.he);
  ok('match: the id', u.id === 'exp_potion', u.id);
  ok('match: part of a name', u.part === 'exp_potion', u.part);
  ok('match: without the space', u.glued === 'exp_potion', u.glued);
  ok('match: one word of another name', u.heal === 'potion_hp', u.heal);
  ok('match: "argive sword" is the one-handed sword (whole words first)', u.argive === 'set_argive_sword1', u.argive);
  ok('match: a Hebrew weapon name', u.heId === 'set_argive_sword1', u.heId);
  ok('match: a mount', u.mount === 'mount_bronze_warhorse', u.mount);
  ok('ambiguous: "potion" lists the twenty draughts (ten tiers of each: potions.js)', u.amb?.amb === 20 && u.amb.ids.includes('potion_hp') && u.amb.ids.includes('potion_mp'), u.amb);
  ok('ambiguous: "sword" fits many', u.sword?.amb > 8, u.sword?.amb);
  ok('no match', u.none?.amb === 0, u.none);
  ok('the item: EXP Potion / שיקוי ניסיון, yellow, stacks, not sold', u.exp?.name?.en === 'EXP Potion' && u.exp.name.he === 'שיקוי ניסיון' && u.exp.color === '#ffd23a' && u.exp.stack && u.exp.noSell, u.exp);
  ok('never in a monster\'s loot (3,000 kills)', u.loot === 0, u.loot);

  // the drop itself, through the Codes field as Roy types it
  const H0 = await page.evaluate(() => __g.hero.count('exp_potion'));
  await page.keyboard.press('Escape'); await page.waitForSelector('#pause .codes', { timeout: 20000 }); await sleep(400);
  await page.click('#pause .codes > button'); await sleep(300);
  await page.fill('#pause .codebox input', '/?'); await page.press('#pause .codebox input', 'Enter'); await sleep(300);
  const help = await page.evaluate(() => document.querySelector('#pause .codemsg')?.innerText || '');
  ok('/? lists /drop with its usage and the codes', /\/drop name \[count\]/.test(help) && /MAX/.test(help) && /UNDEAD/.test(help), help.slice(0, 200));
  await shot(page, 'campaign_help_en.png');
  // (potions v1, Roy 19.11: the draughts' names are the package's; two of them hold "pomegranate")
  await page.fill('#pause .codebox input', '/drop pomegranate'); await page.press('#pause .codebox input', 'Enter'); await sleep(300);
  const amb = await page.evaluate(() => ({ t: document.querySelector('#pause .codemsg')?.innerText || '', bad: document.querySelector('#pause .codemsg')?.classList.contains('bad'), n: __g.pickups.length }));
  ok('/drop pomegranate: asks which, lists both, drops nothing', /Which one/.test(amb.t) && /Cracked Pomegranate/.test(amb.t) && /Pomegranate Tribute/.test(amb.t) && amb.bad, amb.t);
  await shot(page, 'campaign_ambiguous_en.png');
  const n0 = await page.evaluate(() => __g.pickups.length);
  await page.fill('#pause .codebox input', '/drop exp potion 5'); await page.press('#pause .codebox input', 'Enter'); await sleep(300);
  const d = await page.evaluate(() => { const L = __g.pickups[__g.pickups.length - 1], p = __g.player.pos; return { t: document.querySelector('#pause .codemsg')?.innerText || '', n: __g.pickups.length, id: L?.id, k: L?.n, away: L?.away, dist: L ? Math.hypot(L.pos.x - p.x, L.pos.z - p.z) : -1 }; });
  ok('/drop exp potion 5: "Dropped at your feet: EXP Potion ×5"', /Dropped at your feet: EXP Potion ×5/.test(d.t), d.t);
  ok('it lies on the ground at her feet, one stack of 5', d.n === n0 + 1 && d.id === 'exp_potion' && d.k === 5 && d.dist < 2.5, d);
  await shot(page, 'campaign_drop_en.png');
  await page.click('#pause [data-a=resume]'); await sleep(400);
  await page.waitForFunction((h) => __g.hero.count('exp_potion') >= h + 5, H0, { timeout: 120000 }).catch(() => {});
  ok('she picks it up like any drop', await page.evaluate((h) => __g.hero.count('exp_potion') === h + 5, H0));
  // a weapon at a grade and level, and a count of pieces
  const w = await page.evaluate(async () => { const A = await import('/js/admindrop.js'), C = await import('/js/catalog.js'); const [lo, hi] = C.levelWindow('set_argive_sword1'), lv = Math.round((lo + hi) / 2); const r = A.runDrop(__g, `2 argive sword epic @${lv}`); const L = __g.pickups.slice(-2).map((x) => x.id); return { r, L, lv }; });
  ok('/drop 2 argive sword epic @L: two Epic swords of item level L on the ground', w.r.ok && w.r.where === 'ground' && w.L.length === 2 && w.L.every((x) => x === `set_argive_sword1@${w.lv}^e`), w);
  const w2 = await page.evaluate(async () => { const A = await import('/js/admindrop.js'); return A.runDrop(__g, 'argive sword @999'); });
  ok('a level outside the window is made to fit (and said)', w2.ok && /item level \d+/.test(w2.lines[0]) && !/999/.test(w2.lines[0]), w2.lines[0]);
  // nothing can lie there: into the satchel
  const s = await page.evaluate(async () => { const A = await import('/js/admindrop.js'); const c0 = __g.hero.count('wolf_pelt'); __g.cutscene = true; const r = A.runDrop(__g, 'wolf pelt 3'); __g.cutscene = false; return { r, got: __g.hero.count('wolf_pelt') - c0 }; });
  ok('in a scene it goes into the satchel instead, and says so', s.r.where === 'satchel' && s.got === 3 && /satchel/.test(s.r.lines[0]), s);

  // ---- the potion
  const useTab = await openUse(page);
  ok('the EXP potion is in the Use tab', useTab.includes('item:exp_potion'), useTab);
  await sleep(1200); await shot(page, 'campaign_usetab_en.png');
  // drunk from the Use tab, as she would (Enter on its card, the double-click's key)
  const ui0 = await page.evaluate(() => ({ n: __g.hero.count('exp_potion'), left: __g.expPotion.left() }));
  await page.focus('#inventory .bcell[data-k="item:exp_potion"]'); await page.keyboard.press('Enter'); await sleep(800); // (Enter = a double-click: use)
  const ui1 = await page.evaluate(() => ({ n: __g.hero.count('exp_potion'), left: __g.expPotion.left() }));
  ok('drunk from the Use tab: one fewer, 30 min of x2', ui1.n === ui0.n - 1 && ui1.left > 1790, { ui0, ui1 });
  await page.evaluate(() => { __g.ui.closeInventory?.(); delete __g.flags.expBoostEnd; delete __g.flags.expBoost; }); await sleep(300);
  const e1 = await page.evaluate(() => { const H = __g.hero, lv = H.level, ex = H.exp; __g.giveExp(100, null); const plain = (H.level - lv) ? null : H.exp - ex; return plain; });
  const dr = await page.evaluate(() => { const c = __g.hero.count('exp_potion'); const r = __g.expPotion.drink(); return { r, used: c - __g.hero.count('exp_potion'), left: __g.expPotion.left(), mult: __g.expMult() }; });
  ok('drinking: one potion used, 30:00 of double EXP', dr.r && dr.used === 1 && Math.abs(dr.left - 1800) < 2 && dr.mult === 2, dr);
  const e2 = await page.evaluate(() => { const H = __g.hero, ex = H.exp; __g.giveExp(100, null); return H.exp - ex; });
  ok('EXP is doubled while it runs', e1 > 0 && e2 === 2 * e1, { e1, e2 });
  await page.waitForFunction(() => document.querySelector('#bufftray .bt[data-id="exp_potion"] b'), null, { timeout: 30000 }).catch(() => {});
  await page.mouse.move(640, 120); // (no skill's tip over the tray)
  await page.waitForFunction(() => document.querySelector('#bufftray .bt[data-id="exp_potion"]')?.style.backgroundImage, null, { timeout: 120000 }).catch(() => {});
  const tray = await page.evaluate(() => { const b = document.querySelector('#bufftray .bt[data-id="exp_potion"]'); return b ? { t: b.querySelector('b')?.textContent, bg: !!b.style.backgroundImage } : null; });
  ok('the HUD shows the potion tile, its icon and its time left (m:ss)', tray && tray.bg && /^(29|30):\d\d$/.test(tray.t), tray);
  await shot(page, 'campaign_buff_en.png');
  const st = await page.evaluate(() => { const r = []; for (let i = 0; i < 4; i++) r.push(__g.expPotion.drink()); return { r, left: __g.expPotion.left(), mult: __g.expMult() }; });
  ok('stacking: each adds 30 min up to 2 hours, the fifth is refused, still x2', st.r.join() === 'true,true,true,false' && st.left > 7100 && st.left <= 7200 && st.mult === 2, st);
  // (the clock rides the game's frames: on a busy software-GL page a beat can take seconds, so it is polled, not timed)
  // Roy 29.10: real time: the clock runs on while paused (and while away: the reload below)
  const pz = await page.evaluate(async () => { __g.paused = true; await new Promise((r) => setTimeout(r, 500)); const a = __g.expPotion.left(); await new Promise((r) => setTimeout(r, 3000)); const b = __g.expPotion.left(); __g.paused = false; return { a, b, end: __g.flags.expBoostEnd, now: Date.now() }; });
  ok('real time: the clock runs while paused too (3 s paused: ~3 s less), its end a wall-clock time', pz.b < pz.a - 2.5 && pz.b > pz.a - 4 && Math.abs((pz.end - pz.now) / 1000 - pz.b) < 1.5, pz);
  // an older save's play-time seconds become an end from now
  const old = await page.evaluate(() => { const f = __g.flags, keep = f.expBoostEnd; delete f.expBoostEnd; f.expBoost = 600; const l = __g.expPotion.left(), r = { l, conv: !('expBoost' in f) && f.expBoostEnd > Date.now() + 590e3 }; f.expBoostEnd = keep; return r; });
  ok('an older save (play-time seconds, expBoost: 600) reads as 10 minutes from now', Math.abs(old.l - 600) < 2 && old.conv, old);
  // a real save and reload (a slot, then Continue)
  const sv = await page.evaluate(async () => { const S = await import('/js/save.js'); S.setActiveSlot(1); __g.noSave = false; __g.autosave(); const s = JSON.parse(localStorage.getItem('serpents-oath-save-1') || 'null'); return { end: s?.flags?.expBoostEnd, old: s?.flags?.expBoost, n: s?.hero?.items?.exp_potion || 0, left: __g.expPotion.left(), at: Date.now() }; });
  ok('saved: its end (wall clock) is in the save', sv.end > Date.now() + 7000e3 && Math.abs((sv.end - sv.at) / 1000 - sv.left) < 2 && sv.old == null, sv);
  ok('no page errors (campaign)', errors.length === 0, errors[0]?.slice(0, 200));
  await page.goto(BASE); await page.waitForSelector('#title.home .rail .li', { timeout: 60000 }); await sleep(600);
  await page.keyboard.press('Enter'); await sleep(400); await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 300000 });
  await sleep(2500);
  const back = await page.evaluate(() => ({ left: __g.expPotion.left(), mult: __g.expMult(), n: __g.hero.count('exp_potion'), at: Date.now() }));
  const away = (back.at - sv.at) / 1000;
  ok('reloaded: still double EXP; the time on the title and loading (away from play) counted too (real time)', back.mult === 2 && back.left > 5000 && Math.abs(sv.left - back.left - away) < 3, { back, saved: sv, away });
  await page.waitForFunction(() => /^1:\d\d:\d\d$/.test(document.querySelector('#bufftray .bt[data-id="exp_potion"] b')?.textContent || ''), null, { timeout: 60000 }).catch(() => {});
  ok('reloaded: the HUD tile is back (h:mm:ss)', await page.evaluate(() => /^1:\d\d:\d\d$/.test(document.querySelector('#bufftray .bt[data-id="exp_potion"] b')?.textContent || '')));
  const end = await page.evaluate(async () => { __g.flags.expBoostEnd = Date.now() + 1500; for (let i = 0; i < 120 && (__g.expMult() > 1 || 'expBoostEnd' in __g.flags); i++) await new Promise((r) => setTimeout(r, 500)); return { left: __g.expPotion.left(), mult: __g.expMult(), flag: 'expBoostEnd' in __g.flags || 'expBoost' in __g.flags }; });
  ok('it runs out: EXP back to x1, the flag gone', end.left === 0 && end.mult === 1 && !end.flag, end);
  // Hebrew: the help list and a drop
  await page.evaluate(() => { localStorage.setItem('serpents-oath-lang', 'he'); });
  await page.close();
  const he = await boot(DEV, { lang: 'he' });
  await he.page.keyboard.press('Escape'); await he.page.waitForSelector('#pause .codes', { timeout: 20000 }); await sleep(400);
  await he.page.click('#pause .codes > button'); await sleep(300);
  await he.page.fill('#pause .codebox input', '/drop שיקוי ניסיון 3'); await he.page.press('#pause .codebox input', 'Enter'); await sleep(300);
  const ht = await he.page.evaluate(() => document.querySelector('#pause .codemsg')?.innerText || '');
  ok('Hebrew: /drop שיקוי ניסיון 3', /הופל לרגלייך: שיקוי ניסיון ×3/.test(ht), ht);
  await shot(he.page, 'campaign_drop_he.png');
  await he.page.fill('#pause .codebox input', '/?'); await he.page.press('#pause .codebox input', 'Enter'); await sleep(300);
  await shot(he.page, 'campaign_help_he.png');
  await he.page.click('#pause [data-a=resume]'); await sleep(400);
  await he.page.evaluate(() => { __g.hero.addItem('exp_potion', 1); __g.expPotion.drink(); });
  await he.page.waitForFunction(() => document.querySelector('#bufftray .bt[data-id="exp_potion"] b'), null, { timeout: 30000 }).catch(() => {});
  await he.page.mouse.move(640, 120);
  await he.page.waitForFunction(() => document.querySelector('#bufftray .bt[data-id="exp_potion"]')?.style.backgroundImage, null, { timeout: 120000 }).catch(() => {});
  await sleep(500); await shot(he.page, 'campaign_buff_he.png');
  // the vial on the ground (its world model): one laid 2.5 m from her, held there a moment for the picture
  await he.page.evaluate(() => { const p = __g.player.pos, L = __g.tossLoot('exp_potion', 1, p.x + 2.2, p.z + 1.2); if (L) L.away = 99; });
  await sleep(2500); await shot(he.page, 'campaign_ground_he.png');
  await he.page.evaluate(() => { for (const L of __g.pickups) if (L.id === 'exp_potion' && L.away === 99) L.away = 0; });
  await openUse(he.page); await sleep(1200);
  const hb = await he.page.$('#inventory .bcell[data-k="item:exp_potion"]'); if (hb) { await hb.hover(); await sleep(900); }
  await shot(he.page, 'campaign_usetab_he.png');
  ok('no page errors (Hebrew)', he.errors.length === 0, he.errors[0]?.slice(0, 200));
  await he.page.close();
}

// ================================================================== online (offline play)
if (want('online')) {
  const { page, errors } = await boot(`${DEV}&mode=online`.replace('nosave=1&', 'nosave=1&'), { clear: true });
  const o = await page.evaluate(async () => {
    const A = await import('/js/admindrop.js'), C = await import('/js/cheats.js');
    const code = C.enterCode(__g, '/drop exp potion'); // (the Codes field is not offered online; a /drop typed there anyway is nothing)
    // the chat's command handlers, on a stand-in chat and a server that answers is_admin
    const made = (admin) => { const cmds = new Map(), sys = []; const chat = { registerCommand: (n, f) => { cmds.set(n, f); return () => cmds.delete(n); }, system: (x, bad) => sys.push([x, !!bad]) }; const calls = []; const rt = { rpc: async (fn, a) => { calls.push(fn); if (fn === 'is_admin') return admin; if (fn === 'admin_unlock') return a.p_code === 'right' ? { ok: true } : { ok: false, error: 'WRONG_CODE', tries_left: 4 }; return null; } }; A.installAdminChat(chat, __g, rt); return { cmds, sys, calls }; };
    const N = made(false), n0 = __g.pickups.length, c0 = __g.hero.count('exp_potion');
    await N.cmds.get('drop')({ args: 'exp potion 2' });
    const refused = { sys: N.sys.slice(), dropped: __g.pickups.length - n0, calls: N.calls.slice() };
    await N.cmds.get('admin')({ args: 'wrong' }); const wrong = N.sys[N.sys.length - 1];
    await N.cmds.get('?')({}); const helpPlayer = N.sys.slice(-3).map((x) => x[0]), help = A.helpLines({ online: true, staff: true }); // (staff only: js/online/staffrole.js)
    const Y = made(true), n1 = __g.pickups.length;
    await Y.cmds.get('drop')({ args: 'exp potion 2' });
    const L = __g.pickups[__g.pickups.length - 1];
    return { code, refused, wrong, help, helpPlayer, admin: { sys: Y.sys, dropped: __g.pickups.length - n1, id: L?.id, n: L?.n, calls: Y.calls }, codes: !!document.querySelector('#pause .codes'), c0 };
  });
  ok('online: no cheat code /drop in the Codes path', !o.code.known, o.code);
  ok('online: not admin (the server says so): /drop is refused and drops nothing', o.refused.dropped === 0 && o.refused.calls.includes('is_admin') && o.refused.sys.some(([x, bad]) => bad && /admins only/.test(x)), o.refused);
  ok('online: a wrong /admin code is answered', o.wrong && /Wrong code/.test(o.wrong[0]), o.wrong);
  ok('online: /? lists /admin and /drop to staff; a player sees neither (tests/staff.mjs)', o.help.some((x) => /\/admin/.test(x)) && o.help.some((x) => /\/drop/.test(x)) && !o.helpPlayer.some((x) => /\/admin|\/drop/.test(x)), [o.help, o.helpPlayer]);
  ok('online: admin: /drop exp potion 2 drops a stack of 2 at her feet', o.admin.dropped === 1 && o.admin.id === 'exp_potion' && o.admin.n === 2 && /Dropped at your feet/.test(o.admin.sys[0]?.[0]), o.admin);
  await page.waitForFunction((c) => __g.hero.count('exp_potion') >= c + 2, o.c0, { timeout: 120000 }).catch(() => {});
  const r = await page.evaluate(async () => {
    const P = await import('/js/online/play.js');
    const d = __g.expPotion.drink(), left = __g.expPotion.left();
    const rec = __g.onlineRecord(), sv = P.onlineSave({ appearance: {}, world: JSON.parse(JSON.stringify(rec)), level: __g.hero.level, exp: __g.hero.exp, drachma: 0 }, []);
    return { d, left, inRec: rec?.flags?.expBoostEnd, inSave: sv.flags?.expBoostEnd, items: sv.hero.items.exp_potion || 0, now: Date.now() };
  });
  ok('online: drunk from the satchel: 30 min of x2', r.d && Math.abs(r.left - 1800) < 2, r);
  ok('online: its end (wall clock) rides the world save and comes back from it (onlineSave)', r.inRec > r.now + 1790e3 && r.inSave === r.inRec, r);
  await page.waitForFunction(() => document.querySelector('#bufftray .bt[data-id="exp_potion"] b'), null, { timeout: 30000 }).catch(() => {});
  await page.mouse.move(640, 120);
  await page.waitForFunction(() => document.querySelector('#bufftray .bt[data-id="exp_potion"]')?.style.backgroundImage, null, { timeout: 120000 }).catch(() => {});
  await sleep(500); await shot(page, 'online_buff_en.png');
  ok('no page errors (online)', errors.length === 0, errors[0]?.slice(0, 200));
}

console.log(`ADMIN DROP: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
