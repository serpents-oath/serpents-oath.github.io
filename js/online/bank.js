// BETA ONLINE (Roy 1.11): the BANKER in Elaia's square and the ACCOUNT BANK panel. Online only: layer.js installs it.
// One bank per account, exactly 10 slots, shared by all the account's characters (server/supabase/migrations/20261115120000_bank_lease.sql).
// The server does the moving (bank_deposit / bank_withdraw, under the character's row lock and rev, as a trade does); this page
// saves its world first and holds later saves (play.js freeze), calls the function with that rev, makes the same change to its
// hero (trade.js applyTrade: the mirror of private.trade_take / trade_give) and takes the rev the server answers (thaw).
// Slots hold one kind of thing: 'i' a stackable item, 'w' a weapon, 'g' a gear piece, or 'f' a fish the Companion app put there
// (shown read-only: "Companion item"). The panel's layout is the same in every language (text direction only inside the text).
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { t, LANG, NAMES } from '../i18n.js';
import { makeTrader } from '../cast.js';
import { animateRig, box } from '../models.js';
import { seenDt } from '../opt167.js';
import { gameWindow, putIcon, onlineCss } from './inspect.js';
import { tradeable, applyTrade } from './trade.js';
import { tradeRoom, TAB_NAME } from '../satchel.js';
import { ITEMS, WEAPONS, GEAR, forgedWeapon, itemOf } from '../weapons.js';
import { errorText } from './messages.js';
import { online as client } from './client.js';

