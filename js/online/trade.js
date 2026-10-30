// BETA ONLINE (Roy 29.10): "Need to add trade between characters, as an option on the right mouse button."
// Trade on the right-click menu (playermenu.js) of a player standing near. Online only: layer.js installs it.
//
// The steps, as both players see them:
//   1. A asks (Trade on B's menu): B gets a card at the top (Accept / Decline) that declines by itself after TRADE.ask seconds.
//      No card when B is already trading or in a fight (A is told B is busy), and none for a player farther than TRADE.reach.
//   2. Accepted: a trade window opens on both sides. Each puts things from her satchel (and drachmas) into her side; both
//      sides are shown to both as they change. Quest items, keys, the creation outfit and anything worn (the weapon in hand,
//      the gear on, the shield put away) cannot go in (unequip first: a spare copy of a worn piece can).
//   3. Each presses Lock; when both sides are locked, each presses Confirm. Any change (either side) unlocks both and takes
//      back a confirm already sent.
//   4. The trade is called off for both when either one: closes the window, walks farther than TRADE.far away, is drawn
//      into a fight, dies, leaves the world (the other then sees her gone), or does not confirm within TRADE.wait seconds.
//
// How the two pages talk: signed messages on their zone channel (realtime.js sendZone / onZone, event 'tr', each to one
// character), small: an offer is {d: drachmas, i: [[kind, id, n], ...]} (kind i an item, w a weapon, g gear; at most 12).
// The trade itself is the server's (server/supabase/migrations/20261105120000_trade.sql): on Confirm, each page saves its
// world now and holds every later save (play.js freeze), then calls trade_confirm with both offers as it sees them and the
// rev of that save. The second confirm with the same two offers commits: the server moves the drachmas between the two
// rows and the items between the two saved worlds, in one transaction, and moves both revs on; each page then makes the
// same change to its hero, takes the new rev (play.js thaw) and saves at once, and asks the server for its purse
// (progress.js sync: drachmas never change here). A second confirm, a lost answer, a page that asks again: the server
// answers the same and moves nothing twice. What this protects and what it cannot: see the migration's head and the report.
import { t } from '../i18n.js';
import { L } from '../text.js';
import { ITEMS, WEAPONS, GEAR, forgedWeapon, itemOf, iconFor } from '../weapons.js';
import { gameWindow, putIcon, onlineCss } from './inspect.js';
import { tradeRoom, TX as SATX, TAB_NAME as SAT_TAB } from '../satchel.js'; // Roy 29.10: no trade into a full satchel tab

export const TRADE = {
  reach: 10,     // m: Trade on the menu, and the card, only for a player this near
  far: 20,       // m: farther apart than this, the trade is called off
  ask: 20,       // s: the card declines by itself after this
  wait: 60,      // s: confirmed, waiting for the other's confirm, at most this long
  max: 12,       // entries a side
  stack: 9999,   // the most of one thing a satchel takes from a trade (and, Roy 29.10, the tab's free slots: satchel.js tradeRoom)
  poll: 1500,    // ms between asking the server while waiting for the other's confirm
};
export const NEVER = new Set(['drachma', 'lethe_water', 'val_dress', 'battle_dress', 'leather_chiton', 'dark_chiton']); // (the server refuses these too; Roy 29.10: the creator's three outfits)
// quest things and keys stay with the one who found them; Roy 29.10: "refused by the SERVER too" (20261106120000_server_checks.sql:
// trade_confirm answers TRADE_UNTRADEABLE for any of them, the creation outfits too)
const NO_KIND = new Set(['quest', 'key', 'coin']);
export const TRADE_OK = new Set(['sun_shard', 'star_shard']); // quest-kind arrow materials Roy lets trade (29.10)
const noTrade = (id) => (NO_KIND.has(ITEMS[id]?.kind) || String(id).startsWith('qi_')) && !TRADE_OK.has(id); // (qi_: a quest's own item, js/questitems.js)
const ID_RE = /^[A-Za-z0-9_@.:-]{1,80}$/;

