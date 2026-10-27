// The sale window (Roy 27.10, #11: "every shop needs an option to sell whatever you want: it really opens the shop's window
// facing your INVENTORY and you choose what to sell"). Any shopkeeper's "Sell" button opens it (shops.js Shops.sellWin; the
// alchemist's too, fusion.js, and the riding trader's, encounters.js), in the campaign and online alike.
// Two panels side by side (stacked on a narrow screen): the shop's scroll on one side, with what she is selling, the price of
// each line and the total; her satchel on the other, everything she may sell with its price each. A pick of one thing goes
// into the sale at once; a stack asks how many first. Nothing leaves the satchel until "Sell for N" is pressed.
// What can be sold and for how much is shops.js sellList (never what she wears or holds, a quest's or a key item, a story
// keepsake, coins or relics; online every price is x1.5, as every coin she earns there).
// openSellWin(g, { who, title, list(), sell(picks) }) resolves 'back' (back to the shop's wares) or undefined (closed).
import { t, NAMES } from './i18n.js';
import { ITEMS, iconFor } from './weapons.js';

const L = (he, en) => ({ he, en });
export const SX = {
  title: L('מכירה', 'Sell'),
  intro: L('בחרי מהתיק מה למכור. המחיר של כל פריט כתוב מתחתיו.', 'Pick from your satchel what to sell. The price of each is under it.'),
  bag: L('התיק שלך', 'Your satchel'),
  sale: L('למכירה', 'For sale'),
  none: L('עוד לא בחרת מה למכור.', 'Nothing picked yet.'),
  empty: L('אין בתיק שלך מה שאפשר למכור כאן.', 'Nothing in your satchel can be sold here.'),
  each: L('ליחידה', 'each'),
  have: L('יש לך', 'You have'),
  howMany: L('כמה למכור?', 'How many to sell?'),
  all: L('הכול', 'All'),
  add: L('להוסיף למכירה', 'Add to the sale'),
  remove: L('להוציא', 'Remove'),
  total: L('סך הכול', 'Total'),
  sellFor: (n) => L(`למכור תמורת ${n} דרכמות`, `Sell for ${n} drachmas`),
  sold: (n) => L(`נמכר! קיבלת ${n} דרכמות.`, `Sold! You got ${n} drachmas.`),
  back: L('חזרה לסחורה', 'Back to the wares'),
  bye: L('להתראות', 'Goodbye'),
  kept: L('מה שעלייך, חפצי משימה ומפתחות לא נמכרים.', 'What you wear or hold, quest items and keys are not for sale.'),
};

