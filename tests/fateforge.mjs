// THE FATEFORGE (Roy 19.11; js/fateforge_rules.js, js/fateforge.js, catalog.js's upgraded ids, the alchemist's tab fusion.js /
// fateforge_ui.js). The spec's mandatory checks (refs/fateforge_v3 MD 8) that the game's side can hold:
//   rules  (node, no browser) the family matrix from the real registry (sword, bow, staff, wand, dagger: POWER only; helmet,
//          armour, cape: DEF / STATS; boots, wings: DEF / STATS / SPEED; arrows and the retired pairs: nothing); the neutral
//          threads do not bypass it; the thread of every target and type, its icon; the ids (13 slots, +12, a failure keeps
//          everything); POWER / DEF flow into the item's own numbers and the hero's, SPEED capped (8% an item, 12% worn), STATS
//          only online and only for job gear (its job's primary stat; balance.js JOB_STATS); an attempt in the campaign (success:
//          +1 and one bonus; failure: thread, fee and a slot, the item and its bonuses kept; an invalid one takes nothing); the
//          piece she wears stays worn; a save and a reload (and a plain old save) load the same; a +12 or a 0-slot item cannot go
//          on even with 50 Divine threads; the fusion never takes an upgraded piece; the server's family table is the registry's.
//   ui     the campaign booted in a browser (static server on PORT): the alchemist's window opens with Fusion as before and a
//          Fateforge tab; only the family's types are offered; the piece shows its +N and slots; an attempt runs from the button.
//          SHEET=<path.jpg>: one picture sheet of the tab (the delivery's screenshot).
//   node tests/fateforge.mjs [rules|ui]        Env: PORT (default 9781), SHEET
// Prints one line per check and "FATEFORGE: n passed, m failed"; exits 1 on any failure.
import { ok, tally, ROOT, serve, sleep } from './jobs_testkit.mjs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9781);
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);