export const TX = {
  trade: L('מסחר', 'Trade'), menu: L('מסחר', 'Trade'),
  ask: L('{name} רוצה לסחור איתך.', '{name} wants to trade with you.'), accept: L('לקבל', 'Accept'), decline: L('לסרב', 'Decline'),
  asked: L('ביקשת לסחור עם {name}…', 'You asked {name} to trade…'),
  declined: L('{name} סירבה למסחר.', '{name} declined the trade.'), declinedM: L('{name} סירב למסחר.', '{name} declined the trade.'),
  busy: L('{name} עסוקה כרגע.', '{name} is busy right now.'), busyM: L('{name} עסוק כרגע.', '{name} is busy right now.'),
  noAnswer: L('אין תשובה מ{name}.', 'No answer from {name}.'),
  tooFar: L('צריך לעמוד קרוב יותר כדי לסחור.', 'Stand closer to trade.'), inFight: L('אי אפשר לסחור באמצע קרב.', "You can't trade in the middle of a fight."),
  already: L('את כבר באמצע מסחר.', "You're already trading."), alreadyM: L('אתה כבר באמצע מסחר.', "You're already trading."),
  you: L('את נותנת', 'You give'), youM: L('אתה נותן', 'You give'), they: L('{name} נותנת', '{name} gives'), theyM: L('{name} נותן', '{name} gives'),
  bag: L('מהתיק שלך', 'From your satchel'), bagHint: L('לחיצה מוסיפה אחד, Shift מוסיף הכול. לחיצה על פריט בצד שלך מחזירה אותו.', 'Click adds one, Shift adds all. Click a thing on your side to take it back.'),
  bagEmpty: L('אין בתיק שלך משהו שאפשר לסחור בו.', 'Nothing in your satchel can be traded.'),
  drachma: L('דרכמות', 'Drachmas'),
  lock: L('נעילה', 'Lock'), unlock: L('לבטל נעילה', 'Unlock'), confirm: L('אישור', 'Confirm'), cancel: L('ביטול', 'Cancel'),
  locked: L('נעול', 'Locked'), open: L('פתוח', 'Open'), confirmed: L('אישרה', 'Confirmed'), confirmedM: L('אישר', 'Confirmed'),
  stepLock: L('כששני הצדדים מוכנים: נעילה.', 'When both sides are ready: Lock.'),
  stepConfirm: L('שני הצדדים נעולים: אישור.', 'Both sides are locked: Confirm.'),
  waiting: L('מחכים לאישור של {name}…', 'Waiting for {name} to confirm…'),
  changed: L('משהו השתנה: הנעילה בוטלה.', 'Something changed: unlocked.'),
  done: L('המסחר עם {name} הושלם.', 'Trade with {name} complete.'),
  cancelled: L('המסחר בוטל.', 'The trade was called off.'),
  endBy: L('{name} ביטלה את המסחר.', '{name} called off the trade.'), endByM: L('{name} ביטל את המסחר.', '{name} called off the trade.'),
  endFar: L('התרחקתם מדי: המסחר בוטל.', 'You moved too far apart: the trade was called off.'),
  endFight: L('קרב! המסחר בוטל.', 'A fight! The trade was called off.'),
  endGone: L('{name} כבר לא כאן: המסחר בוטל.', '{name} is gone: the trade was called off.'),
  endTime: L('לא הגיע אישור בזמן: המסחר בוטל.', 'No confirm in time: the trade was called off.'),
  stale: L('השמירה השתנתה באמצע: המסחר בוטל ושום דבר לא עבר.', 'A save came in between: the trade was called off and nothing moved.'),
  missing: L('חסר משהו ממה שהוצע: המסחר בוטל ושום דבר לא עבר.', 'Something offered is missing: the trade was called off and nothing moved.'),
  noDrachma: L('אין מספיק דרכמות: המסחר בוטל ושום דבר לא עבר.', 'Not enough drachmas: the trade was called off and nothing moved.'),
  failed: L('המסחר לא הצליח ({code}). שום דבר לא עבר.', "The trade didn't go through ({code}). Nothing moved."),
  untradeable: L('חפצי משימה, מפתחות ובגדי ההתחלה לא עוברים במסחר. שום דבר לא עבר.', "Quest items, keys and starting outfits can't be traded. Nothing moved."),
  full: L('אי אפשר לקבל יותר מ־{n} מאותו דבר.', "You can't take more than {n} of one thing."),
};
const fmt = (o, v) => t(o).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tx = (o) => esc(t(o));
const uuid = () => globalThis.crypto?.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));

