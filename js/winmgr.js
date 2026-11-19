// Round 33 (Roy's spec §24): one draggable-window mechanism for every movable window (satchel, character preview, skills,
// shops, the quest scroll, the key-binding window). A window is dragged by its title bar (or any element marked
// [data-drag]); buttons, inputs, selects, links and anything marked [data-nodrag] never start a drag. Clicking a window brings
// it to the front; dragging keeps at least a grip of it inside the screen; a resized screen pulls windows back in.
// Round 33 WIN (Roy): every window opens centred on the screen, unless the player moved it: a position the player dragged it to
// is remembered by window id for 10 minutes from the last move (in localStorage when the browser allows it, with its time);
// reopened within that time it comes back there (clamped on screen), after it opens centred again. Placements made by code
// (centring, docking, a resized screen pulling it in) are never remembered.
// Roy 2.11 ("all windows should snap to each other on a grid, so I can line them up along the top of the screen"): while a
// window is dragged it snaps (snapPos below): to the other open windows' edges first (the same left / right / top / bottom
// line, or butted edge to edge), then to the screen's edges, else to an 8 px grid; a thin gold guide shows the line it
// snapped to. Alt held while dragging: no snapping. A window left against the right or bottom edge of the screen stays
// against it when the screen is resized.
//
//   const w = makeDraggable(el, { id: 'skills', handle: el.querySelector('.whead'), layer: overlayEl, onMove })
//   w.front()  w.place(x, y)  w.center()  w.destroy()  w.addHandle(h) (another element that drags it: a docked panel's head)
//   w.restore() -> true when a fresh remembered position was used    w.remembered() -> {x, y, t} or null
//   onMove   called after every placement (a panel docked to this window follows it)
//   el      the element that moves (switched to position: fixed the first time it is placed or dragged)
//   layer   the element whose z-index sets the stacking order (default el; an overlay's backdrop when the window sits in one)
//   passive true for a panel of the HUD that can be moved (the party frame): it keeps its own z-index, never comes to the
//           front and is never the frontmost() window (so Escape never goes to it); the others still snap to it
//   canDrag () -> false while its own handle must not drag it (the satchel docked beside a shop or the trade window: a host
//           window that took its head with addHandle drags the pair instead)
// dragall (Roy 19.11: "all the windows in the game can be moved"): winOf(el) -> the window made for el (or null), so a module
// that docks a panel to a window it did not make (shopdock.js) can hand that window the panel's head.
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
export const SNAP = { grid: 8, near: 10 }; // px: the grid, and how close an edge must come to catch

// where a window dragged to (x, y) settles: { x, y, gx, gy } (gx / gy: the screen x / y of a guide line, or null).
// me: its size { w, h }; others: the other windows' rects; vw, vh: the screen. Per axis, the nearest of the other windows'
// lines (align: left to left, right to right; butt: my left to their right, my right to their left; the same with tops and
// bottoms; a butted edge only when the two overlap, or nearly, on the other axis) and the screen's edges wins within
// SNAP.near; with nothing that close, the axis goes to the grid. Pure (tests/winsnap.mjs calls it too).
export function snapPos(x, y, me, others = [], vw = globalThis.innerWidth, vh = globalThis.innerHeight, o = SNAP) {
  const { w, h } = me, near = o.near;
  const along = (a0, a1, b0, b1) => a0 < b1 + near && b0 < a1 + near; // two ranges overlap (or nearly)
  let bx = null, by = null, dx = near + 1, dy = near + 1;
  const tryX = (cand, line) => { const d = Math.abs(cand - x); if (d < dx) { dx = d; bx = { v: cand, line }; } };
  const tryY = (cand, line) => { const d = Math.abs(cand - y); if (d < dy) { dy = d; by = { v: cand, line }; } };
  for (const r of others) {
    tryX(r.left, r.left); tryX(r.right - w, r.right);                  // the same left / right line
    tryY(r.top, r.top); tryY(r.bottom - h, r.bottom);                  // the same top / bottom line
    if (along(y, y + h, r.top, r.bottom)) { tryX(r.right, r.right); tryX(r.left - w, r.left); } // side by side
    if (along(x, x + w, r.left, r.right)) { tryY(r.bottom, r.bottom); tryY(r.top - h, r.top); } // one over the other
  }
  tryX(0, 0); tryX(vw - w, vw); tryY(0, 0); tryY(vh - h, vh);          // the screen's edges
  const g = o.grid > 1 ? o.grid : 1;
  return { x: bx ? bx.v : Math.round(x / g) * g, y: by ? by.v : Math.round(y / g) * g, gx: bx ? bx.line : null, gy: by ? by.line : null };
}
// the guide lines while a window snaps (one element each, made the first time)
let guides = null;
function guide(gx, gy) {
  if (typeof document === 'undefined') return;
  if (!guides) {
    if (!document.getElementById('winsnap-css')) {
      const s = document.createElement('style'); s.id = 'winsnap-css';
      s.textContent = '.winsnap{position:fixed;z-index:2147483000;pointer-events:none;display:none;background:rgba(246,214,122,.85);box-shadow:0 0 0 1px rgba(13,7,11,.55),0 0 6px rgba(246,214,122,.6)}'
        + '.winsnap.v{top:0;bottom:0;width:1px}.winsnap.h{left:0;right:0;height:1px}.winsnap.on{display:block}';
      document.head.appendChild(s);
    }
    guides = { v: document.createElement('div'), h: document.createElement('div') };
    guides.v.className = 'winsnap v'; guides.h.className = 'winsnap h';
    for (const e of Object.values(guides)) { e.setAttribute('aria-hidden', 'true'); document.body.appendChild(e); }
  }
  const vx = gx == null ? null : Math.max(0, Math.min(innerWidth - 1, Math.round(gx)));
  const hy = gy == null ? null : Math.max(0, Math.min(innerHeight - 1, Math.round(gy)));
  guides.v.classList.toggle('on', vx != null); if (vx != null) guides.v.style.left = vx + 'px';
  guides.h.classList.toggle('on', hy != null); if (hy != null) guides.h.style.top = hy + 'px';
}

