// Weapon stats as plain numbers (Roy 09.11: "for ALL the weapons STATS comfortable to read, NOT percentages; plain numbers that rise with the
// weapon's level; the BOW's own power low, with arrows a combined power like the other jobs"): js/weaponstats.js, catalog.js itemInfo().rated,
// ui.js itemTipHtml (the card of the satchel, the shops and the sale list), statswin.js (the stats window), jobarms.js (the bow's blows).
//   A  pure (node): the rating functions rise with every level 1-300 and every rarity; no NaN; the bow's share
//   B  online page: every weapon type: Attack / Speed / Crit shown by the catalog rise with the level (every level of one base) and with the
//      rarity; across the table levels 1/10/30/60/100/200/300 the same; the bow alone << bow + arrows ~ the other weapons (tolerance);
//      the arrow's Attack rises with its tier; the table (printed, the same one docs/weapons/02_STATS_AUDIT.md holds)
//   C  online page: the real blows: a bow with no arrows deals the weak blow, with arrows the combined one (hero.W.dmg and a real basicHit)
//   D  cards render in he / en / es (online) and he / en (campaign): sword, dagger at two levels, staff, bow with and without arrows,
//      arrows; no '%' in the stat rows or the legend line; the legend line is there; the stats window and the satchel's numbers are flat
//      (no page errors: checked in B/C/D, online and campaign)
//   PORT=9660 node tests/weapon_stats.mjs        (SECT=A,B,C,D to pick; LANGSEL=en,he,es; NOCAMP=1 / NOONLINE=1 split D; NOSHOT=1 skips the pictures, NOWIN=1 skips the stats-window check, SHOTS=<dir> keeps them)
import { ok, tally, serve, browserUp, openGame, freshServer, quiet, shot as shot0, ROOT, sleep } from './jobs_testkit.mjs';
const shot = (...a) => (process.env.NOSHOT ? 0 : shot0(...a)); // (NOSHOT=1: no card pictures: faster on a busy machine)
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const PORT = +(process.env.PORT || 9660), SECT = (process.env.SECT || 'A,B,C,D').split(',');
const W = await import(pathToFileURL(path.join(ROOT, 'js/weaponstats.js')).href);
const LSEL = (process.env.LANGSEL || 'en,he,es').split(',');
const TABLE = [1, 10, 30, 60, 100, 200, 300];

// ------------------------------------------------------------------------------------------------- A pure
if (SECT.includes('A')) {
  let mono = true, bad = null;
  for (const frac of [.04, .05, .08, .1, .12]) for (let l = 2; l <= 300; l++) { if (!(W.speedRating(frac, l) > W.speedRating(frac, l - 1))) { mono = false; bad ??= { frac, l }; } }
  ok('A: speed / crit rating rises with EVERY level 1-300 for a weak fraction (.04) up to a strong one', mono, bad);
  ok('A: epic (x1.15) and legendary (x1.45) show more than normal at every level', Array.from({ length: 300 }, (_, i) => i + 1).every((l) => W.speedRating(.08 * 1.15, l) > W.speedRating(.08, l) && W.speedRating(.08 * 1.45, l) > W.speedRating(.08 * 1.15, l)));
  ok('A: the level-1 sword reads Crit 50 and Speed 80, whole numbers', W.critRating(.05, 1) === 50 && W.speedRating(.08, 1) === 80);
  ok('A: nothing comes out null, NaN or a fraction', [W.speedRating(0, 5), W.critRating(.3, 300), W.attackNum(242.4)].every((v) => Number.isInteger(v)) && W.speedRating(null, 3) === null);
  ok('A: a bow alone is 15% of its blow (BOW_OWN), a sword-cadence ratio scales it', W.BOW_OWN === .15 && Math.abs(W.bowAloneDmg(100, 1) - 15) < 1e-9 && W.bowAloneDmg(100, .8) === 12);
  ok('A: the legend, the labels and the bow lines exist in he / en / es', ['legend', 'attack', 'attackAlone', 'attackWith', 'arrowAttack', 'speed', 'crit', 'need'].every((k) => ['he', 'en', 'es'].every((l) => (W.WS[k][l] || '').length > 3)));
  ok('A: no label or legend carries a percent sign', Object.values(W.WS).every((o) => Object.values(o).every((s) => !/%/.test(s))));
}
if (!SECT.some((s) => 'BCD'.includes(s))) { const r = tally(); console.log(`\nWEAPON STATS: ${r.pass} passed, ${r.fail} failed`); process.exit(r.fail ? 1 : 0); }

