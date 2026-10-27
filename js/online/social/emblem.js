// BETA ONLINE Phase I: the guild emblem, drawn by hand (Roy 26.10: "the guild's picture should really be drawn with the
// mouse"). A 32 x 32 pixel grid shown large, a palette of the game's own colours, brush (two sizes), eraser, fill, clear
// and undo; a live preview at the sizes it is seen at (beside a name over a head, and in the guild window). The result
// is a 32 x 32 PNG (base64 data URL), which the server checks like a portrait (<= 30 KB, <= 256 x 256).
//   openEmblemEditor({ root, title, initial, top(el), confirm, onConfirm(png) -> Promise<true | string>, onClose })
//   -> { el, close, set(x, y, color), get(x, y), png(), filled() }
import { makeDraggable } from '../../winmgr.js';
import { t } from '../../i18n.js';
import { S } from './strings.js';
import { EMBLEM_PX } from './rules.js';

const N = EMBLEM_PX, CELL = 12;
// the game's colours (style.css :root): ink and night, parchment, bronze and gold, the HP reds, the MP blues, teal, the
// ally greens, the epic violets, stone and white
export const PALETTE = ['#1a0f17', '#2b1820', '#4b302c', '#6b4024', '#ad7430', '#e2ad48', '#f6d67a', '#f5ecd6',
  '#e9dec4', '#b9a27f', '#a99f8b', '#5d6070', '#5e1212', '#bd2b2b', '#e8604f', '#142d63',
  '#2f6fd0', '#74aaff', '#34d1bf', '#1b4a18', '#56c051', '#7436b8', '#b46cff', '#ffffff'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tx = (o) => esc(t(o));

// a 32 x 32 grid of '#rrggbb' or null -> a PNG data URL (transparent where null)
export function gridToPng(px) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d');
  for (let i = 0; i < N * N; i++) if (px[i]) { x.fillStyle = px[i]; x.fillRect(i % N, (i / N) | 0, 1, 1); }
  return c.toDataURL('image/png');
}
// a PNG (data URL) -> the grid (resized to 32 x 32 when it is not)
export function pngToGrid(url) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = N;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, N, N);
      const d = x.getImageData(0, 0, N, N).data, px = new Array(N * N).fill(null);
      for (let i = 0; i < N * N; i++) if (d[i * 4 + 3] >= 128) px[i] = '#' + [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
      res(px);
    };
    img.onerror = () => res(new Array(N * N).fill(null));
    img.src = url;
  });
}
export const toDataUrl = (b64) => (!b64 ? null : /^data:/.test(b64) ? b64 : 'data:image/png;base64,' + b64);

