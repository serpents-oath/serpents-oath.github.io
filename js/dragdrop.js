// One drag-and-drop layer for everything that can go on the bar or on a key (Roy 09.11: "everything, everything, EVERYTHING must be
// DRAGGABLE ... onto the keyboard when it is open, and physically onto the bar keys"). Pointer events (mouse, pen, touch), a ghost
// icon that follows the pointer, a registry of drop targets, Escape cancels. dragglow68 (Roy 10.11): nothing lights up while something
// is dragged or lifted: no target is marked (no outline, glow or dimming); only the ghost follows the pointer, a refused drop still shakes.
//
//   DND.source(selector, { payload(el, ev) -> payload | null, off(payload, ev), touch })   (delegated: works for markup drawn later)
//   DND.target(selector, { accept(payload, el) -> true | false | { ok, why }, drop(payload, el, ev) })
//   DND.refuse(el, why)   a small shake on `el` and a tooltip ("Cannot be placed on the bar")
//   DND.targetAt(x, y, payload) / DND.dropOn(target, payload, ev)   for another drag engine (the satchel's own, ui.js dndDown) that
//                          wants the bar and the keys as targets too; DND.pick(payload) / DND.place(el): the keyboard and pad way
//                          (lift with no pointer, then press a target)
// A payload is { kind: 'skill' | 'item' | 'act' | 'slot' | 'key' ..., id, label, icon (CSS value or url), ...whatever the owner needs }.
// A drag starts after DRAG_PX of movement (touch: after a short hold, so a swipe still scrolls). The click that ends a drag is eaten, and
// nothing here ever touches the canvas, so a drag never reaches the world's click-to-move or the strike.
import { t } from './i18n.js';

const L = (he, en, es) => ({ he, en, es });
export const DX = {
  refuse: L('אי אפשר לשים את זה בסרגל', 'Cannot be placed on the bar', 'No se puede colocar en la barra'),
  reset: L('שיקוי איפוס לא נכנס לסרגל', 'Cannot be placed on the bar', 'No se puede colocar en la barra'),
  wrongSlot: L('המקום הזה מקבל משהו אחר', 'That place takes something else', 'Ese hueco admite otra cosa'),
  notLearnt: L('עוד לא למדת את הכישור', 'Learn the skill first', 'Aprende la habilidad primero'),
  bindBtn: L('למקש / לסרגל', 'Put on a key', 'A una tecla'),
  bindTip: L('שימי את הפריט הנבחר על מקש או על סרגל הקיצורים (אפשר גם לגרור אותו)', 'Put the chosen item on a key or on the bar (or just drag it there)', 'Pon el objeto elegido en una tecla o en la barra (o arrástralo)'),
  pickFirst: L('בחרי קודם פריט', 'Choose an item first', 'Elige primero un objeto'),
  held: L('בחרי מקום או מקש. Esc לביטול', 'Choose a slot or a key. Esc to cancel', 'Elige un hueco o una tecla. Esc para cancelar'),
};
const DRAG_PX = 6, HOLD_MS = 340;
const sources = [], targets = [];
let st = null;            // the drag in progress / pending
let tipEl = null, tipT = 0;
let holdP = null;         // a payload lifted with no pointer (keyboard / pad)

const q = (s) => document.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const norm = (r) => (r === true ? { ok: true } : !r ? { ok: false } : r);

function ghostFor(p, srcEl) {
  const g = document.createElement('div');
  g.className = 'dndghost bar-ghost'; g.setAttribute('aria-hidden', 'true');
  const ic = document.createElement('span'); ic.className = 'tic'; g.appendChild(ic);
  let bg = p.icon || '';
  if (!bg && srcEl) {
    const cands = srcEl.matches('.tic, .ic, .art, .pi') ? [srcEl] : [...srcEl.querySelectorAll('.tic, .ic, .art, .pi')];
    for (const c of cands) { const cs = getComputedStyle(c); const v = cs.backgroundImage; if (v && v !== 'none') { bg = v; break; } }
    if (!bg) { const cs = getComputedStyle(srcEl); const v = cs.getPropertyValue('--icon') || cs.getPropertyValue('--pot-ic'); if (v) bg = v.trim(); }
  }
  if (bg) ic.style.backgroundImage = /^(url\(|var\(|linear|none)/.test(bg) ? bg : `url("${bg}")`;
  if (p.color) g.style.setProperty('--sk', p.color);
  if (!bg && p.label) { ic.textContent = String(p.label).slice(0, 4); ic.style.font = '700 12px var(--font-num, monospace)'; ic.style.color = '#f2cf72'; }
  return g;
}

function targetAt(x, y, p) {
  const el = document.elementFromPoint(x, y); if (!el) return null;
  for (const T of targets) {
    const e = el.closest(T.sel); if (!e) continue;
    const r = norm(T.accept ? T.accept(p, e) : true);
    return { el: e, ok: !!r.ok, why: r.why || null, T };
  }
  return null;
}

function tip(msg, x, y) {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.id = 'dndtip'; tipEl.setAttribute('role', 'status'); (document.getElementById('ui') || document.body).appendChild(tipEl); }
  tipEl.textContent = typeof msg === 'string' ? msg : t(msg);
  tipEl.style.left = Math.max(8, Math.min(innerWidth - 8, x)) + 'px'; tipEl.style.top = Math.max(8, y - 14) + 'px';
  tipEl.classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => tipEl?.classList.remove('on'), 1900);
}