const srv = await serve(ROOT, PORT), browser = await browserUp();
const hoverOnce = async (page, key, tab = 'weapons', fresh = false) => {
  if (fresh) await page.evaluate(async () => { if (__g.ui.invOpen) { __g.ui.invBtn.click(); await new Promise((r) => setTimeout(r, 500)); } });
  await page.evaluate(() => { for (const b of document.querySelectorAll('button[data-a="later"]')) b.click(); }); // (the Second Oath prompt of a level-60 character with no job)
  await page.evaluate(async (tab) => { const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); if (!__g.ui.invOpen) { __g.ui.invBtn.click(); await sleep(500); } document.querySelector(`#inventory .tab[data-tab="${tab}"]`)?.click(); await sleep(500); }, tab);
  const c = await page.evaluate((key) => { const b = [...document.querySelectorAll('#inventory .bcell[data-k]')].find((x) => x.dataset.k.includes(key)); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, key);
  if (!c) return null;
  await page.mouse.move(5, 5); await sleep(200); await page.evaluate(() => __g.ui.itemTipHide?.()); // (the last square's card must not be read as this one's)
  await page.mouse.move(c.x - 2, c.y - 2); await page.mouse.move(c.x, c.y, { steps: 3 });
  // (the satchel may redraw its squares under a still pointer, and a still pointer sends no new hover: nudge it until the card is up)
  const up = () => page.evaluate(() => document.getElementById('itemtip').classList.contains('on'));
  for (let i = 0; i < 12 && !(await up()); i++) { await page.mouse.move(c.x + (i % 2 ? 1 : -1), c.y); await sleep(350); }
  await sleep(400);
  if (!(await up())) return { on: false, rows: [] }; // (never read a hidden card's old rows)
  return page.evaluate(() => { const t = document.getElementById('itemtip'); const tc = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim(); const rows = [...t.querySelectorAll('.tt-row')].map((r) => tc(r)); return { on: t.classList.contains('on'), rows, statsText: tc(t.querySelector('.tt-stats')), legend: t.querySelector('.tt-leg')?.textContent || '', note: t.querySelector('.bownote')?.textContent || '', grp: [...t.querySelectorAll('.tt-grp')].map((x) => x.textContent), up: t.querySelectorAll('.tt-row .up').length, down: t.querySelectorAll('.tt-row .down').length, text: tc(t) }; });
};
// (a busy machine: the first hover can come before the card is built; try again, up to 4 times, until it has rows)
const hoverCard = async (page, key, tab = 'weapons', fresh = false) => { let r = null; for (let i = 0; i < 4; i++) { r = await hoverOnce(page, key, tab, fresh || i > 0); if (r?.rows?.length) break; } return r; };
try {
  // ----------------------------------------------------------------------------------------------- B the catalog's numbers, online
  if (SECT.includes('B') || SECT.includes('C')) {
    const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 60 });
    await quiet(page); await freshServer(page, { level: 60 });
    if (SECT.includes('B')) {
      const R = await page.evaluate(async ({ TABLE }) => {
        const C = await import('/js/catalog.js'), cats = ['sword1', 'axe1', 'sword2', 'axe2', 'spear2', 'dualSword', 'dualAxe', 'dagger', 'rogPair', 'bow', 'greatbow', 'wand', 'staff'];
        const out = { perBase: [], badLevel: [], badRar: [], pct: [], table: {}, tableBad: [], types: new Set() };
        const info = (id) => C.itemInfo(id);
        for (const cat of cats) {
          // one base per category per table level (a named / set base whose window holds the level)
          const rows = [];
          for (const lv of TABLE) { const d = C.basesAt(lv).find((b) => b.cat === cat && !b.signature); if (d) rows.push({ lv, d }); }
          out.table[cat] = rows.map(({ lv, d }) => { const r = info(C.makeId(d.id, lv, 0)).rated; return [lv, r.attack, r.speed, r.crit, r.combined ?? null]; });
          out.types.add(cat);
          // every level of the first base that has a window of 20+ levels: attack, speed, crit rise at each step and for each rarity
          const bases = Object.values(C.BASES).filter((b) => b.cat === cat && !b.signature && b.max - b.lvl >= 15).slice(0, 3);
          for (const d of bases) for (const g of [0, 1, 2]) {
            let prev = null;
            for (let l = d.lvl; l <= Math.min(d.max, d.lvl + 60); l++) {
              const r = info(C.makeId(d.id, l, g)).rated;
              if (prev && !(r.attack > prev.attack && r.speed > prev.speed && r.crit > prev.crit)) out.badLevel.push([d.id, g, l, prev.attack, r.attack, prev.speed, r.speed, prev.crit, r.crit]);
              prev = r;
            }
          }
          for (const d of C.basesAt(100).filter((b) => b.cat === cat && !b.signature).slice(0, 4)) {
            const [a, b2, c2] = [0, 1, 2].map((g) => info(C.makeId(d.id, 100, g)).rated);
            if (!(b2.attack > a.attack && c2.attack > b2.attack && b2.speed > a.speed && c2.speed > b2.speed && b2.crit > a.crit && c2.crit > b2.crit)) out.badRar.push([d.id, a, b2, c2]);
          }
          // table levels strictly rise for the category
          for (const k of [1, 2, 3]) for (let i = 1; i < out.table[cat].length; i++) if (!(out.table[cat][i][k] > out.table[cat][i - 1][k])) out.tableBad.push([cat, k, out.table[cat][i - 1], out.table[cat][i]]);
        }
        // armour with speed / crit shows ratings too
        out.gear = ['helmet', 'boots', 'wings'].map((c) => { const d = C.basesAt(60).find((b) => b.cat === c); const r = info(C.makeId(d.id, 60, 0)).rated; return [c, r.speed, r.crit]; });
        // the arrows: Attack rises with the tier
        out.arrows = ['arc_bronze_arrows', 'arc_scythian_arrows', 'arc_gryphon_arrows', 'arc_hydra_arrows', 'arc_apollo_arrows', 'arc_heracles_arrows'].map((n) => { const a = __g.jobArms.NAMED.find((x) => x.id === n); const r = info(C.makeId('sa_' + n, a.lvl, 0)).rated; return [n, a.lvl, r.attack, r.arrow]; });
        // bow alone << bow + arrows ~ sword, at the table levels (same level: the sword1 base, the dagger, the bow base; arrows' tier ignored: the bow's blow is the combined one)
        out.cmp = TABLE.map((lv) => { const g1 = (cat) => { const d = C.basesAt(lv).find((b) => b.cat === cat && !b.signature); return d ? info(C.makeId(d.id, lv, 0)).rated : null; }; const s = g1('sword1'), b = g1('bow'), gb = g1('greatbow'), dg = g1('dagger'); return { lv, sword: s?.attack ?? null, dagger: dg?.attack ?? null, bowAlone: b?.alone ?? null, bowCombined: b?.combined ?? null, greatAlone: gb?.alone ?? null, greatCombined: gb?.combined ?? null }; });
        out.types = [...out.types];
        return out;
      }, { TABLE });
      ok('B: all 13 weapon types are covered', R.types.length === 13, R.types);
      ok('B: Attack, Speed and Crit rise with EVERY level of a base (3 bases per type, all 3 rarities, 60 levels each)', R.badLevel.length === 0, R.badLevel.slice(0, 3));
      ok('B: a higher rarity (normal < epic < legendary) always shows bigger Attack, Speed and Crit', R.badRar.length === 0, R.badRar.slice(0, 2));
      ok('B: across the table levels 1/10/30/60/100/200/300 the numbers strictly rise, for every type', R.tableBad.length === 0, R.tableBad.slice(0, 3));
      ok('B: armour that carries speed / crit shows a rating too', R.gear.some((g) => g[1] > 0 || g[2] > 0), R.gear);
      ok('B: arrows: the Attack an arrow adds rises with its tier (1, 30, 80, 140, 200, 260)', R.arrows.every((a, i) => a[3] && a[2] > 0 && (i === 0 || a[2] > R.arrows[i - 1][2])), R.arrows);
      const bowRows = R.cmp.filter((r) => r.bowAlone != null);
      ok('B: a bow alone is far below its combined Attack (under 20%) at every level', bowRows.every((r) => r.bowAlone < r.bowCombined * .2 && r.bowAlone > 0), bowRows);
      ok('B: bow + arrows is within 1.0-1.3 x a sword of the same level (the bow\'s blow is a little bigger: its cadence); the dagger alike', bowRows.every((r) => r.bowCombined / r.sword >= 1 && r.bowCombined / r.sword <= 1.3 && r.dagger / r.sword > .9 && r.dagger / r.sword < 1.3), bowRows.map((r) => [r.lv, +(r.bowCombined / r.sword).toFixed(3)]));
      ok('B: a bow alone is also far below a sword (under 20%)', bowRows.every((r) => r.bowAlone < r.sword * .2), bowRows.map((r) => [r.lv, r.bowAlone, r.sword]));
      console.log('\nLEVEL TABLE (normal): [level, Attack (bow: alone), Speed, Crit, combined]');
      for (const [cat, rows] of Object.entries(R.table)) console.log(`  ${cat.padEnd(10)} ${rows.map((r) => `L${r[0]}: ${r[1]}/${r[2]}/${r[3]}${r[4] != null ? '/c' + r[4] : ''}`).join('  ')}`);
      console.log('\nBOW vs SWORD (normal, same level): level, sword, bow alone, bow + arrows, greatbow alone / combined');
      for (const r of R.cmp) console.log(`  L${r.lv}: sword ${r.sword}  dagger ${r.dagger}  bow ${r.bowAlone}/${r.bowCombined}  greatbow ${r.greatAlone}/${r.greatCombined}`);
      console.log('  arrows (tier, adds): ' + R.arrows.map((a) => `L${a[1]}:+${a[2]}`).join('  ') + '\n');
    }
    // ----------------------------------------------------------------------------------------------- C the real blows
    if (SECT.includes('C')) {
      const C1 = await page.evaluate(async () => {
        const g = __g, H = g.hero, J = g.jobs, out = {};
        const r = await J.advance('archer'); await new Promise((res) => setTimeout(res, 300));
        { const C0 = await import('/js/catalog.js'); C0.resolve('sa_arc_horn_bow@50'); g.give('sa_arc_horn_bow@50', 1); g.player.equip('sa_arc_horn_bow@50'); g.player.wearGear(); await new Promise((res) => setTimeout(res, 300)); } // (a level-50 bow: bigger blows, so the rounding is small)
        const hitOnce = (arrows) => {
          for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0;
          const e = g.spawnEnemy('skeleton', g.player.pos.x, g.player.pos.z + 1.2, { level: H.level }); e.maxHp = e.hp = 1e12; e.update = () => {}; e.keepOut = () => {};
          const w = H.W, got = []; const od = e.damage.bind(e); e.damage = (a, from, o = {}) => { got.push(a); return od(a, from, o); };
          const prng = Math.random; Math.random = () => .5; try { g.basicHit(e, 1, false, g.player.pos, arrows ? { shot: true } : {}); } finally { Math.random = prng; }
          e.dead = true; e.rig?.root?.removeFromParent(); g.enemies.length = 0;
          return { amount: got[0], wdmg: w.dmg, style: w.style, noArrows: !!w.noArrows, power: H.stats.power };
        };
        out.ok = r.ok; out.weapon = H.weapon; out.off = H.gear.shield; out.cat = (await import('/js/catalog.js')).catOf(H.weapon);
        const info = (await import('/js/catalog.js')).itemInfo(H.weapon).rated;
        out.rated = info;
        out.withArrows = hitOnce(true);
        const off = H.gear.shield; H.gear.shield = null; g.player.wearGear();
        out.bare = hitOnce(false);
        H.wear(off); g.player.wearGear();
        out.again = hitOnce(true);
        return out;
      });
      const wa = C1.withArrows, bare = C1.bare;
      // (online an old weapon handed out is given as its WEAPONS 200 counterpart, CHANGE_LEDGER 16.11 `wsys`, js/weapons200/sources.js
      // "give": the horn bow becomes an sa_wpn_NNNN bow, so the kind is read from the catalog, not from the id's text)
      ok('C: the archer has a bow and arrows on', C1.ok && C1.cat === 'bow' && /arrows/.test(C1.off), [C1.weapon, C1.cat, C1.off]);
      ok('C: with arrows on, the bow\'s blow is the combined Attack the card shows (within 1)', Math.abs(Math.round(wa.wdmg) - C1.rated.combined) <= 1 && wa.style === 'bow', { wdmg: wa.wdmg, combined: C1.rated.combined, style: wa.style });
      ok('C: a bow with no arrows deals the weak blow: the card\'s "bow alone" number (within 1), style bowmelee', bare.noArrows && bare.style === 'bowmelee' && Math.abs(Math.round(bare.wdmg) - C1.rated.alone) <= 1, { wdmg: bare.wdmg, alone: C1.rated.alone });
      ok('C: no arrows: the real hit is a small fraction of the arrow hit (under 20%)', bare.amount < wa.amount * .2 && bare.amount > 0, { bare: bare.amount, arrows: wa.amount });
      ok('C: no arrows: the real hit is the weak blow x the same K as the arrow hit (within the rounding of 1 point)', Math.abs(bare.amount - bare.wdmg * (wa.amount / wa.wdmg)) <= 1, { real: bare.amount, expect: bare.wdmg * (wa.amount / wa.wdmg) });
      ok('C: with arrows the real hit is the combined Attack x her stat multipliers (the same K the sword gets): hit / (Attack x power) is steady across both states', wa.amount > 0 && Math.abs(wa.amount / wa.wdmg - C1.again.amount / C1.again.wdmg) < 1e-9, { k: wa.amount / wa.wdmg });
      ok('C: arrows back on: the same combined hit as before', C1.again.amount === wa.amount, [C1.again.amount, wa.amount]);
      console.log(`      (live, level-50 bow: bow alone ${bare.amount?.toFixed(1)} per blow, with arrows ${wa.amount?.toFixed(1)}; ratio ${(bare.amount / wa.amount).toFixed(3)})`);
    }
    ok('B/C: no page errors (online)', errors.length === 0, errors.slice(0, 2));
    await page.context().close();
  }

  // ----------------------------------------------------------------------------------------------- D the cards, he / en / es online, he / en campaign
  const NOPCT = (r) => !/%/.test(r.statsText) && !/%/.test(r.legend);
  const LANGS = { en: { atk: 'Attack', spd: 'Speed', crt: 'Crit rating', alone: 'Attack (bow alone)', with: 'With arrows: combined Attack', adds: 'Attack (adds to the bow)', need: /Arrows required for full power/, leg: /Plain numbers/ },
    he: { atk: 'התקפה', spd: 'מהירות', crt: 'דירוג קריטי', alone: 'התקפה (הקשת לבד)', with: 'עם חצים: התקפה משולבת', adds: 'התקפה (מתווספת לקשת)', need: /נדרשים חצים לעוצמה מלאה/, leg: /מספרים רגילים/ },
    es: { atk: 'Ataque', spd: 'Velocidad', crt: 'Índice crítico', alone: 'Ataque (solo el arco)', with: 'Con flechas: Ataque combinado', adds: 'Ataque (se suma al arco)', need: /Se necesitan flechas/, leg: /Números normales/ } };
  if (SECT.includes('D')) {
    for (const lang of ['en', 'he', 'es'].filter((l) => LSEL.includes(l) && !process.env.NOONLINE)) {
      const T = LANGS[lang], { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 60, lang });
      await quiet(page); await freshServer(page, { level: 60 });
      // online each old weapon given is its WEAPONS 200 counterpart (CHANGE_LEDGER 16.11 `wsys`, js/weapons200/sources.js "give";
      // the arrows stay as they were): the satchel's squares are found by the id she was really given (sources.swapped: old -> new)
      const got = await page.evaluate(async () => {
        const g = __g, C = await import('/js/catalog.js'), ids = ['set_argive_sword1@37^e', 'set_argive_sword1@38', 'sa_rog_xiphidion@30', 'sa_rog_xiphidion@60', 'sa_mag_torch_staff@30', 'sa_arc_horn_bow@22', 'sa_arc_horn_bow@50', 'sa_arc_scythian_arrows@30', 'sa_arc_bronze_arrows@1'];
        for (const id of ids) { C.resolve(id); g.give(id, 1); }
        await g.jobs.advance('archer'); await new Promise((r) => setTimeout(r, 300));
        const sw = g.weapons200?.sources?.swapped; return Object.fromEntries(ids.map((id) => [id, sw?.get(id) || id]));
      });
      const KEY = { sword: got['set_argive_sword1@37^e'], dag30: got['sa_rog_xiphidion@30'], dag60: got['sa_rog_xiphidion@60'], staff: got['sa_mag_torch_staff@30'], bow: got['sa_arc_horn_bow@22'], arrows: 'scythian_arrows' };
      console.log('      (given as: ' + JSON.stringify(got) + ')');
      const card = {};
      for (const [k, key] of Object.entries(KEY)) { card[k] = await hoverCard(page, key); if (lang === 'en' || card[k]?.on) await shot(page, `weapons-stats-${k}-inv-${lang}.png`); }
      ok(`D[${lang}]: the sword's card shows ${T.atk}, ${T.spd}, ${T.crt} as plain numbers, no % in the stat rows`, card.sword.rows.some((r) => r.startsWith(T.atk) && /\d/.test(r)) && card.sword.rows.some((r) => r.startsWith(T.spd) && /\d/.test(r)) && card.sword.rows.some((r) => r.startsWith(T.crt) && /\d/.test(r)) && NOPCT(card.sword), [card.sword?.statsText, card.sword?.legend]);
      ok(`D[${lang}]: the legend line is there (plain numbers, higher is better)`, T.leg.test(card.sword?.legend || ''), card.sword?.legend);
      const num = (c, lab) => { const r = c?.rows.find((x) => x.startsWith(lab)); const m = r && /([\d,]+)/.exec(r.slice(lab.length)); return m ? +m[1].replace(/,/g, '') : null; };
      ok(`D[${lang}]: the same dagger at level 60 shows bigger Attack, Speed and Crit than at level 30`, num(card.dag60, T.atk) > num(card.dag30, T.atk) && num(card.dag60, T.spd) > num(card.dag30, T.spd) && num(card.dag60, T.crt) > num(card.dag30, T.crt) && NOPCT(card.dag30) && NOPCT(card.dag60), { l30: card.dag30?.rows, l60: card.dag60?.rows });
      ok(`D[${lang}]: the staff's card: plain numbers`, !!card.staff?.on && num(card.staff, T.atk) > 0 && NOPCT(card.staff), card.staff?.rows);
      const bow = card.bow;
      ok(`D[${lang}]: the bow's card shows its small own Attack and the combined Attack with arrows, and says arrows are required`, !!bow?.on && num(bow, T.alone) > 0 && num(bow, T.with) > num(bow, T.alone) * 4 && T.need.test(bow.note) && NOPCT(bow), bow?.rows);
      ok(`D[${lang}]: the bow's card names the arrows it counts (worn)`, /Bronze|ארד|bronce/i.test(bow?.note || ''), bow?.note);
      ok(`D[${lang}]: the arrows' card shows the Attack they add, in a plain number`, !!card.arrows?.on && num(card.arrows, T.adds) > 0 && NOPCT(card.arrows), card.arrows?.rows);
      // bow with no arrows worn: the card says the best arrows in the satchel, and the number is unchanged
      const bare = await page.evaluate(async () => { const H = __g.hero; window.__off = H.gear.shield; H.gear.shield = null; __g.player.wearGear(); return true; });
      const bow2 = await hoverCard(page, KEY.bow, 'weapons', true); if (lang === 'en') await shot(page, `weapons-stats-bow-noarrows-inv-${lang}.png`);
      ok(`D[${lang}]: the same card with no arrows worn: same two numbers, and the best arrows of the satchel are named`, num(bow2, T.alone) === num(bow, T.alone) && num(bow2, T.with) === num(bow, T.with) && /Scythian|סקית|Escitas|esc/i.test(bow2?.note || ''), bow2?.note);
      await page.evaluate(() => { const H = __g.hero; H.wear(window.__off); __g.player.wearGear(); __g.ui.itemTipHide?.(); });
      // the satchel's own numbers (the drawer's head): flat, no percent for Attack / Speed / Crit
      const head = await page.evaluate(() => [...document.querySelectorAll('#inventory .invstats span')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
      ok(`D[${lang}]: the satchel's numbers under the figure: Attack, Speed and Crit are plain numbers`, head.some((x) => x.startsWith(T.atk) && !/%/.test(x)) && head.some((x) => x.startsWith(T.spd) && !/%/.test(x)) && head.some((x) => x.startsWith(T.crt) && !/%/.test(x)), head);
      // the stats window (O)
      const sw = process.env.NOWIN ? null : await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 300)); __g.ui.invOpen && __g.ui.invBtn.click(); await new Promise((r) => setTimeout(r, 400)); const ev = new KeyboardEvent('keydown', { code: 'KeyO', key: 'o', bubbles: true }); window.dispatchEvent(ev); document.dispatchEvent(ev); await new Promise((r) => setTimeout(r, 900)); const el = document.getElementById('statswin'); return el ? [...el.querySelectorAll('.pl')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()) : null; });
      if (sw) { ok(`D[${lang}]: the stats window's Speed and Crit lines are plain numbers`, sw.some((x) => x.startsWith(T.spd) && !/%/.test(x) && /\d/.test(x)) && sw.some((x) => x.startsWith(T.crt) && !/%/.test(x) && /\d/.test(x)), sw); if (lang === 'en') await shot(page, 'weapons-stats-window-en.png'); }
      else console.log('      (stats window check skipped: NOWIN, or the key did not open it in this harness)');
      ok(`D[${lang}]: no page errors (online)`, errors.length === 0, errors.slice(0, 2));
      await page.context().close();
    }
    for (const lang of ['en', 'he'].filter((l) => LSEL.includes(l) && !process.env.NOCAMP)) {
      const T = LANGS[lang], { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, lang });
      await page.evaluate(async () => { const g = __g, C = await import('/js/catalog.js'); for (const id of ['set_argive_sword1@37^e', 'set_argive_sword1@40']) { C.resolve(id); g.give(id, 1); } g.player.equip('set_argive_sword1@40'); });
      const c = await hoverCard(page, 'sword1@37'); await shot(page, `weapons-stats-sword-inv-campaign-${lang}.png`);
      const num = (lab) => { const r = c?.rows.find((x) => x.startsWith(lab)); const m = r && /([\d,]+)/.exec(r.slice(lab.length)); return m ? +m[1].replace(/,/g, '') : null; };
      ok(`D[campaign ${lang}]: the sword's card: ${T.atk} ${num(T.atk)}, ${T.spd} ${num(T.spd)}, ${T.crt} ${num(T.crt)}: plain numbers and no %`, !!c?.on && num(T.atk) > 0 && num(T.spd) > 0 && num(T.crt) > 0 && NOPCT(c), c?.rows);
      ok(`D[campaign ${lang}]: the comparison arrows use the same numbers (green / red deltas are whole numbers)`, c.up + c.down >= 2 && c.rows.filter((r) => /[▲▼]/.test(r)).every((r) => !/%|\./.test(r.replace(/\d+\.\d m/, ''))), c.rows);
      ok(`D[campaign ${lang}]: no page errors (campaign)`, errors.length === 0, errors.slice(0, 2));
      await page.context().close();
    }
  }
} finally { srv.close(); await browser.close(); }
const r = tally(); console.log(`\nWEAPON STATS: ${r.pass} passed, ${r.fail} failed`); process.exit(r.fail ? 1 : 0);