if (want('rules')) {
  const stub = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  globalThis.localStorage ||= stub(); globalThis.location ||= { search: '', hash: '', href: 'http://localhost/' }; globalThis.window ||= globalThis;
  const R = await imp('js/fateforge_rules.js'), C = await imp('js/catalog.js'), W = await imp('js/weapons.js');
  (await imp('js/online/jobarms.js')).addJobCatalog();
  const FF = await imp('js/fateforge.js'), { Hero } = await imp('js/rpg.js'), B = await imp('js/online/balance.js');
  const fam = (id) => FF.classify(id)?.family || null, types = (id) => R.typesOf(fam(id)).join(',');
  const firstOf = (cat, f = () => true) => Object.values(C.BASES).find((d) => d.cat === cat && !d.retired && f(d))?.id;
  // 1-3: the family matrix
  for (const cat of ['sword1', 'axe2', 'spear2', 'bow', 'greatbow', 'staff', 'wand', 'dagger']) ok(`family: ${cat} -> POWER only`, types(firstOf(cat)) === 'power', firstOf(cat));
  for (const [cat, f] of [['helmet'], ['body'], ['shield'], ['charm'], ['focus'], ['wings', (d) => d.cape]]) ok(`family: ${cat}${f ? ' (cape)' : ''} -> DEF, STATS`, types(firstOf(cat, f)) === 'def,stats', firstOf(cat, f));
  for (const [cat, f] of [['boots'], ['wings', (d) => !d.cape]]) ok(`family: ${cat} -> DEF, STATS, SPEED`, types(firstOf(cat, f)) === 'def,stats,speed', firstOf(cat, f));
  ok('family: arrows, a retired pair, a potion, an unknown id -> none', !fam(firstOf('arrows')) && !fam(firstOf('dualSword', (d) => !d.staffOnly) || 'x') && !fam('potion_hp') && !fam('nonsense_item'));
  ok('family: by the catalog category, never the name (every base checked against CAT_FAMILY)', Object.values(C.BASES).every((d) => R.familyOfBase(d) === (R.CAT_FAMILY[d.cat] ? ((['dualSword', 'dualAxe', 'rogPair'].includes(d.cat) && !d.staffOnly) ? null : d.cat === 'wings' && d.cape ? 'other' : R.CAT_FAMILY[d.cat]) : null)));
  ok('family: every weapon category of the catalog (isWeaponType) is a weapon here, every other one is not', Object.keys(C.CATS).filter((c) => R.CAT_FAMILY[c] !== undefined).every((c) => (R.CAT_FAMILY[c] === 'weapon') === C.isWeaponType(c)));
  // 4: the neutral threads never bypass the family; the checks take nothing
  const base = { owned: true, defOk: true, statKey: 'str', threadCount: 99, coins: 1e9 };
  const st0 = R.ffState('x'), st3 = R.ffState('x:ff0PPP');
  ok('check: DEF / STATS / SPEED on a weapon refused at +1 and +4 (neutral thread)', ['def', 'stats', 'speed'].every((ty) => R.check({ ...base, family: 'weapon', st: st0, type: ty }).code === 'FF_TYPE_NOT_ALLOWED' && R.check({ ...base, family: 'weapon', st: st3, type: ty }).code === 'FF_TYPE_NOT_ALLOWED'));
  ok('check: POWER on gear, SPEED on a helmet / cape / armour refused', R.check({ ...base, family: 'other', st: st0, type: 'power' }).code === 'FF_TYPE_NOT_ALLOWED' && R.check({ ...base, family: 'other', st: st0, type: 'speed' }).code === 'FF_TYPE_NOT_ALLOWED' && R.check({ ...base, family: 'footwear', st: st0, type: 'power' }).code === 'FF_TYPE_NOT_ALLOWED');
  ok('check: weapon POWER at +1, +4, +5 and +12 takes the right thread', R.check({ ...base, family: 'weapon', st: st0, type: 'power' }).need === 'ff_thr_001' && R.check({ ...base, family: 'weapon', st: st3, type: 'power' }).need === 'ff_thr_002'
    && R.check({ ...base, family: 'weapon', st: R.ffState('x:ff0PPPP'), type: 'power' }).need === 'ff_thr_003' && R.check({ ...base, family: 'weapon', st: R.ffState('x:ff0PPPPPPPPPPP'), type: 'power' }).need === 'ff_thr_015');
  ok('check: a thread of another type at +5 refused (FF_WRONG_THREAD)', R.check({ ...base, family: 'footwear', st: R.ffState('x:ff0DDDD'), type: 'def', thread: 'ff_thr_005' }).code === 'FF_WRONG_THREAD');
  ok('check: no Defense of its own -> DEF refused; no stat -> STATS refused', R.check({ ...base, defOk: false, family: 'other', st: st0, type: 'def' }).code === 'FF_NO_DEF' && R.check({ ...base, statKey: null, family: 'other', st: st0, type: 'stats' }).code === 'FF_NO_STAT');
  ok('check: +12 and 0 slots refused even with 50 Divine threads', R.check({ ...base, threadCount: 50, family: 'weapon', st: R.ffState('x:ff0PPPPPPPPPPPP'), type: 'power' }).code === 'FF_MAX_LEVEL' && R.check({ ...base, threadCount: 50, family: 'weapon', st: R.ffState('x:ff2PPPPPPPPPPP'), type: 'power' }).code === 'FF_NO_SLOTS');
  ok('ids: 13 slots, +12 at most, a 14th letter or 13 + fails is no id', R.ffState('a').slots === 13 && R.ffSplit('a:ff1PPPPPPPPPPPP')?.slots === 0 && R.ffSplit('a:ff2PPPPPPPPPPPP') === null && R.ffSplit('a:ff0PPPPPPPPPPPPP') === null && R.ffSplit('a:ffdP') === null && R.ffSplit('a:ffd')?.slots === 0);
  ok('ids: max potential = min(12, level + slots)', R.maxPotential(R.ffState('a:ff1PPPPPPPPPP')) === 12 && R.maxPotential(R.ffState('a:ff3PPPPPPPPP')) === 10);
  // 12: the threads and their icons
  const { FF_ICONS } = await imp('js/fateforge_icons.js');
  ok('threads: 18, FF-THR-001..018, each an item with its icon', R.THREADS.length === 18 && R.THREADS.every((x, i) => x.design === `FF-THR-${String(i + 1).padStart(3, '0')}` && W.ITEMS[x.id]?.kind === 'fate' && /^data:image\/webp;base64,/.test(FF_ICONS[x.id]) && W.EXTRA_ICONS[x.id]?.() === FF_ICONS[x.id]));
  const csv = readFileSync('/mnt/project-files/serpents-oath/refs/fateforge_v3/tables/Fateforge_18_Threads_Mapping_v3.csv', 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
  ok('threads: tier and type of each as the spec\'s mapping table', csv.every((r) => { const x = R.THREADS.find((y) => y.design === r[0]); return x && x.tier === r[2] && (x.type || 'neutral') === r[3]; }), csv.length);
  ok('threads: threadFor every target 1-12 and type gives that tier\'s thread (neutral to +4)', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].every((tg) => R.FF_TYPES.every((ty) => { const x = R.THREAD_BY[R.threadFor(tg, ty)]; return x && tg >= x.min && tg <= x.max && (tg <= 4 ? x.type === null : x.type === ty); })));
  ok('chances as the spec (100 100 100 95 90 85 80 65 55 45 35 25)', JSON.stringify(R.FF_CHANCE.slice(1)) === JSON.stringify([1, 1, 1, .95, .9, .85, .8, .65, .55, .45, .35, .25]));
  // STATS: the job's primary stat, the same table as balance.js; only online
  ok('STATS: the job\'s primary stat is balance.js JOB_STATS primary', Object.entries(R.JOB_PRIMARY).every(([j, k]) => B.JOB_STATS[j]?.primary === k));
  const charm = firstOf('charm'), helm = firstOf('helmet', (d) => !d.job), wbow = firstOf('bow');
  ok('STATS: none in the campaign (no STR/DEX/INT/LUK there)', FF.classify(charm).statKey === null);
  FF.setStatsEngine(true);
  ok('STATS: online, a rogue\'s charm -> LUK; a job-less helmet -> none (rejected, not guessed)', FF.classify(charm).statKey === 'luk' && FF.classify(helm).statKey === null && FF.classify(wbow).statKey === null);
  FF.setStatsEngine(false);
  // 7/8: the numbers
  const sw = 'set_argive_sword1@37^e', d0 = W.itemOf(sw), d4 = W.itemOf(sw + ':ff1PPPP');
  ok('POWER: +1..+4 add 0.4+0.4+0.4+0.6 = 1.8% of the weapon\'s own Power (additive)', Math.abs(d4.dmg - Math.round(d0.dmg * 1.018 * 10) / 10) < 1e-9 && d4.name.en.endsWith(' +4') && d4.ff.slots === 8, [d0.dmg, d4.dmg]);
  const bt = 'set_argive_boots@37', b0 = W.itemOf(bt), b4 = W.itemOf(bt + ':ff0DDV');
  ok('DEF: a percentage of the piece\'s own Defense (0.6% + 0.6%)', Math.abs(b4.bonus.guard - b0.bonus.guard * 1.012) < 1e-6 && b4.ffSpeed === 0.004, [b0.bonus.guard, b4.bonus.guard]);
  ok('mixed: boots DEF + STATS + SPEED + DEF keep all four (history in the id)', R.ffHistory('DSVD').map((h) => h.type).join() === 'def,stats,speed,def' && W.itemOf(bt + ':ff0DSVD').ff.n.def === 2 && W.itemOf(bt + ':ff0DSVD').ffStats.str === 1);
  ok('SPEED: at most 8% from one item', R.ffSums('VVVVVVVVVVVV').speed <= R.SPEED_CAP_ITEM);
  ok('an upgraded id stays out of the enumerable tables (shops, drops)', !Object.keys(W.WEAPONS).includes(sw + ':ff1PPPP') && W.gradeOf(sw + ':ff1PPPP') === 1 && W.baseOf(sw + ':ff1PPPP') === 'set_argive_sword1@37' && C.catOf(sw + ':ff1PPPP') === 'sword1');
  // a hero: the campaign's attempt
  const coins = 1e6, mk = (d) => new Hero({ level: 60, weapon: sw, weapons: [sw], gearOwned: [bt, 'set_argive_wings@37'], gear: { feet: bt }, items: { drachma: coins, ff_thr_001: 3, ff_thr_002: 2, ff_thr_015: 50 }, ...d });
  const H = mk(), g = { hero: H, player: { equip() {}, wearGear() {} }, syncHud() {}, autosave() {} }, F = new FF.Fateforge(g);
  const pw0 = H.W.dmg, inv = await F.attempt(sw, 'def');
  ok('invalid attempt (DEF on a sword) takes nothing', !inv.ok && inv.code === 'FF_TYPE_NOT_ALLOWED' && H.count('ff_thr_001') === 3 && H.count('drachma') === coins && H.weapon === sw);
  const rnd = Math.random; Math.random = () => 0.5; // (+1 is 100%)
  const r1 = await F.attempt(sw, 'power'); Math.random = rnd;
  ok('success: +1, one POWER bonus, one thread and the fee taken, still in her hand', r1.ok && r1.success && H.weapon === sw + ':ff0P' && H.weapons.includes(sw + ':ff0P') && !H.weapons.includes(sw) && H.count('ff_thr_001') === 2 && H.count('drachma') === coins - R.feeAt(1) && H.W.dmg > pw0, [pw0, H.W.dmg]);
  // a failure (forced): at +3 -> +4 (95%)
  H.weapons = H.weapons.map((x) => (x === sw + ':ff0P' ? sw + ':ff0PPP' : x)); H.weapon = sw + ':ff0PPP';
  Math.random = () => 0.99; const before = H.W.dmg, r4 = await F.attempt(sw + ':ff0PPP', 'power'); Math.random = rnd;
  ok('failure: the thread, the fee and one slot burnt; level, bonuses and the item kept', r4.ok && !r4.success && H.weapon === sw + ':ff1PPP' && H.W.dmg === before && H.count('ff_thr_002') === 1 && R.ffState(H.weapon).slots === 9, [H.weapon]);
  // the boots worn: a DEF upgrade keeps them worn and raises her guard
  const g0 = H.stats.guard; Math.random = () => 0; await F.attempt(bt, 'def'); Math.random = rnd;
  ok('a worn piece upgraded stays worn; her guard rises', H.gear.feet === bt + ':ff0D' && H.gearOwned.includes(bt + ':ff0D') && H.stats.guard > g0, [g0, H.stats.guard]);
  // SPEED cap worn: boots and wings at their best
  { const wingId = Object.values(C.BASES).find((d) => d.cat === 'wings' && !d.cape).id, bootId = bt;
    const Hc = new Hero({ level: 300, gearOwned: [bootId + ':ff0VVVVVVVVVVVV', wingId + ':ff0VVVVVVVVVVVV', bootId, wingId], gear: {}, items: {} });
    Hc.noLocks = true; Hc.wear(bootId, 'feet'); Hc.wear(wingId, 'back'); const s0 = Hc.stats.speed;
    Hc.wear(bootId + ':ff0VVVVVVVVVVVV', 'feet'); Hc.wear(wingId + ':ff0VVVVVVVVVVVV', 'back'); const s1 = Hc.stats.speed;
    ok('SPEED: boots + wings at +12 SPEED add at most 12% move speed together', s1 > s0 && s1 - s0 <= R.SPEED_CAP_WORN / 100 + 1e-9, [s0, s1]); }
  // save and reload, and a plain old save
  const H2 = new Hero(JSON.parse(JSON.stringify(H.toJSON())));
  ok('a save and a reload keep the upgraded ids worn, owned and their numbers', H2.weapon === H.weapon && H2.gear.feet === H.gear.feet && H2.W.dmg === H.W.dmg && Math.abs(H2.stats.guard - H.stats.guard) < 1e-12);
  const old = { level: 30, weapon: sw, weapons: [sw], gearOwned: [bt], gear: { feet: bt }, spare: { [sw]: 2 }, items: { drachma: 5 } }, Ho = new Hero(JSON.parse(JSON.stringify(old)));
  ok('an old save (no upgrades) loads as before', Ho.weapon === sw && Ho.copies(sw) === 3 && Ho.gear.feet === bt && JSON.stringify(Ho.toJSON().weapons) === JSON.stringify([sw]));
  // copies: a spare goes first, the one she holds is the one upgraded
  const Hk = new Hero({ level: 60, weapon: sw, weapons: [sw], spare: { [sw]: 2 }, items: { drachma: 1e5, ff_thr_001: 1 } }), Fk = new FF.Fateforge({ hero: Hk, player: {} });
  await Fk.attempt(sw, 'power');
  ok('three copies, one upgraded: two plain copies left, the upgraded one in her hand', Hk.copies(sw) === 2 && Hk.copies(sw + ':ff0P') === 1 && Hk.weapon === sw + ':ff0P');
  // fusion never takes an upgraded piece
  const { Fusion } = await imp('js/fusion.js'), Hf = new Hero({ level: 60, weapons: [sw + ':ff0P'], spare: { [sw + ':ff0P']: 2 }, weapon: sw + ':ff0P', items: { drachma: 1e6 } });
  const fu = new Fusion({ hero: Hf });
  ok('fusion: an upgraded piece is never offered or fused', !fu.list().some((x) => x.id.includes(':ff')) && fu.fuse(sw + ':ff0P') === null);
  // the server's family table is the registry's (tools/fateforge_bases.mjs)
  const { ffBaseRows } = await imp('tools/fateforge_bases.mjs'), rows = await ffBaseRows();
  const mig = readFileSync(path.join(ROOT, 'server/supabase/migrations/20261227100000_fateforge.sql'), 'utf8');
  const sqlRows = [...mig.slice(mig.indexOf('-- ff_bases:begin'), mig.indexOf('-- ff_bases:end')).matchAll(/\('([A-Za-z0-9_]+)', '([a-z]+)', (true|false), (?:'([a-z]+)'|null)\)/g)].map((m) => [m[1], m[2], m[3] === 'true', m[4] || null]);
  const gameRows = rows.map((r) => [r.id, r.family, r.defOk, r.job]);
  ok('server: private.ff_bases is exactly the registry\'s families', JSON.stringify(sqlRows) === JSON.stringify(gameRows), [sqlRows.length, gameRows.length]);
  ok('server: the longest upgraded id fits private.item_id_ok (80)', Math.max(...rows.map((r) => (r.id + '@300^l:ffcPPPPPPPPPPPP.0123abcd').length)) <= 80, Math.max(...rows.map((r) => r.id.length)));
}

