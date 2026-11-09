// Roy 08.11 ("add the option, when buying AND when selling, to decide QUANTITY"): the little quantity stepper both shop windows
// share (ui.js openShop for buying, sellwin.js for selling): [-] [number] [+] [+10] [Max]. Pure arithmetic first (node tests read
// it: tests/vitals.mjs), then the DOM wiring. Default 1; Max is what she can afford / has / has room for; keyboard: the number
// field takes digits, Up / Down, PageUp / PageDown (10) and Enter (= the row's own Buy / Sell); the buttons are plain buttons,
// so the keyboard's Tab and the controller's focus walk reach them (padui.js).
export const BUY_CAP = 999; // most one purchase takes (a satchel stack is 9,999; the server's item burst allowance is 3,000 per save)
export const QTY = {
  label: { he: 'כמות', en: 'Quantity', es: 'Cantidad' },
  minus: { he: 'פחות אחד', en: 'One less', es: 'Uno menos' },
  plus: { he: 'עוד אחד', en: 'One more', es: 'Uno más' },
  ten: { he: 'עוד 10', en: 'Ten more', es: 'Diez más' },
  max: { he: 'מקסימום', en: 'Max', es: 'Máx.' },
  total: { he: 'סך הכול', en: 'Total', es: 'Total' },
  buyN: { he: 'לקנות ×{n}', en: 'Buy ×{n}', es: 'Comprar ×{n}' },
  sellN: { he: 'למכור ×{n}', en: 'Sell ×{n}', es: 'Vender ×{n}' },
};
export const clampQty = (v, max) => Math.max(1, Math.min(Math.max(1, Math.floor(+max) || 1), Math.floor(+v) || 1));
// the most of a thing she can buy: by her coins, the satchel's room (fits(n) -> bool, monotone) and BUY_CAP; 0 when not even one
export function maxBuy({ coins = 0, unit = 0, fits = null, cap = BUY_CAP } = {}) {
  let hi = unit > 0 ? Math.min(cap, Math.floor(coins / unit)) : cap;
  if (hi < 1) return 0;
  if (fits && !fits(1)) return 0;
  if (fits && !fits(hi)) { let lo = 1; // largest n in [1, hi) that fits (binary search: more never fits where less does not)
    while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (fits(mid)) lo = mid; else hi = mid - 1; }
    hi = lo; }
  return hi;
}
export const totalOf = (unit, n) => unit * n;

// the stepper's markup. esc / t are the caller's (ui.js, sellwin.js). max: the most; n: the current number
export function qtyHtml({ esc, t }, { n = 1, max = 1, cls = '' } = {}) {
  const lab = esc(t(QTY.label));
  return `<span class="qty ${cls}" role="group" aria-label="${lab}"><button type="button" class="qb qm" aria-label="${esc(t(QTY.minus))}">−</button><input class="qn" type="number" inputmode="numeric" min="1" max="${esc(max)}" step="1" value="${esc(n)}" aria-label="${lab}" dir="ltr"><button type="button" class="qb qp" aria-label="${esc(t(QTY.plus))}">+</button><button type="button" class="qb q10" aria-label="${esc(t(QTY.ten))}">+10</button><button type="button" class="qb qa">${esc(t(QTY.max))}</button></span>`;
}
// wire one stepper inside box: get() / set(n) hold the number, max() the current most; onChange(n) after every change;
// onEnter() on Enter in the field. Returns { sync() } to redraw the field from get()
export function wireQty(box, { get, set, max, onChange = () => {}, onEnter = () => {} }) {
  const inp = box.querySelector('.qn'); if (!inp) return { sync() {} };
  const apply = (v) => { const n = clampQty(v, max()); set(n); inp.value = n; onChange(n); };
  const on = (sel, fn) => { const b = box.querySelector(sel); if (b) b.onclick = (e) => { e.stopPropagation(); fn(); }; };
  on('.qm', () => apply(get() - 1)); on('.qp', () => apply(get() + 1)); on('.q10', () => apply(get() + 10)); on('.qa', () => apply(max()));
  inp.onchange = () => apply(inp.value);
  inp.oninput = () => { const v = Math.floor(+inp.value); if (v >= 1) { const n = clampQty(v, max()); set(n); onChange(n); } };
  inp.onkeydown = (e) => {
    e.stopPropagation(); // (the field's keys are not the game's)
    if (e.key === 'Enter') { e.preventDefault(); apply(inp.value); onEnter(); }
    else if (e.key === 'PageUp') { e.preventDefault(); apply(get() + 10); }
    else if (e.key === 'PageDown') { e.preventDefault(); apply(get() - 10); }
  };
  inp.onkeyup = (e) => e.stopPropagation();
  inp.onfocus = () => inp.select?.();
  return { sync() { inp.value = get(); } };
}
