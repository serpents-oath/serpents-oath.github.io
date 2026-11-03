// The sale window (Roy 27.10, #11: "every shop needs an option to sell whatever you want: it really opens the shop's window
// facing your INVENTORY and you choose what to sell"). Any shopkeeper's "Sell" button opens it (shops.js Shops.sellWin; the
// alchemist's too, fusion.js, and the riding trader's, encounters.js), in the campaign and online alike.
// Roy r37: "the system for selling items to a shop must be more comfortable: in sell mode a DOUBLE CLICK sells right away,
// not piling up and then selling; nothing to pile up, sell at once; and a bigger, more comfortable list". So there is no
// pile and no "Sell for N" any more:
//   * one big list of everything she may sell (two columns on a wide screen): each row her item's icon, its name in its
//     grade's colour, what it is (weapon / armour / item, its level), how many she has, the price each and for all of them
//   * a DOUBLE CLICK on a row sells it at once (or Enter on it, or the row's own "Sell" button: one click); a single click
//     only picks the row
//   * a stack (more than one of a thing) asks how many first, in a small question over the window, ALL already filled in:
//     Enter or "Sell" sells them (a double click and Enter sell a whole stack)
//   * an Epic or Legendary piece asks once before it goes ("Sell X (Epic) for N drachmas?"), so a valuable piece is never
//     sold by a stray double click; the game has no item lock, the grade is the guard
//   * a click that comes right after a sale is not taken (a double click on a "Sell" button would otherwise sell the next
//     row that moved under the pointer)
//   * sorted by price (the dearest first), by name, or by kind; the choice is kept while the game runs
// What can be sold and for how much is shops.js sellList (never what she wears or holds, a quest's or a key item, a story
// keepsake, coins or relics; online every price is x1.5, as every coin she earns there). Each sale goes through
// shops.js sellItems at once (online: saved at once with the purse, as every trade).
// openSellWin(g, { who, title, list(), sell(picks) }) resolves 'back' (back to the shop's wares) or undefined (closed).
import { t, NAMES } from './i18n.js';
import { ITEMS, iconFor } from './weapons.js';