function refuse(el, why, at) {
  if (el) { el.classList.remove('dndshake'); void el.offsetWidth; el.classList.add('dndshake'); setTimeout(() => el.classList.remove('dndshake'), 520); }
  const r = el?.getBoundingClientRect();
  tip(why || DX.refuse, at?.x ?? (r ? r.left + r.width / 2 : innerWidth / 2), at?.y ?? (r ? r.top : innerHeight / 2));
  try { window.dispatchEvent(new CustomEvent('dnd-refuse', { detail: { why: typeof why === 'string' ? why : t(why || DX.refuse) } })); } catch { /* old browser */ }
}

// dragglow68: while a drag is on, the pointer is captured by the page root, so no slot / key / cell under it takes its :hover look
// (the gold hover rings and brightness of the bar, the keys and the satchel). Targets are still found by elementFromPoint.
function hoverOff(pid) { try { document.documentElement.setPointerCapture(pid); } catch { /* the pointer is gone already */ } }
function hoverOn(pid) { try { if (document.documentElement.hasPointerCapture(pid)) document.documentElement.releasePointerCapture(pid); } catch { /* gone */ } }

function clearMarks() { for (const x of $$('.dropok, .dropover, .dropno, .dropno-soft')) x.classList.remove('dropok', 'dropover', 'dropno', 'dropno-soft'); }

function begin(ev) {
  const s = st; s.on = true;
  s.ghost = ghostFor(s.p, s.el);
  (document.getElementById('ui') || document.body).appendChild(s.ghost);
  document.documentElement.classList.add('dnd-on');
  s.el.classList.add('dndsrc');
  hoverOff(s.pid);
  window.dispatchEvent(new CustomEvent('dnd-start', { detail: { payload: s.p } }));
}

function move(ev) {
  const s = st; if (!s || ev.pointerId !== s.pid) return;
  if (!s.on) {
    const d = Math.hypot(ev.clientX - s.x0, ev.clientY - s.y0);
    if (s.touch) { if (!s.held) { if (d > 10) cancel(true); return; } }
    else if (d < DRAG_PX) return;
    begin(ev);
  }
  if (ev.cancelable) ev.preventDefault();
  s.ghost.style.left = ev.clientX + 'px'; s.ghost.style.top = ev.clientY + 'px';
  const tg = targetAt(ev.clientX, ev.clientY, s.p); // (dragglow68: the slot under the pointer is not marked either)
  s.over = tg?.el || null; s.tg = tg;
}

function end(drop, ev) {
  const s = st; if (!s) return;
  window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', cancelEv, true);
  window.removeEventListener('keydown', onKey, true); window.removeEventListener('touchmove', noScroll, true);
  clearTimeout(s.hold);
  const tg = drop && s.on && ev ? targetAt(ev.clientX, ev.clientY, s.p) : null; // (found while the bar still sits above the windows)
  st = null;
  if (!s.on) return;
  s.ghost?.remove(); document.documentElement.classList.remove('dnd-on'); s.el.classList.remove('dndsrc'); hoverOn(s.pid);
  clearMarks();
  // the click that ends a drag is not a click on what was dragged
  const eat = (e) => { e.stopPropagation(); e.preventDefault(); };
  window.addEventListener('click', eat, true); setTimeout(() => window.removeEventListener('click', eat, true), 60);
  window.dispatchEvent(new CustomEvent('dnd-end', { detail: { payload: s.p, dropped: !!drop } }));
  if (!drop) return;
  if (tg) {
    if (!tg.ok) { refuse(tg.el, tg.why ? tg.why : DX.refuse, { x: ev.clientX, y: ev.clientY }); return; }
    tg.T.drop?.(s.p, tg.el, ev);
  } else s.src.off?.(s.p, ev, s.el); // let go on nothing: the owner decides (a bar slot dragged off the bar clears it)
}

