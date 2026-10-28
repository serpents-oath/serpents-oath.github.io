// Readability measuring kit (Roy 28.10: "Make sure everything is readable"). Loaded in the page by tests/readability.mjs
// (await import('/tests/readability_kit.js')): walks the visible text under a root and reports, for each piece of text, its
// font size as drawn (CSS px times any scale() on its ancestors), its colour against what is really behind it (the panel
// colours composited down to the first opaque one; text drawn over the 3D world is measured against its own outline/shadow
// when it has one, else against a mid grey, the worst case), and whether it is clipped by its box.
const num = (s) => parseFloat(s) || 0;
// 'rgb(a)(...)' or 'color(srgb r g b / a)' -> [r, g, b, a] (0-255, a 0-1)
export function parseColor(c) {
  if (!c || c === 'transparent') return [0, 0, 0, 0];
  let m = c.match(/^rgba?\(([^)]+)\)/);
  if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
  m = c.match(/^color\(srgb ([^)]+)\)/);
  if (m) { const p = m[1].split(/[\s/]+/).filter(Boolean).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1]; }
  return null;
}
const over = (top, bot) => { const a = top[3]; return [top[0] * a + bot[0] * (1 - a), top[1] * a + bot[1] * (1 - a), top[2] * a + bot[2] * (1 - a), 1]; };
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
// the first colour stop of a gradient background (panels paint gradients over a colour or alone)
function gradColor(bi) { const m = bi && bi.match(/(rgba?\([^)]+\)|color\(srgb [^)]+\)|#[0-9a-f]{3,8}\b)/i); if (!m) return null; if (m[1][0] === '#') { const h = m[1].slice(1); const f = h.length <= 4 ? h.split('').map((x) => parseInt(x + x, 16)) : h.match(/../g).map((x) => parseInt(x, 16)); return [f[0], f[1], f[2], f.length > 3 ? f[3] / 255 : 1]; } return parseColor(m[1]); }
// what is behind el: composite the backgrounds from el up; null background = the 3D world
function backdrop(el) {
  const layers = [];
  for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
    const cs = getComputedStyle(e); let c = parseColor(cs.backgroundColor);
    if ((!c || c[3] === 0) && cs.backgroundImage !== 'none' && !/url\(/.test(cs.backgroundImage.split(',')[0])) c = gradColor(cs.backgroundImage);
    const op = num(cs.opacity);
    if (c && c[3] > 0) { layers.push([c[0], c[1], c[2], c[3] * (op < 1 ? op : 1)]); if (c[3] * op >= 0.98) return { rgb: layers.reduceRight((acc, l) => over(l, acc), [0, 0, 0, 1]), world: false }; }
    if (e.id === 'ui' || e === document.body) break;
  }
  return { layers, world: true };
}
function textShadowColor(cs) { const ts = cs.textShadow; if (!ts || ts === 'none') return null; return parseColor(ts.match(/(rgba?\([^)]+\))/)?.[1]); }
const GREY = [128, 128, 128, 1];
function scaleOf(el) { let k = 1; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const t = getComputedStyle(e).transform; const m = t && t !== 'none' && t.match(/matrix\(([^)]+)\)/); if (m) { const v = m[1].split(',').map(Number); k *= Math.hypot(v[0], v[1]); } } return k; }
function label(el) { const p = []; for (let e = el, i = 0; e && i < 3 && e.id !== 'ui'; e = e.parentElement, i++) { p.unshift(e.id ? '#' + e.id : e.tagName.toLowerCase() + [...e.classList].slice(0, 2).map((c) => '.' + c).join('')); if (e.id) break; } return p.join(' '); }
// every visible piece of text under root -> rows
export function measure(root = document.body, { viewport = true } = {}) {
  const rows = [], vw = innerWidth, vh = innerHeight;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement; if (!el || seen.has(el) || !n.textContent.trim()) continue;
    seen.add(el);
    if (/^(SCRIPT|STYLE|TITLE|NOSCRIPT|OPTION)$/.test(el.tagName) || el.closest('.sr-only,.sr,svg')) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const range = document.createRange(); range.selectNodeContents(n); const r = range.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (viewport && (r.right < 0 || r.bottom < 0 || r.left > vw || r.top > vh)) continue;
    // scrolled out of a scrolling box (or out of the map's frame): not on screen, not judged
    let gone = false;
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { const c3 = getComputedStyle(e); if (/auto|scroll|hidden|clip/.test(c3.overflowX + c3.overflowY) && /auto|scroll/.test(c3.overflowX + c3.overflowY)) { const er = e.getBoundingClientRect(); if (r.bottom <= er.top + 1 || r.top >= er.bottom - 1 || r.right <= er.left + 1 || r.left >= er.right - 1) { gone = true; break; } } }
    if (gone) continue;
    const cs = getComputedStyle(el); const fs = num(cs.fontSize), k = scaleOf(el);
    let col = parseColor(cs.color) || [255, 255, 255, 1];
    let op = 1; for (let e = el; e && e !== document.body; e = e.parentElement) op *= num(getComputedStyle(e).opacity);
    const bd = backdrop(el); let bg, world = bd.world, sh = null;
    if (!world) bg = bd.rgb;
    else { sh = textShadowColor(cs); const base = sh && sh[3] > .5 ? [sh[0], sh[1], sh[2], 1] : GREY; bg = (bd.layers || []).reduceRight((acc, l) => over(l, acc), base); }
    const fg = over([col[0], col[1], col[2], col[3] * op], bg);
    // clipped: the text's own box (or a clipping ancestor within 3 levels) is narrower than its content, with no ellipsis
    let clip = false;
    for (let e = el, i = 0; e && i < 3; e = e.parentElement, i++) { const c2 = getComputedStyle(e); if (/hidden|clip/.test(c2.overflowX + c2.overflowY) && c2.textOverflow !== 'ellipsis' && (c2.webkitLineClamp || 'none') === 'none' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) && !/auto|scroll/.test(c2.overflowY)) { const er = e.getBoundingClientRect(); if (r.right > er.right + 1 || r.left < er.left - 1 || r.bottom > er.bottom + 2) { clip = true; break; } } }
    const off = r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1;
    rows.push({ sel: label(el), text: n.textContent.trim().slice(0, 40), px: +(fs * k).toFixed(2), css: fs, k: +k.toFixed(3), weight: cs.fontWeight, family: cs.fontFamily.split(',')[0].replace(/"/g, ''), fg: hex(fg), bg: hex(bg), world, shadow: !!sh, cr: +contrast(fg, bg).toFixed(2), clip, off });
  }
  return rows;
}
// AA: 4.5 for normal text, 3 for large (>= 24 px, or >= 18.66 px bold)
export const aaNeed = (row) => (row.px >= 24 || (row.px >= 18.66 && +row.weight >= 700) ? 3 : 4.5);
// a summary of rows: smallest size, worst contrast, the failing rows
export function summary(rows, { minPx = 12 } = {}) {
  const small = rows.filter((r) => r.px < minPx - 0.01), low = rows.filter((r) => r.cr < aaNeed(r) - 0.01), clip = rows.filter((r) => r.clip || r.off);
  return { n: rows.length, minPx: rows.length ? Math.min(...rows.map((r) => r.px)) : 0, minCr: rows.length ? Math.min(...rows.map((r) => r.cr)) : 0, small, low, clip };
}
