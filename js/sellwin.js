// The sale window (Roy 27.10, #11: "every shop needs an option to sell whatever you want: it really opens the shop's window
// facing your INVENTORY and you choose what to sell"). Any shopkeeper's "Sell" button opens it (shops.js Shops.sellWin; the
// alchemist's too, fusion.js, and the riding trader's, encounters.js), in the campaign and online alike.
// Roy r37: "the system for selling items to a shop must be more comfortable: in sell mode a DOUBLE CLICK sells right away,
// not piling up and then selling; nothing to pile up, sell at once; and a bigger, more comfortable list". So there is no
// pile and no "Sell for N" any more.
// Roy 05.11 ("selling fast"): no window and no question pops up when she sells: she clicks SELL again and again with the mouse
// in one spot, and each click sells one piece at once:
//   * one big list of everything she may sell (two columns on a wide screen): each row her item's icon, its name in its
//     grade's colour, what it is (weapon / armour / item, its level), how many she has, the price each and for all of them
//   * a click on a row's "Sell" sells ONE piece at once (a stack: one of it; Shift+click: the whole stack); a double click on
//     the row or Enter on it sells one too; a single click on the row only picks it
//   * nothing moves under the pointer: the rows keep their places while the window is open (a sale never re-sorts them),
//     and a row sold out stays where it was, greyed, its button "Sold" and dead, so the next click never sells the row
//     that would have slid into its place. A sort button re-sorts (and drops the sold-out rows)
//   * the feedback is small: a "+N" floats up from the button, a coin sound, the line at the top says what was sold
//   * an Epic or Legendary piece (the guard r37 had, now without a question): its first click arms the button in place
//     ("Confirm?", the line says why) and a second click within a few seconds sells it; the game has no item lock
//   * online, every sale is still the same shops.js sellItems; the save to the server waits until the clicks stop (Shops
//     sellWin: one save a moment after the last sale, and one as the window closes), so fast clicks are not a save each
//   * sorted by price (the dearest first), by name, or by kind; the choice is kept while the game runs
// What can be sold and for how much is shops.js sellList (never what she wears or holds, a quest's or a key item, a story
// keepsake, coins or relics; online every price is x1.5, as every coin she earns there). Each sale goes through
// shops.js sellItems at once (online: saved at once with the purse, as every trade).
// Roy 08.11: a stack's row also has a quantity stepper (-, a number, +, +10, Max; default 1): the row's Sell sells that many, at once, as
// before ("Sell" with 1 is the old one-click sale; Shift+click or Max then Sell: the whole stack). Hovering a row (or keyboard focus, or
// the controller's Y) shows the satchel's hover card with the item's stats (ui.js shopTip).
// openSellWin(g, { who, title, list(), sell(picks), flush() }) resolves 'back' (back to the shop's wares) or undefined (closed).
import { t, NAMES } from './i18n.js';
import { ITEMS, iconFor } from './weapons.js';
import { QTY, qtyHtml, wireQty, clampQty } from './shopqty.js'; // Roy 08.11: the quantity stepper (-, number, +, +10, Max) on a stack's row

