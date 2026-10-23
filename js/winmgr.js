// Round 33 (Roy's spec §24): one draggable-window mechanism for every movable window (satchel, character preview, skills,
// shops, the quest scroll, the key-binding window). A window is dragged by its title bar (or any element marked
// [data-drag]); buttons, inputs, selects, links and anything marked [data-nodrag] never start a drag. Clicking a window brings
// it to the front; dragging keeps at least a grip of it inside the screen; a resized screen pulls windows back in.
// Round 33 WIN (Roy): every window opens centred on the screen, unless the player moved it: a position the player dragged it to
// is remembered by window id for 10 minutes from the last move (in localStorage when the browser allows it, with its time);
// reopened within that time it comes back there (clamped on screen), after it opens centred again. Placements made by code
// (centring, docking, a resized screen pulling it in) are never remembered.
//
//   const w = makeDraggable(el, { id: 'skills', handle: el.querySelector('.whead'), layer: overlayEl, onMove })
//   w.front()  w.place(x, y)  w.center()  w.destroy()  w.addHandle(h) (another element that drags it: a docked panel's head)
//   w.restore() -> true when a fresh remembered position was used    w.remembered() -> {x, y, t} or null
//   onMove   called after every placement (a panel docked to this window follows it)
//   el      the element that moves (switched to position: fixed the first time it is placed or dragged)
//   layer   the element whose z-index sets the stacking order (default el; an overlay's backdrop when the window sits in one)
const WINS = new Set();
let Z = 60; // above the HUD and the old overlays (z 50), below the toast layer and tooltips
const POS = {};
const KEY = 'so_winpos_v2'; // { id: {x, y, t} } (v1 kept positions for ever: it is left behind)
export const REMEMBER_MS = 10 * 60 * 1000;
try { Object.assign(POS, JSON.parse(localStorage.getItem(KEY) || '{}')); localStorage.removeItem('so_winpos_v1'); } catch { /* storage blocked: session only */ }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(POS)); } catch { /* storage blocked */ } };
const fresh = (p) => (p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.t) && Date.now() - p.t < REMEMBER_MS ? p : null);
const NODRAG = 'button, input, select, textarea, a, label, [data-nodrag], [contenteditable], .scrolly';
const GRIP = 56; // px of a window that always stays on screen

export const topZ = () => Z;
// an element that is not a draggable window (an overlay, a scroll) put on top of the stacking order when it opens
export function raise(el) { if (el) el.style.zIndex = String(++Z); }
export function frontmost() { let best = null; for (const w of WINS) if (w.visible() && (!best || w.z() > best.z())) best = w; return best; }

export function makeDraggable(el, { id = null, handle = el, layer = el, onFront = null, onMove = null } = {}) {
  let drag = null, placed = false;
  const handles = [];
  const W = {
    id, el, layer,
    visible: () => el.isConnected && el.getClientRects().length > 0 && !el.classList.contains('away') && getComputedStyle(layer).display !== 'none', // (a fixed element has no offsetParent)
    z: () => +layer.style.zIndex || 0,
    front() { if (W.z() !== Z) layer.style.zIndex = String(++Z); onFront?.(); },
    // fix the window where it is now (or at x, y), clamped inside the screen
    place(x, y) {
      const r = el.getBoundingClientRect();
      if (x == null) { x = r.left; y = r.top; }
      // a window sized by its backdrop (a % of the overlay) keeps the size it had there once it floats on its own
      if (!placed && el.style.position !== 'fixed') { el.style.width = r.width + 'px'; el.style.height = r.height + 'px'; el.style.maxWidth = 'calc(100vw - 8px)'; el.style.maxHeight = 'calc(100vh - 8px)'; el.style.boxSizing = 'border-box'; }
      const vw = innerWidth, vh = innerHeight, w = r.width, h = r.height;
      x = w <= vw ? Math.max(0, Math.min(vw - w, x)) : Math.max(GRIP - w, Math.min(vw - GRIP, x));
      y = h <= vh ? Math.max(0, Math.min(vh - h, y)) : Math.max(0, Math.min(vh - GRIP, y));
      el.style.position = 'fixed'; el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px'; el.style.margin = '0';
      el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none';
      placed = true;
      onMove?.(W);
    },
    center() { const r = el.getBoundingClientRect(); W.place((innerWidth - r.width) / 2, (innerHeight - r.height) / 2); },
    clamp() { if (placed && W.visible()) W.place(); },
    remembered: () => (id ? fresh(POS[id]) : null),
    restore() { const p = W.remembered(); if (p) W.place(p.x, p.y); return !!p; },
    destroy() { WINS.delete(W); for (const h of handles) unhook(h); el.removeEventListener('pointerdown', toFront, true); },
    addHandle(h) { if (h && !handles.includes(h)) hook(h); },
  };
  const toFront = () => W.front();
  function down(e) {
    if (e.button !== 0 || e.target.closest(NODRAG) && !e.target.closest('[data-drag]')) return;
    const r = el.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, pid: e.pointerId, moved: false, h: e.currentTarget };
    drag.h.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    if (!drag.moved) { drag.moved = true; el.classList.add('dragging'); }
    W.place(e.clientX - drag.dx, e.clientY - drag.dy);
  }
  function up(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    drag.h.releasePointerCapture?.(e.pointerId);
    if (drag.moved) { // the player moved it: remembered (10 minutes from now)
      el.classList.remove('dragging');
      if (id) { const r = el.getBoundingClientRect(); POS[id] = { x: Math.round(r.left), y: Math.round(r.top), t: Date.now() }; persist(); }
    }
    drag = null;
  }
  function hook(h) {
    handles.push(h);
    h.addEventListener('pointerdown', down); h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    h.classList.add('draghandle');
  }
  function unhook(h) { for (const [t, f] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]) h.removeEventListener(t, f); }
  hook(handle);
  el.addEventListener('pointerdown', toFront, true);
  WINS.add(W);
  W.front();
  return W;
}
// a resized screen (or a rotated phone) pulls every placed window back inside it
addEventListener('resize', () => { for (const w of WINS) { if (!w.el.isConnected) { WINS.delete(w); continue; } w.clamp(); } });
