// coins171 (Roy 14.11): "remove seeing how many coins you have as an ITEM; it must be seen exactly as now in the upper part;
// clicking the icon next to the number lets you decide how many to throw out" + "the INVENTORY went back to being really wide,
// it must be narrower, by at least 3 squares". In the real game (headless Chromium), master unpacked beside the branch:
//   width    master's drawer vs this branch's at 1920x1080: at least 3 columns fewer, the same number of places (squares) in a
//            tab, the same square size; at 1920x1080 and at 800x600 nothing leaves the screen or the drawer (no sideways scroll)
//   item     no drachma square in any tab (Items, Use); the other things all there; the purse in the head shows the number as
//            before (same text, same box size as master's)
//   coin     the coin by the number is a button (hand cursor, tooltip in he / en / es); a click opens the shops' quantity
//            question (ui.shopAsk) over the satchel: 1..her drachmas; Cancel / Esc change nothing; Drop x N: the purse is N
//            less and a drachma pile of N lies at her feet (the toss's Loot: thrown, waits for her to step away)
//   pickup   a thrown pile comes back as thrown, never x1.5 (BETA ONLINE: a monster's coins still x1.5)
//   server   online the purse reaches the server (onlineProgress.sync) before the pile exists; no answer: no pile, coins kept
//   net      netloot says a thrown drop to the zone with its 7th field 1, the other page's pile is marked thrown
//   PORT=10171 node tests/coins171.mjs [width|item|coin|pickup|server|net]   (serves this folder and master itself;
//   SHOTS=<dir> pictures; MASTER=<git ref> (default 3c829e7^, the game before coins171), MASTERDIR=<where it is unpacked>)
// Prints one line per check and "COINS171: n passed, m failed"; exits 1 on any failure.
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT, masterTree } from './jobs_testkit.mjs';
// the game before coins171 (its parent, round 49): "master" in the checks below. Once coins171 was merged, master itself has the
// change, so the checks compare with this commit (MASTER=<ref> still picks another)
const BEFORE = '3c829e7^';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 10171), SHOTS = process.env.SHOTS || '';
const shot = async (page, name, clip) => { if (!SHOTS) return; await mkdir(SHOTS, { recursive: true }); await writeFile(path.join(SHOTS, name), await page.screenshot({ ...(clip ? { clip } : {}), type: 'jpeg', quality: 80, timeout: 300000 })); console.log('      shot', name); };
// a real mouse click; force: under a loaded machine the page's frames come too slowly for Playwright's "stable" wait
const tap = (page, sel) => page.locator(sel).click({ force: true, timeout: 120000 });
const openSat = (page, tab) => page.evaluate(async (tab) => { try { localStorage.setItem('so_invside', '0'); localStorage.setItem('so_invside_on', '0'); } catch {} __g.closeInv(); __g.openInv(tab); for (let i = 0; i < 80 && !document.querySelector('#inventory .bcell'); i++) await new Promise((r) => setTimeout(r, 100)); await new Promise((r) => setTimeout(r, 300)); }, tab);
// the same satchel on both pages: drachmas, a few items and potions
const stock = (page) => page.evaluate(() => { const H = __g.hero; H.items = { ...(H.items || {}), drachma: 5000, wolf_pelt: 5, potion_hp: 3, relic: 2 }; __g.syncHud?.(true); });
const measure = (page) => page.evaluate(() => {
  const book = document.querySelector('#inventory .invbook').getBoundingClientRect(), grid = document.querySelector('#inventory .igrid'), pane = document.querySelector('#inventory .invpane');
  const cell = document.querySelector('#inventory .bcell').getBoundingClientRect(), purse = document.querySelector('#inventory .purse'), pr = purse.getBoundingClientRect();
  const out = [...document.querySelectorAll('#inventory .invbook *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > book.right + 1 || r.left < book.left - 1) && !e.closest('.pvtg, .invside, #itemtip'); }).map((e) => e.className).slice(0, 5);
  return { book: Math.round(book.width), left: book.left, right: book.right, vw: innerWidth, cols: getComputedStyle(grid).gridTemplateColumns.split(' ').length, cells: grid.querySelectorAll('.bcell').length,
    cell: Math.round(cell.width), purse: purse.textContent, pw: Math.round(pr.width), ph: Math.round(pr.height), sideScroll: pane.scrollWidth > pane.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth, out };
});

const srv = await serve(ROOT, PORT), browser = await browserUp();
let srvM = null;
try {
  let M = null;
  if (want('width') || want('item')) {
    const dir = await masterTree(process.env.MASTER || BEFORE, process.env.MASTERDIR || path.join(os.tmpdir(), 'coins171-before'));
    srvM = await serve(dir, PORT + 1);
    const { page, ctx } = await openGame(browser, PORT + 1, { mode: 'online', lvl: 30, w: 1920, h: 1080, label: 'master' });
    await quiet(page); await stock(page);
    await openSat(page, 'weapons'); M = { weapons: await measure(page) };
    await openSat(page, 'items'); M.items = await measure(page); M.itemCards = await page.evaluate(() => [...document.querySelectorAll('#inventory .bcell[data-k]')].map((b) => b.dataset.k));
    await shot(page, 'coins171_width_before.jpg', { x: Math.max(0, M.items.left - 20), y: 0, width: Math.min(1920 - Math.max(0, M.items.left - 20), M.items.book + 40), height: 1080 });
    await ctx.close();
  }
  const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 30, w: 1920, h: 1080, label: 'branch' });
  await quiet(page); await stock(page);
  if (want('width')) {
    await openSat(page, 'weapons'); const W = await measure(page);
    ok('width: at least 3 columns fewer than master (1920x1080)', M.weapons.cols - W.cols >= 3, { master: M.weapons.cols, branch: W.cols, bookM: M.weapons.book, bookB: W.book });
    ok('width: the same number of places in a tab, the same square size', W.cells === M.weapons.cells && W.cell === M.weapons.cell, { cells: [M.weapons.cells, W.cells], cell: [M.weapons.cell, W.cell] });
    ok('width: 1920x1080 nothing leaves the drawer or the screen, no sideways scroll', !W.out.length && !W.sideScroll && W.left >= 0 && W.right <= W.vw, W);
    await openSat(page, 'items'); await sleep(400);
    const Wi = await measure(page);
    await shot(page, 'coins171_width_after.jpg', { x: Math.max(0, Wi.left - 20), y: 0, width: Wi.book + 40, height: 1080 });
    await page.setViewportSize({ width: 800, height: 600 }); await sleep(600);
    const S = await measure(page);
    ok('width: 800x600 the drawer fits, nothing leaves it, no sideways scroll', !S.out.length && !S.sideScroll && S.left >= 0 && S.right <= S.vw, S);
    await page.setViewportSize({ width: 1920, height: 1080 }); await sleep(600);
  }
  if (want('item')) {
    await openSat(page, 'items');
    const I = await page.evaluate(() => [...document.querySelectorAll('#inventory .bcell[data-k]')].map((b) => b.dataset.k));
    await openSat(page, 'use');
    const U = await page.evaluate(() => [...document.querySelectorAll('#inventory .bcell[data-k]')].map((b) => b.dataset.k));
    ok('item: master showed the drachmas as a square (the thing removed)', M.itemCards.includes('item:drachma'), M.itemCards);
    ok('item: no drachma square in Items or Use; every other square of master still there', !I.includes('item:drachma') && !U.includes('item:drachma') && M.itemCards.filter((k) => k !== 'item:drachma').every((k) => I.includes(k)), { I, U });
    await openSat(page, 'items'); const B = await measure(page);
    ok('item: the purse in the head reads as on master (5,000, same box)', B.purse === M.items.purse && /5,000/.test(B.purse) && B.pw === M.items.pw && B.ph === M.items.ph, { master: [M.items.purse, M.items.pw, M.items.ph], branch: [B.purse, B.pw, B.ph] });
  }
  if (want('coin') || want('pickup')) {
    await openSat(page, 'items');
    const C = await page.evaluate(async () => {
      const b = document.querySelector('#inventory .purse .pdrop'), I18 = await import('/js/i18n.js'), tips = {};
      for (const l of ['he', 'es', 'en']) { I18.setLang(l); __g.ui.refreshInventory(); tips[l] = document.querySelector('#inventory .purse .pdrop')?.title; }
      const b2 = document.querySelector('#inventory .purse .pdrop');
      const ref = document.createElement('span'); ref.style.cursor = 'var(--cur-hand, pointer)'; document.querySelector('#inventory .invhead').appendChild(ref);
      const hand = getComputedStyle(ref).cursor; ref.remove();
      return { btn: !!b && b.tagName === 'BUTTON', hand: b2 && getComputedStyle(b2).cursor === hand, tips };
    });
    ok('coin: the coin by the number is a button with the game\'s hand cursor', C.btn && C.hand, C);
    ok('coin: its tooltip in he / en / es', C.tips.he === 'לזרוק דרכמות על הקרקע' && C.tips.en === 'Drop drachmas on the ground' && C.tips.es === 'Tirar dracmas al suelo', C.tips);
    const ground = () => page.evaluate(() => __g.pickups.filter((L) => L.id === 'drachma').map((L) => ({ n: L.n, tossed: !!L.tossed, away: L.away, d: Math.hypot(L.pos.x - __g.player.pos.x, L.pos.z - __g.player.pos.z) })));
    const have = () => page.evaluate(() => __g.hero.count('drachma'));
    const ask = async () => { await tap(page, '#inventory .purse .pdrop'); await page.waitForSelector('#inventory .shopask', { timeout: 10000 }); await sleep(500); };
    await ask();
    const Q = await page.evaluate(() => { const b = document.querySelector('#inventory .shopask'), i = b.querySelector('input'); return { in: !!b.closest('.invbook'), min: i.min, max: i.max, v: i.value, txt: b.querySelector('p').textContent, yes: b.querySelector('.yes').textContent.trim(), no: b.querySelector('.no').textContent.trim(), all: !!b.querySelector('.qa') }; });
    ok('coin: the click opens the quantity question over the satchel, 1..5000, starting at 1', Q.in && Q.min === '1' && Q.max === '5000' && Q.v === '1' && Q.all && /5,000/.test(Q.txt), Q);
    await tap(page, '#inventory .shopask .no'); await sleep(300);
    ok('coin: Cancel changes nothing', !(await page.$('#inventory .shopask')) && (await have()) === 5000 && !(await ground()).length);
    await ask(); await page.keyboard.press('Escape'); await sleep(300);
    ok('coin: Esc changes nothing', !(await page.$('#inventory .shopask')) && (await have()) === 5000 && !(await ground()).length);
    await page.evaluate(async () => { const I18 = await import('/js/i18n.js'); I18.setLang('he'); __g.ui.refreshInventory(); });
    await ask();
    await page.fill('#inventory .shopask input', '1234'); await sleep(200);
    const r = await page.evaluate(() => document.querySelector('#inventory .invbook').getBoundingClientRect());
    await shot(page, 'coins171_dialog.jpg', { x: Math.max(0, r.left - 10), y: Math.max(0, r.top - 10), width: r.width + 20, height: r.height + 20 });
    await tap(page, '#inventory .shopask .yes'); await sleep(800);
    const G = await ground(), h1 = await have();
    ok('coin: Drop x1234: the purse 5000 -> 3766, one thrown pile of 1234 at her feet', h1 === 3766 && G.length === 1 && G[0].n === 1234 && G[0].tossed && G[0].d < 3, { h1, G });
    const P = await page.evaluate(() => document.querySelector('#inventory .purse').textContent);
    ok('coin: the number in the head follows (3,766)', /3,766/.test(P), P);
    await page.evaluate(() => document.querySelector('#inventory .tab[data-tab="items"]').click()); await sleep(400);
    const r2 = await page.evaluate(() => document.querySelector('#inventory .invbook').getBoundingClientRect());
    await shot(page, 'coins171_inventory.jpg', { x: Math.max(0, r2.left - 10), y: Math.max(0, r2.top - 10), width: r2.width + 20, height: r2.height + 20 });
    if (want('pickup')) {
      // she steps away and back: the pile comes to her as thrown (1234, not x1.5 = 1851); a monster's coins still x1.5 here
      await page.evaluate(() => __g.closeInv());
      await page.evaluate(async () => { const P = __g.player, L = __g.pickups.find((x) => x.id === 'drachma'); const wait = async (f) => { for (let i = 0; i < 300 && !f(); i++) await new Promise((r) => setTimeout(r, 100)); };
        P.pos.x += 8; await wait(() => !L.away); P.pos.x = L.pos.x; P.pos.z = L.pos.z; await wait(() => !__g.pickups.includes(L)); await new Promise((r) => setTimeout(r, 300)); }); // (frames come slowly on a loaded machine: wait for each step)
      const h2 = await have(), g2 = await ground();
      ok('pickup: the thrown pile comes back as thrown (3766 + 1234 = 5000, never x1.5)', h2 === 5000 && !g2.length, { h2, g2 });
      const k = await page.evaluate(() => { const a = __g.hero.count('drachma'); __g.onLoot('drachma', 100); return __g.hero.count('drachma') - a; });
      ok('pickup: a monster\'s 100 drachmas still pay x1.5 online (150)', k === 150, k);
    }
  }
  if (want('server')) {
    // online with a server: the purse is reported before the pile is made; the report not answered: coins kept, no pile
    const S = await page.evaluate(async () => {
      const g = __g, P = g.onlineProgress, keep = { online: g.online, noSave: g.noSave, sync: P.sync, sent: P.sent }, out = {};
      g.hero.items.drachma = 1000; g.pickups.filter((L) => L.id === 'drachma').forEach((L) => { L.root.removeFromParent(); }); g.pickups = g.pickups.filter((L) => L.id !== 'drachma');
      const saves = [];
      g.online = { rev: 0, save: async () => { saves.push(1); } }; g.noSave = false;
      try {
        let seen = null; P.sync = async () => { seen = g.hero.count('drachma'); };            // no answer (sent unchanged)
        out.fail = { ok: await g.toss.toss('drachma', 300), have: g.hero.count('drachma'), pile: g.pickups.filter((L) => L.id === 'drachma').length, seenDuring: seen };
        P.sync = async () => { seen = g.hero.count('drachma'); P.sent++; };                    // answered
        out.good = { ok: await g.toss.toss('drachma', 300), have: g.hero.count('drachma'), pile: g.pickups.filter((L) => L.id === 'drachma').map((L) => L.n), seenDuring: seen, worldSaves: saves.length };
      } finally { g.online = keep.online; g.noSave = keep.noSave; P.sync = keep.sync; }
      return out;
    });
    ok('server: no answer to the purse report: refused, coins kept, no pile', S.fail.ok === false && S.fail.have === 1000 && S.fail.pile === 0 && S.fail.seenDuring === 700, S.fail);
    ok('server: answered: the report carried the smaller purse, then the pile of 300', S.good.ok === true && S.good.have === 700 && S.good.pile.join() === '300' && S.good.seenDuring === 700, S.good);
  }
  if (want('net')) {
    // two netloot installs on stand-in games and one zone: a thrown drop goes out with field 7 = 1, the other side marks it thrown
    const N = await page.evaluate(async () => {
      const { installNetLoot } = await import('/js/online/netloot.js');
      const zone = {}, sent = [];
      const fakeG = (who) => {
        const g = { pickups: [], player: { pos: { x: 0, z: 0 } }, netAuth: { on: () => true }, got: [] };
        g.dropLoot = (id, n, x, z) => { const L = { id, n, t: 0, pos: { x, z }, root: { removeFromParent() {} }, update: () => true }; g.pickups.push(L); };
        g.tossLoot = (id, n, x, z) => { g.dropLoot(id, n, x, z, true); const L = g.pickups.at(-1); L.tossed = true; return L; };
        g.onLoot = (id, n, L) => g.got.push([id, n, !!L?.tossed]);
        g.onEnemyKilled = () => g.dropLoot('drachma', 5, 2, 2); // (a kill's coins: said to the zone, not thrown)
        const rt = { meId: () => who, serverNow: () => Date.now(), myState: () => ({}), players: () => new Map([['x', 1]]),
          sendZone: (e, p) => { sent.push([who, e, p]); for (const [w, f] of Object.entries(zone)) if (w !== who && f[e]) f[e](JSON.parse(JSON.stringify(p)), who); },
          onZone: (e, f) => { (zone[who] ||= {})[e] = f; } };
        g.NL = installNetLoot(g, rt); return g;
      };
      const A = fakeG('aaaaaaaa-1'), B = fakeG('bbbbbbbb-2');
      A.tossLoot('drachma', 77, 1, 1); A.onEnemyKilled({}); A.NL.frame();
      const ld = sent.find((s) => s[1] === 'ld')?.[2];
      return { fields: ld?.l?.map((d) => [d[1], d[2], d[6]]), onB: B.pickups.map((L) => [L.id, L.n, !!L.tossed]) };
    });
    ok('net: the thrown drop is said with field 7 = 1, a plain drop with 0', JSON.stringify(N.fields) === JSON.stringify([['drachma', 77, 1], ['drachma', 5, 0]]), N);
    ok('net: the other page marks the thrown pile thrown (picked up as thrown there too)', JSON.stringify(N.onB) === JSON.stringify([['drachma', 77, true], ['drachma', 5, false]]), N);
  }
  ok('no page errors', !errors.length, errors.slice(0, 3));
} finally { await browser.close(); srv.close(); srvM?.close(); }
const { pass, fail } = tally();
console.log(`COINS171: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
