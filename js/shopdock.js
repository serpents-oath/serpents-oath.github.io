// The shop dock: while a shop is open the inventory docks beside it, so an item is sold with a double-click, Enter,
// a right-click or a drag onto the shop, plus the "Sell all hunt loot" bar (g.shopDock, made in main.js).
import { t } from './i18n.js';
import { ITEMS } from './weapons.js';
import { disposeInfo, questText } from './dispose.js';
import { QTY } from './shopqty.js';
import { SX, DEAR } from './sellwin.js';
import { raise, winOf } from './winmgr.js';

const L3 = (t, e, a) => ({ he: t, en: e, es: a });
const fill = (t, e) => String(t).replace(/\{(\w+)\}/g, (a, o) => e[o] ?? "");
const DX = { bar: L3("מכירה לחנות: לחיצה כפולה, Enter או קליק ימני על פריט (או גרירה אל החנות) מוכרים אותו.", "Selling to the shop: double-click, Enter or right-click an item (or drag it onto the shop) to sell it.", "Vender a la tienda: doble clic, Enter o clic derecho en un objeto (o arrástralo a la tienda) para venderlo."), hunt: L3("למכור את כל שלל הציד", "Sell all hunt loot", "Vender todo el botín de caza"), huntNone: L3("אין שלל ציד למכירה.", "No hunt loot to sell.", "No hay botín de caza que vender."), huntT: L3("למכור את כל שלל הציד?", "Sell all hunt loot?", "¿Vender todo el botín de caza?"), huntQ: L3("{k} סוגים, {n} יחידות: {list}. תקבלי {p} דרכמות.", "{k} kinds, {n} pieces: {list}. You get {p} drachmas.", "{k} tipos, {n} piezas: {list}. Recibes {p} dracmas."), huntDone: L3("שלל הציד נמכר: {n} יחידות, קיבלת {p} דרכמות.", "Hunt loot sold: {n} pieces, you got {p} drachmas.", "Botín vendido: {n} piezas, recibiste {p} dracmas."), more: L3("ועוד {n}", "and {n} more", "y {n} más"), askT: L3("למכור את {x}?", "Sell {x}?", "¿Vender {x}?"), askOne: L3("תמורת {p} דרכמות.", "For {p} drachmas.", "Por {p} dracmas."), askStack: L3("יש לך {n}. {each} דרכמות ליחידה: כמה למכור?", "You have {n}. {each} drachmas each: how many to sell?", "Tienes {n}. {each} dracmas cada uno: ¿cuántos vender?"), askDear: L3("זה פריט {g}: אי אפשר לקנות אותו בחזרה.", "It is {g}: it cannot be bought back.", "Es {g}: no se puede recomprar."), total: L3("סך הכול {p} דרכמות", "Total {p} drachmas", "Total {p} dracmas"), no: L3("החנות לא קונה את זה.", "The shop does not buy this.", "La tienda no compra esto.") };
const DOCK_GAP = 10, BOOK_MIN = 444, BOOK_MAX = 494; // (coins171, Roy 14.11: the satchel 3 squares narrower, 764 -> 494)
export function createShopDock(g) {
  let ui = g.ui, root = ui.kit?.root || document.getElementById("ui"), on = false, s = false, n = false, r = false, i = 0, l = null, c = false, shopEl = () => document.getElementById("shop"), scrollEl = () => shopEl()?.querySelector(".qscroll") || null, invEl = () => document.getElementById("inventory"), bookEl = () => document.querySelector("#inventory .invbook"), esc = ui.kit?.esc || ((F) => String(F)), sfx = (F) => {
    try {
      ui.kit?.sfx?.(F);
    } catch {
    }
  }, toast = (F, D = 2800) => ui.toast?.(esc(typeof F == "string" ? F : t(F)), D), y = (F) => {
    let D = F?.o?.id ?? F?.id;
    return D ? (F.src === "weapon" ? "w:" : F.src === "gear" ? "g:" : "i:") + D : null;
  }, b = (F) => {
    let D = y(F);
    return D && g.shops?.sellList(g.shops.saleLv()).find((H) => H.key === D) || null;
  }, w = (F) => {
    let D = F?.o?.id ?? F?.id, H = g.hero;
    return H && D && (disposeInfo(H, D).sell?.text || ITEMS[D] && questText(D)) || DX.no;
  }, xk = "", x = (F) => {
    if (!ui.invOpen || !g.invData) return;
    // inv156 (Roy 14.11, "the window stutters"): a click on the shop redraws the satchel only when what it shows changed
    // (a purchase, a sale); her HP and mana ticking on do not count
    let D = g.invData(), K;
    try { K = JSON.stringify({ ...D, hero: { level: D.hero?.level, maxHp: D.hero?.maxHp } }); } catch { K = null; }
    if (!F && K && K === xk) return;
    xk = K || "", ui.refreshInventory(D);
  }, k = () => {
    x(true), z(), document.dispatchEvent(new CustomEvent("shop:sold"));
  };
  function v(F) {
    let D = scrollEl(), H = bookEl();
    if (!(!D || !H)) {
      if (F && D.style.position !== "fixed") {
        let P = D.getBoundingClientRect();
        H.style.width = Math.round(Math.max(BOOK_MIN, Math.min(BOOK_MAX, innerWidth - P.width - DOCK_GAP - 16))) + "px"; // inv156: the 1.8x satchel as wide as the room beside the shop leaves (its grid wraps to fewer columns)
        let C = H.querySelector(".invside"), B = H.classList.contains("pvon") && C ? C.offsetWidth + 8 : 0, q = P.width + DOCK_GAP + H.offsetWidth + B, G = q <= innerWidth - 8 ? (innerWidth - q) / 2 : Math.max(4, Math.min(P.left, innerWidth - q));
        Object.assign(D.style, { position: "fixed", left: Math.round(Math.max(4, G)) + "px", top: Math.round(P.top) + "px", width: Math.round(P.width) + "px", margin: "0", transform: "none", boxSizing: "border-box" });
      }
      winOf(D)?.addHandle(H.querySelector(".invhead")); // dragall (Roy 19.11): the docked satchel's head drags the shop, the satchel follows (ui.js)
      M();
    }
  }
  function M() {
    let F = scrollEl(), D = bookEl();
    if (!F || !D || !on) return;
    let H = F.getBoundingClientRect(), P = D.offsetParent?.getBoundingClientRect() || { left: 0, top: 0 }, C = D.offsetWidth, B = D.offsetHeight, q = H.right + DOCK_GAP;
    q + C > innerWidth - 4 && H.left - DOCK_GAP - C >= 4 && (q = H.left - DOCK_GAP - C), q = Math.max(4, Math.min(innerWidth - C - 4, q));
    let G = Math.max(4, Math.min(Math.max(4, innerHeight - B - 4), H.top));
    Object.assign(D.style, { inset: "auto", margin: "0", left: Math.round(q - P.left) + "px", top: Math.round(G - P.top) + "px" });
  }
  let mq = 0, E = (F) => {
    on && F.buttons && !mq && (mq = requestAnimationFrame(() => { mq = 0, M(); })); // inv156: once a frame, before it paints (not on every move: a read and a write of the layout each)
  }, T = () => {
    if (on) {
      let F = scrollEl();
      F && !F.closest("#shop")?.querySelector(".dragging") && M();
    }
  };
  function z() {
    let F = bookEl();
    if (!F || !on) return;
    let D = F.querySelector(".shopbar");
    if (!D) {
      D = document.createElement("div"), D.className = "shopbar";
      let C = F.querySelector(".tabs");
      F.insertBefore(D, C || null);
    }
    let H = g.shops?.huntList(g.shops.saleLv()) || [], P = H.reduce((C, B) => C + B.n * B.each, 0);
    D.innerHTML = `<p class="sbline" dir="auto">${esc(t(DX.bar))}</p><button type="button" class="sbhunt"${H.length ? "" : " disabled"}><span>${esc(t(DX.hunt))}</span>${H.length ? ` <b dir="ltr">${esc(P)}</b>` : ""}</button>`, D.querySelector(".sbhunt").onclick = (C) => {
      C.stopPropagation(), S();
    };
  }
  async function n___123471(F) {
    let D = scrollEl();
    if (!D || c) return;
    let H = b(F);
    if (!H) {
      sfx("ui"), toast(w(F), 3600);
      return;
    }
    let P = H.each, C = H.n > 1, B = [C ? fill(t(DX.askStack), { n: H.n, each: P }) : fill(t(DX.askOne), { p: P }), DEAR.has(H.rarity) ? fill(t(DX.askDear), { g: t(SX.grade[H.rarity]) }) : ""].filter(Boolean).join(" ");
    c = true;
    let q;
    try {
      q = await ui.shopAsk(D, { title: fill(t(DX.askT), { x: t(H.name) }), text: B, yes: SX.sell, icon: H, focus: "yes", allLabel: QTY.max, qtyLabel: QTY.label, qty: C ? { max: H.n, value: 1 } : null, price: (j) => esc(fill(t(DX.total), { p: j * P })) });
    } finally {
      c = false;
    }
    if (!q?.ok || !on) return;
    let G = Math.max(1, Math.min(H.n, q.n | 0 || 1)), W = g.shops.sellItems({ [H.key]: G }, g.shops.saleLv(), { soon: true });
    if (!W) {
      sfx("ui");
      return;
    }
    sfx("pickup"), ui.toast?.(esc(t(SX.sold(H.name, G, W))), 3200), k();
  }
  async function S() {
    let F = g.shops, D = scrollEl();
    if (!F || !D || c) return 0;
    let H = F.saleLv(), P = F.huntList(H);
    if (!P.length) return sfx("ui"), toast(DX.huntNone), 0;
    let C = P.reduce((Q, X) => Q + X.n, 0), B = P.reduce((Q, X) => Q + X.n * X.each, 0), q = P.slice(0, 6).map((Q) => `${t(Q.name)} ×${Q.n}`), G = q.join(", ") + (P.length > 6 ? ", " + fill(t(DX.more), { n: P.length - 6 }) : "");
    c = true;
    let W;
    try {
      W = await ui.shopAsk(D, { title: DX.huntT, text: fill(t(DX.huntQ), { k: P.length, n: C, list: G, p: B }), yes: DX.hunt, focus: "yes" });
    } finally {
      c = false;
    }
    if (!W?.ok) return 0;
    let j = F.huntList(H), N = Object.fromEntries(j.map((Q) => [Q.key, Q.n])), V = j.reduce((Q, X) => Q + X.n, 0), $ = F.sellItems(N, H, { soon: true });
    return $ ? (sfx("pickup"), toast(fill(t(DX.huntDone), { n: V, p: $ }), 3600), k(), $) : (sfx("ui"), 0);
  }
  let L = { dock(F) {
    F.classList.add("shopdock"), z(), v(true), raise(F);
  }, closed() {
    r || (n = true);
  }, zones: () => {
    let F = scrollEl();
    return F ? [F] : [];
  }, target(F, D) {
    let H = scrollEl();
    return !H || !F?.closest?.("#shop") ? null : { el: H, ok: !!b(D) };
  }, drop(F) {
    n___123471(F);
  }, act(F) {
    return n___123471(F), true;
  } };
  function R() {
    if (clearTimeout(i), !on) {
      if (ui.invHook && ui.invHook !== L) return;
      on = true, n = false, l = ui.invHook, ui.invHook = L, document.body.classList.add("shopdocked"), addEventListener("pointermove", E, true), addEventListener("resize", T);
    }
    if (ui.invOpen) {
      let F = invEl();
      F && !F.classList.contains("shopdock") ? L.dock(F) : (z(), v(true), F && raise(F));
    } else !n && g.openInv && (s = true, g.openInv(null, { noFocus: true }));
  }
  function I() {
    if (!on) return;
    on = false, c = false, removeEventListener("pointermove", E, true), removeEventListener("resize", T), document.body.classList.remove("shopdocked"), ui.invHook === L && (ui.invHook = l || null);
    let F = invEl(), D = bookEl();
    if (F?.classList.remove("shopdock"), D?.querySelector(".shopbar")?.remove(), D) for (let H of ["inset", "margin", "left", "top", "width"]) D.style.removeProperty(H);
    if (s && ui.invOpen) {
      r = true;
      try {
        g.closeInv ? g.closeInv() : ui.closeInventory?.();
      } finally {
        r = false;
      }
    }
    s = false, n = false, g.shops?.saleAt?.(null);
  }
  return new MutationObserver((F) => {
    let D = false, H = false, swap = false;
    for (let P of F) {
      for (let C of P.addedNodes) C.id === "shop" && (D = true);
      for (let C of P.removedNodes) C.id === "shop" && (H = true, swap ||= C.dataset?.swap === "1");
    }
    // inv156 (Roy 13.11: "when you leave a shop there is a delay until it also leaves the INVENTORY"): a shop that closed for
    // good takes the satchel with it at once, in the same frame; only a shop swapping to its other window (Sell / Back to the
    // wares: data-swap, set by its done()) keeps the old grace for the next one to open
    D && shopEl() ? R() : H && on && !shopEl() && (clearTimeout(i), swap ? i = setTimeout(() => {
      shopEl() || I();
    }, 400) : I());
  }).observe(root, { childList: true }), addEventListener("pointerdown", (F) => {
    // sell3x (Roy 19.11: "after the first sale the INVENTORY is as if locked"): a press anywhere on the shop's scroll (the sale
    // question's Yes, a ware, its head) brings the shop window to the front (winmgr.js), and the shop's full-screen backdrop then
    // lay over the docked satchel and took every click meant for it. The satchel goes back on top once the press is done (after
    // the shop's own bring-to-front, a capture listener on the scroll that runs after this one); the two stand side by side
    !on || !ui.invOpen || !F.target?.closest?.("#shop") || setTimeout(() => {
      let D = invEl();
      on && D?.classList.contains("shopdock") && raise(D);
    }, 0);
  }, true), addEventListener("click", (F) => {
    !on || !ui.invOpen || !F.target?.closest?.("#shop") || (setTimeout(() => {
      x(), z();
    }, 80), setTimeout(() => {
      on && (x(), z());
    }, 1200));
  }, true), { sellHunt: S, holding: () => on, docked: () => on && !!invEl()?.classList.contains("shopdock") };
}
