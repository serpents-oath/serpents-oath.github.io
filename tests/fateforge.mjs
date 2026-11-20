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
//   Roy 20.11 (fateforge sources): the campaign has NO Fateforge (an attempt or a recipe there: FF_CAMPAIGN, nothing taken; the
//          alchemist's window has no tabs; old saves with threads / upgraded pieces still load); an upgraded piece sells to an NPC
//          at exactly its plain piece's price (shops.js sellList, online x1.5 alike); recipes 03-05 (inputs, same type, the
//          catalysts, 100%), the two catalysts as items with their icons; rollSource's bands; the thread items say the craft
//          is sure and the upgrade chance separate. The attempt rules above run with the forge opened for the test
//          (Fateforge.available: the online dev start's local roll). The ui part runs the ONLINE dev start (?mode=online).
//   sim    (node, no browser; Roy 20.11 "Divine must be super rare", ~3 months for an active player) a seeded Monte-Carlo of the
//          whole chain (every source, recipes 01-05, the catalysts, the direct Divine): P10/P50/P90 days, active and casual.
//   node tests/fateforge.mjs [rules|sim|ui]        Env: PORT (default 9781), SHEET
// Prints one line per check and "FATEFORGE: n passed, m failed"; exits 1 on any failure.
import { ok, tally, ROOT, serve, sleep, noDraw } from './jobs_testkit.mjs';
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
  // Roy 20.11: the campaign has no Fateforge: an attempt or a recipe is refused and takes nothing
  const snapH = () => JSON.stringify(H.toJSON());
  const h0 = snapH(), ca = await F.attempt(sw, 'power'), cc = await F.craft('FF-CRAFT-01', null);
  ok('campaign: the Fateforge is off (attempt and recipe: FF_CAMPAIGN), nothing taken', !FF.ffAvailable() && !ca.ok && ca.code === 'FF_CAMPAIGN' && cc.code === 'FF_CAMPAIGN' && snapH() === h0);
  F.available = () => true; // (the rules below: the forge opened, as the online dev start's local roll)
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
  const Hk = new Hero({ level: 60, weapon: sw, weapons: [sw], spare: { [sw]: 2 }, items: { drachma: 1e5, ff_thr_001: 1 } }), Fk = new FF.Fateforge({ hero: Hk, player: {} }); Fk.available = () => true;
  await Fk.attempt(sw, 'power');
  ok('three copies, one upgraded: two plain copies left, the upgraded one in her hand', Hk.copies(sw) === 2 && Hk.copies(sw + ':ff0P') === 1 && Hk.weapon === sw + ':ff0P');
  // fusion never takes an upgraded piece
  const { Fusion } = await imp('js/fusion.js'), Hf = new Hero({ level: 60, weapons: [sw + ':ff0P'], spare: { [sw + ':ff0P']: 2 }, weapon: sw + ':ff0P', items: { drachma: 1e6 } });
  const fu = new Fusion({ hero: Hf });
  ok('fusion: an upgraded piece is never offered or fused', !fu.list().some((x) => x.id.includes(':ff')) && fu.fuse(sw + ':ff0P') === null);
  // Roy 20.11: an upgraded piece sells to an NPC at exactly its plain piece's price (the campaign's and online's x1.5 alike)
  { const { Shops } = await imp('js/shops.js'), dW = globalThis.document; globalThis.document = undefined;
    const Hs = new Hero({ level: 60, weapons: [sw, sw + ':ff1PPPP', sw + ':ff0PPPPPPPPPPPP.0123abcd'], gearOwned: [bt, bt + ':ff0DDV', bt + ':ff2DSVD'], items: {} });
    const L1 = new Shops({ hero: Hs, flags: {}, quests: { act: {} } }).sellList(60), each = (id) => L1.find((e) => e.id === id)?.each;
    ok('sell: an upgraded weapon / boots sell for exactly the plain piece\'s price (+4, +12, +4 with fails)', each(sw) > 0 && each(sw + ':ff1PPPP') === each(sw) && each(sw + ':ff0PPPPPPPPPPPP.0123abcd') === each(sw)
      && each(bt) > 0 && each(bt + ':ff0DDV') === each(bt) && each(bt + ':ff2DSVD') === each(bt), L1.map((e) => [e.id, e.each]));
    globalThis.document = dW; }
  // recipes 03-05, the catalysts, the roll
  ok('catalysts: Forge Ember and Moirai Splinter are items (kind fate, stackable) with their icons', R.MATS.every((m) => W.ITEMS[m.id]?.kind === 'fate' && W.ITEMS[m.id].stack && /^data:image\/webp;base64,/.test(FF_ICONS[m.id]) && W.EXTRA_ICONS[m.id]?.() === FF_ICONS[m.id])
    && W.ITEMS.ff_mat_emb.name.en === 'Forge Ember' && W.ITEMS.ff_mat_mor.name.en === 'Moirai Splinter');
  ok('the words: thread and catalyst items say spinning is 100% and the gear\'s upgrade chance is separate', ['ff_thr_001', 'ff_thr_011', 'ff_mat_emb'].every((id) => /100%/.test(W.ITEMS[id].desc.en) && /separate chance/.test(W.ITEMS[id].desc.en) && /100%/.test(W.ITEMS[id].desc.he)));
  const rec = (id) => R.RECIPES.find((x) => x.id === id);
  ok('recipes 03-05: 3 Woven + 2 Ember -> Tempered, 3 Tempered + 4 Ember -> Mythic, 2 Mythic + 30 Splinter + 16 Ember -> Divine, each of ONE type', JSON.stringify(R.recipeIns(rec('FF-CRAFT-03'), 'def')) === '[["ff_thr_004",3],["ff_mat_emb",2]]' && R.recipeOut(rec('FF-CRAFT-03'), 'def') === 'ff_thr_008'
    && JSON.stringify(R.recipeIns(rec('FF-CRAFT-04'), 'speed')) === '[["ff_thr_009",3],["ff_mat_emb",4]]' && R.recipeOut(rec('FF-CRAFT-04'), 'speed') === 'ff_thr_013'
    && JSON.stringify(R.recipeIns(rec('FF-CRAFT-05'), 'power')) === '[["ff_thr_011",2],["ff_mat_mor",30],["ff_mat_emb",16]]' && R.recipeOut(rec('FF-CRAFT-05'), 'power') === 'ff_thr_015' && R.recipeIns(rec('FF-CRAFT-05'), 'luck') === null);
  { const Hr = new Hero({ level: 200, items: { drachma: 1e5, ff_thr_011: 1, ff_thr_014: 1, ff_mat_mor: 30, ff_mat_emb: 16 } }), Fr = new FF.Fateforge({ hero: Hr, player: {} }); Fr.available = () => true;
    const mix = await Fr.craft('FF-CRAFT-05', 'power');
    Hr.addItem('ff_thr_011', 1); Hr.addItem('ff_mat_emb', -1); const noMat = await Fr.craft('FF-CRAFT-05', 'power');
    Hr.addItem('ff_mat_emb', 1); const okc = await Fr.craft('FF-CRAFT-05', 'power');
    ok('craft: a Mythic POWER and a Mythic STATS never make a Divine (FF_NO_THREAD); 15 Embers: FF_NO_MAT; the full set: a Divine POWER, every input and the fee taken', mix.code === 'FF_NO_THREAD' && noMat.code === 'FF_NO_MAT'
      && okc.ok && okc.out === 'ff_thr_015' && Hr.count('ff_thr_015') === 1 && Hr.count('ff_thr_011') === 0 && Hr.count('ff_mat_mor') === 0 && Hr.count('ff_mat_emb') === 0 && Hr.count('ff_thr_014') === 1 && Hr.count('drachma') === 1e5 - 8000, [mix.code, noMat.code, okc]); }
  ok('rollSource: one claim gives one thread at most, from the rarest band up; the island gives Frayed only', R.rollSource('endgame', 0.00005, 0.9) === 'ff_thr_018' && R.rollSource('endgame', 0.0002, 0.9) === 'ff_thr_014' && R.rollSource('endgame', 0.0035, 0.1) === 'ff_thr_011' && R.rollSource('endgame', 0.5, 0) === null
    && R.rollSource('kill', 0.0005, 0) === 'ff_thr_002' && R.rollSource('kill', 0.0095, 0) === 'ff_thr_001' && R.rollSource('kill', 0.0105, 0) === null && R.rollSource('kill', 0.0005, 0, { isle: true }) === null && R.rollSource('kill', 0.0095, 0, { isle: true }) === 'ff_thr_001');
  // the server's family table is the registry's (tools/fateforge_bases.mjs)
  const { ffBaseRows } = await imp('tools/fateforge_bases.mjs'), rows = await ffBaseRows();
  const mig = readFileSync(path.join(ROOT, 'server/supabase/migrations/20261228100000_fateforge.sql'), 'utf8');
  const sqlRows = [...mig.slice(mig.indexOf('-- ff_bases:begin'), mig.indexOf('-- ff_bases:end')).matchAll(/\('([A-Za-z0-9_]+)', '([a-z]+)', (true|false), (?:'([a-z]+)'|null)\)/g)].map((m) => [m[1], m[2], m[3] === 'true', m[4] || null]);
  const gameRows = rows.map((r) => [r.id, r.family, r.defOk, r.job]);
  ok('server: private.ff_bases is exactly the registry\'s families', JSON.stringify(sqlRows) === JSON.stringify(gameRows), [sqlRows.length, gameRows.length]);
  ok('server: the longest upgraded id fits private.item_id_ok (80)', Math.max(...rows.map((r) => (r.id + '@300^l:ffcPPPPPPPPPPPP.0123abcd').length)) <= 80, Math.max(...rows.map((r) => r.id.length)));
}

