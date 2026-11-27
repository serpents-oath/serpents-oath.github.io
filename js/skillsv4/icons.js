// SKILLS V4 (Roy 15.11): every skill icon is drawn from ONE sheet (sheet.js: 193 cells in one WebP, built by tools/skillsv4_atlas.mjs),
// for the HUD bar, the skill window, the shops and the tooltips alike. No request and no PNG encode per icon:
//   DOM      iconEl(id, px) / paintIcon(el, id, px): an element whose background is the sheet, sized and shifted to the skill's cell
//            (CSS sprite; the browser decodes the sheet once and keeps it). The slot's frame is the UI's (.sv4slot here), never the
//            icon's (Roy's rule: no frame inside the icon). The BUFF "+" is already in the sheet (drawn at build time where the art lacked it).
//   canvas   loadSheet() once, then drawIcon(ctx, id, x, y, px): one drawImage from the decoded sheet.
//   <img>    iconURL(id): for a place that needs an image URL (weapons.js iconFor style); cut once from the sheet, cached.
// Nothing here runs per frame; a painted element is just a style set once. Pure DOM, no three.js (no draw call, no texture upload).
import { SHEET } from './atlasmeta.js';
import { SHEET_URL } from './sheet.js';
import { SHEET_WA_URL, SHEET_WA } from './sheet_wa.js';
import { ICON_CELL, REWORK_ON } from './rework.js';
import { SHEET_ROG_URL, SHEET_ROG } from './sheet_rog.js';
import { ROG_ICON_CELL, ROG_ON } from './rework_rog.js';
import { SHEET_WIZ_URL, SHEET_WIZ } from './sheet_wiz.js';
import { WIZ_ICON_CELL, WIZ_ON } from './rework_wiz.js';
// Roy 25.11: the warrior's and the archer's 64 (rework.js) are drawn from a SECOND sheet (sheet_wa.js, tools/skills_wa_atlas.mjs),
// cell ICON_CELL[id]; every other skill from the first, as before. waCell(id): its cell there, or -1
const waCell = (id) => (REWORK_ON && typeof id === 'string' && ICON_CELL[id] != null ? ICON_CELL[id] : -1);
// Roy 26.11: the rogue's 32 (rework_rog.js) the same way, from a THIRD sheet (sheet_rog.js, tools/skills_rog_atlas.mjs)
const rogCell = (id) => (ROG_ON && typeof id === 'string' && ROG_ICON_CELL[id] != null ? ROG_ICON_CELL[id] : -1);
// Roy 27.11: the wizard's 56 (rework_wiz.js) the same way, from a FOURTH sheet (sheet_wiz.js, tools/skills_wiz_atlas.mjs)
const wizCell = (id) => (WIZ_ON && typeof id === 'string' && WIZ_ICON_CELL[id] != null ? WIZ_ICON_CELL[id] : -1);