export const topZ = () => Z;
// an element that is not a draggable window (an overlay, a scroll) put on top of the stacking order when it opens
export function raise(el) { if (el) el.style.zIndex = String(++Z); }
export function frontmost() { let best = null; for (const w of WINS) if (!w.passive && w.visible() && (!best || w.z() > best.z())) best = w; return best; }

export function winOf(el) { for (const w of WINS) if (w.el === el) return w; return null; }

export function makeDraggable(el, { id = null, handle = el, layer = el, onFront = null, onMove = null, passive = false, canDrag = null } = {}) {
  let drag = null, placed = false, anchor = null; // anchor: { r, b } the screen edges it was left against
  const handles = [];
  const W = {
    id, el, layer, passive,
    visible: () => el.isConnected && el.getClientRects().length > 0 && !el.classList.contains('away') && getComputedStyle(layer).display !== 'none', // (a fixed element has no offsetParent)
    z: () => +layer.style.zIndex || 0,
    front() { if (passive) return; if (W.z() !== Z) layer.style.zIndex = String(++Z); onFront?.(); },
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
    clamp() {
      if (!placed || !W.visible()) return;
      if (!anchor) { W.place(); return; }
      const r = el.getBoundingClientRect(); // left against the right / bottom edge: it stays there
      W.place(anchor.r ? innerWidth - r.width : r.left, anchor.b ? innerHeight - r.height : r.top);
    },
    // the rects of the other open windows a dragged one snaps to
    others: () => [...WINS].filter((o) => o !== W && o.visible()).map((o) => o.el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0),
    remembered: () => (id ? fresh(POS[id]) : null),
    restore() { const p = W.remembered(); if (p) W.place(p.x, p.y); return !!p; },
    destroy() { WINS.delete(W); for (const h of handles) unhook(h); el.removeEventListener('pointerdown', toFront, true); },
    addHandle(h) { if (!h || handles.includes(h)) return; for (const x of handles.filter((x) => !x.isConnected)) { unhook(x); handles.splice(handles.indexOf(x), 1); } hook(h); }, // (a head drawn anew: the old one, gone, is let go)
  };
  const toFront = () => W.front();
  function down(e) {
    if (e.button !== 0 || e.target.closest(NODRAG) && !e.target.closest('[data-drag]') || canDrag && !canDrag()) return;
    const r = el.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, pid: e.pointerId, moved: false, h: e.currentTarget };
    drag.h.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    if (!drag.moved) { drag.moved = true; el.classList.add('dragging'); drag.others = W.others(); }
    let x = e.clientX - drag.dx, y = e.clientY - drag.dy;
    if (!e.altKey) { // (Alt: free placement)
      const r = el.getBoundingClientRect(), s = snapPos(x, y, { w: r.width, h: r.height }, drag.others);
      x = s.x; y = s.y; guide(s.gx, s.gy);
    } else guide(null, null);
    W.place(x, y);
  }
  function up(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    drag.h.releasePointerCapture?.(e.pointerId);
    if (drag.moved) { // the player moved it: remembered (10 minutes from now)
      el.classList.remove('dragging'); guide(null, null);
      { const r = el.getBoundingClientRect(); anchor = { r: r.right >= innerWidth - 1 && r.left > 0, b: r.bottom >= innerHeight - 1 && r.top > 0 }; if (!anchor.r && !anchor.b) anchor = null; }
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
  if (!passive) W.front();
  return W;
}
// a resized screen (or a rotated phone) pulls every placed window back inside it
if (typeof addEventListener === 'function') addEventListener('resize', () => { for (const w of WINS) { if (!w.el.isConnected) { WINS.delete(w); continue; } w.clamp(); } });