const L = (he, en, es) => ({ he, en, es: es ?? en });
const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
export const SX = {
  title: L('מכירה', 'Sell', 'Vender'),
  intro: L('לחיצה כפולה על פריט מוכרת אותו מיד. ערימה שואלת כמה.', 'Double-click an item to sell it at once. A stack asks how many.', 'Haz doble clic en un objeto para venderlo al instante. Un montón pregunta cuántos.'),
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
  total: L('סך הכול {p}', 'Total {p}', 'Total {p}'),
  sold: (x, n, p) => L(`נמכר: ${t(x)}${n > 1 ? ` ×${n}` : ''}, קיבלת ${p} דרכמות.`, `Sold: ${t(x)}${n > 1 ? ` ×${n}` : ''}, you got ${p} drachmas.`, `Vendido: ${t(x)}${n > 1 ? ` ×${n}` : ''}, recibiste ${p} dracmas.`),
  back: L('חזרה לסחורה', 'Back to the wares', 'Volver a la mercancía'),
  bye: L('להתראות', 'Goodbye', 'Adiós'),
  kept: L('מה שעלייך, חפצי משימה ומפתחות לא נמכרים.', 'What you wear or hold, quest items and keys are not for sale.', 'Lo que llevas puesto, los objetos de misión y las llaves no se venden.'),
};
const KIND_ORDER = { weapon: 0, gear: 1, item: 2 };
const SORTS = {
  price: (a, b) => b.each * b.n - a.each * a.n || b.each - a.each || t(a.name).localeCompare(t(b.name)),
  name: (a, b) => t(a.name).localeCompare(t(b.name)) || b.each - a.each,
  kind: (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (b.lvl || 0) - (a.lvl || 0) || t(a.name).localeCompare(t(b.name)),
};
let sortBy = 'price'; // (kept while the game runs)
export const DEAR = new Set(['epic', 'legendary']); // the grades that ask before they are sold
const QUIET_MS = 450; // a click this soon after a sale is not taken

export function openSellWin(g, { who, title, list, sell } = {}) {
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
    let L0 = list() || [], sel = null, flash = null, quietT = 0, busy = false;
    const coins = () => g.hero?.count?.('drachma') || 0;
    const coinTag = (n, cls = '') => `<span class="coin ${cls}"><i class="tic" ${iconAttr(iconFor('drachma'), 'drachma', 'diamond')}></i><b dir="ltr">${esc(n)}</b><span class="sr">${tx(ITEMS.drachma.name)}</span></span>`;
    const icon = (e) => `<span class="bigic r-${rar(e.rarity)}"><span class="tic" ${iconAttr(e.icon, e.id, fbIcon(e))}></span></span>`;
    const what = (e) => [t(SX.kind[e.kind] || SX.kind.item), e.kind !== 'item' && e.lvl ? fmt(t(SX.lv), { n: e.lvl }) : '', DEAR.has(e.rarity) ? t(SX.grade[e.rarity]) : ''].filter(Boolean).join(' · ');
    const rows = () => [...L0].sort(SORTS[sortBy] || SORTS.price);
    const draw = (focusKey) => {
      if (sel && !L0.some((x) => x.key === sel)) sel = null;
      $('.sphead').innerHTML = `
        <div class="kicker">${ico('bag', 2)}<span id="sellttl">${tx(SX.title)}${title ? ` · ${tx(title)}` : ''}</span>${ico('bag', 2)}</div>
        ${gname ? `<div class="giver"><span class="name" style="--spk:${esc(gcol)}"><span class="rb">${esc(gname)}</span></span></div>` : ''}
        <p class="qtext${flash ? ' sold' : ''}" role="status" aria-live="polite">${tx(flash || SX.intro)}</p>`;
      // the sorts on the left, her purse on the right (one line: the list keeps the height)
      $('.spbar').innerHTML = `<span class="spsl">${tx(SX.sort)}</span>${['price', 'name', 'kind'].map((k) => `<button type="button" class="slab ghost spsort${sortBy === k ? ' on' : ''}" data-s="${k}" aria-pressed="${sortBy === k}">${tx(SX['by' + k[0].toUpperCase() + k.slice(1)])}</button>`).join('')}
        <div class="wallet">${coinTag(coins())}<span class="wl">${tx(ITEMS.drachma.name)}</span></div>`;
      const R = rows();
      $('.splist').innerHTML = R.length ? R.map((e) => `<li class="offer sprow r-${rar(e.rarity)}${e.key === sel ? ' on' : ''}" data-k="${esc(e.key)}">
          <button type="button" class="sppick" data-k="${esc(e.key)}" aria-pressed="${e.key === sel}" aria-label="${esc(t(e.name))}${e.n > 1 ? ` ×${esc(e.n)}` : ''}, ${esc(e.each)} ${tx(ITEMS.drachma.name)} ${tx(SX.each)}">
            ${icon(e)}<span class="otx"><b class="nm r-${rar(e.rarity)}">${tx(e.name)}${e.n > 1 ? ` <span class="cnt" dir="ltr">×${esc(e.n)}</span>` : ''}</b><small>${esc(what(e))}</small></span>
            <span class="spprice">${coinTag(e.each)}${e.n > 1 ? `<small>${tx(SX.each)} · ${tx({ he: 'הכול', en: 'all', es: 'todo' })} <b dir="ltr">${esc(e.each * e.n)}</b></small>` : ''}</span></button>
          <button type="button" class="slab spsell" data-k="${esc(e.key)}">${tx(SX.sell)}</button></li>`).join('')
        : `<li class="empty-note"><p>${tx(SX.empty)}</p></li>`;
      $('.sfoot').innerHTML = `<button type="button" class="slab ghost back">${tx(SX.back)}</button><button type="button" class="slab ghost close">${tx(SX.bye)}</button>`;
      wire();
      setTimeout(() => {
        if (el.querySelector('.shopask')) return;
        const f = (focusKey && el.querySelector(`.sppick[data-k="${CSS.escape(focusKey)}"]`)) || el.querySelector('.sppick') || $('.close');
        f?.focus({ preventScroll: true });
      }, 20);
    };
    // one sale: a stack asks how many (all filled in), an Epic or Legendary piece asks once; then it is sold at once
    const sellOne = async (key) => {
      if (busy || performance.now() < quietT || el.querySelector('.shopask')) return;
      const e = L0.find((x) => x.key === key); if (!e) return;
      const at = rows().findIndex((x) => x.key === key);
      let n = 1;
      busy = true;
      try {
        if (e.n > 1) {
          const a = await ui.shopAsk(el, { title: SX.howMany, text: fmt(t(SX.stackQ), { n: e.n, x: t(e.name), each: e.each }), icon: e, qty: { max: e.n, value: e.n }, qtyLabel: SX.howMany,
            price: (k) => `${tx(fmt(t(SX.total), { p: '' }))}${coinTag(k * e.each, 'sm')}`, yes: SX.sell, no: SX.no, focus: 'yes' });
          if (!a.ok) return;
          n = a.n;
          if (DEAR.has(e.rarity) && !(await dear(e, n))) return;
        } else if (DEAR.has(e.rarity) && !(await dear(e, 1))) return;
        if (!el.isConnected) return;
        const paid = sell({ [key]: n });
        if (!paid) { sfx('ui'); return; }
        L0 = list() || [];
        flash = SX.sold(e.name, n, paid); sfx('equip');
        quietT = performance.now() + QUIET_MS;
        // the focus stays where she was: the same row (part of a stack left), else the row that took its place
        const R = rows(), next = R.find((x) => x.key === key) || R[Math.min(at, R.length - 1)];
        sel = next?.key || null;
        draw(sel);
      } finally { busy = false; }
    };
    const dear = (e, n) => ui.shopAsk(el, { title: fmt(t(SX.dearT), { g: t(SX.grade[e.rarity]) }), text: fmt(t(SX.dearQ), { x: t(e.name) + (n > 1 ? ` ×${n}` : ''), g: t(SX.grade[e.rarity]), p: n * e.each }), icon: e, yes: SX.sell, no: SX.no, focus: 'no' }).then((a) => a.ok);
    const pick = (key) => { sel = key; el.querySelectorAll('.sprow').forEach((r) => { const on = r.dataset.k === key; r.classList.toggle('on', on); r.querySelector('.sppick')?.setAttribute('aria-pressed', String(on)); }); };
    const wire = () => {
      el.querySelectorAll('.sppick').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); if (performance.now() < quietT) return; if (sel !== b.dataset.k) sfx('ui'); pick(b.dataset.k); };
        b.ondblclick = (e) => { e.stopPropagation(); e.preventDefault(); sellOne(b.dataset.k); };
        b.onkeydown = (e) => {
          if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); e.stopPropagation(); pick(b.dataset.k); sellOne(b.dataset.k); return; }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { // (up and down walk the list; a wide screen shows it in two columns)
            const all = [...el.querySelectorAll('.sppick')], i = all.indexOf(b), cols = getComputedStyle($('.splist')).gridTemplateColumns.split(' ').length || 1;
            const j = i + (e.key === 'ArrowDown' ? cols : -cols); if (all[j]) { e.preventDefault(); e.stopPropagation(); all[j].focus(); pick(all[j].dataset.k); }
          }
        };
      });
      el.querySelectorAll('.spsell').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); pick(b.dataset.k); sellOne(b.dataset.k); }; b.ondblclick = (e) => { e.stopPropagation(); e.preventDefault(); }; });
      el.querySelectorAll('.spsort').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); sortBy = b.dataset.s; sfx('ui'); draw(sel); }; });
      $('.back').onclick = (e) => { e.stopPropagation(); done('back'); };
      $('.close').onclick = (e) => { e.stopPropagation(); done(); };
    };
    const done = (v) => {
      if (!el.isConnected) return;
      el.remove(); ui.questOpen = false; ui.closeShop = null; sfx('ui'); window.removeEventListener('keydown', keyClose, true);
      if (prevFocus && prevFocus.isConnected && prevFocus !== document.body) prevFocus.focus?.({ preventScroll: true }); else document.activeElement?.blur?.();
      resolve(v);
    };
    ui.closeShop = () => done();
    // X or Escape closes it, as any shop (caught before the game's own keys), unless a question is open (it takes its own keys)
    const keyClose = (e) => { if (el.querySelector('.shopask')) return; if ((e.code === 'KeyX' && e.target?.tagName !== 'INPUT') || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } };
    window.addEventListener('keydown', keyClose, true);
    el.addEventListener('keydown', (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); if (e.target?.tagName === 'INPUT' || !moveKey(e)) e.stopPropagation(); });
    draw();
  });
}