if (want('ui')) {
  // one small page, no /dev/shm (the shared machine's memory rule); otherwise as jobs_testkit.mjs browserUp
  const { chromium } = await import(process.env.PW_CORE || '/opt/node-tools/node_modules/playwright-core/index.mjs');
  const srv = await serve(ROOT, PORT), browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(`http://localhost:${PORT}/index.html?play=1&lang=en&nohow=1&nosave=1&lvl=60`, { timeout: 600000 });
    await page.waitForFunction(() => window.__g?.hero && __g.fusion && __g.fateforge && !document.getElementById('loading'), null, { timeout: 600000, polling: 1000 });
    const sw = 'set_argive_sword1@37^e', bt = 'set_argive_boots@37';
    await page.evaluate(({ sw, bt }) => { const g = __g, H = g.hero; H.addWeapon(sw); H.addGear(bt); H.addGear(bt + ':ff1DVD'); H.wear(bt + ':ff1DVD', 'feet'); for (const [id, n] of [['ff_thr_001', 6], ['ff_thr_002', 4], ['ff_thr_005', 2], ['drachma', 20000]]) H.addItem(id, n); }, { sw, bt });
    await page.evaluate(() => { __g.fusion.open(null); });
    await page.waitForSelector('.fusion .ff-tab', { timeout: 60000 });
    const fuseFirst = await page.evaluate(() => document.querySelector('.ff-tab.on')?.dataset.tab);
    ok('ui: the alchemist\'s window opens on Fusion, with a Fateforge tab', fuseFirst === 'fuse');
    await page.click('.ff-tab[data-tab="ff"]'); await page.waitForSelector('.ff-list', { timeout: 30000 });
    await page.evaluate((id) => document.querySelector(`.offer[data-ff="${id}"]`)?.click(), sw); await sleep(300);
    const wTypes = await page.$$eval('.ff-type', (b) => b.map((x) => x.dataset.type));
    ok('ui: a sword offers POWER only', JSON.stringify(wTypes) === '["power"]', wTypes);
    await page.evaluate((id) => document.querySelector(`.offer[data-ff="${id}"]`)?.click(), bt + ':ff1DVD'); await sleep(300);
    const bTypes = await page.$$eval('.ff-type', (b) => b.map((x) => x.dataset.type + (x.disabled ? '(off)' : '')));
    ok('ui: boots offer DEF, STATS (greyed in the campaign), SPEED', JSON.stringify(bTypes) === '["def","stats(off)","speed"]', bTypes);
    await page.click('.ff-type[data-type="speed"]'); await sleep(200);
    const slotsTxt = await page.$eval('.ff-head', (e) => e.textContent);
    ok('ui: the piece shows its +N, slots and best possible', /\+3/.test(slotsTxt) && /9\/13/.test(slotsTxt) && /\+12/.test(slotsTxt), slotsTxt.replace(/\s+/g, ' '));
    if (process.env.SHEET) { // (the picture waits for the icons: they come from an idle-time queue, weapons.js iconFor)
      await page.evaluate(async (ids) => { const W = await import('/js/weapons.js'); await Promise.all(ids.map((id) => W.iconFor(id))); }, ['ff_thr_001', 'ff_thr_002', 'ff_thr_003', 'drachma', bt, bt + ':ff1DVD', sw]);
      await page.click('.ff-type[data-type="def"]'); await sleep(100); await page.click('.ff-type[data-type="speed"]'); await sleep(300);
      await page.screenshot({ path: process.env.SHEET.replace(/\.jpg$/, '_a.png') });
    }
    if (process.env.SHEET) { await page.evaluate(() => document.querySelector('.ff-plan')?.scrollIntoView({ block: 'start' })); await sleep(200); await page.screenshot({ path: process.env.SHEET.replace(/\.jpg$/, '_p.png') }); }
    await page.evaluate(() => { Math.random = () => 0.01; }); // (the roll here is the campaign's: a sure success for the picture)
    await page.click('.ff-go'); await page.waitForSelector('.ff-done', { timeout: 30000 });
    const res = await page.evaluate(() => ({ worn: __g.hero.gear.feet, t: document.querySelector('.ff-done')?.textContent }));
    ok('ui: the Upgrade button runs the attempt; the worn boots are now +4', res.worn === 'set_argive_boots@37:ff1DVDV', res);
    if (process.env.SHEET) await page.screenshot({ path: process.env.SHEET.replace(/\.jpg$/, '_b.png') });
    ok('ui: no page errors', errs.length === 0, errs.slice(0, 3));
  } finally { await browser.close(); srv.close(); }
}

const { pass, fail } = tally();
console.log(`FATEFORGE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
