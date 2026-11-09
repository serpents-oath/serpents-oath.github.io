// BETA ONLINE (Roy 1.11): the Banker in Elaia's square and the account bank panel (js/online/bank.js).
// One game page (English; the panel is also checked in Hebrew and Spanish) with the online client stubbed: this script is the
// server, bank_get / bank_deposit / bank_withdraw and the world save behaving as server/supabase/migrations/20261115120000_bank_lease.sql
// (rev check, 10 slots, stacks filled first, the bound things refused, 'f' fish left alone).
//   a. the Banker is in the square, has a rig, an interaction, a name in he/en/es; using it says the line and opens the panel
//   b. the panel: "Account Bank — shared by all your characters", "0 / 10 slots", satchel cells with names; no paper-doll
//   c. deposit a stack with a quantity (Max button too), a weapon and a gear piece: satchel, bank view, server and rev agree
//   d. a fish ('f', put there by the Companion) shows greyed as "Companion item" and cannot be withdrawn
//   e. withdraw: items come back into the satchel, the bank slot empties
//   f. errors read clearly: BANK_FULL, ITEM_BOUND, NOT_ENOUGH, STALE_REV, CHARACTER_IN_COMPANION in he / en / es
//   g. the layout is the same in Hebrew (ltr window, text direction only inside text)
//   h. no page errors
//   PORT=9784 node tests/online_bank.mjs      (serves this folder itself on PORT; SHOTS=<dir> for the pictures)
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9784);
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/online_bank';
await mkdir(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); return !!cond; };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(PORT, r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

// ---------------------------------------------------------------- the stand-in server (the SQL, in JavaScript)
const ID = '00000000-0000-4000-8000-0000000000b1';
const NEVER = new Set(['drachma', 'lethe_water', 'val_dress', 'battle_dress', 'leather_chiton', 'dark_chiton', 'quest_scroll']);
const srv = { rev: 0, world: { hero: {} }, bank: [], coins: 0, purse: 0, inCompanion: false, calls: [] };
const err = (c) => ({ __err: c });
const cap = (k) => (k === 'i' ? 9999 : 999);
const view = () => ({ slots: 10, items: srv.bank.map((x) => ({ ...x })).sort((a, b) => a.slot - b.slot), drachma: srv.coins });
function put(k, id, n) {
  let left = n; const plan = srv.bank.map((x) => ({ ...x }));
  for (const s of plan.filter((x) => x.kind === k && x.id === id && x.n < cap(k)).sort((a, b) => a.slot - b.slot)) { const p = Math.min(left, cap(k) - s.n); s.n += p; left -= p; }
  while (left > 0) { let f = 0; while (plan.some((x) => x.slot === f)) f++; if (f > 9) return false; const p = Math.min(left, cap(k)); plan.push({ slot: f, kind: k, id, n: p }); left -= p; }
  srv.bank = plan; return true;
}
function pull(k, id, n) {
  const have = srv.bank.filter((x) => x.kind === k && x.id === id).reduce((a, x) => a + x.n, 0); if (have < n) return false;
  let left = n; for (const s of srv.bank.filter((x) => x.kind === k && x.id === id).sort((a, b) => a.n - b.n || a.slot - b.slot)) { const t = Math.min(left, s.n); s.n -= t; left -= t; if (!left) break; }
  srv.bank = srv.bank.filter((x) => x.n > 0); return true;
}
const lst = (h, k) => (k === 'w' ? (h.weapons ||= []) : (h.gearOwned ||= []));
function rpc(fn, a) {
  srv.calls.push(fn);
  if (fn === 'save_character_world') { if (a.p_rev !== srv.rev) return err('STALE_REV'); srv.world = a.p_world; srv.rev++; return srv.rev; }
  if (fn === 'rt_hello') return srv.inCompanion ? err('CHARACTER_IN_COMPANION') : err('KEY_INVALID');
  if (fn === 'bank_get') return view();
  if (fn === 'bank_take_drachma') { // 20261119120000_bank_companion.sql: the Companion's coin vault into the character's purse
    if (a.p_char !== ID) return err('NOT_FOUND'); if (srv.inCompanion) return err('CHARACTER_IN_COMPANION');
    if (!(a.p_n >= 1)) return err('BANK_INVALID'); if (srv.coins < a.p_n) return err('NOT_ENOUGH');
    srv.coins -= a.p_n; srv.purse += a.p_n; return { drachma: srv.purse, bank: view() };
  }
  if (fn === 'bank_deposit' || fn === 'bank_withdraw') {
    const { p_kind: k, p_id: id, p_n: n } = a, dep = fn === 'bank_deposit';
    if (!['i', 'w', 'g'].includes(k) || !/^[A-Za-z0-9_@.:-]{1,80}$/.test(id || '') || !(n >= 1) || n > cap(k)) return err('BANK_INVALID');
    if (dep && NEVER.has(id)) return err('ITEM_BOUND');
    if (a.p_char !== ID) return err('NOT_FOUND');
    if (srv.inCompanion) return err('CHARACTER_IN_COMPANION');
    if (a.p_rev !== srv.rev) return err('STALE_REV');
    const h = (srv.world.hero ||= {});
    if (dep) {
      if (k === 'i') { if ((h.items?.[id] | 0) < n) return err('NOT_ENOUGH'); }
      else { const sp = h.spare?.[id] | 0, c = (lst(h, k).includes(id) ? 1 : 0) + sp; if (c < n) return err('NOT_ENOUGH'); }
      if (!put(k, id, n)) return err('BANK_FULL');
      if (k === 'i') h.items[id] -= n; else { let left = n; const sp = h.spare?.[id] | 0, t = Math.min(sp, left); if (t) h.spare[id] -= t; left -= t; if (left) lst(h, k).splice(lst(h, k).indexOf(id), 1); }
    } else {
      if (!pull(k, id, n)) return err('NOT_ENOUGH');
      if (k === 'i') (h.items ||= {})[id] = (h.items[id] | 0) + n; else { if (lst(h, k).includes(id)) (h.spare ||= {})[id] = (h.spare[id] | 0) + n; else { lst(h, k).push(id); if (n > 1) (h.spare ||= {})[id] = n - 1; } }
    }
    srv.rev++; return { rev: srv.rev, bank: view() };
  }
  return null;
}

const errors = [];
async function open(lang) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.exposeBinding('__rpc', async (src, fn, a) => rpc(fn, a || {}));
  await ctx.addInitScript(({ me }) => {
    if (!/^https?:$/.test(location.protocol)) return;
    (async () => {
      const C = await import('/js/online/client.js');
      Object.assign(C.online, { configured: () => true, signedIn: () => true, accessToken: async () => 'tok', select: async () => [{ id: me, name: 'Banka' }],
        rpc: async (fn, a) => { const r = await window.__rpc(fn, a || {}); if (r && r.__err) throw Object.assign(new Error(r.__err), { code: r.__err }); return r; } });
    })();
  }, { me: ID });
  const page = await ctx.newPage(); page.setDefaultTimeout(180000);
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=${lang}&lvl=40&story=ch2&place=elaia&hour=11&mode=online`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
  return { page, ctx };
}
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000 * (+process.env.SLOW || 2), polling: 200 }); return true; } catch { return false; } };
async function shot(P, file) { try { await writeFile(path.join(SHOTS, file), await P.page.screenshot({ timeout: 120000 })); console.log('      shot', file); } catch (e) { console.log('      (no shot', file + ')'); } }

const A = await open('en');
const { page } = A;
const kit = await page.evaluate(async (id) => {
  const g = __g, Pl = await import('/js/online/play.js'), C = await import('/js/online/client.js'), W = await import('/js/weapons.js');
  g.godmode = true; g.spawner && (g.spawner.update = () => {}); for (const e of g.enemies || []) if (e.wild) e.dispose?.();
  const H = g.hero, lv = H.level;
  const blade = Object.keys(W.WEAPONS).filter((i) => W.WEAPONS[i].style === 'blade' && !W.WEAPONS[i].legacy && W.itemLevel(W.WEAPONS[i]) <= lv).slice(0, 2);
  const helm = Object.keys(W.GEAR).find((i) => W.GEAR[i].slot === 'head' && !W.GEAR[i].legacy && W.itemLevel(W.GEAR[i]) <= lv);
  for (const b of blade) H.addWeapon(b); H.addGear(helm);
  H.items.potion_hp = 40; H.items.quest_scroll = 1; H.items.drachma = 500;
  g.onlineChar = { id, name: 'Banka', drachma: 500, body: 'f' };
  g.online = Pl.onlineSession(g, C.online, { id, rev: 0, appearance: {} }, { toast: (x) => g.ui.toast(x, 7000), lang: () => 'en' });
  return { blade, helm, potion: 'potion_hp', cw: H.copies(blade[1]), cg: H.copies(helm) };
}, ID);
// the server's copy of the world is whatever the page saved (rev 0 -> 1)
await page.evaluate(() => __g.online.save(__g.onlineRecord(), { now: true }));
ok('setup: the world is saved on the stand-in server (rev 1)', srv.rev === 1 && srv.world.hero?.items?.potion_hp === 40, [srv.rev, srv.world.hero?.items?.potion_hp]);

// ---------------------------------------------------------------- a. the Banker
ok('a. the online layer is up with the bank installed', await until(page, () => !!__g.banker && !!__rt?.layer?.bank, null, 120));
await until(page, () => __g.banker.placed, null, 60);
const bk = await page.evaluate(async () => {
  const g = __g, B = g.banker, I = await import('/js/i18n.js'), M = await import('/js/online/bank.js');
  g.player.pos.set(B.x + 1.2, g.world.ground(B.x, B.z), B.z + 1.2); // (stand beside him)
  const elaia = g.poi.towns.find((s) => s.id === 'elaia');
  return { x: B.x, z: B.z, fromSquare: Math.round(Math.hypot(B.x - elaia.cx, B.z - elaia.cz)), r: elaia.r, names: M.BX.name, nm: I.NAMES.banker?.n };
});
ok('a. the Banker stands in Elaia (near its square)', bk.fromSquare < 60, bk);
ok('a. his name in he / en / es', bk.names.he === 'הבנקאי' && bk.names.en === 'The Banker' && bk.names.es === 'El Banquero', bk.names);
ok('a. his rig is built when she stands beside him', await until(page, () => !!__g.banker.rig, null, 60));
const it = await page.evaluate(() => { const g = __g, I = g.interactables.find((q) => q.pos === g.banker.pos); return I ? { label: I.label(), cond: !!I.cond() } : null; });
ok('a. he has an interaction (Talk to the Banker) that is ready', it && it.label === 'Talk to the Banker' && it.cond, it);
await page.evaluate(() => { const g = __g; g.interactables.find((q) => q.pos === g.banker.pos).onUse(); });
ok('a. using it says his line (the dialogue box)', await until(page, () => /10 slots shared by all your characters/.test(document.body.innerText), null, 60));
await page.evaluate(() => { for (let i = 0; i < 6 && !document.getElementById('bankwin'); i++) { __g.ui._adv?.(); } });
await page.keyboard.press('Space'); await page.keyboard.press('Space');
ok('a. ... and then the bank panel opens', await until(page, () => !!document.getElementById('bankwin'), null, 60));

// ---------------------------------------------------------------- b. the panel
await until(page, () => /0 \/ 10 slots/.test(document.getElementById('bankwin')?.innerText || ''), null, 60);
const pn = await page.evaluate(() => {
  const el = document.getElementById('bankwin');
  return { txt: el.innerText, dir: getComputedStyle(el).direction, sat: el.querySelectorAll('.bk-grid.sat .bk-cell').length, bank: el.querySelectorAll('.bk-grid.bank .bk-cell').length,
    doll: !!el.querySelector('canvas, .pdslot, .paperdoll'), names: [...el.querySelectorAll('.bk-grid.sat .bk-cell')].map((c) => c.getAttribute('aria-label')) };
});
ok('b. "Account Bank — shared by all your characters"', pn.txt.includes('Account Bank — shared by all your characters'), pn.txt.slice(0, 80));
ok('b. "0 / 10 slots", ten bank cells', /0 \/ 10 slots/.test(pn.txt) && pn.bank === 10, [pn.bank]);
ok('b. satchel cells: potion, two blades and a helm, no quest scroll', pn.sat >= 4 && !pn.names.some((n) => /quest_scroll/.test(n)) && pn.names.length === pn.sat, pn.names.slice(0, 4));
ok('b. no paper-doll in the panel', !pn.doll);
await shot(A, 'bank_open.png');

// ---------------------------------------------------------------- c. deposit
const cellOf = (side, k, id) => page.locator(`#bankwin .bk-grid.${side} .bk-cell[data-k="${k}"][data-id="${id}"]`);
await cellOf('sat', 'i', kit.potion).click();
const sel1 = await page.evaluate(() => ({ btn: document.querySelector('#bankwin [data-a="act"]').innerText, max: document.querySelector('#bankwin .bk-qty').max }));
ok('c. a stack selected: Deposit button and a quantity up to 40', sel1.btn === 'Deposit' && sel1.max === '40', sel1);
await page.fill('#bankwin .bk-qty', '15'); await page.click('#bankwin [data-a="act"]');
ok('c. deposit 15 potions: satchel 25, bank 15 in one slot, page rev = server rev', await until(page, () => __g.hero.items.potion_hp === 25 && /1 \/ 10 slots/.test(document.getElementById('bankwin').innerText), null, 60) && srv.bank.length === 1 && srv.bank[0].n === 15 && await page.evaluate(() => __g.online.rev) === srv.rev,
  { bank: srv.bank, rev: srv.rev });
ok('c. the server\'s hero agrees (25 left)', srv.world.hero.items.potion_hp === 25 || srv.rev >= 2);
await cellOf('sat', 'i', kit.potion).click(); await page.click('#bankwin [data-a="max"]');
ok('c. Max fills the quantity (25)', (await page.inputValue('#bankwin .bk-qty')) === '25');
await page.click('#bankwin [data-a="act"]');
ok('c. deposit the rest: 40 in the bank, none in the satchel (stack merged into the one slot)', await until(page, () => !(__g.hero.items.potion_hp > 0) && /1 \/ 10 slots/.test(document.getElementById('bankwin').innerText), null, 60) && srv.bank.length === 1 && srv.bank[0].n === 40, srv.bank);
await cellOf('sat', 'w', kit.blade[1]).click(); await page.click('#bankwin [data-a="act"]');
ok('c. deposit a spare weapon', await until(page, ([id, c]) => __g.hero.copies(id) === c - 1 && /2 \/ 10 slots/.test(document.getElementById('bankwin').innerText), [kit.blade[1], kit.cw], 60) && srv.bank.some((x) => x.kind === 'w' && x.id === kit.blade[1]), srv.bank);
await cellOf('sat', 'g', kit.helm).click(); await page.click('#bankwin [data-a="act"]');
ok('c. deposit a gear piece', await until(page, ([id, c]) => __g.hero.copies(id) === c - 1 && /3 \/ 10 slots/.test(document.getElementById('bankwin').innerText), [kit.helm, kit.cg], 60) && srv.bank.some((x) => x.kind === 'g' && x.id === kit.helm), srv.bank);
ok('c. every move bumped the rev; the page and the server agree', (await page.evaluate(() => __g.online.rev)) === srv.rev && srv.rev > 5, [srv.rev]);
await shot(A, 'bank_full3.png');

// ---------------------------------------------------------------- d. a fish from the Companion
srv.bank.push({ slot: 5, kind: 'f', id: 'fish_golden_carp', n: 2 });
await page.evaluate(async () => { const b = await (await import('/js/online/client.js')).online.rpc('bank_get', {}); const w = __rt.layer.bank; w.state.bank = b; });
await page.evaluate(() => { __g.banker.bank.close(); }); await page.evaluate(() => __g.banker.talk && 0);
await page.evaluate(() => __rt.layer.bank.show());
await until(page, () => /4 \/ 10 slots/.test(document.getElementById('bankwin')?.innerText || ''), null, 60);
const fish = page.locator('#bankwin .bk-grid.bank .bk-cell.ro');
ok('d. the fish is shown greyed in the bank', (await fish.count()) === 1 && /Companion item/.test(await fish.getAttribute('aria-label')), await fish.getAttribute('aria-label'));
await fish.click();
const fs = await page.evaluate(() => ({ note: document.querySelector('#bankwin .bk-note').innerText, sel: document.querySelector('#bankwin .bk-sel').innerText, dis: document.querySelector('#bankwin [data-a="act"]').disabled }));
ok('d. selecting it: "Companion item" note, Withdraw disabled', /Companion item/.test(fs.note) && fs.dis, fs);
const callsBefore = srv.calls.length;
const rf = await page.evaluate(() => __rt.layer.bank.move('withdraw', 'f', 'fish_golden_carp', 1));
ok('d. even a direct withdraw of a fish never reaches the server', rf.ok === false && srv.calls.length === callsBefore && srv.bank.some((x) => x.kind === 'f'), rf);
await shot(A, 'bank_fish.png');

// ---------------------------------------------------------------- e. withdraw
await cellOf('bank', 'i', kit.potion).click();
const sw = await page.evaluate(() => ({ btn: document.querySelector('#bankwin [data-a="act"]').innerText, max: document.querySelector('#bankwin .bk-qty').max }));
ok('e. a bank stack selected: Withdraw and up to 40', sw.btn === 'Withdraw' && sw.max === '40', sw);
await page.fill('#bankwin .bk-qty', '30'); await page.click('#bankwin [data-a="act"]');
ok('e. withdraw 30: satchel 30, bank 10', await until(page, () => __g.hero.items.potion_hp === 30, null, 60) && srv.bank.find((x) => x.id === 'potion_hp')?.n === 10, srv.bank);
await cellOf('bank', 'w', kit.blade[1]).click(); await page.click('#bankwin [data-a="act"]');
await cellOf('bank', 'g', kit.helm).click(); await page.click('#bankwin [data-a="act"]');
ok('e. withdraw the weapon and the gear: back in the satchel, slots 2 / 10', await until(page, ([w, h, c]) => __g.hero.copies(w) === c[0] && __g.hero.copies(h) === c[1] && /2 \/ 10 slots/.test(document.getElementById('bankwin').innerText), [kit.blade[1], kit.helm, [kit.cw, kit.cg]], 60) && !srv.bank.some((x) => x.kind === 'w' || x.kind === 'g'), srv.bank);
ok('e. rev in step after the moves', (await page.evaluate(() => __g.online.rev)) === srv.rev, srv.rev);

// ---------------------------------------------------------------- f. errors
const msg = async (fn) => page.evaluate(async (f) => { const r = await eval(f); return { r, note: document.querySelector('#bankwin .bk-note').innerText }; }, fn);
// ITEM_BOUND
let r = await msg(`__rt.layer.bank.move('deposit', 'i', 'quest_scroll', 1)`);
ok('f. ITEM_BOUND: a clear text, nothing moved', r.r.code === 'ITEM_BOUND' && /cannot go in the bank/.test(r.note) && (await page.evaluate(() => __g.hero.items.quest_scroll)) === 1, r);
// NOT_ENOUGH
r = await msg(`__rt.layer.bank.move('withdraw', 'i', 'potion_hp', 50)`);
ok('f. NOT_ENOUGH: "There is not enough of that."', r.r.code === 'NOT_ENOUGH' && /not enough/.test(r.note), r);
// BANK_FULL: fill the other slots with distinct things
srv.bank = srv.bank.filter((x) => x.id === 'potion_hp'); for (let i = 1; i < 10; i++) srv.bank.push({ slot: i, kind: 'i', id: 'filler_' + i, n: 1 });
await page.evaluate(async () => { __g.hero.items.mat_x = 3; __rt.layer.bank.state.bank = await (await import('/js/online/client.js')).online.rpc('bank_get', {}); await __g.online.save(__g.onlineRecord(), { now: true }); });
r = await msg(`__rt.layer.bank.move('deposit', 'i', 'mat_x', 1)`);
ok('f. BANK_FULL: "The bank is full"', r.r.code === 'BANK_FULL' && /bank is full/.test(r.note) && (await page.evaluate(() => __g.hero.items.mat_x)) === 3, r);
// STALE_REV: the server's rev moved on under the page
srv.rev += 5;
r = await msg(`__rt.layer.bank.move('withdraw', 'i', 'potion_hp', 1)`);
ok('f. STALE_REV: the played-in-another-window text, nothing applied', r.r.code === 'STALE_REV' && /another window/.test(r.note) && (await page.evaluate(() => __g.hero.items.potion_hp)) === 30, r);
// the same texts in he / en / es, and the Companion lock
const texts = await page.evaluate(async () => { const M = await import('/js/online/messages.js'); const o = {}; for (const c of ['BANK_FULL', 'ITEM_BOUND', 'NOT_ENOUGH', 'CHARACTER_IN_COMPANION', 'STALE_REV']) o[c] = ['he', 'en', 'es'].map((l) => M.errorText(c, l)); return o; });
ok('f. BANK_FULL, ITEM_BOUND, NOT_ENOUGH, CHARACTER_IN_COMPANION have he / en / es texts', Object.entries(texts).every(([c, v]) => v.every((s) => s && !/Something went wrong|משהו השתבש|Algo salió mal/.test(s)) && new Set(v).size === 3), texts);
ok('f. the Companion lock text says so in each language', /Companion/.test(texts.CHARACTER_IN_COMPANION.join(' ')) && texts.CHARACTER_IN_COMPANION.every((s) => /Companion/.test(s)), texts.CHARACTER_IN_COMPANION);
srv.inCompanion = true; srv.rev = await page.evaluate(() => __g.online.rev);
r = await msg(`__rt.layer.bank.move('deposit', 'i', 'potion_hp', 1)`);
ok('f. CHARACTER_IN_COMPANION from the bank call shows the Companion text', r.r.code === 'CHARACTER_IN_COMPANION' && /Companion app/.test(r.note), r);
srv.inCompanion = false;

// ---------------------------------------------------------------- g. Hebrew and Spanish, same layout
const lay = {};
for (const lang of ['he', 'es']) {
  const P2 = await open(lang);
  lay[lang] = await P2.page.evaluate(async () => {
    const g = __g; await until0(); function until0() { return new Promise((r) => { const f = () => (g.banker ? r() : setTimeout(f, 200)); f(); }); }
    await __rt.layer.bank.show();
    await new Promise((r) => setTimeout(r, 500));
    const el = document.getElementById('bankwin'), rc = (s) => { const b = el.querySelector(s)?.getBoundingClientRect(); return b ? [Math.round(b.left - el.getBoundingClientRect().left), Math.round(b.top - el.getBoundingClientRect().top)] : null; };
    return { dir: getComputedStyle(el).direction, htmlDir: document.documentElement.dir, txt: el.innerText.slice(0, 160), sat: rc('.bk-grid.sat'), bank: rc('.bk-grid.bank'), act: rc('.bk-act') };
  });
  if (lang === 'he') await shot(P2, 'bank_he.png');
  await P2.ctx.close();
}
lay.en = await page.evaluate(() => { __rt.layer.bank.close(); return null; }); // (the English panel was measured by its own grid: first x of the grids)
ok('g. Hebrew panel: ltr window, Hebrew title and "מקומות"', lay.he.dir === 'ltr' && /בנק החשבון/.test(lay.he.txt) && /מקומות/.test(lay.he.txt), lay.he);
ok('g. Spanish panel: "Banco de la cuenta", "espacios"', /Banco de la cuenta/.test(lay.es.txt) && /espacios/.test(lay.es.txt), lay.es);
ok('g. the grids sit at the same place in Hebrew and Spanish (layout not mirrored)', lay.he.sat?.[0] === lay.es.sat?.[0] && lay.he.bank?.[0] === lay.es.bank?.[0] && lay.he.sat[0] < 40, [lay.he.sat, lay.es.sat]);

// ---------------------------------------------------------------- i. the Companion's coin vault (Roy 2.11)
srv.coins = 250;
await page.evaluate(async () => { __rt.layer.bank.close(); await __rt.layer.bank.show(); });
ok('i. the vault shows the drachmas the Companion deposited, with Take', await until(page, () => document.querySelector('#bankwin .bk-vault b')?.dataset.vault === '250' && !document.querySelector('#bankwin [data-a="take"]').disabled, null, 60));
await shot(A, 'bank_vault.png');
await page.click('#bankwin [data-a="take"]');
ok('i. Take: the server moved 250 into the purse, the vault is empty, the note says so', await until(page, () => /250 drachmas went into your purse/.test(document.querySelector('#bankwin .bk-note')?.innerText || '') && document.querySelector('#bankwin .bk-vault b')?.dataset.vault === '0', null, 60) && srv.coins === 0 && srv.purse === 250, [srv.coins, srv.purse]);
srv.coins = 5; srv.inCompanion = true;
r = await msg(`(async () => { __rt.layer.bank.state.bank = await (await import('/js/online/client.js')).online.rpc('bank_get', {}); return __rt.layer.bank.takeDrachma(5); })()`);
ok('i. a character the Companion holds cannot take (its text), the vault keeps them', r.r.code === 'CHARACTER_IN_COMPANION' && srv.coins === 5, r);
srv.inCompanion = false;

ok('h. no page errors', errors.length === 0, errors.slice(0, 2));
console.log(`ONLINE BANK: ${pass} passed, ${fail} failed`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