const cellOf = (id) => { const n = typeof id === 'number' ? id : +String(id).slice(4); return n >= 0 && n < SHEET.cols * SHEET.cols && Number.isInteger(n) ? n : -1; };
let cssDone = null;
// the one stylesheet rule set (the sheet's data URL appears once in the page, not once per icon)
export function installIconCss(doc = document) {
  if (cssDone === doc) return;
  if (!doc.getElementById('sv4-css')) {
    const st = doc.createElement('style'); st.id = 'sv4-css';
    st.textContent = `.sv4i{display:inline-block;flex:none;background-color:#1a1420;background-image:url("${SHEET_URL}");background-repeat:no-repeat;image-rendering:auto}
.sv4slot{display:inline-block;padding:3px;border-radius:6px;background:#120c0a;box-shadow:inset 0 0 0 1px #9a7650,inset 0 0 0 2px #2a1c12,0 1px 0 #0e0a08;line-height:0}
.sv4slot>.sv4i{border-radius:4px}
.sv4i.sv4w{background-image:url("${SHEET_WA_URL}")}
.sv4i.sv4r{background-image:url("${SHEET_ROG_URL}")}
.sv4i.sv4z{background-image:url("${SHEET_WIZ_URL}")}`;
    doc.head.appendChild(st);
  }
  cssDone = doc;
}
// the background size and offset that show the skill's cell at px x px
export function iconStyle(id, px = 48) {
  const z = wizCell(id);
  if (z >= 0) { const k4 = px / SHEET_WIZ.cell; return { wiz: true, size: `${SHEET_WIZ.w * k4}px ${SHEET_WIZ.h * k4}px`, pos: `${-(z % SHEET_WIZ.cols) * px}px ${-Math.floor(z / SHEET_WIZ.cols) * px}px` }; }
  const r = rogCell(id);
  if (r >= 0) { const k3 = px / SHEET_ROG.cell; return { rog: true, size: `${SHEET_ROG.w * k3}px ${SHEET_ROG.h * k3}px`, pos: `${-(r % SHEET_ROG.cols) * px}px ${-Math.floor(r / SHEET_ROG.cols) * px}px` }; }
  const w = waCell(id);
  if (w >= 0) { const k2 = px / SHEET_WA.cell; return { wa: true, size: `${SHEET_WA.w * k2}px ${SHEET_WA.h * k2}px`, pos: `${-(w % SHEET_WA.cols) * px}px ${-Math.floor(w / SHEET_WA.cols) * px}px` }; }
  const n = cellOf(id), k = px / SHEET.cell;
  if (n < 0) return null;
  return { size: `${SHEET.w * k}px ${SHEET.h * k}px`, pos: `${-(n % SHEET.cols) * px}px ${-Math.floor(n / SHEET.cols) * px}px` };
}
// point an existing element at a skill's icon (a hotbar slot keeps its element and only changes this)
export function paintIcon(el, id, px = 48) {
  installIconCss(el.ownerDocument);
  const s = iconStyle(id, px);
  el.classList.add('sv4i'); el.style.width = el.style.height = px + 'px';
  if (!s) { el.style.backgroundImage = 'none'; return el; } // (an unknown id: the plain dark field, never a broken image)
  el.classList.toggle('sv4w', !!s.wa); el.classList.toggle('sv4r', !!s.rog); el.classList.toggle('sv4z', !!s.wiz);
  el.style.backgroundImage = ''; el.style.backgroundSize = s.size; el.style.backgroundPosition = s.pos; el.dataset.skill = id;
  return el;
}
export const iconEl = (id, px = 48, doc = document) => paintIcon(doc.createElement('i'), id, px);
// the icon inside the UI's own slot frame
export function slotEl(id, px = 48, doc = document) { const f = doc.createElement('span'); f.className = 'sv4slot'; f.appendChild(iconEl(id, px, doc)); return f; }

// canvas: the decoded sheet (one Image for the whole game)
let sheetP = null, sheetImg = null, waImg = null, rogImg = null, wizImg = null;
export function loadSheet() {
  const one = (url, set) => new Promise((ok, no) => { const im = new Image(); im.onload = () => { set(im); ok(im); }; im.onerror = no; im.src = url; });
  return (sheetP ||= Promise.all([one(SHEET_URL, (im) => { sheetImg = im; }), one(SHEET_WA_URL, (im) => { waImg = im; }), one(SHEET_ROG_URL, (im) => { rogImg = im; }), one(SHEET_WIZ_URL, (im) => { wizImg = im; })]).then(([a]) => a));
}
export function drawIcon(ctx, id, x, y, px = 48) {
  const z = wizCell(id);
  if (z >= 0) { if (!wizImg) return false; const c4 = SHEET_WIZ.cell; ctx.drawImage(wizImg, (z % SHEET_WIZ.cols) * c4, Math.floor(z / SHEET_WIZ.cols) * c4, c4, c4, x, y, px, px); return true; }
  const r = rogCell(id);
  if (r >= 0) { if (!rogImg) return false; const c3 = SHEET_ROG.cell; ctx.drawImage(rogImg, (r % SHEET_ROG.cols) * c3, Math.floor(r / SHEET_ROG.cols) * c3, c3, c3, x, y, px, px); return true; }
  const w = waCell(id);
  if (w >= 0) { if (!waImg) return false; const c2 = SHEET_WA.cell; ctx.drawImage(waImg, (w % SHEET_WA.cols) * c2, Math.floor(w / SHEET_WA.cols) * c2, c2, c2, x, y, px, px); return true; }
  const n = cellOf(id); if (n < 0 || !sheetImg) return false;
  const c = SHEET.cell; ctx.drawImage(sheetImg, (n % SHEET.cols) * c, Math.floor(n / SHEET.cols) * c, c, c, x, y, px, px); return true;
}
// <img>: one blob URL per skill, made the first time it is asked for, from the decoded sheet
const urls = new Map();
export function iconURL(id, px = SHEET.cell) {
  const key = id + '@' + px; if (urls.has(key)) return urls.get(key);
  const p = loadSheet().then(() => new Promise((ok) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = px;
    const o = cv.getContext('2d'); o.imageSmoothingQuality = 'high';
    if (!drawIcon(o, id, 0, 0, px)) { o.fillStyle = '#1a1420'; o.fillRect(0, 0, px, px); }
    cv.toBlob((b) => ok(b ? URL.createObjectURL(b) : cv.toDataURL('image/png')), 'image/png');
  }));
  urls.set(key, p); return p;
}
