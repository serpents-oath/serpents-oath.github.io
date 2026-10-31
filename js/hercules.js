// HERCULES Anti-Cheat, the game's side: the game tells the HERCULES runtime (hercules/hercules-runtime.js, loaded by
// index.html before the game, window.HERCULES) that its main UI is up, once, and where the badge may go without covering
// the HUD. The runtime decides whether the badge may show at all (only after a real HERCULES "ready"; see its header) and
// shows it once per launch for 10 s. Nothing here checks anything or changes the game when HERCULES is absent.
const MARGIN = 14, GAP = 12;

// the badge goes in the bottom-right corner (in every language: the online chat is bottom-left, and the bottom-right is
// free in both directions), beside the dock; stacked (logo over the text, scaled down a little if needed) when the row
// would reach the dock, above the dock when even that does not fit, and lifted over anything else in that corner.
// sizes: the badge's own { row: {w, h}, stack: {w, h} }, measured by the runtime.
export function badgePlace(sizes, doc = document) {
  const W = innerWidth, H = innerHeight;
  const rect = (sel) => { const e = doc.querySelector(sel); if (!e || e.closest('.hidden') || getComputedStyle(e).visibility === 'hidden') return null; const r = e.getBoundingClientRect(); return r.width && r.height ? r : null; };
  const dock = rect('#hud .hud-bottom') || rect('#hud .dock');
  const free = dock ? W - dock.right - GAP - MARGIN : W - 2 * MARGIN; // room to the right of the dock
  let layout = 'row', scale = 1, s = sizes.row, bottom = MARGIN;
  if (s.w > free) { layout = 'stack'; s = sizes.stack; }
  if (s.w > free && s.w * 0.75 <= free) scale = free / s.w;
  else if (s.w > free) {
    // no room beside the dock (a wide HUD on a small window): the row, over the dock's top edge, still at the right
    layout = 'row'; s = sizes.row; scale = Math.min(1, (W - 2 * MARGIN) / s.w);
    if (dock) bottom = Math.max(MARGIN, H - dock.top + GAP);
  }
  // anything else in the corner (the "Received" cards, a narrow screen's notes, the online chat on a phone-sized screen)
  const x0 = W - MARGIN - s.w * scale;
  for (const sel of ['#itemfeed > *', '#rt-chat', '#notes > *']) {
    for (const e of doc.querySelectorAll(sel)) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height || r.right < x0 || r.left > W - MARGIN) continue;
      if (H - r.top < bottom + s.h * scale + GAP && r.bottom > H - bottom - s.h * scale) bottom = Math.max(bottom, H - r.top + GAP);
    }
  }
  return { right: MARGIN, bottom, layout, scale: Math.round(scale * 100) / 100 };
}

let told = false;
// once: the first time the world and its HUD are up in this page (main.js startGame -> g.state 'play')
export function herculesUiReady({ round, mode }) {
  if (told) return false;
  told = true;
  const H = globalThis.HERCULES;
  if (!H || typeof H.gameUiReady !== 'function') return false; // no runtime (an old content build): nothing to show
  try { return H.gameUiReady({ round, mode, place: (sizes) => badgePlace(sizes) }); } catch (e) { console.warn('HERCULES', e); return false; }
}
