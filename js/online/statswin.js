// BETA ONLINE, Phase E: the stats window (ONLINE ONLY; O, the 'stats' action in keys.js, rebindable in the keyboard window).
// Each stat with its points and what they give now, + and - buttons (shift: 10 at a time), the unspent points, a preview of
// what changes ("Max HP 1,882 → 1,884"), and Confirm, which spends them on the server (stats.js spend -> rpc/allocate_stats).
// Points chosen but not confirmed are only a preview: nothing about the hero changes until the server says yes. No reset in
// BETA, so - only takes back points not yet confirmed. Like the skills window it never pauses the game (Roy: nothing pauses
// online), it is dragged by its head (winmgr.js) and opens centred (or where the player last dragged it, within 10 minutes,
// as every window does); Escape, O or the X close it.
// Its look is the skills window's (the dark plate, the gold title), from its own style block below.
import { t, LANG } from '../i18n.js';
import { audio } from '../audio.js';
import { actionKey } from '../keys.js';
import { makeDraggable, frontmost } from '../winmgr.js';
import { STAT_KEYS, STATS, statEffect, FAST_RUN } from './balance.js';
import { errorText } from './messages.js';

const L = (he, en) => ({ he, en });
export const SX = {
  title: L('תכונות', 'Stats'),
  unspent: L('נקודות פנויות', 'Unspent points'),
  perLevel: L('8 נקודות בכל רמה', '8 points every level'),
  confirm: L('אישור', 'Confirm'),
  clear: L('ניקוי', 'Clear'),
  close: L('סגירה', 'Close'),
  preview: L('מה ישתנה', 'What changes'),
  nothing: L('אפשר לחלק נקודות בכפתורי ה-+ (עם Shift: עשר בכל פעם), ואז לאשר.', 'Spend points with the + buttons (Shift: ten at a time), then confirm.'),
  none: L('אין נקודות פנויות. כל רמה מביאה 8.', 'No points to spend. Every level brings 8.'),
  saving: L('שומרים…', 'Saving…'),
  saved: L('הנקודות נשמרו.', 'Points saved.'),
  loading: L('קוראים את הדמות מהשרת…', 'Reading the character from the server…'),
  noChar: L('אין דמות מחוברת: אפשר לראות, אבל הנקודות לא יישמרו.', 'No character connected: the points can be previewed, not saved.'),
  noReset: L('אין איפוס בגרסת הבטא: נקודות שאושרו נשארות.', 'No reset in the beta: confirmed points stay.'),
  max: L('מקסימום', 'max'),
  add: L('להוסיף נקודה', 'Add a point'), sub: L('להוריד נקודה', 'Take a point back'),
  fast: L('מעל 30% מהירות: ריצה עם הנשק מאחור', 'Over +30% speed: she runs with her weapon swept back'),
};
export const STAT_TEXT = {
  str: { name: L('כוח', 'Strength'), ab: 'STR', what: L('נזק פיזי (מכות וכישורים)', 'Physical damage (blows and skills)') },
  dex: { name: L('זריזות', 'Dexterity'), ab: 'DEX', what: L('מהירות התקפה ומעט קריטי', 'Attack speed, a little crit') },
  int: { name: L('תבונה', 'Intelligence'), ab: 'INT', what: L('נזק קסם, ומעט מאנה', 'Magic damage, and a little Mana') },
  vit: { name: L('חיוניות', 'Vitality'), ab: 'VIT', what: L('חיים והגנה מפני מכות', 'Health and protection from blows') },
  hp: { name: L('חיים', 'Health'), ab: 'HP', what: L('עוד חיים, בלי תוספות', 'More health, nothing else') },
  mp: { name: L('מאנה', 'Mana'), ab: 'MP', what: L('עוד מאנה, בלי תוספות', 'More Mana, nothing else') },
  spd: { name: L('מהירות', 'Speed'), ab: 'SPD', what: L('מהירות תנועה', 'Movement speed') },
};
const EFF = {
  phys: L('נזק פיזי', 'physical damage'), magic: L('נזק קסם', 'magic damage'), hp: L('חיים מרביים', 'max HP'), mp: L('מאנה מרבית', 'max Mana'),
  guard: L('הגנה', 'guard'), atkSpeed: L('מהירות התקפה', 'attack speed'), crit: L('קריטי', 'crit'), speed: L('מהירות תנועה', 'move speed'),
};
// the preview's lines: what the hero's numbers become (stats.js preview)
const LINES = [
  ['maxHp', L('חיים מרביים', 'Max HP'), (v) => num(v)],
  ['maxMp', L('מאנה מרבית', 'Max Mana'), (v) => num(v)],
  ['phys', L('עוצמה פיזית', 'Physical power'), (v) => num(v * 100) + '%'],
  ['magic', L('עוצמת קסם', 'Magic power'), (v) => num(v * 100) + '%'],
  ['atkSpeed', L('מהירות התקפה', 'Attack speed'), (v) => '+' + pc(v)],
  ['crit', L('סיכוי קריטי', 'Critical chance'), (v) => pc(v)],
  ['guard', L('הגנה', 'Guard'), (v) => pc(v)],
  ['speedRatio', L('מהירות תנועה', 'Move speed'), (v) => '×' + v.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')],
];
const STATS_ERR = {
  ALLOC_OVER: L('אין מספיק נקודות פנויות.', 'Not enough unspent points.'),
  ALLOC_NEGATIVE: L('אי אפשר לחלק מספר שלילי של נקודות.', 'Points cannot be negative.'),
  ALLOC_UNKNOWN_KEY: L('תכונה לא מוכרת.', 'Unknown stat.'),
  ALLOC_INVALID: L('החלוקה לא תקינה.', 'That allocation is not valid.'),
  ALLOC_DECREASE: L('אין איפוס בגרסת הבטא: אי אפשר להוריד נקודות שאושרו.', 'No reset in the beta: confirmed points cannot be taken back.'),
  STALE_REV: L('הדמות השתנתה בחלון אחר. הנתונים נקראו מחדש; אפשר לנסות שוב.', 'The character changed in another window. It was read again; try once more.'),
  NOT_FOUND: L('הדמות לא נמצאה בשרת.', 'The character was not found on the server.'),
  NO_CHARACTER: SX.noChar,
};
const errText = (code) => (STATS_ERR[code] ? t(STATS_ERR[code]) : errorText(code, LANG === 'he'));
const num = (v) => Math.round(v).toLocaleString('en-US');
const pc = (v) => { const x = Math.round(v * 1000) / 10; return (Number.isInteger(x) ? x : x.toFixed(1)) + '%'; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sfx = (n) => { try { audio.sfxPlay(n); } catch { /* audio not started */ } };

// one stat's effect now, as a short line: "+3.4% physical damage · +1% crit" (capped parts marked)
function effLine(k, n) {
  return Object.entries(STATS[k]).map(([eff, e]) => {
    const v = statEffect(k, eff, n), capped = n * e.per >= e.cap - 1e-12;
    const val = eff === 'guard' ? '+' + (Math.round(v * 1000) / 10) : '+' + pc(v);
    return `<span class="${capped ? 'cap' : ''}">${val} ${esc(t(EFF[eff]))}${capped ? ` <em>(${esc(t(SX.max))})</em>` : ''}</span>`;
  }).join('<i>·</i>');
}
const allCapped = (k, n) => Object.values(STATS[k]).every((e) => n * e.per >= e.cap - 1e-12);

let styled = false;
function addStyle() {
  if (styled) return; styled = true;
  const s = document.createElement('style'); s.id = 'statswin-css';
  // the skills window's plate (style.css #skillwin): the same colour values, no new tokens
  s.textContent = `
#statswin { width: min(560px, calc(100vw - 16px)); max-height: calc(100vh - 16px); border: 0; border-radius: 16px; color: var(--parch); image-rendering: auto; cursor: var(--cur-arrow, default);
  background: linear-gradient(180deg, #2a1b22, #1b1117);
  box-shadow: 0 0 0 2px #0d070b, inset 0 0 0 1px rgba(226, 173, 72, .55), inset 0 1px 0 1px rgba(255, 228, 160, .12), 0 16px 40px rgba(0, 0, 0, .55); }
#statswin.dragging { box-shadow: 0 0 0 2px #0d070b, inset 0 0 0 1px rgba(226, 173, 72, .55), 0 22px 48px rgba(0, 0, 0, .6) !important; }
#statswin .whead { min-height: 0; gap: 10px; padding: 14px 16px 0; border: 0; border-radius: 16px 16px 0 0; background: none; }
#statswin .whead .ribbon { filter: none; }
#statswin .whead .ribbon > span { padding: 0; clip-path: none; background: none; box-shadow: none; font: 700 19px/1 var(--font-title); color: var(--gold); letter-spacing: .05em; text-shadow: 0 2px 0 #000; }
html[lang="he"] #statswin .whead .ribbon > span { font-size: 21px; letter-spacing: 0; }
#statswin .kk kbd { display: inline-block; min-width: 26px; padding: 4px 6px 3px; text-align: center; font: 700 13px/1.2 var(--font-num); color: var(--parch-hi); background: var(--ink-2); border: 0; box-shadow: inset 0 -3px 0 rgba(18, 6, 26, .35); border-radius: 5px; }
#statswin .whead .x { background-image: none; }
#statswin .whead .x:active { transform: none; }
#statswin .pts { display: flex; align-items: center; gap: 12px; margin: 12px 16px 4px; padding: 10px 14px; border-radius: 12px; background: radial-gradient(ellipse 60% 120% at 15% 50%, rgba(246, 214, 122, .14), transparent 70%), rgba(0, 0, 0, .2); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .35); }
#statswin .pts b { font: 700 30px/1 var(--font-num); color: var(--gold); text-shadow: 0 2px 0 #000; min-width: 2ch; }
#statswin .pts.zero b { color: var(--parch-3); }
#statswin .pts span { font: 600 15px/1.2 var(--font-body); color: var(--parch-hi); }
#statswin .pts small { margin-inline-start: auto; font: 500 12px/1.2 var(--font-body); color: var(--parch-3); text-align: end; }
#statswin .srows { flex: 1 1 auto; min-height: 0; display: grid; align-content: start; gap: 5px; padding: 6px 16px 4px; overflow: auto; scrollbar-width: thin; scrollbar-color: rgba(226, 173, 72, .35) transparent; }
#statswin .srow { display: grid; grid-template-columns: 46px minmax(0, 1fr) auto auto; align-items: center; gap: 1px 10px; padding: 4px 10px; border-radius: 10px; background: #2c1d24; box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .22); }
#statswin .srow.pend { box-shadow: inset 0 0 0 2px rgba(246, 214, 122, .7), 0 0 10px rgba(246, 214, 122, .18); }
#statswin .ab { grid-row: span 2; display: grid; place-items: center; height: 36px; border-radius: 8px; font: 700 13px/1 var(--font-num); color: #1a0f17; background: linear-gradient(var(--gold), var(--bronze-hi)); box-shadow: inset 0 -3px 0 rgba(107, 64, 36, .55), 0 0 0 2px #150c11; }
#statswin .nm { min-width: 0; font: 700 15px/1.2 var(--font-body); color: var(--parch-hi); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#statswin .nm small { font: 500 12px/1.2 var(--font-body); color: var(--parch-3); margin-inline-start: 6px; }
#statswin .ef { grid-column: 2; font: 500 12.5px/1.3 var(--font-body); color: var(--parch-2); }
#statswin .ef i { margin: 0 6px; font-style: normal; color: var(--parch-3); }
#statswin .ef .cap { color: var(--gold); }
#statswin .ef em { font-style: normal; font-size: 11px; }
#statswin .val { grid-row: span 2; min-width: 4.5ch; text-align: end; font: 700 18px/1 var(--font-num); color: var(--parch-hi); }
#statswin .val small { display: block; margin-top: 3px; font: 700 12px/1 var(--font-num); color: var(--gold); }
#statswin .btns { grid-row: span 2; display: flex; gap: 6px; }
#statswin .pm { width: 32px; height: 32px; padding: 0; border: 0; border-radius: 8px; font: 700 20px/1 var(--font-num); color: #1a0f17; background: linear-gradient(var(--parch-hi), var(--parch-2)); box-shadow: inset 0 -3px 0 rgba(107, 64, 36, .45), 0 0 0 2px #150c11; cursor: var(--cur-pointer, pointer); }
#statswin .pm.minus { color: var(--parch); background: #3a2830; box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .35), 0 0 0 2px #150c11; }
#statswin .pm:hover:not(:disabled) { filter: brightness(1.12); box-shadow: inset 0 -3px 0 rgba(107, 64, 36, .45), 0 0 0 2px #150c11, 0 0 12px rgba(246, 214, 122, .45); }
#statswin .pm:disabled { opacity: .3; cursor: var(--cur-arrow, default); }
#statswin .pm:focus-visible, #statswin .sbtn:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }
#statswin .prev { flex: none; display: grid; grid-template-columns: 1fr 1fr; gap: 0 18px; margin: 8px 16px 0; padding: 10px 14px; min-height: 48px; border-radius: 12px; background: rgba(0, 0, 0, .22); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .18); font: 500 13px/1.45 var(--font-body); color: var(--parch-3); }
#statswin .prev h4 { grid-column: 1 / -1; margin: 0 0 4px; font: 600 11px/1 var(--font-body); letter-spacing: .08em; text-transform: uppercase; color: var(--gold); opacity: .85; }
html[lang="he"] #statswin .prev h4 { font-size: 12.5px; letter-spacing: 0; }
#statswin .pl { display: flex; gap: 8px; color: var(--parch-hi); font-weight: 600; }
#statswin .pl b { font: 700 13px/1.45 var(--font-num); color: var(--parch-2); }
#statswin .pl b.to { color: var(--ally-hi); }
#statswin .pl .ar { color: var(--gold); }
#statswin .pl.fastnote { grid-column: 1 / -1; color: var(--teal); font-weight: 500; }
#statswin .prev .hint { grid-column: 1 / -1; }
#statswin .sfoot { flex: none; display: flex; align-items: center; gap: 10px; padding: 12px 16px 16px; }
#statswin .msg { flex: 1; min-width: 0; font: 500 12.5px/1.3 var(--font-body); color: var(--parch-3); }
#statswin .msg.err { color: var(--hp-hi); } #statswin .msg.ok { color: var(--ally-hi); }
#statswin .sbtn { height: 38px; padding: 0 18px; border: 0; border-radius: 10px; font: 700 14px/1 var(--font-body); cursor: var(--cur-pointer, pointer); }
#statswin .sbtn.go { color: #1a0f17; background: linear-gradient(var(--gold), var(--bronze-hi)); box-shadow: inset 0 -3px 0 rgba(107, 64, 36, .55), 0 0 0 2px #150c11; }
#statswin .sbtn.go:hover:not(:disabled) { box-shadow: inset 0 -3px 0 rgba(107, 64, 36, .55), 0 0 0 2px #150c11, 0 0 14px rgba(246, 214, 122, .5); }
#statswin .sbtn.clr { color: var(--parch-2); background: rgba(255, 255, 255, .05); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .3); }
#statswin .sbtn:disabled { opacity: .4; cursor: var(--cur-arrow, default); }
@media (max-width: 520px) { #statswin .srow { grid-template-columns: 40px minmax(0, 1fr) auto; } #statswin .val { display: none; } #statswin .prev { grid-template-columns: 1fr; } }
`;
  document.head.appendChild(s);
}

// the window's controller: toggle() from the 'stats' action (main.js loop), open(), close(), isOpen
export function openStatsWindow(g, S, { ui } = {}) {
  let el = null, win = null, pend = null, busy = false, msg = { text: '', kind: '' }, onKey = null;
  const zero = () => Object.fromEntries(STAT_KEYS.map((k) => [k, 0]));
  const pendSum = () => STAT_KEYS.reduce((s, k) => s + pend[k], 0);
  const left = () => S.unspent - pendSum();
  const canOpen = () => g.state === 'play' && !g.cutscene && !document.getElementById('pause');
  const W = {
    get isOpen() { return !!el; },
    toggle() { if (el) W.close(); else if (canOpen()) W.open(); },
    open() {
      if (el) { win.front(); return; }
      addStyle(); pend = zero(); msg = { text: '', kind: '' };
      el = document.createElement('div');
      el.id = 'statswin'; el.className = 'win statswin'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-labelledby', 'stttl');
      (document.getElementById('ui') || document.body).appendChild(el);
      render();
      win = makeDraggable(el, { id: 'stats', handle: el.querySelector('.whead') });
      if (!win.restore()) win.center();
      sfx('inv_open');
      // Escape closes it when it is the frontmost window (main.js's pause chain asks ui.closeFrontWin)
      onKey = (e) => { if (e.key === 'Escape' && el && frontmost()?.id === 'stats' && !document.getElementById('pause')) { e.preventDefault(); e.stopPropagation(); W.close(); } };
      window.addEventListener('keydown', onKey, true);
      // fresh numbers from the server (the level the points come from, the allocation, the rev)
      if (S.bound) { msg = { text: t(SX.loading), kind: '' }; render(); S.load().then(() => { if (el) { msg = { text: '', kind: '' }; render(); } }).catch((e) => { if (el) { msg = { text: errText(e?.code || 'NETWORK'), kind: 'err' }; render(); } }); }
    },
    close() {
      if (!el) return;
      sfx('inv_close'); window.removeEventListener('keydown', onKey, true);
      win.destroy(); el.remove(); el = null; win = null; pend = null;
      document.activeElement?.blur?.();
    },
    render: () => el && render(),
  };
  function render() {
    if (!el) return;
    const focus = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset.k + '|' + document.activeElement.dataset.a : null;
    const A = S.alloc, un = left(), key = actionKey('stats');
    const rows = STAT_KEYS.map((k) => {
      const T = STAT_TEXT[k], n = A[k] + pend[k], p = pend[k];
      return `<div class="srow${p ? ' pend' : ''}" data-k="${k}">
        <span class="ab" aria-hidden="true">${T.ab}</span>
        <span class="nm" title="${esc(t(T.what))}">${esc(t(T.name))}<small>${esc(t(T.what))}</small></span>
        <span class="ef">${effLine(k, n)}</span>
        <span class="val" aria-label="${esc(t(T.name))}">${n}${p ? `<small>+${p}</small>` : ''}</span>
        <span class="btns">
          <button type="button" class="pm minus" data-k="${k}" data-a="sub" aria-label="${esc(t(SX.sub))}: ${esc(t(T.name))}" title="${esc(t(SX.sub))}"${p ? '' : ' disabled'}>−</button>
          <button type="button" class="pm plus" data-k="${k}" data-a="add" aria-label="${esc(t(SX.add))}: ${esc(t(T.name))}" title="${esc(t(SX.add))}"${un > 0 && !allCapped(k, n) && !busy ? '' : ' disabled'}>+</button>
        </span></div>`;
    }).join('');
    el.innerHTML = `<div class="whead"><h2 id="stttl" class="ribbon"><span>${esc(t(SX.title))}</span></h2>
        <span class="kk">${key && key !== '—' ? `<kbd>${esc(key)}</kbd>` : ''}</span>
        <button type="button" class="mt x" aria-label="${esc(t(SX.close))}" title="${esc(t(SX.close))}"><i class="pi" aria-hidden="true" style="width:24px;height:24px;background-image:var(--pi-close)"></i></button></div>
      <div class="pts${un ? '' : ' zero'}" aria-live="polite"><b class="un">${un}</b><span>${esc(t(SX.unspent))}</span><small>${esc(t(SX.perLevel))}<br>${esc(t(SX.noReset))}</small></div>
      <div class="srows">${rows}</div>
      <div class="prev" aria-live="polite">${previewHtml()}</div>
      <div class="sfoot"><span class="msg ${msg.kind}">${esc(msg.text || (S.bound ? '' : t(SX.noChar)))}</span>
        <button type="button" class="sbtn clr" data-a="clear"${pendSum() && !busy ? '' : ' disabled'}>${esc(t(SX.clear))}</button>
        <button type="button" class="sbtn go" data-a="confirm"${pendSum() && !busy && S.bound ? '' : ' disabled'}>${esc(busy ? t(SX.saving) : t(SX.confirm))}</button></div>`;
    el.querySelector('.x').onclick = () => W.close();
    for (const b of el.querySelectorAll('.pm')) b.onclick = (e) => step(b.dataset.k, b.dataset.a === 'add' ? (e.shiftKey ? 10 : 1) : (e.shiftKey ? -10 : -1));
    el.querySelector('[data-a=clear]').onclick = () => { pend = zero(); msg = { text: '', kind: '' }; sfx('ui'); render(); };
    el.querySelector('[data-a=confirm]').onclick = confirm;
    if (focus) { const [k, a] = focus.split('|'); const f = el.querySelector(`[data-k="${k}"][data-a="${a}"]`) || el.querySelector(`[data-a="${a}"]`); if (f && !f.disabled) f.focus({ preventScroll: true }); }
    win?.clamp?.();
  }
  function previewHtml() {
    if (!pendSum()) return `<h4>${esc(t(SX.preview))}</h4><span class="hint">${esc(t(S.unspent > 0 ? SX.nothing : SX.none))}</span>`;
    const now = S.preview(S.alloc), next = S.preview(Object.fromEntries(STAT_KEYS.map((k) => [k, S.alloc[k] + pend[k]])));
    if (!now || !next) return '';
    const lines = LINES.filter(([k, , f]) => f(now[k]) !== f(next[k])).map(([k, name, f]) =>
      `<div class="pl" data-l="${k}"><span>${esc(t(name))}</span><b>${esc(f(now[k]))}</b><span class="ar">${LANG === 'he' ? '←' : '→'}</span><b class="to">${esc(f(next[k]))}</b></div>`);
    if (next.speedRatio > FAST_RUN && now.speedRatio <= FAST_RUN) lines.push(`<div class="pl fastnote">${esc(t(SX.fast))}</div>`);
    return `<h4>${esc(t(SX.preview))}</h4>${lines.join('')}`;
  }
  function step(k, d) {
    if (busy) return;
    const A = S.alloc;
    if (d > 0) { let n = Math.min(d, left()); while (n > 0 && !allCapped(k, A[k] + pend[k])) { pend[k]++; n--; } }
    else pend[k] = Math.max(0, pend[k] + d);
    msg = { text: '', kind: '' }; sfx('ui'); render();
  }
  async function confirm() {
    if (busy || !pendSum()) return;
    busy = true; msg = { text: t(SX.saving), kind: '' }; render();
    const r = await S.spend(pend);
    busy = false;
    if (!el) return;
    if (r.ok) { pend = zero(); msg = { text: t(SX.saved), kind: 'ok' }; sfx('equip'); }
    else { msg = { text: errText(r.code), kind: 'err' }; sfx('ui'); if (r.code === 'STALE_REV') pend = zero(); }
    render();
  }
  // Escape through the game's own chain too (main.js loop: 'pause' -> ui.closeFrontWin), when this is the frontmost window
  if (ui) {
    const prev = ui.closeFrontWin;
    ui.closeFrontWin = () => { if (el && frontmost()?.id === 'stats') { W.close(); return true; } return prev ? prev() : false; };
  }
  return W;
}
