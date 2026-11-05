// SKILLS V2: the Buff Bar (brief 10.1). Top centre of the screen, under the safe area: one tile per effect running on the hero
// (buffs.js collect), each with its icon, a closing wedge and the seconds left, its stacks, a subtle cue in its last seconds,
// and a tooltip that names what it really does (he / en / es). Debuffs and pinned tiles come first; past two rows the last
// cell folds the rest into a "+N" group whose tooltip lists them. The layout never mirrors by language (Roy 31.10): only the
// tooltip's text runs right to left in Hebrew. ON only with the skills-v2 switch (flags.js); the old #bufftray is hidden then.
import { arrange, expiring, TXT } from './buffs.js';
import { t, LANG } from '../i18n.js';

// 16x16 pixel glyphs for tiles that have no painted icon (an ally's blessing, her own states): one shape per kind of effect
const G = {
  power: 'M8 1c1 3 4 4 4 8a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-4 0-7z', guard: 'M8 1l6 2v5c0 4-3 6-6 7-3-1-6-3-6-7V3z',
  shield: 'M2 12a6 6 0 0 1 12 0zM1 13h14v2H1z', speed: 'M2 3l5 5-5 5h3l5-5-5-5zM8 3l5 5-5 5h3l5-5-5-5z', atkSpeed: 'M3 2l9 6-9 6zM11 2h2v12h-2z',
  crit: 'M7 0h2v5H7zM7 11h2v5H7zM0 7h5v2H0zM11 7h5v2h-5zM8 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4z', maxhp: 'M8 14L2 8a3.5 3.5 0 0 1 6-4 3.5 3.5 0 0 1 6 4z',
  regen: 'M6 2h4v4h4v4h-4v4H6v-4H2V6h4z', stun: 'M8 1l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z', slow: 'M8 13L2 7h4V2h4v5h4z',
  expp: 'M6 1h4v2H9v3l4 7v2H3v-2l4-7V3H6z',
};
const glyph = (k) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${G[k] || G.power}"/></svg>`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const secs = (s) => (s >= 3600 ? Math.ceil(s / 3600) + 'h' : s >= 60 ? Math.ceil(s / 60) + 'm' : String(Math.ceil(s)));

export const TILE = 34, GAP = 4;
export function createBuffBar({ root = typeof document !== 'undefined' ? document.getElementById('hud') : null, rows = 2, tr = t } = {}) {
  if (!root || typeof document === 'undefined') return null;
  const el = document.createElement('div');
  el.id = 'buffbar'; el.setAttribute('role', 'list'); el.setAttribute('aria-label', tr(TXT.bar));
  const tip = document.createElement('div'); tip.id = 'bufftip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
  root.appendChild(el); root.appendChild(tip);
  const firstSeen = new Map(), tiles = new Map();
  let last = { shown: [], folded: [] }, tipKey = null;

  function perRow() {
    const W = root.getBoundingClientRect?.().width || 1280;
    // the corners keep their panels (hud-start, the minimap): the bar takes the middle, at least 6 tiles
    return Math.max(6, Math.min(12, Math.floor((Math.min(W - 2 * 250, 520) + GAP) / (TILE + GAP))));
  }
  function tileFor(key) {
    let n = tiles.get(key); if (n) return n;
    n = document.createElement('div'); n.className = 'bb'; n.setAttribute('role', 'listitem'); n.dataset.key = key;
    n.innerHTML = '<i class="ic"></i><b class="tm"></b><s class="sk"></s>';
    n.addEventListener('pointerenter', () => showTip(key, n)); n.addEventListener('pointerleave', hideTip);
    tiles.set(key, n); return n;
  }
  function paint(n, e) {
    n.classList.toggle('debuff', e.kind === 'debuff'); n.classList.toggle('party', !!e.party); n.classList.toggle('crit', !!e.critical);
    n.classList.toggle('ending', expiring(e)); n.classList.toggle('fold', !!e.fold);
    n.style.setProperty('--f', Math.max(0, Math.min(1, e.left / (e.dur || 1))).toFixed(3));
    n.style.setProperty('--c', e.color || '#f6d67a');
    const ic = n.firstChild, want = e.icon ? 'u:' + e.icon : 'g:' + e.glyph;
    if (ic.dataset.k !== want) { ic.dataset.k = want; if (e.icon) { ic.innerHTML = ''; ic.style.backgroundImage = `url('${e.icon}')`; } else { ic.style.backgroundImage = ''; ic.innerHTML = e.fold ? '' : glyph(e.glyph); } }
    n.children[1].textContent = e.fold ? '+' + e.n : secs(e.left);
    n.children[2].textContent = e.stacks > 1 ? String(e.stacks) : '';
    n.setAttribute('aria-label', e.fold ? `${e.n} ${tr(TXT.more)}` : `${e.name}${e.stacks > 1 ? ' x' + e.stacks : ''}, ${secs(e.left)} ${tr(TXT.sec)} ${tr(TXT.left)}`);
  }
  function tipHtml(e) {
    if (e.fold) return `<ul>${last.folded.map((f) => `<li><b>${esc(f.name)}</b> <span>${secs(f.left)}${esc(tr(TXT.sec))}</span></li>`).join('')}</ul>`;
    return `<b>${esc(e.name)}</b>${e.stacks > 1 ? ` <em>${e.stacks}/${e.max} ${esc(tr(TXT.stacks))}</em>` : ''}${e.desc ? `<p>${esc(e.desc)}</p>` : ''}<small>${secs(e.left)} ${esc(tr(TXT.sec))} ${esc(tr(TXT.left))}</small>`;
  }
  function showTip(key, n) {
    const e = [...last.shown, last.foldTile].find((x) => x && x.key === key); if (!e) return;
    tipKey = key; tip.innerHTML = tipHtml(e); tip.dir = LANG === 'he' ? 'rtl' : 'ltr'; tip.hidden = false;
    const r = n.getBoundingClientRect(), R = root.getBoundingClientRect(), w = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(R.width - w - 8, r.left - R.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = (r.bottom - R.top + 8) + 'px';
  }
  function hideTip() { tipKey = null; tip.hidden = true; }

  // list: buffs.js collect(); called on the tray's beat (4 times a second) and whenever a buff starts or ends
  function render(list) {
    const lay = arrange(list, { perRow: perRow(), rows, firstSeen });
    lay.foldTile = lay.folded.length ? { key: '+fold', fold: true, n: lay.folded.length, left: 1, dur: 1, glyph: 'power', critical: false } : null;
    last = lay;
    const want = [...lay.shown, ...(lay.foldTile ? [lay.foldTile] : [])], keep = new Set(want.map((e) => e.key));
    for (const [k, n] of tiles) if (!keep.has(k)) { n.remove(); tiles.delete(k); }
    want.forEach((e, i) => { const n = tileFor(e.key); paint(n, e); if (el.children[i] !== n) el.insertBefore(n, el.children[i] || null); });
    el.style.setProperty('--per', String(perRow()));
    el.hidden = !want.length;
    if (tipKey) { const n = tiles.get(tipKey); if (n) showTip(tipKey, n); else hideTip(); }
    return lay;
  }
  function destroy() { el.remove(); tip.remove(); tiles.clear(); }
  return { el, tip, render, destroy, get layout() { return last; } };
}