export const BANK_SLOTS = 10;
export const BX = {
  name: L('הבנקאי', 'The Banker', 'El Banquero'),
  talk: L('לדבר עם הבנקאי', 'Talk to the Banker', 'Hablar con el Banquero'),
  hello: L('הבנק של החשבון שלך: 10 מקומות, משותפים לכל הדמויות שלך.', "Your account's bank: 10 slots shared by all your characters.", 'El banco de tu cuenta: 10 espacios compartidos por todos tus personajes.'),
  title: L('בנק החשבון', 'Account Bank', 'Banco de la cuenta'),
  shared: L('בנק החשבון: משותף לכל הדמויות שלך', 'Account Bank — shared by all your characters', 'Banco de la cuenta: compartido por todos tus personajes'),
  satchel: L('התיק שלך', 'Your satchel', 'Tu bolsa'),
  bank: L('הבנק', 'Bank', 'Banco'),
  slots: L('{n} / {m} מקומות', '{n} / {m} slots', '{n} / {m} espacios'),
  deposit: L('הפקדה', 'Deposit', 'Depositar'),
  withdraw: L('משיכה', 'Withdraw', 'Retirar'),
  max: L('מקסימום', 'Max', 'Máx.'),
  qty: L('כמות', 'Quantity', 'Cantidad'),
  pick: L('בחרו פריט בתיק כדי להפקיד, או בבנק כדי למשוך.', 'Pick a thing in your satchel to deposit, or in the bank to withdraw.', 'Elige algo de tu bolsa para depositar, o del banco para retirar.'),
  companion: L('פריט של Companion', 'Companion item', 'Objeto de Companion'),
  companionNote: L('פריט של Companion: אפשר לראות אותו כאן, אבל רק האפליקציה מוציאה אותו.', 'Companion item: shown here, but only the Companion app can take it out.', 'Objeto de Companion: se ve aquí, pero solo la app Companion lo saca.'),
  emptySatchel: L('אין בתיק שום דבר שאפשר להפקיד.', 'Nothing in your satchel can be deposited.', 'No hay nada en tu bolsa que se pueda depositar.'),
  emptyBank: L('הבנק ריק.', 'The bank is empty.', 'El banco está vacío.'),
  loading: L('טוען את הבנק…', 'Loading the bank…', 'Cargando el banco…'),
  done: L('בוצע.', 'Done.', 'Hecho.'),
  noRoom: L('אין מקום בתיק ({tab}).', 'No room in your satchel ({tab}).', 'No hay espacio en tu bolsa ({tab}).'),
  close: L('סגירה', 'Close', 'Cerrar'),
  // Roy 2.11: the Companion app deposits drachmas too; they wait in the account's coin vault (no slot) until a character takes them
  vault: L('דרכמות מהאפליקציה', 'Drachmas from the Companion', 'Dracmas de Companion'),
  take: L('לקחת', 'Take', 'Tomar'),
  took: L('{n} דרכמות נכנסו לארנק.', '{n} drachmas went into your purse.', '{n} dracmas entraron en tu bolsa.'),
};
const fmt = (o, v) => t(o).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const recOf = (k, id) => (k === 'i' ? ITEMS[id] : k === 'w' ? WEAPONS[id] || forgedWeapon(id) : k === 'g' ? GEAR[id] || itemOf(id) : null) || null;
// a thing's name: the game's record; a Companion fish has none here, so its id, read as words
export function bankName(k, id) {
  const r = recOf(k, id); if (r?.name) return t(r.name);
  return String(id).replace(/^fish[_:-]?/i, '').replace(/[_:-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}
export const bankCap = (k) => (k === 'i' ? 9999 : 999);

const CSS = `
.sowin.bkwin { width: min(380px, calc(100vw - 16px)); direction: ltr; }
.bkwin .sobody { padding: 8px 10px 10px; display: flex; flex-direction: column; gap: 8px; }
.bkwin .bk-shared { margin: 0; font: 500 12px/1.3 var(--font-body); color: var(--parch-2); text-align: center; unicode-bidi: plaintext; }
.bkwin .bk-area { display: flex; flex-direction: column; gap: 4px; }
.bkwin .bk-h { display: flex; justify-content: space-between; align-items: baseline; font: 700 13px/1.2 var(--font-body); color: var(--parch-hi); }
.bkwin .bk-h span, .bkwin .bk-note, .bkwin .bk-sel { unicode-bidi: plaintext; }
.bkwin .bk-h .cnt { font: 400 12px/1 var(--font-num); color: var(--gold); }
.bkwin .bk-grid { display: grid; grid-template-columns: repeat(5, 52px); gap: 5px; justify-content: start; }
.bkwin .bk-grid.sat { max-height: 170px; overflow-y: auto; padding: 2px; }
.bkwin .bk-cell { position: relative; width: 52px; height: 52px; padding: 0; border: 0; border-radius: 10px; background: #33232a; box-shadow: inset 0 0 0 2px #5c4a3c, inset 0 0 0 3px #150c11; cursor: var(--cur-hand, pointer); }
.bkwin .bk-cell.empty { background: rgba(0, 0, 0, .18); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .1); cursor: default; }
.bkwin .bk-cell[data-id]:hover, .bkwin .bk-cell.sel { box-shadow: inset 0 0 0 2px var(--gold), inset 0 0 0 3px #150c11; }
.bkwin .bk-cell.sel { background: #4a3238; }
.bkwin .bk-cell.ro { opacity: .5; filter: grayscale(1); cursor: help; }
.bkwin .bk-cell:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }
.bkwin .bk-cell .tic { position: absolute; inset: 2px; background: center / 48px 48px no-repeat; image-rendering: pixelated; pointer-events: none; }
.bkwin .bk-cell .n { position: absolute; inset-inline-end: 3px; bottom: 2px; font: 400 10px/1 var(--font-num); color: #fff6dc; text-shadow: 0 1px 0 #000, 1px 0 0 #000, -1px 0 0 #000, 0 -1px 0 #000; pointer-events: none; }
.bkwin .bk-cell .tag { position: absolute; inset-inline-start: 2px; top: 2px; font: 700 8px/1 var(--font-body); color: #cfd; background: rgba(0, 0, 0, .6); padding: 1px 2px; border-radius: 3px; pointer-events: none; }
.bkwin .bk-empty { grid-column: 1 / -1; margin: 4px 0; font: 500 12px/1.3 var(--font-body); color: var(--parch-3); unicode-bidi: plaintext; }
.bkwin .bk-act { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; min-height: 34px; }
.bkwin .bk-sel { flex: 1 1 100%; margin: 0; font: 600 13px/1.3 var(--font-body); color: var(--parch-hi); }
.bkwin .bk-qty { width: 76px; min-height: 30px; padding: 0 6px; border-radius: 8px; border: 0; color: var(--parch-hi); background: rgba(0, 0, 0, .35); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .35); font: 400 14px/1 var(--font-num); direction: ltr; }
.bkwin .bk-act .sobtn { min-height: 32px; min-width: 84px; }
.bkwin .bk-act .sobtn:disabled { opacity: .45; cursor: not-allowed; }
.bkwin .bk-note { min-height: 18px; margin: 0; font: 500 12px/1.35 var(--font-body); color: var(--parch-2); }
.bkwin .bk-note.err { color: #ffb9ae; }
.bkwin .bk-note.ok { color: #9ff3e6; }
.bkwin .bk-vault { display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 4px 8px; border-radius: 10px; background: rgba(0, 0, 0, .22); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .25); }
.bkwin .bk-vault .tic { width: 28px; height: 28px; flex: none; background: center / 28px 28px no-repeat; image-rendering: pixelated; }
.bkwin .bk-vault span { flex: 1; font: 600 12px/1.25 var(--font-body); color: var(--parch-2); unicode-bidi: plaintext; }
.bkwin .bk-vault b { font: 400 14px/1 var(--font-num); color: var(--gold); }
.bkwin .bk-vault .sobtn { min-height: 30px; min-width: 70px; }
.bkwin .bk-vault .sobtn:disabled { opacity: .45; cursor: not-allowed; }
`;
function bankCss() {
  onlineCss();
  if (document.getElementById('so-bank-css')) return;
  const s = document.createElement('style'); s.id = 'so-bank-css'; s.textContent = CSS; document.head.appendChild(s);
}

// ---------------------------------------------------------------- the panel
export function installBank(g, { sfx = () => {} } = {}) {
  bankCss();
  let W = null, S = null, busy = false;
  const ui = () => g.ui, H = () => g.hero;
  const toast = (s, ms = 3800) => { if (s) ui()?.toast?.(esc(s), ms); };
  const api = { get open() { return !!W; }, get state() { return S; }, bank: null };

  const bankItems = () => S?.bank?.items || [];
  const vault = () => Math.max(0, Math.floor(+S?.bank?.drachma || 0));
  const inBank = (k, id) => bankItems().filter((x) => x.kind === k && x.id === id).reduce((a, x) => a + x.n, 0);
  // what the satchel can put in: { k, id, max }
  const satItems = () => tradeable(H()).map((x) => ({ ...x, max: Math.min(x.max, bankCap(x.k)) }));

  function cell(cls, k, id, n, extra = '', attrs = '', inner = '') {
    return `<button type="button" ${attrs} class="bk-cell ${cls}" data-k="${k}" data-id="${esc(id)}" data-n="${n}" aria-label="${esc(bankName(k, id) + (n > 1 ? ' ×' + n : '') + extra)}" title="${esc(bankName(k, id) + extra)}"><span class="tic"></span>${inner}${n > 1 ? `<span class="n" dir="ltr">${n}</span>` : ''}</button>`;
  }
  function render() {
    if (!W) return;
    const sat = satItems(), bank = bankItems(), used = bank.length;
    const sel = S.sel;
    const bySlot = new Map(bank.map((x) => [x.slot, x]));
    const satHtml = sat.length ? sat.map((x) => cell(`sat${sel?.side === 'sat' && sel.k === x.k && sel.id === x.id ? ' sel' : ''}`, x.k, x.id, x.k === 'i' ? H().count(x.id) : x.max)).join('') : `<p class="bk-empty">${esc(t(BX.emptySatchel))}</p>`;
    let bankHtml = '';
    for (let s = 0; s < BANK_SLOTS; s++) {
      const x = bySlot.get(s);
      if (!x) { bankHtml += `<span class="bk-cell empty" aria-hidden="true"></span>`; continue; }
      const ro = x.kind === 'f', isSel = sel?.side === 'bank' && sel.k === x.kind && sel.id === x.id && sel.slot === s;
      bankHtml += cell(`bank${ro ? ' ro' : ''}${isSel ? ' sel' : ''}`, x.kind, x.id, x.n, ro ? ` (${t(BX.companion)})` : '', `data-slot="${s}"`, ro ? '<span class="tag">C</span>' : '');
    }
    // the action row
    let selTxt = t(BX.pick), can = false, max = 0, verb = BX.deposit;
    if (sel) {
      const nm = bankName(sel.k, sel.id);
      if (sel.side === 'sat') { const x = sat.find((q) => q.k === sel.k && q.id === sel.id); max = x ? x.max : 0; can = max > 0; verb = BX.deposit; selTxt = nm + (max > 1 ? ` (×${max})` : ''); }
      else if (sel.k === 'f') { can = false; verb = BX.withdraw; selTxt = `${nm}: ${t(BX.companionNote)}`; }
      else { max = inBank(sel.k, sel.id); can = max > 0; verb = BX.withdraw; selTxt = nm + (max > 1 ? ` (×${max})` : ''); }
    }
    const stack = sel && sel.k === 'i' || (sel && max > 1);
    const q = Math.max(1, Math.min(max || 1, S.qty | 0 || 1)); S.qty = q;
    W.body.innerHTML = `<p class="bk-shared">${esc(t(BX.shared))}</p>
      <div class="bk-area"><div class="bk-h"><span>${esc(t(BX.satchel))}</span></div><div class="bk-grid sat" data-side="sat">${satHtml}</div></div>
      <div class="bk-area"><div class="bk-h"><span>${esc(t(BX.bank))}</span><span class="cnt" dir="ltr" data-slots="${used}">${esc(fmt(BX.slots, { n: used, m: BANK_SLOTS }))}</span></div><div class="bk-grid bank" data-side="bank">${S.loading ? `<p class="bk-empty">${esc(t(BX.loading))}</p>` : bankHtml}</div></div>
      ${S.loading ? '' : `<div class="bk-vault"><span class="tic" data-coin></span><span>${esc(t(BX.vault))}</span><b dir="ltr" data-vault="${vault()}">${vault()}</b><button type="button" class="sobtn mini" data-a="take" ${vault() > 0 && !busy ? '' : 'disabled'}>${esc(t(BX.take))}</button></div>`}
      <div class="bk-act"><p class="bk-sel">${esc(selTxt)}</p>
        <input class="bk-qty" type="number" min="1" max="${max || 1}" value="${q}" aria-label="${esc(t(BX.qty))}" ${stack && can ? '' : 'hidden'}>
        <button type="button" class="sobtn mini" data-a="max" ${stack && can ? '' : 'hidden'}>${esc(t(BX.max))}</button>
        <button type="button" class="sobtn go" data-a="act" ${can && !busy ? '' : 'disabled'}>${esc(t(verb))}</button></div>
      <p class="bk-note ${S.note?.kind || ''}" role="status">${esc(S.note?.text || '')}</p>`;
    for (const c of W.body.querySelectorAll('.bk-cell[data-id]')) putIcon(c.querySelector('.tic'), c.dataset.id);
    const ct = W.body.querySelector('.bk-vault .tic'); if (ct) putIcon(ct, 'drachma');
  }
  const note = (text, kind = '') => { if (S) S.note = { text, kind }; };

  function pick(side, el) {
    const k = el.dataset.k, id = el.dataset.id;
    S.sel = { side, k, id, slot: el.dataset.slot != null ? +el.dataset.slot : null }; S.qty = 1; S.note = null;
    if (side === 'bank' && k === 'f') note(t(BX.companionNote));
    sfx('ui'); render();
  }
  function onClick(e) {
    const c = e.target.closest('.bk-cell[data-id]');
    if (c) return pick(c.closest('.bk-grid').dataset.side, c);
    const b = e.target.closest('button[data-a]'); if (!b || b.disabled) return;
    if (b.dataset.a === 'take') return api.takeDrachma(vault());
    if (b.dataset.a === 'max') {
      const sel = S.sel; if (!sel) return;
      S.qty = sel.side === 'sat' ? (satItems().find((x) => x.k === sel.k && x.id === sel.id)?.max || 1) : inBank(sel.k, sel.id); sfx('ui'); return render();
    }
    if (b.dataset.a === 'act') {
      const sel = S.sel; if (!sel) return;
      const inp = W.body.querySelector('.bk-qty'), n = inp && !inp.hidden ? Math.max(1, parseInt(inp.value, 10) || 1) : 1;
      const mx = sel.side === 'sat' ? (satItems().find((x) => x.k === sel.k && x.id === sel.id)?.max || 0) : inBank(sel.k, sel.id);
      return api.move(sel.side === 'sat' ? 'deposit' : 'withdraw', sel.k, sel.id, Math.min(n, mx || n));
    }
  }

  // one move: save the world and hold later saves, the server's call with that rev, the same change to the hero, the new rev
  api.move = async function move(dir, k, id, n) {
    if (busy || !S) return { ok: false, code: 'BUSY' };
    const h = H(), sess = g.online, charId = g.onlineChar?.id;
    if (!h || !charId) return { ok: false, code: 'NOT_FOUND' };
    if (dir === 'withdraw' && k === 'f') { note(t(BX.companionNote), 'err'); render(); return { ok: false, code: 'COMPANION_ITEM' }; }
    if (dir === 'withdraw') { const tab = tradeRoom(h, null, { i: [[k, id, n]] }); if (tab) { note(fmt(BX.noRoom, { tab: t(TAB_NAME[tab]) }), 'err'); render(); return { ok: false, code: 'NO_ROOM' }; } }
    busy = true; render();
    let rev = null, v = null;
    try {
      try { await g.onlineProgress?.flush?.(); } catch { /* the purse is the server's anyway */ }
      rev = sess ? await sess.freeze(g.onlineRecord?.()) : null;
      v = await client.rpc(dir === 'deposit' ? 'bank_deposit' : 'bank_withdraw', { p_char: charId, p_kind: k, p_id: id, p_n: n, p_rev: rev });
    } catch (e) {
      sess?.thaw();
      busy = false; note(errorText(e, LANG), 'err'); sfx('ui'); render();
      return { ok: false, code: e?.code || 'NETWORK' };
    }
    if (dir === 'deposit') applyTrade(h, { i: [[k, id, n]] }, null); else applyTrade(h, null, { i: [[k, id, n]] });
    if (v?.bank) S.bank = v.bank;
    await sess?.thaw(Number.isInteger(v?.rev) ? v.rev : undefined);
    busy = false;
    const gone = S.sel && (S.sel.side === 'sat' ? !satItems().some((x) => x.k === S.sel.k && x.id === S.sel.id) : !inBank(S.sel.k, S.sel.id));
    if (gone) S.sel = null;
    note(t(BX.done), 'ok'); sfx('gold');
    g.syncHud?.(true); if (ui()?.invOpen && g.invData) ui().refreshInventory?.(g.invData());
    api.last = { dir, k, id, n, rev: v?.rev };
    render();
    return { ok: true, rev: v?.rev };
  };

  // the coin vault (Roy 2.11): the Companion's deposited drachmas into this character's purse. The purse is the server's: it
  // adds them, and the progress report that follows brings the hero's count in line (never added here as well)
  api.takeDrachma = async function takeDrachma(n) {
    if (busy || !S || !(n > 0)) return { ok: false, code: 'BUSY' };
    const charId = g.onlineChar?.id; if (!charId) return { ok: false, code: 'NOT_FOUND' };
    busy = true; render();
    let v = null;
    try {
      try { await g.onlineProgress?.flush?.(); } catch { /* the purse is the server's anyway */ }
      v = await client.rpc('bank_take_drachma', { p_char: charId, p_n: n });
    } catch (e) { busy = false; note(errorText(e, LANG), 'err'); sfx('ui'); render(); return { ok: false, code: e?.code || 'NETWORK' }; }
    if (v?.bank) S.bank = v.bank;
    try { if (g.onlineProgress?.sync) await g.onlineProgress.sync(); else H()?.addItem?.('drachma', n); } catch { /* the next report brings it */ }
    busy = false; note(fmt(BX.took, { n }), 'ok'); sfx('gold'); g.syncHud?.(true);
    api.last = { dir: 'take', id: 'drachma', n };
    render();
    return { ok: true, drachma: v?.drachma };
  };

  api.show = async function show() {
    if (W) return;
    S = { sel: null, qty: 1, bank: { slots: BANK_SLOTS, items: [], drachma: 0 }, loading: true, note: null };
    W = gameWindow({ id: 'bankwin', title: t(BX.title), cls: 'bkwin', onClose: () => { W = null; S = null; ui()?.itemTipHide?.(); } });
    W.el.addEventListener('click', onClick);
    W.win.place?.(Math.max(4, (innerWidth - W.el.offsetWidth) / 2), Math.max(4, (innerHeight - W.el.offsetHeight) / 2));
    render();
    try { const b = await client.rpc('bank_get', {}); if (S) S.bank = b && Array.isArray(b.items) ? b : S.bank; }
    catch (e) { if (S) note(errorText(e, LANG), 'err'); }
    if (S) { S.loading = false; render(); W.win.place?.(Math.max(4, (innerWidth - W.el.offsetWidth) / 2), Math.max(4, (innerHeight - W.el.offsetHeight) / 2)); }
  };
  api.close = () => W?.close();
  return api;
}

// ---------------------------------------------------------------- the Banker
// stands on Elaia's square (the plaza spot about 10 m from the priest, clear of Chiron's), a chest at his side
export function installBanker(g, bank, { sfx = () => {} } = {}) {
  if (g.banker) return g.banker;
  NAMES.banker ||= { n: BX.name, c: '#e8c050' };
  const B = { key: 'banker', x: 0, z: 0, ry: 0, rig: null, st: { moving: false, talk: false }, pos: new THREE.Vector3(), placed: false, busy: false, bank };
  const place = () => {
    const S0 = g.poi?.towns?.find((s) => s.id === 'elaia'); if (!S0) return false;
    const pr = (g.tradeSpots?.(S0) || []).find((m) => m.role === 'priest') || { x: S0.cx, z: S0.cz };
    let best = null, bd = Infinity;
    for (const q of S0.spots?.plaza || []) { if (g.world.collide?.blocked?.(q.x, q.z, 1.2) || g.standClear && !g.standClear(S0, q.x, q.z, 2.6)) continue; const d = Math.abs(Math.hypot(q.x - pr.x, q.z - pr.z) - 10); if (d < bd) { bd = d; best = q; } } // (Roy 04.11: clear of the trades, Chiron, the guild master)
    best ||= { x: S0.cx - 6, z: S0.cz + 4 };
    g.reserveStand?.(S0, best);
    B.x = best.x; B.z = best.z; B.ry = Math.atan2(S0.cx - best.x, S0.cz - best.z); B.pos.set(B.x, 0, B.z); return true;
  };
  const spawn = () => {
    let rig; try { rig = makeTrader(21, '#d9a83a'); } catch (e) { console.warn('banker', e); B.dead = true; return; }
    box(rig.root, .62, .4, .42, '#6a4428', .95, .2, .1); box(rig.root, .64, .07, .44, '#d9a83a', .95, .3, .1); box(rig.root, .1, .14, .02, '#f0d070', .95, .26, .33); // his strongbox
    B.rig = rig; B.pos.y = g.world.ground(B.x, B.z); rig.root.position.copy(B.pos); rig.root.rotation.y = B.ry; g.scene.add(rig.root); g.speakers.banker = rig;
  };
  B.talk = async () => {
    if (B.busy || bank.open) return; B.busy = true;
    try { await g.S.talk([['banker', BX.hello]]); await bank.show(); } catch (e) { console.warn('banker talk', e); }
    finally { B.busy = false; }
  };
  B.it = g.addInteract({ pos: B.pos, r: 2.6, h: 2.6, kind: 'social', label: () => t(BX.talk), cond: () => !!B.rig && !g.cutscene && !B.busy && !bank.open, onUse: () => B.talk() });
  g.updaters.push({ fn: (dt) => {
    const pl = g.player?.pos; if (!pl || g.state !== 'play') return;
    if (!B.placed) { if (!place()) return; B.placed = true; }
    const d = Math.hypot(pl.x - B.x, pl.z - B.z), want = d < 170 && !g.world.realm && !B.dead;
    if (want && !B.rig) spawn(); else if (B.rig && (d > 230 || g.world.realm)) { B.rig.root.removeFromParent(); B.rig = null; }
    if (bank.open && d > 9) bank.close(); // walked away: the panel closes
    if (!B.rig || d > 90) return;
    B.pos.y = g.world.ground(B.x, B.z); B.rig.root.position.copy(B.pos);
    const want2 = d < 7 ? Math.atan2(pl.x - B.x, pl.z - B.z) : B.ry; let da = want2 - B.rig.root.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); B.rig.root.rotation.y += da * Math.min(1, dt * 3);
    B.st.talk = g.ui?.speaker === 'banker'; const ad = seenDt(B.rig, dt, B.x, B.pos.y, B.z, 3, B.st.talk, animateRig, B.st); if (ad) animateRig(B.rig, ad, B.st); // logic167: out of view and shadow, the pose is held (opt167.js)
  } });
  g.banker = B; (g.talkFolk ||= new Set()).add(B); // (hover.js)
  return B;
}