export function openSellWin(g, { who, title, list, sell } = {}) {
  const ui = g.ui, K = ui.kit, { h, esc, iconAttr, rar, sfx, ico, fbIcon, moveKey } = K, tx = (o) => esc(t(o));
  return new Promise((resolve) => {
    ui.closeShop?.();
    sfx('ui');
    const info = NAMES[who], gname = info ? t(info.n) : '', gcol = info?.c || '#d29a3a';
    const el = h(`<div id="shop" class="overlay qov shopov sellov" role="dialog" aria-modal="true" aria-labelledby="sellttl">
      <div class="sellwrap">
        <div class="qscroll sellshop"><div class="rod" aria-hidden="true"></div>
          <div class="sheet shopsheet"><div class="shead"></div><ul class="offers scrolly salelist" aria-live="polite"></ul><div class="saletotal"></div><div class="sfoot qbtns"></div></div>
        <div class="rod" aria-hidden="true"></div></div>
        <aside class="sellbag" aria-labelledby="sellbagttl"><div class="sbhead"></div><div class="sbgrid scrolly" role="group" aria-labelledby="sellbagttl"></div><div class="sbpick"></div><p class="sbnote">${tx(SX.kept)}</p></aside>
      </div></div>`);
    K.root.appendChild(el);
    ui.questOpen = true; ui._adv = null;
    const $ = (s) => el.querySelector(s), prevFocus = document.activeElement;
    let L0 = list() || [], basket = {}, sel = null, qty = 1, flash = null;
    const coins = () => g.hero?.count?.('drachma') || 0;
    const coinTag = (n, cls = '') => `<span class="coin ${cls}"><i class="tic" ${iconAttr(iconFor('drachma'), 'drachma', 'diamond')}></i><b dir="ltr">${esc(n)}</b><span class="sr">${tx(ITEMS.drachma.name)}</span></span>`;
    const icon = (e, cls = 'bigic') => `<span class="${cls} r-${rar(e.rarity)}"><span class="tic" ${iconAttr(e.icon, e.id, fbIcon(e))}></span></span>`;
    const left = (e) => e.n - (basket[e.key] || 0);
    const total = () => Object.entries(basket).reduce((s, [k, n]) => s + n * (L0.find((x) => x.key === k)?.each || 0), 0);
    const draw = (focus) => {
      for (const k of Object.keys(basket)) { const e = L0.find((x) => x.key === k); if (!e) delete basket[k]; else basket[k] = Math.min(basket[k], e.n); if (basket[k] <= 0) delete basket[k]; }
      const cur = L0.find((x) => x.key === sel); if (!cur || left(cur) <= 0) sel = null;
      $('.shead').innerHTML = `
        <div class="kicker">${ico('bag', 2)}<span id="sellttl">${tx(SX.title)}${title ? ` · ${tx(title)}` : ''}</span>${ico('bag', 2)}</div>
        ${gname ? `<div class="giver"><span class="name" style="--spk:${esc(gcol)}"><span class="rb">${esc(gname)}</span></span></div>` : ''}
        <p class="qtext">${tx(flash || SX.intro)}</p>
        <div class="wallet">${coinTag(coins())}<span class="wl">${tx(ITEMS.drachma.name)}</span></div>`;
      const rows = Object.entries(basket).map(([k, n]) => { const e = L0.find((x) => x.key === k);
        return `<li class="offer r-${rar(e.rarity)}">${icon(e)}<span class="otx"><b class="nm r-${rar(e.rarity)}">${tx(e.name)}</b><small>× ${esc(n)} · ${coinTag(e.each, 'sm')} ${tx(SX.each)}</small></span>
          <span class="obuy"><span class="price">${coinTag(n * e.each)}</span><button type="button" class="slab ghost unsell" data-k="${esc(k)}">${tx(SX.remove)}</button></span></li>`; });
      $('.salelist').innerHTML = rows.length ? rows.join('') : `<li class="empty-note"><p>${tx(L0.length ? SX.none : SX.empty)}</p></li>`;
      const tot = total();
      $('.saletotal').innerHTML = `<span>${tx(SX.total)}</span>${coinTag(tot)}`;
      $('.sfoot').innerHTML = `<button type="button" class="slab go dosell" ${tot ? '' : 'disabled'}>${ico('star', 2)}<span>${tx(SX.sellFor(tot))}</span></button>
        <button type="button" class="slab ghost back">${tx(SX.back)}</button><button type="button" class="slab ghost close">${tx(SX.bye)}</button>`;
      // her satchel: what she may sell, its price each, how many she still has outside the sale
      $('.sbhead').innerHTML = `<h3 id="sellbagttl">${tx(SX.bag)}</h3>${coinTag(coins(), 'purse')}`;
      $('.sbgrid').innerHTML = L0.length ? L0.map((e) => { const n = left(e);
        return `<button type="button" class="sbcell r-${rar(e.rarity)}${n <= 0 ? ' gone' : ''}${e.key === sel ? ' on' : ''}" data-k="${esc(e.key)}" ${n <= 0 ? 'disabled' : ''} aria-pressed="${e.key === sel}"
          aria-label="${esc(t(e.name))}, ${esc(n)}, ${esc(e.each)} ${tx(ITEMS.drachma.name)} ${tx(SX.each)}" title="${esc(t(e.name))}">
          ${icon(e, 'sbic')}${n > 1 ? `<span class="cnt" dir="ltr">×${esc(n)}</span>` : ''}<span class="pr" dir="ltr">${esc(e.each)}</span></button>`; }).join('')
        : `<p class="sbempty">${tx(SX.empty)}</p>`;
      const ce = L0.find((x) => x.key === sel);
      $('.sbpick').innerHTML = ce ? `<div class="sbsel">${icon(ce)}<span class="otx"><b class="nm r-${rar(ce.rarity)}">${tx(ce.name)}</b><small>${coinTag(ce.each, 'sm')} ${tx(SX.each)} · ${tx(SX.have)} ${esc(left(ce))}</small></span></div>
        <div class="sbqty"><label for="sbq">${tx(SX.howMany)}</label><button type="button" class="slab ghost qm" aria-label="−1">−</button>
          <input id="sbq" type="number" inputmode="numeric" min="1" max="${esc(left(ce))}" value="${esc(qty)}"><button type="button" class="slab ghost qp" aria-label="+1">+</button>
          <button type="button" class="slab ghost qa">${tx(SX.all)}</button></div>
        <button type="button" class="slab go qadd">${tx(SX.add)} · ${coinTag(qty * ce.each, 'sm')}</button>` : '';
      wire();
      setTimeout(() => (focus && el.querySelector(focus) || el.querySelector('.sbcell:not([disabled])') || $('.close'))?.focus({ preventScroll: true }), 20);
    };
    const put = (k, n) => { if (n > 0) { basket[k] = (basket[k] || 0) + n; sfx('equip'); } };
    const wire = () => {
      el.querySelectorAll('.sbcell[data-k]').forEach((b) => { b.onclick = (e) => {
        e.stopPropagation(); flash = null; const it = L0.find((x) => x.key === b.dataset.k); if (!it || left(it) <= 0) return;
        if (left(it) === 1) { put(it.key, 1); sel = null; draw(`.sbcell[data-k="${CSS.escape(it.key)}"]`); return; } // one of it: straight into the sale
        sel = it.key; qty = 1; sfx('ui'); draw('#sbq');
      }; });
      const ce = L0.find((x) => x.key === sel), q = $('#sbq');
      const setQ = (v) => { qty = Math.max(1, Math.min(left(ce), Math.floor(+v) || 1)); draw('#sbq'); };
      if (ce && q) {
        q.onchange = () => setQ(q.value);
        q.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); qty = Math.max(1, Math.min(left(ce), Math.floor(+q.value) || 1)); put(ce.key, qty); sel = null; draw(); } };
        $('.qm').onclick = (e) => { e.stopPropagation(); setQ(qty - 1); };
        $('.qp').onclick = (e) => { e.stopPropagation(); setQ(qty + 1); };
        $('.qa').onclick = (e) => { e.stopPropagation(); setQ(left(ce)); };
        $('.qadd').onclick = (e) => { e.stopPropagation(); put(ce.key, Math.min(qty, left(ce))); sel = null; draw(); };
      }
      el.querySelectorAll('.unsell').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); delete basket[b.dataset.k]; sfx('ui'); draw(); }; });
      $('.dosell').onclick = (e) => {
        e.stopPropagation(); const paid = total() ? sell(basket) : 0; if (!paid) { sfx('ui'); return; }
        basket = {}; sel = null; L0 = list() || []; flash = SX.sold(paid); sfx('equip'); draw();
      };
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
    // X or Escape closes it, as any shop (caught before the game's own keys); a held Enter does not repeat a pick
    const keyClose = (e) => { if ((e.code === 'KeyX' && e.target?.tagName !== 'INPUT') || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } };
    window.addEventListener('keydown', keyClose, true);
    el.addEventListener('keydown', (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); if (e.target?.tagName === 'INPUT' || !moveKey(e)) e.stopPropagation(); });
    draw();
  });
}
