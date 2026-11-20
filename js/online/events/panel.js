// BETA ONLINE: the /specialevent window (specialevents, Roy 19.11: "When you run /specialevent it should open a LIST of the
// possible EVENTS"). One window on the game's window system (winmgr.js: draggable by its head, brought to the front on a click,
// Escape closes it when it is the front one), in the /cmd window's plate. A card per special event: its name and what it is
// (this page's registry, registry.js), its state by the SERVER's word (idle / scheduled today at HH:MM / announced, starts in /
// running, time left), the last run, and the buttons: Start now (the server asks for the confirmation: the /cmd dialog),
// Cancel / Stop, and the daily switch. Every button only TYPES the command for the admin (/specialevent start <id>, cancel
// <id>, daily <id> on|off: exec, the same road as the chat); the server decides and answers, and its answer is drawn here.
// The list is the admin's (the server gives it to nobody else: gm_exec). The layout is the same in every language.
//   const P = createSePanel({ exec, entries, now, sfx })   P.open(data)  P.refresh(data)  P.close()  P.isOpen()
import { makeDraggable, frontmost } from '../../winmgr.js';
import { t } from '../../i18n.js';
import { SX, fmt, clock, span } from './strings.js';
import { installSeStyle } from './style.js';
import { installGmStyle } from '../gmcmd/style.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tx = (o) => esc(t(o));
export function createSePanel({ exec, entries = () => [], now = () => Date.now(), sfx = () => {}, root = null } = {}) {
  let el = null, win = null, data = null, err = null, tickT = null, busy = false;
  // HH:MM of a server time in the server's own day (the plan's time zone), whatever this computer's zone is
  const hhmm = (ms) => { try { return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: data?.tz || 'Asia/Jerusalem' }).format(new Date(ms)); } catch { return new Date(ms).toTimeString().slice(0, 5); } };
  const when = (ms) => { try { return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: data?.tz || 'Asia/Jerusalem' }).format(new Date(ms)); } catch { return new Date(ms).toISOString().slice(5, 16); } };
  const tzName = () => String(data?.tz || 'Asia/Jerusalem').split('/').pop().replace(/_/g, ' ');
  function stateText(e) {
    if (e.state === 'announced') return fmt(t(SX.stAnnounced), { t: clock(e.starts - now()) });
    if (e.state === 'running') return fmt(t(SX.stRunning), { t: clock(e.ends - now()) });
    if (e.state === 'scheduled' && e.planned) return fmt(t(SX.stScheduled), { t: hhmm(e.planned) });
    return t(SX.stIdle);
  }
  const planNote = (e) => (e.state !== 'idle' ? '' : !e.daily ? t(SX.stOff) : e.plan === 'missed' ? t(SX.stMissed) : e.plan === 'started' ? t(SX.stDone) : '');
  function card(e) {
    const R = entries().find((x) => x.id === e.id) || null, st = R ? R.status?.() || {} : { installed: false, note: SX.unknownHere };
    const live = e.state === 'announced' || e.state === 'running', can = st.installed !== false;
    const last = e.last ? fmt(t(SX.last), { t: when(e.last.at), o: `${t(SX.outcome[e.last.outcome] || SX.outcome.none)}, ${t(SX.src[e.last.source] || SX.src.gm)}` }) : t(SX.never);
    const note = planNote(e);
    return `<div class="secard${live ? ' live' : ''}" data-id="${esc(e.id)}"><div class="l1"><h3 dir="auto">${R ? tx(R.name) : esc(e.id)}</h3><span class="id">${esc(e.id)}</span><span class="st s-${esc(e.state)}" data-st="${esc(e.id)}">${esc(stateText(e))}</span></div>
      ${R ? `<p dir="auto">${tx(R.desc)}</p>` : ''}
      ${can ? '' : `<div class="warn" dir="auto">${tx(st.note || SX.unknownHere)}</div>`}
      <div class="meta" dir="auto">${esc(fmt(t(SX.lead), { l: span(e.lead_s), r: span(e.run_s) }))} · ${esc(last)}${note ? ' · ' + esc(note) : ''}</div>
      <div class="row"><label class="dl"><input type="checkbox" data-a="daily" data-v="${esc(e.id)}" ${e.daily ? 'checked' : ''}><span>${tx(SX.daily)}: ${tx(e.daily ? SX.dailyOn : SX.dailyOff)}</span></label><span class="sp"></span>
        ${live ? `<button type="button" class="gmbtn" data-a="cancel" data-v="${esc(e.id)}">${tx(e.state === 'running' ? SX.stop : SX.cancel)}</button>` : `<button type="button" class="gmbtn go" data-a="start" data-v="${esc(e.id)}" ${can ? '' : 'disabled'}>${tx(SX.start)}</button>`}</div></div>`;
  }
  function render() {
    if (!el) return;
    const body = el.querySelector('.sebody'), sub = el.querySelector('.whead .sub');
    sub.textContent = data ? fmt(t(SX.sub), { tz: tzName() }) : '';
    if (!data) { body.innerHTML = `<p class="gmempty${err ? ' bad' : ''}" dir="auto">${tx(err === 'notInstalled' ? SX.notInstalled : SX.loading)}</p>`; return; }
    body.innerHTML = (data.events || []).map(card).join('');
  }
  // the countdowns, twice a second, only the state chips (and only when the text changed); a run that turned: ask again
  function beat() {
    if (!el || !data) return;
    for (const e of data.events || []) {
      const s = el.querySelector(`[data-st="${e.id}"]`); if (!s) continue;
      const x = stateText(e); if (s.textContent !== x) s.textContent = x;
      if (!busy && ((e.state === 'announced' && now() > e.starts + 1500) || (e.state === 'running' && now() > e.ends + 1500))) ask('/specialevent list');
    }
  }
  async function ask(line) { if (busy) return; busy = true; try { await exec(line); } finally { busy = false; } }
  function frame() {
    installGmStyle(); installSeStyle();
    el = document.createElement('div');
    el.className = 'win sowin gmwin sewin'; el.id = 'sewin'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-labelledby', 'sewin-t');
    el.innerHTML = `<div class="whead"><h2 class="ribbon" id="sewin-t"><span>${tx(SX.title)}</span></h2><span class="sub" dir="auto"></span><span class="kk"><code dir="ltr">/specialevent</code></span>
      <button type="button" class="mt x" data-a="close" aria-label="${tx(SX.close)}" title="${tx(SX.close)}">✕</button></div>
      <div class="sebody"></div><div class="sefoot"><span dir="auto"></span><button type="button" class="gmbtn" data-a="refresh">${tx(SX.refresh)}</button></div>`;
    (root || document.getElementById('ui') || document.body).appendChild(el);
    el.style.position = 'fixed';
    win = makeDraggable(el, { id: 'sewin', handle: el.querySelector('.whead') });
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-a]'); if (!b || !el.contains(b) || b.disabled) return;
      const a = b.dataset.a, v = b.dataset.v;
      if (a === 'close') return close();
      sfx('ui');
      if (a === 'refresh') ask('/specialevent list');
      else if (a === 'start') ask('/specialevent start ' + v);
      else if (a === 'cancel') ask('/specialevent cancel ' + v);
    });
    el.addEventListener('change', (ev) => { const c = ev.target.closest('input[data-a="daily"]'); if (!c) return; const on = c.checked; c.checked = !on; /* (the server's answer draws it) */ ask(`/specialevent daily ${c.dataset.v} ${on ? 'on' : 'off'}`); });
    if (!win.restore()) win.center();
    tickT = setInterval(beat, 500);
  }
  function refresh(d) { if (d && Array.isArray(d.events)) { data = d; err = null; } render(); }
  function open(d) { if (!el) { frame(); sfx('inv_open'); } else win.front(); if (d === 'notInstalled') { data = null; err = 'notInstalled'; render(); } else refresh(d); return api; }
  function close() { if (!el) return false; clearInterval(tickT); tickT = null; win.destroy(); el.remove(); el = null; win = null; sfx('inv_close'); return true; }
  const onKey = (e) => { if (e.key === 'Escape' && el && frontmost() === win && !document.querySelector('.gmconfirm')) { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
  addEventListener('keydown', onKey, true);
  const api = { open, refresh, close, render, isOpen: () => !!el, get el() { return el; }, get data() { return data; }, dispose() { close(); removeEventListener('keydown', onKey, true); } };
  return api;
}