if (want('sim')) {
  // Roy 20.11 ("no way a player reaches DIVINE within 6 days; it must be super rare"; then: an ACTIVE player about 3 MONTHS on
  // average for one Divine thread). A seeded Monte-Carlo of the whole chain with the game's own tables (SOURCES, rollSource,
  // CATALYSTS, rollCatalysts, RECIPES): every day her kills and elites (Poisson counts of each tier), her mid-tier claims and her
  // endgame claims (each rolled by rollSource, the catalysts by rollCatalysts); then she spins: 5 Frayed -> Unspun, 4 Unspun ->
  // a Woven of the type she is furthest in, and in every type 3 Woven + 2 Embers -> Tempered, 3 Tempered + 4 Embers -> Mythic
  // until that type has 2 Mythic; done on the day she holds a Divine (a direct drop) or 2 Mythic of one type + 30 Splinters + 16
  // Embers (FF-CRAFT-05). Any type counts; fees and trading left out (drachmas are no gate at the endgame).
  //   active: 15 endgame claims, 2 mid-tier claims, 1200 kills, 40 elites a day; casual: 3, 1, 300, 10.
  const R = await imp('js/fateforge_rules.js');
  const need = (id, w) => R.RECIPES.find((x) => x.id === id).ins.find(([k]) => k === w)[1];
  const N3W = need('FF-CRAFT-03', 'woven'), N3E = need('FF-CRAFT-03', R.EMBER), N4T = need('FF-CRAFT-04', 'tempered'), N4E = need('FF-CRAFT-04', R.EMBER);
  const N5M = need('FF-CRAFT-05', 'mythic'), N5S = need('FF-CRAFT-05', R.SPLINTER), N5E = need('FF-CRAFT-05', R.EMBER);
  const N1 = R.RECIPES.find((x) => x.id === 'FF-CRAFT-01').n, N2 = R.RECIPES.find((x) => x.id === 'FF-CRAFT-02').n;
  const TY = { power: 0, def: 1, speed: 2, stats: 3 };
  const sim = (P, trials, seed) => {
    let s = seed >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const pois = (l) => { let n = 0; const L = Math.exp(-l); let p = 1; for (;;) { p *= rnd(); if (p <= L) return n; n++; } };
    const out = [];
    for (let tr = 0; tr < trials; tr++) {
      const H = { woven: [0, 0, 0, 0], tempered: [0, 0, 0, 0], mythic: [0, 0, 0, 0] }; let f = 0, u = 0, e = 0, sp = 0, got = false, d = 0;
      const add = (id) => { const T = R.THREAD_BY[id]; if (!T) return; if (T.tier === 'divine') got = true; else if (T.tier === 'frayed') f++; else if (T.tier === 'unspun') u++; else H[T.tier][TY[T.type]]++; };
      const typed = (tier) => R.THREADS.find((x) => x.tier === tier && x.type === R.FF_TYPES[Math.floor(rnd() * 4)])?.id;
      while (!got && d < 20000) {
        d++;
        for (const [cls, n] of [['kill', P.kills], ['elite', P.elites]]) for (const [tier, p] of Object.entries(R.SOURCES[cls])) for (let k = pois(n * p); k--;) add(tier === 'frayed' ? 'ff_thr_001' : tier === 'unspun' ? 'ff_thr_002' : typed(tier));
        for (let k = 0; k < P.mid; k++) add(R.rollSource('mid', rnd(), rnd()));
        for (let k = 0; k < P.end; k++) { add(R.rollSource('endgame', rnd(), rnd())); for (const [id, n] of R.rollCatalysts([rnd(), rnd()])) { if (id === R.EMBER) e += n; else sp += n; } }
        if (got) break;
        while (f >= N1) { f -= N1; u++; }
        const prog = (i) => H.mythic[i] * N4T * N3W + H.tempered[i] * N3W + H.woven[i];
        let best = 0; for (let i = 1; i < 4; i++) if (prog(i) > prog(best)) best = i;
        while (u >= N2) { u -= N2; H.woven[best]++; }
        for (let i = 0; i < 4; i++) for (;;) {
          if (H.mythic[i] >= N5M) break;
          if (H.tempered[i] >= N4T && e >= N4E) { H.tempered[i] -= N4T; e -= N4E; H.mythic[i]++; continue; }
          if (H.woven[i] >= N3W && e >= N3E && H.tempered[i] < N4T) { H.woven[i] -= N3W; e -= N3E; H.tempered[i]++; continue; }
          break;
        }
        if (H.mythic.some((m) => m >= N5M) && sp >= N5S && e >= N5E) got = true;
      }
      out.push(d);
    }
    out.sort((a, b) => a - b); const q = (x) => out[Math.floor(x * (out.length - 1))];
    return { p10: q(0.1), p50: q(0.5), p90: q(0.9) };
  };
  const act = sim({ end: 15, mid: 2, kills: 1200, elites: 40 }, 2000, 1), cas = sim({ end: 3, mid: 1, kills: 300, elites: 10 }, 1000, 2);
  const directMedian = Math.log(2) / (15 * R.SOURCES.endgame.divine); // (days: the direct drop alone, 15 claims a day)
  console.log(`  sim: active P10/P50/P90 ${act.p10}/${act.p50}/${act.p90} days; casual ${cas.p10}/${cas.p50}/${cas.p90}; the direct Divine alone (active): median ${Math.round(directMedian)} days`);
  ok('sim: an ACTIVE player (15 endgame claims a day + hunting) needs about 3 months for one Divine (median 75-110 days)', act.p50 >= 75 && act.p50 <= 110, act);
  ok('sim: even a lucky active player needs over 6 weeks (P10 >= 45 days); a casual one (3 claims a day) far longer (median >= 3x)', act.p10 >= 45 && cas.p50 >= 3 * act.p50, [act, cas]);
  ok('sim: the direct Divine drop alone has a median well beyond 3 months for an active player (>= 1 year)', directMedian >= 365, Math.round(directMedian));
  ok('the catalysts are chance drops now (none guaranteed): Splinter rarer than Ember; Mythic halved (endgame 0.9%, mid 0.2%)', R.CATALYSTS.every(([, n, p]) => n === 1 && p > 0 && p < 1)
    && R.CATALYSTS.find(([id]) => id === R.SPLINTER)[2] < R.CATALYSTS.find(([id]) => id === R.EMBER)[2] && R.SOURCES.endgame.mythic === 0.009 && R.SOURCES.mid.mythic === 0.002);
}

