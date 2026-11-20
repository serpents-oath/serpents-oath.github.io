// BETA ONLINE: the /cmd window (gm144, rebuilt in gm157; Roy 13.11's specification, section D). One window on the game's window
// system (winmgr.js: draggable by its head, brought to the front on a click, Escape closes it when it is the front one), in the
// social windows' plate: a search field and the categories with their counts on the left, 8 commands a page on the right, a
// detail page per command (usage, examples, the safety warning, the role it needs, its state, confirmation and cooldown). A click
// on Copy copies a usage or an example; "To chat" puts it in the chat line WITHOUT sending it.
// The list is what the SERVER returns for this character (public.gm_registry(), passed in as load()): a player sees the player
// commands only; staff see theirs, and a switch shows the unavailable ones with the reason. Nothing here decides a permission.
// Until the server part is installed the window says so (load() answers { notInstalled: true }).
//   const P = createPanel({ load, prefill, sfx, root })   P.open(args)  P.close()  P.isOpen()  P.confirm(o) -> Promise<boolean>
import { makeDraggable, frontmost } from '../../winmgr.js';
import { t, LANG } from '../../i18n.js';
import { L } from '../../text.js';
import { CATEGORIES, ROLES, roleOf } from './registry.js';
import { GX, fmt } from './strings.js';
import { installGmStyle } from './style.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tx = (o) => esc(t(o));
const loc = (o) => (o && typeof o === 'object' ? o[LANG] || o.en || '' : String(o ?? ''));
export const PAGE = 8;
const ROLE_TAG = { player: GX.roleEveryone, gm: GX.roleGm, admin: GX.roleAdmin, owner: GX.roleOwner };
const STATE = { on: GX.stOn, off: GX.stOff, na: GX.stNa, flag: GX.stFlag, env: GX.stEnv };
const PREVIEW = { name: L('שחקן', 'Player', 'Jugador'), level: L('רמה', 'Level', 'Nivel'), from: L('מרמה', 'From level', 'Desde nivel'), minutes: L('דקות', 'Minutes', 'Minutos'),
  reason: L('סיבה', 'Reason', 'Motivo'),
  event: L('אירוע מיוחד', 'Special event', 'Evento especial'), starts_in_s: L('מתחיל בעוד (שניות)', 'Starts in (seconds)', 'Empieza en (segundos)'), // (specialevents: /specialevent <id>)
  amount: L('דרכמות', 'Drachmas', 'Dracmas'), item: L('חפץ', 'Item', 'Objeto'), n: L('כמות', 'Count', 'Cantidad') };