const L = (he, en, es) => ({ he, en, es: es ?? en });
const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
export const SX = {
  title: L('מכירה', 'Sell', 'Vender'),
  intro: L('כל לחיצה על "למכור" מוכרת מיד את הכמות שנבחרה (ברירת מחדל: אחד). Shift ולחיצה: את כל הערימה.', 'Each click on Sell sells the chosen number at once (one, unless you change it). Shift+click: the whole stack.', 'Cada clic en Vender vende una pieza al instante. Mayús+clic: todo el montón.'),
  empty: L('אין בתיק שלך מה שאפשר למכור כאן.', 'Nothing in your satchel can be sold here.', 'Nada de tu morral se puede vender aquí.'),
  each: L('ליחידה', 'each', 'c/u'),
  sell: L('למכור', 'Sell', 'Vender'),
  sellN: L('למכור {n}', 'Sell {n}', 'Vender {n}'),
  sort: L('מיון', 'Sort', 'Ordenar'),
  byPrice: L('מחיר', 'Price', 'Precio'),
  byName: L('שם', 'Name', 'Nombre'),
  byKind: L('סוג', 'Kind', 'Tipo'),
  kind: { weapon: L('נשק', 'Weapon', 'Arma'), gear: L('שריון', 'Armour', 'Armadura'), item: L('פריט', 'Item', 'Objeto') },
  lv: L('רמה {n}', 'Lv {n}', 'Nv {n}'),
  howMany: L('כמה למכור?', 'How many to sell?', '¿Cuántos vender?'),
  stackQ: L('יש לך {n} של {x}. כמה למכור, {each} דרכמות ליחידה?', 'You have {n} of {x}. How many to sell, at {each} drachmas each?', 'Tienes {n} de {x}. ¿Cuántos vender, a {each} dracmas cada uno?'),
  dearT: L('למכור פריט {g}?', 'Sell this {g} piece?', '¿Vender esta pieza {g}?'),
  dearQ: L('{x} הוא פריט {g}. למכור אותו תמורת {p} דרכמות? אי אפשר לקנות אותו בחזרה.', '{x} is {g}. Sell it for {p} drachmas? It cannot be bought back.', '{x} es una pieza {g}. ¿Venderla por {p} dracmas? No se puede recomprar.'),
  grade: { epic: L('אפי', 'Epic', 'Épica'), legendary: L('אגדי', 'Legendary', 'Legendaria') },
  no: L('לא למכור', 'Keep it', 'Conservar'),
  sure: L('לאשר?', 'Confirm?', '¿Confirmar?'),
  sureLine: L('{x} הוא פריט {g}: לחצו שוב על "לאשר?" כדי למכור אותו ב-{p} דרכמות.', '{x} is {g}: click "Confirm?" to sell it for {p} drachmas.', '{x} es una pieza {g}: haz clic en "¿Confirmar?" para venderla por {p} dracmas.'),
  soldOut: L('נמכר', 'Sold', 'Vendido'),
  total: L('סך הכול {p}', 'Total {p}', 'Total {p}'),
  sold: (x, n, p) => L(`נמכר: ${t(x)}${n > 1 ? ` ×${n}` : ''}, קיבלת ${p} דרכמות.`, `Sold: ${t(x)}${n > 1 ? ` ×${n}` : ''}, you got ${p} drachmas.`, `Vendido: ${t(x)}${n > 1 ? ` ×${n}` : ''}, recibiste ${p} dracmas.`),
  back: L('חזרה לסחורה', 'Back to the wares', 'Volver a la mercancía'),
  bye: L('להתראות', 'Goodbye', 'Adiós'),
  kept: L('מה שעלייך, חפצי משימה ומפתחות לא נמכרים.', 'What you wear or hold, quest items and keys are not for sale.', 'Lo que llevas puesto, los objetos de misión y las llaves no se venden.'),
  keptHead: L('לא למכירה (לחצי כדי לדעת למה)', 'Not for sale (click to see why)', 'No se vende (haz clic para ver por qué)'),
};
const KIND_ORDER = { weapon: 0, gear: 1, item: 2 };
const SORTS = {
  price: (a, b) => b.each * b.n - a.each * a.n || b.each - a.each || t(a.name).localeCompare(t(b.name)),
  name: (a, b) => t(a.name).localeCompare(t(b.name)) || b.each - a.each,
  kind: (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (b.lvl || 0) - (a.lvl || 0) || t(a.name).localeCompare(t(b.name)),
};
let sortBy = 'price'; // (kept while the game runs)
export const DEAR = new Set(['epic', 'legendary']); // the grades that need a second click before they are sold
const ARM_MS = 4000; // how long an armed Epic / Legendary "Confirm?" waits for its second click

export function openSellWin(g, { who, title, list, kept, sell, flush } = {}) {
  const ui = g.ui, K = ui.kit, { h, esc, iconAttr, rar, sfx, ico, fbIcon, moveKey } = K, tx = (o) => esc(t(o));
  return new Promise((resolve) => {
    ui.closeShop?.();
    sfx('ui');
    const info = NAMES[who], gname = info ? t(info.n) : '', gcol = info?.c || '#d29a3a';
    const el = h(`<div id="shop" class="overlay qov shopov sellov" role="dialog" aria-modal="true" aria-labelledby="sellttl">
      <div class="qscroll sellscroll"><div class="rod" aria-hidden="true"></div>
        <div class="sheet shopsheet"><div class="shead sphead"></div><div class="spbar" role="group"></div>
          <ul class="offers splist scrolly" aria-labelledby="sellttl"></ul><p class="sbnote">${tx(SX.kept)}</p><div class="sfoot qbtns"></div></div>
      <div class="rod" aria-hidden="true"></div></div></div>`);
    K.root.appendChild(el);
    ui.questOpen = true; ui._adv = null;
    const $ = (s) => el.querySelector(s), prevFocus = document.activeElement;
    // dragall (Roy 19.11: "all the windows in the game can be moved"): a window like the shop's (winmgr.js), dragged by its head
    const sellWin = K.makeDraggable($('.qscroll'), { id: 'sellwin', handle: $('.sphead'), layer: el });
    // rows: what is on the list, in the order it is shown; a row sold out stays (gone) until the next sort
    let rows = [], sel = null, armed = null, armT = 0, keptRows = [];
    const coins = () => g.hero?.count?.('drachma') || 0;
    const coinTag = (n, cls = '') => `<span class="coin ${cls}"><i class="tic" ${iconAttr(iconFor('drachma'), 'drachma', 'diamond')}></i><b dir="ltr">${esc(n)}</b><span class="sr">${tx(ITEMS.drachma.name)}</span></span>`;
    const icon = (e) => `<span class="bigic r-${rar(e.rarity)}"><span class="tic" ${iconAttr(e.icon, e.id, fbIcon(e))}></span></span>`;
    const what = (e) => [esc(t(SX.kind[e.kind] || SX.kind.item)), e.kind !== 'item' && e.lvl ? `<b class="ilv">${esc(fmt(t(SX.lv), { n: e.lvl }))}</b>` : '', DEAR.has(e.rarity) ? esc(t(SX.grade[e.rarity])) : ''].filter(Boolean).join(' · '); // (shop174: the item's level in bold, style.css)
    // quantity: a stack's row has the stepper; the number is kept per row while the window is open
    const qn = new Map(), qOf = (e) => clampQty(qn.get(e.key) || 1, e.n || 1);
    const qHtml = (e) => (e.n > 1 && !e.gone ? qtyHtml({ esc, t }, { n: qOf(e), max: e.n }) : '');
    const sellLabel = (e) => (e.gone ? t(SX.soldOut) : qOf(e) > 1 && e.n > 1 ? fmt(t(QTY.sellN), { n: qOf(e) }) : t(SX.sell));
    const wireRow = (R, e) => {
      const box = R?.querySelector('.qty'); if (!box) return;
      const sb = R.querySelector('.spsell');
      wireQty(box, { get: () => qOf(e), set: (n) => qn.set(e.key, n), max: () => e.n, onChange: () => { if (sb && !sb.classList.contains('arm')) sb.textContent = sellLabel(e); }, onEnter: () => sb?.click() });
    };
    const tipOf = (e) => ({ kind: e.kind, id: e.id, icon: e.icon, name: e.name, rarity: e.rarity });
    const resort = () => { rows = [...(list() || [])].sort(SORTS[sortBy] || SORTS.price); };
    // the inside of a row's pick button (name, what, price): redrawn in place after a sale, the Sell button beside it kept
    const pickHtml = (e) => e.gone
      ? `${icon(e)}<span class="otx"><b class="nm r-${rar(e.rarity)}">${tx(e.name)}</b><small>${tx(SX.soldOut)}</small></span><span class="spprice"></span>`
      : `${icon(e)}<span class="otx"><b class="nm r-${rar(e.rarity)}">${tx(e.name)}${e.n > 1 ? ` <span class="cnt" dir="ltr">×${esc(e.n)}</span>` : ''}</b><small>${what(e)}</small></span>
            <span class="spprice">${coinTag(e.each)}${e.n > 1 ? `<small>${tx(SX.each)} · ${tx({ he: 'הכול', en: 'all', es: 'todo' })} <b dir="ltr">${esc(e.each * e.n)}</b></small>` : ''}</span>`;
    const pickLabel = (e) => `${t(e.name)}${e.n > 1 ? ` ×${e.n}` : ''}${e.gone ? `, ${t(SX.soldOut)}` : `, ${e.each} ${t(ITEMS.drachma.name)} ${t(SX.each)}`}`;
    // (the head line keeps the height it has had: the intro wraps to two lines beside the docked satchel, "Sold: ..." is one, and a
    // shorter head pulled the list up under a still pointer, so the next click at the same spot missed Sell; it never shrinks until
    // the window is drawn anew)
    const setLine = (text, sold = false) => { const q = $('.sphead .qtext'); if (!q) return; const h = q.offsetHeight; if (h > (parseFloat(q.style.minHeight) || 0)) q.style.minHeight = h + 'px'; q.textContent = text; q.classList.toggle('sold', sold); };
    const drawWallet = () => { const w = $('.spbar .wallet'); if (w) w.innerHTML = `${coinTag(coins())}<span class="wl">${tx(ITEMS.drachma.name)}</span>`; };
    const draw = (focusKey, keepFocus = false) => { // (keepFocus: a redraw from outside, focus stays where it is)
      ui.shopTip.hide();
      if (sel && !rows.some((x) => x.key === sel && !x.gone)) sel = null;
      armed = null;
      $('.sphead').innerHTML = `
        <div class="kicker">${ico('bag', 2)}<span id="sellttl">${tx(SX.title)}${title ? ` · ${tx(title)}` : ''}</span>${ico('bag', 2)}</div>
        ${gname ? `<div class="giver"><span class="name" style="--spk:${esc(gcol)}"><span class="rb">${esc(gname)}</span></span></div>` : ''}
        <p class="qtext" role="status" aria-live="polite">${tx(SX.intro)}</p>`;
      // the sorts on the left, her purse on the right (one line: the list keeps the height)
      $('.spbar').innerHTML = `<span class="spsl">${tx(SX.sort)}</span>${['price', 'name', 'kind'].map((k) => `<button type="button" class="slab ghost spsort${sortBy === k ? ' on' : ''}" data-s="${k}" aria-pressed="${sortBy === k}">${tx(SX['by' + k[0].toUpperCase() + k.slice(1)])}</button>`).join('')}
        <div class="wallet"></div>`;
      drawWallet();
      $('.splist').innerHTML = rows.length ? rows.map((e) => `<li class="offer sprow r-${rar(e.rarity)}${e.key === sel ? ' on' : ''}${e.gone ? ' gone' : ''}" data-k="${esc(e.key)}">
          <button type="button" class="sppick" data-k="${esc(e.key)}" aria-pressed="${e.key === sel}" aria-label="${esc(pickLabel(e))}">${pickHtml(e)}</button>
          <span class="spact"><span class="spq">${qHtml(e)}</span><button type="button" class="slab spsell" data-k="${esc(e.key)}"${e.gone ? ' disabled' : ''}>${esc(sellLabel(e))}</button></span></li>`).join('')
        : `<li class="empty-note"><p>${tx(SX.empty)}</p></li>`;
      // Roy 10.11: what she holds and the shop will not take, each with its reason (dispose.js); a click says it again as a toast
      const KP = (kept?.() || []);
      if (KP.length) $('.splist').insertAdjacentHTML('beforeend', `<li class="keptHead"><small>${tx(SX.keptHead)}</small></li>` + KP.map((e) => `<li class="offer sprow kept r-${rar(e.rarity)}" data-kk="${esc(e.key)}"><button type="button" class="sppick" data-kk="${esc(e.key)}" aria-label="${esc(t(e.name) + ': ' + t(e.why))}"><span class="bigic r-${rar(e.rarity)}"><span class="tic" ${iconAttr(e.icon, e.id, fbIcon(e))}></span></span><span class="otx"><b class="nm r-${rar(e.rarity)}">${tx(e.name)}${e.n > 1 ? ` <span class="cnt" dir="ltr">×${esc(e.n)}</span>` : ''}</b><small class="why">${tx(e.why)}</small></span></button></li>`).join(''));
      keptRows = KP;
      $('.sfoot').innerHTML = `<button type="button" class="slab ghost back">${tx(SX.back)}</button><button type="button" class="slab ghost close">${tx(SX.bye)}</button>`;
      wire();
      if (!keepFocus) setTimeout(() => {
        const f = (focusKey && el.querySelector(`.sppick[data-k="${CSS.escape(focusKey)}"]`)) || el.querySelector('.sppick') || $('.close');
        f?.focus({ preventScroll: true });
      }, 20);
    };
    const rowEl = (key) => el.querySelector(`.sprow[data-k="${CSS.escape(key)}"]`);
    const disarm = () => {
      if (!armed) return;
      const b = rowEl(armed)?.querySelector('.spsell'); if (b) { b.classList.remove('arm'); b.textContent = sellLabel(rows.find((x) => x.key === armed) || {}); }
      armed = null; clearTimeout(armT);
    };
    // "+N" floats up from the button (a small mark, gone in under a second; it takes no clicks)
    const floatGain = (b, paid) => {
      if (!b?.isConnected) return;
      const r = b.getBoundingClientRect(), o = el.getBoundingClientRect(), k = el.offsetWidth / Math.max(1, o.width); // (k: the UI's own scale, if any)
      const f = h(`<span class="spgain" aria-hidden="true" dir="ltr">+${esc(paid)}</span>`);
      f.style.left = `${Math.round((r.left + r.width / 2 - o.left) * k)}px`; f.style.top = `${Math.round((r.top - o.top) * k)}px`;
      el.appendChild(f); setTimeout(() => f.remove(), 900);
    };
    // one sale, at once: one piece (all: the whole stack); an Epic or Legendary piece needs its button's second click
    const sellOne = (key, { all = false, btn = null } = {}) => {
      const e = rows.find((x) => x.key === key); if (!e || e.gone || !el.isConnected) return;
      const n = all ? e.n : qOf(e);
      if (DEAR.has(e.rarity) && armed !== key) {
        disarm(); armed = key;
        const b = rowEl(key)?.querySelector('.spsell'); if (b) { b.classList.add('arm'); b.textContent = t(SX.sure); }
        setLine(fmt(t(SX.sureLine), { x: t(e.name), g: t(SX.grade[e.rarity]), p: n * e.each }));
        sfx('ui'); clearTimeout(armT); armT = setTimeout(disarm, ARM_MS);
        return;
      }
      disarm();
      const paid = sell({ [key]: n });
      if (!paid) { sfx('ui'); return; }
      ui.shopTip.fresh();
      // the row in place: what is left of it, or "Sold" (it keeps its place, so the next click under the pointer sells nothing new)
      const now = (list() || []).find((x) => x.key === key);
      if (now) Object.assign(e, now); else { e.n = 0; e.gone = true; }
      const R = rowEl(key), hadFocus = !!R?.contains(document.activeElement); // (before its button is disabled: a disabled button drops the focus)
      if (R) {
        const p = R.querySelector('.sppick'), b = R.querySelector('.spsell');
        p.innerHTML = pickHtml(e); p.setAttribute('aria-label', pickLabel(e));
        if (e.gone) { R.classList.add('gone'); R.classList.remove('on'); b.disabled = true; b.textContent = t(SX.soldOut); if (sel === key) sel = null; }
        qn.set(key, clampQty(qn.get(key) || 1, e.n || 1));
        const sq = R.querySelector('.spq'); if (sq) { sq.innerHTML = qHtml(e); wireRow(R, e); } // (what is left of the stack: the stepper's top follows it)
        if (!e.gone) b.textContent = sellLabel(e);
      }
      setLine(t(SX.sold(e.name, n, paid)), true); drawWallet(); sfx('pickup');
      floatGain(btn || R?.querySelector('.spsell'), paid);
      if (e.gone && (hadFocus || R?.contains(document.activeElement))) { const nx = rows.find((x) => !x.gone && x.key !== key); (nx && el.querySelector(`.sppick[data-k="${CSS.escape(nx.key)}"]`))?.focus({ preventScroll: true }); }
    };
    const pick = (key) => { sel = key; el.querySelectorAll('.sprow').forEach((r) => { const on = r.dataset.k === key; r.classList.toggle('on', on); r.querySelector('.sppick')?.setAttribute('aria-pressed', String(on)); }); };
    const wire = () => {
      el.querySelectorAll('.sppick[data-kk]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); const k = keptRows.find((x) => x.key === b.dataset.kk); if (k) { sfx('ui'); ui.toast?.(esc(t(k.why)), 4200); } }; });
      el.querySelectorAll('.sppick:not([data-kk])').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); if (rowEl(b.dataset.k)?.classList.contains('gone')) return; if (sel !== b.dataset.k) sfx('ui'); pick(b.dataset.k); };
        b.ondblclick = (e) => { e.stopPropagation(); e.preventDefault(); sellOne(b.dataset.k, { all: e.shiftKey }); };
        b.onkeydown = (e) => {
          if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); e.stopPropagation(); pick(b.dataset.k); sellOne(b.dataset.k, { all: e.shiftKey }); return; }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { // (up and down walk the list; a wide screen shows it in two columns)
            const all = [...el.querySelectorAll('.sppick:not([data-kk])')], i = all.indexOf(b), cols = getComputedStyle($('.splist')).gridTemplateColumns.split(' ').length || 1;
            const j = i + (e.key === 'ArrowDown' ? cols : -cols); if (all[j]) { e.preventDefault(); e.stopPropagation(); all[j].focus(); pick(all[j].dataset.k); }
          }
        };
      });
      // (no dblclick handler: each click of a double click is a click, and sells one more)
      el.querySelectorAll('.spsell').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); pick(b.dataset.k); sellOne(b.dataset.k, { all: e.shiftKey, btn: b }); }; b.ondblclick = (e) => { e.stopPropagation(); e.preventDefault(); }; });
      rows.forEach((e) => wireRow(rowEl(e.key), e));
      el.querySelectorAll('.spsort').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); sortBy = b.dataset.s; sfx('ui'); resort(); draw(sel); }; });
      $('.back').onclick = (e) => { e.stopPropagation(); done('back'); };
      $('.close').onclick = (e) => { e.stopPropagation(); done(); };
    };
    // a sale made elsewhere (the "shop:sold" event): the rows take the list's new counts, a row sold out stays as gone
    const onSold = () => {
      if (!el.isConnected) return;
      const now = list() || [];
      for (const r of rows) { const x = now.find((y) => y.key === r.key); if (x) Object.assign(r, x); else { r.n = 0; r.gone = true; } }
      draw(null, true);
    };
    document.addEventListener('shop:sold', onSold);
    const done = (v) => {
      if (!el.isConnected) return;
      document.removeEventListener('shop:sold', onSold);
      clearTimeout(armT);
      if (typeof v === 'string') el.dataset.swap = '1'; // (inv156: back to the wares: shopdock.js keeps the satchel)
      sellWin.destroy(); el.remove(); ui.questOpen = false; ui.closeShop = null; sfx('ui'); window.removeEventListener('keydown', keyClose, true);
      ui.shopTip.hide(); ui.shopTip.data(null);
      try { flush?.(); } catch (e) { console.warn('sell flush', e); } // (online: the sales' save goes now, sellwin's caller)
      if (prevFocus && prevFocus.isConnected && prevFocus !== document.body) prevFocus.focus?.({ preventScroll: true }); else document.activeElement?.blur?.();
      resolve(v);
    };
    ui.closeShop = () => done();
    // X or Escape closes it, as any shop (caught before the game's own keys); an armed "Confirm?" is let go first
    const keyClose = (e) => {
      if (el.querySelector('.shopask')) return;
      if (e.key === 'Escape' && armed) { e.preventDefault(); e.stopPropagation(); disarm(); setLine(t(SX.intro)); return; }
      if ((e.code === 'KeyX' && e.target?.tagName !== 'INPUT') || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); }
    };
    window.addEventListener('keydown', keyClose, true);
    el.addEventListener('keydown', (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); if (e.target?.tagName === 'INPUT' || !moveKey(e)) e.stopPropagation(); });
    // Roy 08.11: the hover card (keyboard focus and the controller's Y too): the satchel's card with the item's stats
    const rowOf = (n) => n?.closest?.('.sprow[data-k]'), entry = (r) => rows.find((x) => x.key === r?.dataset.k);
    const lst = $('.splist');
    lst.addEventListener('mouseover', (ev) => { const r = rowOf(ev.target); if (r && entry(r) && !entry(r).gone) ui.shopTip.later(r, tipOf(entry(r))); });
    lst.addEventListener('mouseout', (ev) => { const r = rowOf(ev.target); if (r && !r.contains(ev.relatedTarget)) ui.shopTip.hide(); });
    lst.addEventListener('focusin', (ev) => { const r = rowOf(ev.target); if (r && entry(r) && !entry(r).gone && ev.target.matches(':focus-visible')) ui.shopTip.show(r, tipOf(entry(r))); });
    lst.addEventListener('focusout', (ev) => { if (!rowOf(ev.relatedTarget)) ui.shopTip.hide(); });
    lst.addEventListener('scroll', () => ui.shopTip.calm(), { passive: true });
    resort(); draw();
    sellWin.restore();
  });
}