if (want('ui')) {
  // one small page, no /dev/shm (the shared machine's memory rule); otherwise as jobs_testkit.mjs browserUp
  const { chromium } = await import(process.env.PW_CORE || '/opt/node-tools/node_modules/playwright-core/index.mjs');
  const srv = await serve(ROOT, PORT), browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    // Roy 20.11 (faster tests): the checks read the window's DOM and the rules, not the picture, so the 3D draw is skipped (a
    // drawn frame takes ~0.5 s here and every click waits for one). SHEET (the pictures) or NODRAW=0 keeps the draw
    const fast = (page) => (process.env.SHEET || process.env.NODRAW === '0' ? null : noDraw(page));
    // Roy 20.11: the campaign's alchemist has no Fateforge; first a look at it, then the online dev start (no character: the
    // local roll stands in for the server's)
    await page.goto(`http://localhost:${PORT}/index.html?play=1&lang=en&nohow=1&nosave=1&lvl=60`, { timeout: 600000 });
    await page.waitForFunction(() => window.__g?.hero && __g.fusion && __g.fateforge && !document.getElementById('loading'), null, { timeout: 600000, polling: 100 });
    await fast(page);
    await page.evaluate(() => { __g.fusion.open(null); }); await page.waitForSelector('.fusion', { timeout: 60000 }); await sleep(400);
    const camp = await page.evaluate(() => ({ tabs: document.querySelectorAll('.fusion .ff-tab').length, avail: __g.fateforge.available() }));
    ok('ui: campaign: the alchemist\'s window has no Fateforge tab (Fusion only)', camp.tabs === 0 && camp.avail === false, camp);
    await page.goto(`http://localhost:${PORT}/index.html?play=1&lang=en&nohow=1&nosave=1&lvl=60&mode=online`, { timeout: 600000 });
    await page.waitForFunction(() => window.__g?.hero && __g.fusion && __g.fateforge && !document.getElementById('loading'), null, { timeout: 600000, polling: 100 });
    await fast(page);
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
    // Roy 20.11: recipes 03-05 with the catalysts; a craft is sure (100%); a thread drop into the satchel (g.ffLoot, online)
    await page.click('.ff-ok'); await page.waitForSelector('.ff-recs', { timeout: 30000 });
    await page.evaluate(() => { const H = __g.hero; for (const [id, n] of [['ff_thr_003', 3], ['ff_mat_emb', 18], ['ff_mat_mor', 30], ['ff_thr_011', 1]]) H.addItem(id, n); });
    await page.click('.ff-ctype[data-ctype="power"]'); await sleep(300);
    const recs = await page.$$eval('.ff-rec', (r) => r.map((x) => [x.querySelector('.ff-make').dataset.rec, !x.querySelector('.ff-make').disabled, x.querySelector('.ff-sure')?.textContent]));
    ok('ui: five recipes, each "100% success"; 03 can be spun (3 Woven POWER + Embers), 05 cannot (1 Mythic of 2)', recs.length === 5 && recs.every((r) => r[2] === '100% success') && recs[2][1] === true && recs[4][1] === false, recs);
    const note = await page.$eval('.ff-note', (e) => e.textContent), lab = await page.$$eval('.ff-plan .fz-row span', (e) => e.map((x) => x.textContent));
    ok('ui: the words: spinning is sure, the gear\'s upgrade chance is separate (and labelled so)', /100%/.test(note) && /upgrade chance/.test(note) && lab.includes('Upgrade chance'), [note, lab]);
    if (process.env.SHEET) {
      await page.evaluate(async (ids) => { const W = await import('/js/weapons.js'); await Promise.all(ids.map((id) => W.iconFor(id))); }, ['ff_thr_004', 'ff_thr_005', 'ff_thr_006', 'ff_thr_007', 'ff_thr_011', 'ff_thr_015', 'ff_mat_emb', 'ff_mat_mor']);
      await page.click('.ff-ctype[data-ctype="def"]'); await sleep(100); await page.click('.ff-ctype[data-ctype="power"]'); await sleep(300);
      await page.evaluate(() => document.querySelector('.ff-craft')?.scrollIntoView({ block: 'start' })); await sleep(300);
      await page.screenshot({ path: process.env.SHEET.replace(/\.jpg$/, '_c.png') });
    }
    await page.click('.ff-make[data-rec="FF-CRAFT-03"]'); await sleep(600);
    const after = await page.evaluate(() => ({ t: __g.hero.count('ff_thr_007'), w: __g.hero.count('ff_thr_003'), e: __g.hero.count('ff_mat_emb') }));
    ok('ui: Spin on 03: 3 Woven POWER + 2 Embers became a Tempered POWER', after.t === 1 && after.w === 0 && after.e === 16, after);
    await page.evaluate(() => __g.fusion.close?.() || document.querySelector('.fusion .close')?.click()); await sleep(400);
    const drop = await page.evaluate(async () => { const H = __g.hero, n0 = H.count('ff_thr_008'); const k = await __g.ffLoot.apply([{ id: 777, source: 'elite', items: [['ff_thr_008', 1]] }]);
      const k2 = await __g.ffLoot.apply([{ id: 777, source: 'elite', items: [['ff_thr_008', 1]] }]); return { got: H.count('ff_thr_008') - n0, k, k2, flags: __g.flags.ffDrops }; });
    ok('ui: a thread drop the server rolled goes into the satchel once (the same drop id twice: once)', drop.got === 1 && drop.flags.includes(777), drop);
    if (process.env.SHEET) { await sleep(500); await page.screenshot({ path: process.env.SHEET.replace(/\.jpg$/, '_d.png') }); }
    ok('ui: no page errors', errs.length === 0, errs.slice(0, 3));
  } finally { await browser.close(); srv.close(); }
}

const { pass, fail } = tally();
console.log(`FATEFORGE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