export function createPanel({ load, prefill = () => {}, sfx = () => {}, root = null } = {}) {
  installGmStyle();
  if (typeof document !== 'undefined' && !document.getElementById('so-social-css') && import.meta.url) { // (the plate: the social windows' sheet)
    try { const l = document.createElement('link'); l.id = 'so-social-css'; l.rel = 'stylesheet'; l.href = new URL('../social/social.css', import.meta.url).href; document.head.appendChild(l); } catch { /* bundled: it is in style.css */ }
  }
  const V = { reg: null, err: null, q: '', cat: 'all', page: 0, off: false, detail: null, busy: false };
  let el = null, win = null;

  // ---------------------------------------------------------------- what is shown
  const cmds = () => V.reg?.commands || [];
  const staff = () => (V.reg?.level | 0) > 0;
  const shownAll = () => cmds().filter((c) => V.off || c.state === 'on');
  const matches = (c, q) => {
    if (!q) return true;
    const hay = [c.name, ...(c.aliases || []), c.alias_of || '', c.usage, loc(c.sum), c.sum?.en, c.cat, ...(c.ex || [])].join(' ').toLowerCase();
    return q.toLowerCase().replace(/^\//, '').split(/\s+/).every((w) => hay.includes(w));
  };
  const filtered = () => shownAll().filter((c) => matches(c, V.q));
  const inCat = () => filtered().filter((c) => V.cat === 'all' || c.cat === V.cat);
  const find = (name) => { const n = String(name || '').toLowerCase().replace(/^\//, ''); return cmds().find((c) => c.name === n) || cmds().find((c) => (c.aliases || []).includes(n)) || null; };

  // ---------------------------------------------------------------- the frame
  function frame() {
    el = document.createElement('div');
    el.className = 'win sowin gmwin'; el.id = 'gmcmd'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-labelledby', 'gmcmd-t');
    el.innerHTML = `<div class="whead"><h2 class="ribbon" id="gmcmd-t"><span>${tx(GX.title)}</span></h2><span class="sub"></span><span class="kk"><code dir="ltr">/cmd</code></span>
      <button type="button" class="mt x" data-a="close" aria-label="${tx(GX.close)}" title="${tx(GX.close)}">✕</button></div>
      <div class="gmbody"><div class="gmside"><input class="gmq" type="search" dir="auto" maxlength="40" autocomplete="off" spellcheck="false" placeholder="${tx(GX.search)}" aria-label="${tx(GX.search)}">
      <div class="gmcats" role="listbox" aria-label="${tx(GX.title)}"></div><label class="gmoff" hidden><input type="checkbox"><span>${tx(GX.showOff)}</span></label></div>
      <div class="gmmain"></div></div>`;
    (root || document.getElementById('ui') || document.body).appendChild(el);
    el.style.position = 'fixed';
    win = makeDraggable(el, { id: 'gmcmd', handle: el.querySelector('.whead') });
    el.addEventListener('click', onClick);
    el.querySelector('.gmq').addEventListener('input', (e) => { V.q = e.target.value; V.page = 0; V.detail = null; render(); });
    el.querySelector('.gmoff input').addEventListener('change', (e) => { V.off = e.target.checked; V.page = 0; render(); });
    if (!win.restore()) win.center();
  }
  async function onClick(e) {
    const b = e.target.closest('[data-a]'); if (!b || !el.contains(b)) return;
    const a = b.dataset.a;
    if (a === 'close') return close();
    if (a === 'cat') { V.cat = b.dataset.v; V.page = 0; V.detail = null; return render(); }
    if (a === 'page') { V.page = Math.max(0, V.page + +b.dataset.v); return render(); }
    if (a === 'open') { V.detail = b.dataset.v; return render(); }
    if (a === 'back') { V.detail = null; return render(); }
    if (a === 'copy') { await copy(b.dataset.v); b.textContent = t(GX.copied); setTimeout(() => { if (b.isConnected) b.textContent = t(GX.copy); }, 1200); return; }
    if (a === 'chat') { prefill(b.dataset.v); sfx('ui'); }
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* no clipboard permission: the old way */ }
    try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); return true; } catch { return false; }
  }

  // ---------------------------------------------------------------- drawing
  const roleTag = (need) => { const r = roleOf(need); return `<span class="gmtag r-${r}">${tx(ROLE_TAG[r])}</span>`; };
  const stateTag = (c) => (c.state === 'on' ? '' : `<span class="gmtag">${tx(STATE[c.state] || GX.stOff)}</span>`);
  function rowHtml(c) {
    return `<button type="button" class="gmrow${c.state === 'on' ? '' : ' dim'}" data-a="open" data-v="${esc(c.name)}"><span class="l1"><span class="gmname">/${esc(c.name)}</span>${c.confirm ? '<span class="gmbang" aria-hidden="true">!</span>' : ''}<span class="gmtags">${stateTag(c)}${roleTag(c.need)}</span></span><span class="sum" dir="auto">${esc(loc(c.sum))}</span></button>`;
  }
  function detailHtml(c) {
    const lvl = V.reg?.level | 0, may = lvl >= c.need && c.state === 'on', r = roleOf(c.need);
    const code = (s, toChat) => `<div class="gmcode"><code>${esc(s)}</code><button type="button" class="gmbtn" data-a="copy" data-v="${esc(s)}">${tx(GX.copy)}</button>${toChat ? `<button type="button" class="gmbtn go" data-a="chat" data-v="${esc(s)}">${tx(GX.toChat)}</button>` : ''}</div>`;
    const facts = [
      [GX.needs, `${tx(ROLE_TAG[r])} <small>(${c.need}: ${tx(ROLES[c.need] || ROLES[0])})</small> ${may ? `<span class="gmok">${tx(GX.allowed)}</span>` : lvl < c.need ? `<small>${tx(GX.notAllowed)}</small>` : ''}`],
      [GX.status, `${tx(STATE[c.state] || GX.stOff)}${c.confirm ? `<br>${tx(GX.confirms)}` : ''}${c.cd ? `<br>${esc(fmt(t(GX.cooldown), { s: c.cd }))}` : ''}`],
    ];
    if ((c.aliases || []).length || c.alias_of) facts.push([GX.aliases, esc([...(c.aliases || []).map((x) => '/' + x), c.alias_of ? '→ /' + c.alias_of : ''].filter(Boolean).join(' · '))]);
    const head = c.usage.split(/\s/)[0];
    return `<div class="gmdet"><button type="button" class="gmbtn" data-a="back">${tx(GX.back)}</button>
      <h3><span class="gmname">/${esc(c.name)}</span>${roleTag(c.need)}${c.disp === 'IMPLEMENT' ? `<span class="new">${tx(GX.isNew)}</span>` : ''}</h3>
      <p dir="auto">${esc(loc(c.sum))}</p>
      ${c.warn ? `<div class="gmwarn" dir="auto"><b>${tx(GX.careful)}</b> ${esc(loc(c.warn))}</div>` : ''}
      ${c.state !== 'on' && c.why ? `<div class="gmwhy" dir="auto">${esc(loc(c.why))}</div>` : ''}
      <h4>${tx(GX.usage)}</h4>${code(c.usage, false)}
      ${c.state === 'on' ? `<button type="button" class="gmbtn go" data-a="chat" data-v="${esc(head + ' ')}">${esc(fmt(t(GX.toChatCmd), { c: head }))}</button>` : ''}
      ${(c.ex || []).length ? `<h4>${tx(GX.examples)}</h4>${c.ex.map((x) => code(x, c.state === 'on')).join('')}` : ''}
      <dl class="gmfacts">${facts.map(([k, v]) => `<dt>${tx(k)}</dt><dd>${v}</dd>`).join('')}</dl></div>`;
  }
  function render() {
    if (!el) return;
    const sub = el.querySelector('.whead .sub'), cats = el.querySelector('.gmcats'), main = el.querySelector('.gmmain'), off = el.querySelector('.gmoff');
    if (!V.reg) {
      sub.textContent = ''; cats.innerHTML = ''; off.hidden = true;
      main.innerHTML = `<p class="gmempty${V.err ? ' bad' : ''}" dir="auto">${tx(V.err === 'notInstalled' ? GX.notInstalled : V.err ? GX.netFail : GX.loading)}</p>`;
      return;
    }
    const avail = cmds().filter((c) => c.state === 'on').length;
    sub.textContent = fmt(t(GX.head), { n: avail, role: t(V.reg.role === 'admin' ? GX.roleAdmin : V.reg.role === 'gm' ? GX.roleGm : GX.rolePlayer) });
    off.hidden = !staff(); off.querySelector('input').checked = V.off;
    const f = filtered(), n = (id) => (id === 'all' ? f.length : f.filter((c) => c.cat === id).length);
    const list = [{ id: 'all', name: GX.all }, ...CATEGORIES].filter((c) => c.id === 'all' || n(c.id) > 0);
    if (V.cat !== 'all' && !n(V.cat)) V.cat = 'all';
    cats.innerHTML = list.map((c) => `<button type="button" class="gmcat${V.cat === c.id ? ' on' : ''}" role="option" aria-selected="${V.cat === c.id}" data-a="cat" data-v="${c.id}"><span dir="auto">${tx(c.name)}</span><small>${n(c.id)}</small></button>`).join('');
    const d = V.detail && find(V.detail);
    if (d) { main.innerHTML = detailHtml(d); return; }
    const rows = inCat(), pages = Math.max(1, Math.ceil(rows.length / PAGE));
    V.page = Math.min(V.page, pages - 1);
    const pageRows = rows.slice(V.page * PAGE, V.page * PAGE + PAGE);
    main.innerHTML = `<div class="gmlist" role="list">${pageRows.length ? pageRows.map(rowHtml).join('') : `<p class="gmempty">${tx(GX.none)}</p>`}</div>
      <div class="gmpager"><button type="button" class="gmbtn" data-a="page" data-v="-1" aria-label="${tx(GX.prev)}" ${V.page ? '' : 'disabled'}>‹</button><span>${esc(fmt(t(GX.page), { p: V.page + 1, n: pages, c: rows.length }))}</span><button type="button" class="gmbtn" data-a="page" data-v="1" aria-label="${tx(GX.next)}" ${V.page < pages - 1 ? '' : 'disabled'}>›</button></div>`;
  }

  // ---------------------------------------------------------------- open with "/cmd ..." arguments
  async function refresh() {
    V.busy = true;
    try { const r = await load(); if (r?.notInstalled) { V.reg = null; V.err = 'notInstalled'; } else if (r && Array.isArray(r.commands)) { V.reg = r; V.err = null; } else { V.reg = null; V.err = 'net'; } }
    catch { V.reg = null; V.err = 'net'; }
    V.busy = false; render();
  }
  async function open(args = '') {
    const a = String(args || '').trim(), m = /^(\S+)\s*([\s\S]*)$/.exec(a), w = (m?.[1] || '').toLowerCase(), rest = (m?.[2] || '').trim();
    if (!el) frame(); else win.front();
    sfx('inv_open');
    V.detail = null;
    if (w === 'search') { V.q = rest; V.cat = 'all'; V.page = 0; }
    else if (w === 'category') { const c = CATEGORIES.find((x) => x.id === rest.toLowerCase() || [x.name.en, x.name.he, x.name.es].some((s) => s.toLowerCase().startsWith(rest.toLowerCase()))); V.cat = c?.id || 'all'; V.q = ''; V.page = 0; }
    else if (w === 'page') { V.page = Math.max(0, (parseInt(rest, 10) || 1) - 1); }
    else if (w === 'all') { V.off = true; V.q = ''; V.cat = 'all'; V.page = 0; }
    else if (!w || w === 'help') { V.q = ''; V.cat = 'all'; V.page = 0; }
    el.querySelector('.gmq').value = V.q;
    render();
    await refresh();
    if (w === 'all' && !staff()) V.off = false; // (a player's /cmd all is the player list)
    if (w && !['search', 'category', 'page', 'all', 'help'].includes(w)) { const c = find(w); if (c && (V.off || c.state === 'on' || staff())) V.detail = c.name; else { V.q = w; V.page = 0; } el.querySelector('.gmq').value = V.q; }
    render();
    return api;
  }
  function close() { if (!el) return false; win.destroy(); el.remove(); el = null; win = null; sfx('inv_close'); return true; }
  const onKey = (e) => { if (e.key === 'Escape' && el && frontmost() === win && !document.querySelector('.gmconfirm')) { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
  addEventListener('keydown', onKey, true);

  // ---------------------------------------------------------------- the server's confirmation (a nonce-backed dialog, never a typed word)
  function confirm({ line, preview = {}, warn = null, expires = 60 } = {}) {
    installGmStyle();
    return new Promise((res) => {
      const box = document.createElement('div'); box.className = 'gmconfirm'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'gmconfirm-t');
      const rows = Object.entries(preview || {}).filter(([, v]) => v != null && v !== '').map(([k, v]) => `<dt>${PREVIEW[k] ? tx(PREVIEW[k]) : esc(k)}</dt><dd dir="auto">${esc(k === 'minutes' && v == null ? t(GX.forGood) : v)}</dd>`);
      if (preview && 'minutes' in preview && preview.minutes == null) rows.push(`<dt>${tx(PREVIEW.minutes)}</dt><dd>${tx(GX.forGood)}</dd>`);
      box.innerHTML = `<div class="box"><h2 id="gmconfirm-t">${tx(GX.confirmTitle)}</h2><code>${esc(line)}</code>${warn ? `<div class="gmwarn" dir="auto">${esc(loc(warn))}</div>` : ''}<dl>${rows.join('')}</dl>
        <small dir="auto">${esc(fmt(t(GX.confirmLeft), { s: expires }))}</small><div class="row"><button type="button" class="gmbtn" data-a="no">${tx(GX.confirmNo)}</button><button type="button" class="gmbtn danger" data-a="yes">${tx(GX.confirmYes)}</button></div></div>`;
      document.body.appendChild(box);
      const end = (v) => { removeEventListener('keydown', key, true); clearTimeout(tm); box.remove(); res(v); };
      const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); end(false); } };
      addEventListener('keydown', key, true);
      box.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) end(b.dataset.a === 'yes'); else if (e.target === box) end(false); });
      const tm = setTimeout(() => end(false), expires * 1000);
      setTimeout(() => box.querySelector('[data-a="no"]')?.focus(), 0); // (the default button is Cancel)
    });
  }

  const api = { open, close, confirm, refresh, render, isOpen: () => !!el, get el() { return el; }, state: V, dispose() { close(); removeEventListener('keydown', onKey, true); } };
  return api;
}