export function openEmblemEditor({ root = document.getElementById('ui'), title = S.emblemTitle, initial = null, top = null, confirm = S.saveEmblem, onConfirm, onClose, sfx = () => {} } = {}) {
  let px = new Array(N * N).fill(null), color = '#f6d67a', tool = 'brush', size = 1, undo = [], stroke = null;
  const el = document.createElement('div');
  el.className = 'win sowin soemb'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', t(title)); el.id = 'soemblem';
  el.innerHTML = `<div class="whead"><h2 class="ribbon"><span>${tx(title)}</span></h2><button type="button" class="mt x" data-a="close" aria-label="${tx(S.close)}" title="${tx(S.close)}">✕</button></div>
    <div class="sotop"></div>
    <div class="embbody">
      <div class="embgrid"><canvas width="${N * CELL}" height="${N * CELL}" aria-label="${tx(S.emblemTitle)}"></canvas><p class="hint">${tx(S.drawHint)}</p></div>
      <div class="embside">
        <div class="tools" role="toolbar">
          <button type="button" data-tool="brush" aria-pressed="true" title="${tx(S.brush)} (B)"><i class="ti brush"></i><span>${tx(S.brush)}</span></button>
          <button type="button" data-tool="eraser" aria-pressed="false" title="${tx(S.eraser)} (E)"><i class="ti eraser"></i><span>${tx(S.eraser)}</span></button>
          <button type="button" data-tool="fill" aria-pressed="false" title="${tx(S.fill)} (F)"><i class="ti fill"></i><span>${tx(S.fill)}</span></button>
          <div class="sizes" role="group" aria-label="${tx(S.size)}"><button type="button" data-size="1" aria-pressed="true" title="${tx(S.size)} 1">1</button><button type="button" data-size="2" aria-pressed="false" title="${tx(S.size)} 2">2</button></div>
          <button type="button" data-a="undo" title="${tx(S.undo)} (Ctrl+Z)"><i class="ti undo"></i><span>${tx(S.undo)}</span></button>
          <button type="button" data-a="clear" title="${tx(S.clear)}"><i class="ti clear"></i><span>${tx(S.clear)}</span></button>
        </div>
        <div class="pal" role="radiogroup" aria-label="${tx(S.colors)}">${PALETTE.map((c) => `<button type="button" role="radio" class="sw" data-c="${c}" style="--c:${c}" aria-checked="${c === color}" title="${c}"></button>`).join('')}</div>
        <div class="prev"><small>${tx(S.preview)}</small>
          <div class="prow"><canvas class="p64" width="${N}" height="${N}"></canvas><canvas class="p32" width="${N}" height="${N}"></canvas></div>
          <div class="pplate"><i class="pe"></i><b>${esc(globalThis.__g?.onlineChar?.name || 'Hero')}</b></div>
        </div>
      </div>
    </div>
    <div class="embfoot"><p class="omsg" role="status" aria-live="polite"></p><button type="button" class="sobtn go" data-a="ok">${tx(confirm)}</button></div>`;
  root.appendChild(el);
  el.style.position = 'fixed'; // (winmgr then keeps its height free: it grows with the rows)
  const win = makeDraggable(el, { id: 'soemblem', handle: el.querySelector('.whead') });
  win.center();
  if (top) top(el.querySelector('.sotop'));
  const cv = el.querySelector('.embgrid canvas'), cx = cv.getContext('2d');
  const msg = el.querySelector('.omsg'), ok = el.querySelector('[data-a=ok]');
  const prevs = [...el.querySelectorAll('.prev canvas')], plateEm = el.querySelector('.pplate .pe');

  function draw() {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const c = px[y * N + x];
      if (c) { cx.fillStyle = c; cx.fillRect(x * CELL, y * CELL, CELL, CELL); }
      else { cx.fillStyle = (x + y) % 2 ? '#3a2830' : '#33232a'; cx.fillRect(x * CELL, y * CELL, CELL, CELL); }
    }
    cx.fillStyle = 'rgba(0,0,0,.18)';
    for (let i = 1; i < N; i++) { cx.fillRect(i * CELL, 0, 1, N * CELL); cx.fillRect(0, i * CELL, N * CELL, 1); }
    cx.fillStyle = 'rgba(246,214,122,.22)'; cx.fillRect(16 * CELL, 0, 1, N * CELL); cx.fillRect(0, 16 * CELL, N * CELL, 1); // the centre lines
    for (const p of prevs) { const c2 = p.getContext('2d'); c2.clearRect(0, 0, N, N); for (let i = 0; i < N * N; i++) if (px[i]) { c2.fillStyle = px[i]; c2.fillRect(i % N, (i / N) | 0, 1, 1); } }
    plateEm.style.backgroundImage = `url("${prevs[0].toDataURL()}")`;
  }
  const snap = () => { undo.push(px.slice()); if (undo.length > 60) undo.shift(); };
  function paint(x, y, c) {
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < N && Y < N) px[Y * N + X] = c; }
  }
  function line(x0, y0, x1, y1, c) { // every cell between two pointer samples (no gaps in a fast stroke)
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (;;) { paint(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  function flood(x, y, c) {
    const from = px[y * N + x]; if (from === c) return;
    const st = [[x, y]];
    while (st.length) { const [a, b] = st.pop(); if (a < 0 || b < 0 || a >= N || b >= N || px[b * N + a] !== from) continue; px[b * N + a] = c; st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
  }
  const cellAt = (e) => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * N), Math.floor((e.clientY - r.top) / r.height * N)]; };
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    if (el.contains(document.activeElement) && document.activeElement !== cv) document.activeElement.blur(); // (drawing: Ctrl+Z is the drawing's again, not the name field's)
    const [x, y] = cellAt(e), erase = e.button === 2 || tool === 'eraser';
    snap();
    if (tool === 'fill' && e.button !== 2) { flood(x, y, color); draw(); return; }
    stroke = { c: erase ? null : color, x, y }; paint(x, y, stroke.c); draw();
  });
  cv.addEventListener('pointermove', (e) => { if (!stroke) return; const [x, y] = cellAt(e); if (x === stroke.x && y === stroke.y) return; line(stroke.x, stroke.y, x, y, stroke.c); stroke.x = x; stroke.y = y; draw(); });
  const end = () => { stroke = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

  const setTool = (k) => { tool = k; for (const b of el.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === k)); };
  const setSize = (n) => { size = n; for (const b of el.querySelectorAll('[data-size]')) b.setAttribute('aria-pressed', String(+b.dataset.size === n)); };
  const setColor = (c) => { color = c; if (tool === 'eraser') setTool('brush'); for (const b of el.querySelectorAll('.sw')) b.setAttribute('aria-checked', String(b.dataset.c === c)); };
  const doUndo = () => { if (undo.length) { px = undo.pop(); draw(); sfx('ui'); } };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tool) { setTool(b.dataset.tool); sfx('ui'); }
    else if (b.dataset.size) { setSize(+b.dataset.size); sfx('ui'); }
    else if (b.dataset.c) { setColor(b.dataset.c); sfx('ui'); }
    else if (b.dataset.a === 'undo') doUndo();
    else if (b.dataset.a === 'clear') { snap(); px.fill(null); draw(); sfx('ui'); }
    else if (b.dataset.a === 'close') close();
    else if (b.dataset.a === 'ok') submit();
  });
  // keys while it is open: its own shortcuts; nothing reaches the game (its keys would walk or cast); Escape closes
  const onKey = (e) => {
    if (!el.isConnected) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
    if (typing) { e.stopImmediatePropagation(); return; }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); doUndo(); }
    else if (e.code === 'KeyB') setTool('brush'); else if (e.code === 'KeyE') setTool('eraser'); else if (e.code === 'KeyF') setTool('fill');
    else if (e.key === 'Enter' && document.activeElement === ok) return;
    e.stopImmediatePropagation();
  };
  addEventListener('keydown', onKey, true);
  async function submit() {
    if (!px.some(Boolean)) { msg.textContent = t(S.emptyEmblem); msg.className = 'omsg err'; return; }
    ok.disabled = true; msg.textContent = '…'; msg.className = 'omsg';
    let r;
    try { r = await onConfirm?.(gridToPng(px)); } catch (e) { r = String(e?.message || e); }
    ok.disabled = false;
    if (r === true) { close(true); return; }
    msg.textContent = r || ''; msg.className = 'omsg err';
  }
  let closed = false;
  function close(done = false) {
    if (closed) return; closed = true;
    removeEventListener('keydown', onKey, true); win.destroy(); el.remove(); sfx('ui'); onClose?.(done);
  }
  draw();
  if (initial) pngToGrid(toDataUrl(initial)).then((g) => { px = g; draw(); });
  return {
    el, close, win, msg: (s, kind = 'err') => { msg.textContent = s; msg.className = 'omsg ' + kind; },
    set: (x, y, c = color) => { px[y * N + x] = c; draw(); }, get: (x, y) => px[y * N + x],
    png: () => gridToPng(px), filled: () => px.filter(Boolean).length, tool: () => tool, color: () => color,
  };
}