function up(ev) { if (st && ev.pointerId === st.pid) end(st.on, ev); }
function cancelEv(ev) { if (st && ev.pointerId === st.pid) end(false); }
function cancel(silent) { if (st) end(false); if (holdP) unhold(); return silent; }
function noScroll(e) { if (st?.on && e.cancelable) e.preventDefault(); }
function onKey(e) {
  if (e.key !== 'Escape' && e.code !== 'Escape') return;
  e.stopPropagation(); e.preventDefault();
  end(false);
}

function down(ev) {
  if (st || ev.defaultPrevented) return;
  const mouse = ev.pointerType === 'mouse';
  if (mouse && ev.button !== 0) return;
  const el0 = ev.target instanceof Element ? ev.target : null; if (!el0) return;
  for (const S of sources) {
    const el = el0.closest(S.sel); if (!el) continue;
    if (S.root && !S.root().contains(el)) continue;
    const p = S.payload(el, ev); if (!p) continue;
    const touch = !mouse;
    st = { p, el, src: S, pid: ev.pointerId, x0: ev.clientX, y0: ev.clientY, on: false, ghost: null, over: null, touch, held: false, hold: 0 };
    if (touch) st.hold = setTimeout(() => { if (st) { st.held = true; begin(); st.ghost.style.left = st.x0 + 'px'; st.ghost.style.top = st.y0 + 'px'; } }, HOLD_MS);
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', cancelEv, true);
    window.addEventListener('keydown', onKey, true); window.addEventListener('touchmove', noScroll, { capture: true, passive: false });
    return;
  }
}

// ---- the keyboard / pad way: lift with no pointer, then press a target (or Esc) ----
function lift(p, label) {
  cancel(); holdP = p; document.documentElement.classList.add('dnd-held');
  tip(label || DX.held, innerWidth / 2, innerHeight - 140);
  window.addEventListener('keydown', heldKey, true);
  window.addEventListener('click', heldClick, true);
}
function unhold() {
  holdP = null; document.documentElement.classList.remove('dnd-held'); clearMarks();
  window.removeEventListener('keydown', heldKey, true); window.removeEventListener('click', heldClick, true);
  tipEl?.classList.remove('on');
}
function heldKey(e) { if (e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); unhold(); } }
function heldClick(e) {
  const el = e.target instanceof Element ? e.target : null, p = holdP;
  for (const T of targets) {
    const hit = el?.closest(T.sel); if (!hit) continue;
    e.stopPropagation(); e.preventDefault();
    const r = norm(T.accept ? T.accept(p, hit) : true);
    unhold();
    if (r.ok) T.drop?.(p, hit, e); else refuse(hit, r.why || DX.refuse);
    return;
  }
}

let wired = false;
function wire() { if (wired) return; wired = true; window.addEventListener('pointerdown', down, true); window.addEventListener('blur', () => cancel()); }

export const DND = {
  source(sel, o) { wire(); sources.push({ sel, payload: o.payload, off: o.off, root: o.root }); },
  target(sel, o) { wire(); targets.push({ sel, accept: o.accept, drop: o.drop }); },
  refuse, cancel, tip,
  get active() { return !!(st && st.on); },
  get holding() { return holdP; },
  pick: lift, place: (el) => { const hit = el; heldClick({ target: hit, stopPropagation() {}, preventDefault() {} }); },
  targetAt,
  hoverOff, hoverOn, // (for the satchel's own drag engine, ui.js)
  mark(p) { window.dispatchEvent(new CustomEvent('dnd-start', { detail: { payload: p } })); },
  unmark() { clearMarks(); document.documentElement.classList.remove('dnd-on'); window.dispatchEvent(new CustomEvent('dnd-end', { detail: {} })); },
  dropOn(tg, p, ev) { tg.T.drop?.(p, tg.el, ev); },
  // for tests: what is registered
  _count: () => ({ sources: sources.length, targets: targets.length }),
};