// an offer in its one shape (as the server's private.trade_norm): entries summed, sorted by kind then id; null when bad
export function normOffer(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const d = o.d ?? 0; if (!Number.isInteger(d) || d < 0 || d > 1e12) return null;
  const L0 = o.i ?? []; if (!Array.isArray(L0) || L0.length > TRADE.max) return null;
  const sum = new Map();
  for (const e of L0) {
    if (!Array.isArray(e) || e.length !== 3 || !['i', 'w', 'g'].includes(e[0]) || typeof e[1] !== 'string' || !ID_RE.test(e[1]) || NEVER.has(e[1]) || (e[0] === 'i' && noTrade(e[1])) || !Number.isInteger(e[2]) || e[2] < 1 || e[2] > TRADE.stack) return null;
    const k = e[0] + '\u0000' + e[1]; sum.set(k, (sum.get(k) || 0) + e[2]);
  }
  const i = [...sum].map(([k, n]) => [...k.split('\u0000'), n]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  return i.some((x) => x[2] > TRADE.stack) ? null : { d, i };
}
const sameOffer = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const recOf = (k, id) => (k === 'i' ? ITEMS[id] : k === 'w' ? WEAPONS[id] || forgedWeapon(id) : GEAR[id] || itemOf(id)) || null;
const srcOf = (k) => (k === 'i' ? 'item' : k === 'w' ? 'weapon' : 'gear');

// what of mine can go into a trade, and how many of each: [{ k, id, max }]
export function tradeable(H) {
  if (!H) return [];
  const out = [];
  for (const [id, n] of Object.entries(H.items || {})) {
    const it = ITEMS[id];
    if (!(n > 0) || !it || NEVER.has(id) || noTrade(id) || !ID_RE.test(id)) continue;
    out.push({ k: 'i', id, max: Math.min(TRADE.stack, n | 0) });
  }
  for (const id of H.weapons || []) {
    if (NEVER.has(id) || !ID_RE.test(id)) continue;
    const n = H.copies(id) - (H.weapon === id ? 1 : 0); if (n > 0) out.push({ k: 'w', id, max: n });
  }
  for (const id of H.gearOwned || []) {
    if (NEVER.has(id) || !ID_RE.test(id)) continue;
    const worn = Object.values(H.gear || {}).includes(id) || H.stowedShield === id;
    const n = H.copies(id) - (worn ? 1 : 0); if (n > 0) out.push({ k: 'g', id, max: n });
  }
  return out;
}
// the hero after a trade: what she gave leaves (spares first, as the server), what she got comes (a new piece marked new)
export function applyTrade(H, gave, got) {
  for (const [k, id, n] of gave?.i || []) {
    if (k === 'i') H.takeItem(id, Math.min(n, H.count(id)));
    else H.loseCopies(id, Math.min(n, H.copies(id)));
  }
  for (const [k, id, n] of got?.i || []) {
    if (k === 'i') { H.addItem(id, n); continue; }
    const lst = k === 'w' ? H.weapons : H.gearOwned, nw = k === 'w' ? H.newWeapons : H.newGear;
    if (k === 'g') itemOf(id); else forgedWeapon(id); // (a graded piece's record is made before the lists name it)
    if (lst.includes(id)) H.addSpare(id, n);
    else { lst.push(id); nw?.add?.(id); if (n > 1) H.addSpare(id, n - 1); }
  }
}

export function installTrade(g, rt, { registerAction, sfx = () => {} } = {}) {
  onlineCss();
  let T = null, nudgeOff = null, nudgeFor = null;
  const applied = new Set(); // trades already made on this hero (the server answers a done trade again and again)
  const ui = () => g.ui;
  const toast = (s, ms = 3800) => { if (s) ui()?.toast?.(esc(s), ms); };
  const me = () => rt.meId?.() || null;
  const H = () => g.hero;
  const m = (p) => p?.appearance?.body === 'm';
  const nameOf = (id) => rt.players().get(id)?.name || T?.name || '?';
  const g1 = (f, mf, id) => (m(rt.players().get(id)) ? mf : f); // the player's form (Hebrew: she / he)
  const iAmM = () => g.onlineChar?.body === 'm'; // (my own Hebrew form: the body chosen at creation)
  const send = (k, o = {}) => (T ? rt.sendZone('tr', { k, id: T.id, to: T.other, ...o }) : null);
  const fighting = () => !!(g.inCombat?.() || g.storyFight || (g.enemies || []).some((e) => e.state === 'chase' && !e.dead && g.player && e.pos.distanceTo(g.player.pos) < 20));
  const distTo = (id) => { const p = rt.players().get(id), P = g.player?.pos; return p && P && Number.isFinite(p.x) ? Math.hypot(p.x - P.x, p.z - P.z) : Infinity; };
  const rpc = (fn, a) => rt.rpc(fn, { p_char: me(), ...a });

  // the server's nudges on my own channel: the other confirmed, or the trade was made / called off
  function hearServer() {
    const id = me(); if (!id || nudgeFor === id) return;
    nudgeOff?.(); nudgeFor = id;
    nudgeOff = rt.on('player:' + id, (msg, meta) => { if (meta?.from == null && msg?.type === 'trade' && T && msg.id === T.id) { if (msg.state === 'waiting') { T.theirConf = true; render(); } else if (T.phase === 'confirm') check(); } });
  }

  // ---------------------------------------------------------------- 1. asking
  function request(p) {
    if (T) { toast(t(iAmM() ? TX.alreadyM : TX.already)); return false; }
    if (fighting() || g.player?.dead) { toast(t(TX.inFight)); return false; }
    if (distTo(p.character_id) > TRADE.reach) { toast(t(TX.tooFar)); return false; }
    hearServer();
    T = { id: uuid(), other: p.character_id, name: p.name, role: 'asker', phase: 'ask', at: performance.now() };
    send('req');
    toast(fmt(TX.asked, { name: p.name }), 3000); sfx('ui');
    return true;
  }
  let card = null;
  function prompt(from, id) {
    const p = rt.players().get(from);
    T = { id, other: from, name: p?.name || '?', role: 'asked', phase: 'prompt', at: performance.now() };
    hearServer();
    const stack = document.querySelector('.soinvstack') || (() => { const s = document.createElement('div'); s.className = 'soinvstack'; (document.getElementById('ui') || document.body).appendChild(s); return s; })();
    card = document.createElement('div'); card.className = 'soinvcard trcard'; card.dataset.id = id;
    card.innerHTML = `<i class="ic trade"></i><span>${esc(fmt(TX.ask, { name: T.name }))}</span><button type="button" class="sobtn go" data-a="yes">${tx(TX.accept)}</button><button type="button" class="sobtn" data-a="no">${tx(TX.decline)}</button><b class="trclock" style="animation-duration:${TRADE.ask}s"></b>`;
    card.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; sfx('ui'); answer(b.dataset.a === 'yes'); });
    stack.appendChild(card); sfx('quest_new');
  }
  function dropCard() { card?.remove(); card = null; }
  function answer(yes, why = 'no') {
    if (!T || T.phase !== 'prompt') return;
    dropCard();
    if (!yes) { send('dec', { why }); T = null; return; }
    if (fighting()) { send('dec', { why: 'busy' }); T = null; toast(t(TX.inFight)); return; }
    send('acc'); openWindow();
  }

  // ---------------------------------------------------------------- 2. the window
  let W = null;
  function openWindow() {
    Object.assign(T, { phase: 'open', mine: { d: 0, i: [] }, theirs: { d: 0, i: [] }, mv: 0, tv: 0, myLock: false, theirLock: null, theirConf: false, at: performance.now() });
    W = gameWindow({ id: 'trwin', title: t(TX.trade), cls: 'trwin', onClose: () => { W = null; ui()?.itemTipHide?.(); if (T && T.phase !== 'end') end('cancel'); } });
    W.sub.textContent = T.name;
    W.body.innerHTML = `<div class="trd-cols"><section class="trd-side mine"><h3>${tx(iAmM() ? TX.youM : TX.you)}</h3><div class="trd-grid" data-side="mine"></div>
        <label class="trd-dr"><span class="trd-coin" aria-hidden="true"></span><input type="number" min="0" step="1" inputmode="numeric" name="trdrachma" value="0" aria-label="${tx(TX.drachma)}"><small>${tx(TX.drachma)}</small></label><p class="trd-st"></p></section>
      <section class="trd-side theirs"><h3></h3><div class="trd-grid" data-side="theirs"></div><p class="trd-dr them"><span class="trd-coin" aria-hidden="true"></span><b dir="ltr">0</b><small>${tx(TX.drachma)}</small></p><p class="trd-st"></p></section></div>
      <div class="trd-bag"><h4>${tx(TX.bag)}</h4><div class="trd-grid bag" data-side="bag"></div><p class="trd-hint">${tx(TX.bagHint)}</p></div>
      <div class="trd-foot"><button type="button" class="sobtn" data-a="lock"></button><button type="button" class="sobtn go" data-a="confirm">${tx(TX.confirm)}</button><button type="button" class="sobtn" data-a="cancel">${tx(TX.cancel)}</button></div>
      <p class="omsg" role="status" aria-live="polite"></p>`;
    const el = W.el;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !T) return;
      if (b.dataset.a === 'lock') { sfx('ui'); setLock(!T.myLock); return; }
      if (b.dataset.a === 'confirm') { sfx('ui'); confirm(); return; }
      if (b.dataset.a === 'cancel') { sfx('ui'); end('cancel'); return; }
      const c = b.closest('.trd-cell'); if (!c || T.phase !== 'open') return;
      const side = c.parentElement.dataset.side, k = c.dataset.k, id = c.dataset.id;
      if (side === 'bag') { const x = tradeable(H()).find((q) => q.k === k && q.id === id); const have = T.mine.i.find((q) => q[0] === k && q[1] === id)?.[2] || 0; if (x) change(k, id, e.shiftKey ? x.max - have : 1); }
      else if (side === 'mine') change(k, id, e.shiftKey ? -Infinity : -1);
    });
    const inp = el.querySelector('input[name="trdrachma"]');
    inp.addEventListener('keydown', (e) => e.stopPropagation()); // (the field's keys are not the game's)
    inp.addEventListener('change', () => { if (!T) return; const v = Math.max(0, Math.min(Math.floor(+inp.value || 0), H()?.count('drachma') | 0)); inp.value = String(v); if (v !== T.mine.d) { T.mine = { ...T.mine, d: v }; bump(); } });
    // the satchel's hover card on every thing shown
    const tip = (c) => { const k = c.dataset.k, id = c.dataset.id, r = recOf(k, id); if (r) ui()?.itemTipFor?.(c, { ...r, id, icon: iconFor(id), count: +c.dataset.n || 1 }, srcOf(k)); };
    el.addEventListener('mouseover', (e) => { const c = e.target.closest('.trd-cell'); if (c) tip(c); });
    el.addEventListener('mouseout', (e) => { const c = e.target.closest('.trd-cell'); if (c && !c.contains(e.relatedTarget)) ui()?.itemTipHide?.(); });
    render();
    const r = el.getBoundingClientRect(); if (!W.win.restore()) W.win.place((innerWidth - r.width) / 2, Math.max(56, (innerHeight - r.height) / 2 - 20));
    sfx('inv_open');
  }
  const cellHtml = (k, id, n, cls = '') => { const r = recOf(k, id); return `<button type="button" class="trd-cell bcell${cls}" data-k="${k}" data-id="${esc(id)}" data-n="${n}" aria-label="${esc(`${t(r?.name || id)}${n > 1 ? ' ×' + n : ''}`)}"><span class="tic"></span>${n > 1 ? `<span class="n" dir="ltr">${n}</span>` : ''}</button>`; };
  function grid(el, list, cls = '') {
    const sig = JSON.stringify(list) + cls; if (el.dataset.sig === sig) return; el.dataset.sig = sig;
    el.innerHTML = list.map(([k, id, n]) => cellHtml(k, id, n, cls)).join('') + (el.dataset.side !== 'bag' ? Array.from({ length: Math.max(0, TRADE.max - list.length) }, () => '<span class="trd-cell empty" aria-hidden="true"></span>').join('') : '');
    for (const c of el.querySelectorAll('.trd-cell[data-id]')) putIcon(c.querySelector('.tic'), c.dataset.id);
  }
  const theirLockOk = () => !!T?.theirLock && T.theirLock.v === T.tv && T.theirLock.tv === T.mv;
  const bothLocked = () => !!T?.myLock && theirLockOk();
  // what I would get that my satchel cannot take (TRADE.stack of one thing), or null
  function overflow() {
    const h = H(); if (!T || !h) return null;
    for (const [k, id, n] of T.theirs.i) { const have = k === 'i' ? h.count(id) : h.copies(id); if (have + n > TRADE.stack) return fmt(TX.full, { n: TRADE.stack }); }
    const tab = tradeRoom(h, T.mine, T.theirs); if (tab) return fmt(iAmM() ? SATX.tradeFullM : SATX.tradeFull, { tab: t(SAT_TAB[tab]) }); // Roy 29.10: her satchel's slots (satchel.js): Confirm stays off
    return null;
  }
  function render() {
    if (!W || !T) return;
    const el = W.el, h = H();
    grid(el.querySelector('.trd-grid[data-side="mine"]'), T.mine.i);
    grid(el.querySelector('.trd-grid[data-side="theirs"]'), T.theirs.i);
    const bag = tradeable(h).map((x) => { const used = T.mine.i.find((q) => q[0] === x.k && q[1] === x.id)?.[2] || 0; return [x.k, x.id, x.max - used]; }).filter((x) => x[2] > 0);
    const bagEl = el.querySelector('.trd-grid.bag');
    if (bag.length) grid(bagEl, bag, T.phase === 'open' ? '' : ' off'); else if (!bagEl.querySelector('.trd-none')) { bagEl.dataset.sig = ''; bagEl.innerHTML = `<p class="trd-none">${tx(TX.bagEmpty)}</p>`; }
    el.querySelector('.theirs h3').textContent = fmt(g1(TX.they, TX.theyM, T.other), { name: T.name });
    el.querySelector('.trd-dr.them b').textContent = String(T.theirs.d);
    const inp = el.querySelector('input[name="trdrachma"]'); if (document.activeElement !== inp) inp.value = String(T.mine.d);
    inp.disabled = T.phase !== 'open'; inp.max = String(h?.count('drachma') | 0);
    const st = (side, locked, conf) => { const p = el.querySelector(`.${side} .trd-st`); p.className = 'trd-st' + (conf ? ' conf' : locked ? ' on' : ''); p.textContent = conf ? t(side === 'mine' ? TX.confirmed : g1(TX.confirmed, TX.confirmedM, T.other)) : t(locked ? TX.locked : TX.open); };
    st('mine', T.myLock, T.phase === 'confirm'); st('theirs', theirLockOk(), T.theirConf && theirLockOk());
    el.querySelector('.mine').classList.toggle('locked', !!T.myLock); el.querySelector('.theirs').classList.toggle('locked', theirLockOk());
    const lb = el.querySelector('[data-a="lock"]'); lb.textContent = t(T.myLock ? TX.unlock : TX.lock); lb.disabled = T.phase !== 'open'; lb.setAttribute('aria-pressed', String(!!T.myLock));
    const full = overflow();
    const cb = el.querySelector('[data-a="confirm"]'); cb.disabled = !(T.phase === 'open' && bothLocked() && !full);
    const msg = T.phase === 'confirm' ? fmt(TX.waiting, { name: T.name }) : full || (bothLocked() ? t(TX.stepConfirm) : T.note || t(TX.stepLock));
    const o = el.querySelector('.omsg'); o.textContent = msg; o.className = 'omsg' + (full ? ' err' : T.phase === 'confirm' || bothLocked() ? ' ok' : '');
  }

  // ---------------------------------------------------------------- my side changes; locks
  function change(k, id, dn) {
    if (!T || T.phase !== 'open') return;
    const L0 = T.mine.i.map((x) => [...x]), e = L0.find((x) => x[0] === k && x[1] === id);
    const max = tradeable(H()).find((x) => x.k === k && x.id === id)?.max || 0;
    if (e) e[2] = Math.max(0, Math.min(max, e[2] + dn)); else if (dn > 0) { if (L0.length >= TRADE.max) return; L0.push([k, id, Math.min(max, dn)]); }
    const next = normOffer({ d: T.mine.d, i: L0.filter((x) => x[2] > 0) }); if (!next || sameOffer(next, T.mine)) return;
    T.mine = next; sfx(dn > 0 ? 'pickup' : 'ui'); bump();
  }
  // a new version of my side: both locks off, sent
  function bump(note = null) {
    T.mv++; const had = T.myLock || theirLockOk(); T.myLock = false; T.note = had ? t(TX.changed) : note;
    send('off', { v: T.mv, o: T.mine });
    render();
  }
  function setLock(on) {
    if (!T || T.phase !== 'open') return;
    T.myLock = !!on; T.note = null; send('lock', { on: T.myLock, v: T.mv, tv: T.tv }); render();
  }
  // my side checked against my satchel now (a potion drunk, a sword taken in hand since): what is gone leaves the offer
  function recheck() {
    if (!T?.mine || T.phase !== 'open') return;
    const av = tradeable(H()), purse = H()?.count('drachma') | 0;
    const i = T.mine.i.map(([k, id, n]) => [k, id, Math.min(n, av.find((x) => x.k === k && x.id === id)?.max || 0)]).filter((x) => x[2] > 0);
    const next = normOffer({ d: Math.min(T.mine.d, purse), i });
    if (next && !sameOffer(next, T.mine)) { T.mine = next; bump(); }
  }

  // ---------------------------------------------------------------- 3. confirm: the server makes the trade
  let pollT = 0, waitUntil = 0;
  async function confirm() {
    if (!T || T.phase !== 'open' || !bothLocked() || overflow()) return;
    const id = T.id; T.phase = 'confirm'; render();
    const sess = g.online;
    try { await g.onlineProgress?.flush?.(); } catch { /* the purse is checked on the server anyway */ }
    const rev = sess ? await sess.freeze(g.onlineRecord?.()) : null;
    if (!T || T.id !== id || T.phase !== 'confirm' || !bothLocked()) { sess?.thaw(); if (T?.id === id && T.phase === 'confirm') { T.phase = 'open'; render(); } return; } // (something changed meanwhile)
    let v;
    try { v = await rpc('trade_confirm', { p_trade: id, p_with: T.other, p_mine: T.mine, p_theirs: T.theirs, p_rev: rev }); }
    catch (e) { sess?.thaw(); if (T?.id === id) { T.phase = 'open'; T.myLock = false; send('lock', { on: false, v: T.mv, tv: T.tv }); T.note = e?.code === 'TRADE_UNTRADEABLE' ? t(TX.untradeable) : fmt(TX.failed, { code: e?.code || 'NETWORK' }); render(); } return; }
    if (T?.id !== id) return;
    waitUntil = performance.now() + TRADE.wait * 1000;
    take(v);
  }
  // the server's answer about my trade
  function take(v) {
    if (!T || !v || v.id !== T.id) return;
    if (v.state === 'done') return finish(v);
    if (v.state === 'cancelled' || v.state === 'none') return fail(v.reason);
    if (T.phase === 'confirm') { send('conf'); clearTimeout(pollT); pollT = setTimeout(check, TRADE.poll); }
  }
  async function check() {
    clearTimeout(pollT);
    if (!T || T.phase !== 'confirm') return;
    if (performance.now() > waitUntil) { await withdraw(); if (T?.phase === 'open') end('time'); return; }
    let v = null; try { v = await rpc('trade_state', { p_trade: T.id }); } catch { /* asked again below */ }
    if (v) take(v); else pollT = setTimeout(check, TRADE.poll);
  }
  // my confirm taken back (an offer changed): back to the open window, saves running again; a trade done meanwhile is done
  async function withdraw() {
    if (!T || T.phase !== 'confirm') return;
    const id = T.id; clearTimeout(pollT);
    let v = null; try { v = await rpc('trade_withdraw', { p_trade: id }); } catch { /* the server keeps the confirm: it can only commit what I agreed to */ }
    if (T?.id !== id) return;
    if (v?.state === 'done') return finish(v);
    g.online?.thaw();
    if (v?.state === 'cancelled') return fail(v.reason);
    T.phase = 'open'; render();
  }
  async function finish(v) {
    if (applied.has(v.id)) return; applied.add(v.id);
    clearTimeout(pollT);
    const h = H(), name = T?.name || '';
    if (h) applyTrade(h, v.gave, v.got);
    // drachmas: the server's purse is the truth (it moved them); without a server row (a dev start), here
    const viaServer = !!(g.onlineChar?.id && g.onlineProgress?.sync);
    if (!viaServer && h) { const d = (v.got?.d || 0) - (v.gave?.d || 0); if (d > 0) h.addItem('drachma', d); else if (d < 0) h.takeItem('drachma', Math.min(-d, h.count('drachma'))); }
    await g.online?.thaw(Number.isInteger(v.rev) ? v.rev : undefined); // (the new rev, and what waited saved now, with the trade in it)
    if (viaServer) { try { await g.onlineProgress.sync(); } catch { /* the next report brings it */ } }
    if (T?.id === v.id) { send('done'); T.phase = 'end'; T = null; }
    W?.close(); W = null;
    g.syncHud?.(true); if (ui()?.invOpen && g.invData) ui().refreshInventory?.(g.invData());
    toast(fmt(TX.done, { name }), 4200); sfx('gold');
    g.trade.last = { id: v.id, gave: v.gave, got: v.got, rev: v.rev, drachma: v.drachma };
  }
  function fail(reason) {
    clearTimeout(pollT);
    g.online?.thaw();
    const s = reason === 'STALE' ? TX.stale : reason === 'ITEMS_MISSING' ? TX.missing : reason === 'NO_DRACHMA' ? TX.noDrachma : TX.cancelled;
    if (T) { send('end', { why: 'server' }); T.phase = 'end'; T = null; }
    W?.close(); W = null; dropCard();
    toast(t(s), 5000);
  }

  // ---------------------------------------------------------------- 4. calling it off
  function end(why, { quiet = false } = {}) {
    if (!T) return;
    const was = T; clearTimeout(pollT);
    if (was.phase !== 'end') send('end', { why });
    was.phase = 'end'; T = null;
    dropCard();
    // a confirm already sent: called off on the server too (a trade it already made stays made, and is taken in)
    rpc('trade_cancel', { p_trade: was.id }).then((v) => { if (v?.state === 'done') { T = was; finish(v); } else g.online?.thaw(); }, () => g.online?.thaw());
    W?.close(); W = null;
    if (quiet) return;
    const n = { name: was.name };
    const s = why === 'far' ? t(TX.endFar) : why === 'fight' ? t(TX.endFight) : why === 'gone' ? fmt(TX.endGone, n) : why === 'time' ? t(TX.endTime) : why === 'cancel' ? t(TX.cancelled) : null;
    toast(s, 4200);
  }

  // ---------------------------------------------------------------- the messages
  rt.onZone('tr', (msg, from) => {
    if (!msg || typeof msg !== 'object' || msg.to !== me() || typeof msg.id !== 'string' || msg.id.length > 64) return;
    if (msg.k === 'req') {
      if (T) { if (T.id !== msg.id) rt.sendZone('tr', { k: 'dec', id: msg.id, to: from, why: 'busy' }); return; }
      if (fighting() || g.player?.dead || g.state !== 'play' || distTo(from) > TRADE.reach + 2) { rt.sendZone('tr', { k: 'dec', id: msg.id, to: from, why: 'busy' }); return; }
      prompt(from, msg.id); return;
    }
    if (!T || T.id !== msg.id || T.other !== from) return;
    const n = { name: T.name };
    if (msg.k === 'acc' && T.phase === 'ask') { openWindow(); sfx('quest_new'); return; }
    if (msg.k === 'dec' && T.phase === 'ask') { T = null; toast(fmt(msg.why === 'busy' ? g1(TX.busy, TX.busyM, from) : g1(TX.declined, TX.declinedM, from), n)); return; }
    if (msg.k === 'end') {
      const was = T; T.phase = 'end'; dropCard();
      if (was.phase !== 'prompt') toast(msg.why === 'far' ? t(TX.endFar) : msg.why === 'fight' ? t(TX.endFight) : fmt(g1(TX.endBy, TX.endByM, from), n), 4200);
      T = null; W?.close(); W = null;
      rpc('trade_cancel', { p_trade: was.id }).then((v) => { if (v?.state === 'done') { T = was; finish(v); } else g.online?.thaw(); }, () => g.online?.thaw());
      return;
    }
    if (!T.mine) return; // (the window is not open yet)
    if (msg.k === 'off' && Number.isInteger(msg.v) && msg.v > T.tv) {
      const o = normOffer(msg.o); if (!o) return;
      const had = T.myLock || theirLockOk();
      T.tv = msg.v; T.theirs = o; T.theirLock = null; T.theirConf = false; T.myLock = false; T.note = had ? t(TX.changed) : null;
      if (T.phase === 'confirm') withdraw();
      render(); return;
    }
    if (msg.k === 'lock') { T.theirLock = msg.on ? { v: msg.v, tv: msg.tv } : null; if (!msg.on) T.theirConf = false; if (!msg.on && T.phase === 'confirm') withdraw(); render(); return; }
    if (msg.k === 'conf') { T.theirConf = true; render(); return; }
    if (msg.k === 'done' && T.phase === 'confirm') { check(); return; }
  });
  // who left, how far, a fight: checked twice a second while a trade is on
  setInterval(() => {
    if (!T) return;
    if (T.phase === 'ask' && performance.now() - T.at > (TRADE.ask + 3) * 1000) { const n = T.name; T = null; toast(fmt(TX.noAnswer, { name: n })); return; }
    if (T.phase === 'prompt' && performance.now() - T.at > TRADE.ask * 1000) { answer(false, 'timeout'); return; }
    if (T.phase === 'ask') return;
    if (!rt.players().has(T.other) || rt.status !== 'on') return end('gone');
    if (g.player?.dead || g.state !== 'play') return end('cancel', { quiet: true });
    if (fighting()) return end('fight');
    if (distTo(T.other) > TRADE.far) return end('far');
    if (T.phase === 'open') { recheck(); render(); }
  }, 500);

  registerAction({ id: 'trade', label: TX.menu, order: 12, show: (p) => !!me() && p.character_id !== me(), run: (p) => request(p) });
  const api = { request, answer, confirm, end, setLock, change, get state() { return T; }, get win() { return W; }, tradeable: () => tradeable(H()), applied, last: null };
  g.trade = api;
  return api;
}
