// Roy 05.12 (CAMPAIGN ONLY, DIVINE PATHS): the two windows of the campaign's skills, in the game's own parchment and bronze.
//   showDraft   the draft gate (spec 3): three equal cards, nothing hidden, no default pick. Arrows / 1-3 / click focus a card; Enter or
//               a second click expands it for confirmation; Confirm commits (runtime.js saves the pick before the window closes);
//               Esc / Later closes it and the SAME three come back (no reroll). The world is paused while it is open.
//   openPaths   the skills window (K) in the campaign: the loadout (5 active places on the skill keys, the mobility place on the roll's
//               key, 4 passive sockets), the collection, the attunement. Changes only at a safe moment (runtime.js safe()).
// Every text has Hebrew and English; the layout is never mirrored (only text lines run right to left in Hebrew).
import { t } from '../i18n.js';
import { actionKey } from '../keys.js';
import { BY, EL_NAME, EL_LOOK, ROLE_NAME, MARK_NAME, BASE, OVERLAY, OVERLAY_CH, REWARDS } from './registry.js';
import * as ST from './state.js';
import { CP_ICONS } from './icons.js';

const L = (he, en) => ({ he, en });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tx = (o) => esc(t(o));
const ICON = (id) => CP_ICONS[id.toLowerCase()] || ''; // (the icons travel in the code: the release ships no loose images, tools/divine_icons.py)
export const TXT = {
  title: L('דרכי האלים', 'Divine Paths'), choose: L('בחרי כישור אחד מתוך שלושה', 'Choose 1 of 3'), gate: L('לפני פרק {n}', 'Before chapter {n}'),
  active: L('פעיל', 'Active'), passive: L('פסיבי', 'Passive'), cd: L('טעינה', 'Cooldown'), dur: L('משך', 'Duration'), ticks: L('פגיעות', 'Hits'),
  cap: L('מטרות', 'Targets'), sta: L('סיבולת', 'Stamina'), range: L('טווח', 'Range'), sec: L('ש׳', 's'), m: L('מ׳', 'm'),
  newC: L('חדש', 'New'), seen: L('נראה בעבר', 'Seen before'), works: L('עובד עם {x}', 'Works with {x}'), mark: L('מחיל {x}', 'Applies {x}'),
  confirm: L('אישור הבחירה', 'Confirm choice'), back: L('חזרה', 'Back'), later: L('אחר כך', 'Later'), mobFirst: L('ייכנס למקום הגלגול', 'Takes the roll key'),
  lock: L('בחירת קלף {a} נועלת את קלפי ה{b} בבחירות הבאות.', 'Picking a {a} card locks {b} cards out of later offers.'),
  passiveNote: L('הפסיבי פועל רק כשהקלף נמצא באחד מעשרת המקומות.', 'A passive works only while its card sits in one of the ten places.'),
  load: L('ציוד הכישורים', 'Loadout'), actives: L('פעילים', 'Active'), mob: L('תנועה (מקש הגלגול)', 'Mobility (roll key)'), pas: L('פסיביים בלבד', 'Passive only'),
  roll: L('גלגול רגיל', 'Plain roll'), owned: L('האוסף שלך', 'Your collection'), empty: L('ריק', 'Empty'), att: L('כיוונון', 'Attunement'),
  pickPlace: L('בחרי כישור מהאוסף ואז לחצי על מקום.', 'Pick a skill from the collection, then click a place.'),
  unsafe: L('אפשר לשנות כישורים רק מחוץ לקרב ובמקום בטוח.', 'Skills can be changed only out of combat, in a safe moment.'),
  notMob: L('במקום הזה רק כישור תנועה.', 'Only a mobility skill goes here.'), mobEmpty: L('מקש הגלגול לא נשאר ריק.', 'The roll key never stays empty.'),
  reward: L('פרס פרק {n}', 'Chapter {n} reward'), from: L('מאת: {x}', 'From: {x}'), drafted: L('נבחר', 'Drafted'), starter: L('מההתחלה', 'Starter'),
  remove: L('הוצאה', 'Remove'), affLock: L('נעול ל{x}', 'Locked to {x}'),
};
const fmt = (o, v) => Object.entries(v).reduce((s, [k, x]) => s.split('{' + k + '}').join(x), t(o));

let styled = false;
function style() {
  if (styled) return; styled = true;
  const s = document.createElement('style'); s.id = 'dpstyle';
  s.textContent = `
#dpdraft{position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(16,8,20,.72);direction:ltr;pointer-events:auto;font-family:var(--font-body)}
body:has(#dpdraft) #toast{top:auto;bottom:6%}/* (Roy 06.12: a toast never covers the draft's title: it drops under the cards) */
#dpdraft h2{margin:0 0 4px;color:var(--gold);font-family:var(--font-title);text-shadow:var(--outline);font-size:26px}
#dpdraft .dpsub{color:var(--parch);margin-bottom:12px;text-shadow:var(--outline)}
#dpdraft .dprow{display:flex;gap:14px;align-items:stretch;justify-content:center;max-width:calc(100vw - 24px)}
.dpcard{width:min(300px,31vw);display:flex;flex-direction:column;gap:6px;padding:12px;background:var(--parch);color:var(--ink);box-shadow:var(--fr-lg);border:0;text-align:start;cursor:var(--cur-hand,pointer);font:inherit;transition:transform .12s}
.dpcard:focus,.dpcard.sel{outline:3px solid var(--el);transform:translateY(-4px)}
.dpcard.open{transform:scale(1.04)}
.dpcard .dphd{display:flex;gap:8px;align-items:center}
.dpcard img{width:64px;height:64px;image-rendering:auto;box-shadow:var(--fr-sm);flex:none}
.dpcard .dpn{font-family:var(--font-title);font-size:18px;font-weight:700}
.dpcard .dptag{display:inline-flex;gap:4px;align-items:center;font-size:12px;padding:1px 6px;background:var(--leather);color:var(--parch);margin-inline-end:4px}
.dpcard .dpg{color:var(--el);font-weight:700}
.dpcard p{margin:0;font-size:13px;line-height:1.35}
.dpcard b.k{color:var(--bronze-dk)}
.dpcard .dpst{display:grid;grid-template-columns:1fr 1fr;gap:2px 8px;font-size:12px;color:var(--ink-3)}
.dpcard .dpflag{font-size:12px;color:#1d6b2a;font-weight:700}
.dpcard .dpwarn{font-size:12px;color:var(--blood);font-weight:700}
.dpcard .dpid{font-size:10px;color:var(--ink-3);font-family:var(--font-num)}
#dpdraft .dpbtns{display:flex;gap:10px;margin-top:14px}
#dpdraft .dpbtns button,.dpwin .dpb{padding:7px 14px;background:var(--leather-2);color:var(--parch);box-shadow:var(--fr-sm);border:0;font:inherit}
#dpdraft .dpbtns button.go{background:var(--bronze);color:var(--night);font-weight:700}
#dpdraft .dpbtns button:disabled{opacity:.45}
@media (prefers-reduced-motion: reduce){.dpcard{transition:none}.dpcard:focus,.dpcard.sel,.dpcard.open{transform:none}}
.dpwin{position:fixed;z-index:62;left:50%;top:50%;transform:translate(-50%,-50%);width:min(920px,calc(100vw - 16px));max-height:calc(100vh - 16px);overflow:auto;background:var(--parch);color:var(--ink);box-shadow:var(--fr-lg);padding:12px 14px;direction:ltr;pointer-events:auto;font-family:var(--font-body)}
.dpwin h2{margin:0 0 8px;font-family:var(--font-title)}
.dpwin .dpx{position:absolute;top:8px;right:10px}
.dpwin h3{margin:10px 0 4px;font-size:14px}
.dpwin .dpslots{display:flex;gap:6px;flex-wrap:wrap}
.dpwin .dps{width:84px;min-height:84px;display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px;background:var(--parch-2);box-shadow:var(--fr-sm);border:0;font:inherit;font-size:11px;text-align:center}
.dpwin .dps img,.dpwin .dpo img{width:44px;height:44px}
.dpwin .dps kbd{font-size:10px;background:var(--leather);color:var(--parch);padding:0 4px}
.dpwin .dps.sel,.dpwin .dpo.sel{outline:3px solid var(--bronze)}
.dpwin .dpgrid{display:flex;flex-wrap:wrap;gap:6px}
.dpwin .dpo{width:96px;display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px;background:var(--parch-hi);box-shadow:var(--fr-sm);border:0;font:inherit;font-size:11px;text-align:center;position:relative}
.dpwin .dpo .eg{position:absolute;top:2px;left:4px;color:var(--el);font-weight:700}
.dpwin .dpo.on{background:#e3efd6}
.dpwin .dpdet{margin-top:8px;padding:8px;background:var(--parch-hi);box-shadow:var(--fr-sm);font-size:13px}
.dpwin .dpatt{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.dpwin .dpatt button{border:0;padding:3px 8px;font:inherit;background:var(--parch-2);box-shadow:var(--fr-sm)}
.dpwin .dpatt button.on{background:var(--bronze);color:var(--night)}`;
  document.head.appendChild(s);
}
const elTag = (s) => { const E = EL_LOOK[s.el]; return `<span class="dptag" style="--el:${E.c}"><span class="dpg" aria-hidden="true">${E.g}</span><span dir="auto">${tx(EL_NAME[s.el])}</span></span>`; };
// "works with": an owned card of the same element, or one whose mark this card's reaction consumes (and back)
function worksWith(D, s) {
  const own = D.owned.map((id) => BY.get(id)).filter((x) => x && x.id !== s.id);
  const same = own.find((x) => x.el === s.el && x.el !== 'neutral');
  if (same) return same;
  if (s.role === 'AOE' && s.src === 'draft') return own.find((x) => x.el !== s.el && x.coef > 0) || null;
  if (s.mark) return own.find((x) => x.role === 'AOE' && x.src === 'draft' && x.el !== s.el) || null;
  return null;
}
function cardHtml(D, gate, offer, s, i) {
  const E = EL_LOOK[s.el], debug = /[?&]cpid=1/.test(location.search), seen = (D.exp[s.id] || 0) > 1, w = worksWith(D, s);
  const stat = (k, v) => `<span>${tx(TXT[k])}: <b dir="ltr">${esc(v)}</b></span>`;
  const sec = t(TXT.sec), m = t(TXT.m);
  let lock = '';
  if (gate >= OVERLAY_CH && !D.aff && OVERLAY.includes(s.el)) { const other = OVERLAY.find((x) => x !== s.el); lock = `<p class="dpwarn" dir="auto">${esc(fmt(TXT.lock, { a: t(EL_NAME[s.el]), b: t(EL_NAME[other]) }))}</p>`; }
  const mobNote = s.role === 'MOBILITY' && !D.load.mob && BASE.includes(s.el) ? `<p class="dpflag" dir="auto">${tx(TXT.mobFirst)}</p>` : '';
  return `<button type="button" class="dpcard" data-i="${i}" data-id="${esc(s.id)}" style="--el:${E.c}" aria-label="${tx(s.n)}">
    <span class="dphd"><img src="${ICON(s.id)}" alt="" draggable="false"><span><span class="dpn" dir="auto">${tx(s.n)}</span><br>${elTag(s)}<span class="dptag" dir="auto">${tx(ROLE_NAME[s.role])}</span></span></span>
    ${debug ? `<span class="dpid">${esc(s.id)}</span>` : ''}
    <p dir="auto"><b class="k">${tx(TXT.active)}:</b> ${tx(s.a)}</p>
    <p dir="auto"><b class="k">${tx(TXT.passive)}:</b> ${tx(s.p)}</p>
    <span class="dpst">${stat('cd', s.cd + ' ' + sec)}${s.dur ? stat('dur', s.dur + ' ' + sec) : ''}${s.ticks ? stat('ticks', s.ticks) : ''}${s.cap ? stat('cap', s.cap) : ''}${s.range ? stat('range', s.range + ' ' + m) : ''}${stat('sta', s.sta)}</span>
    ${s.mark ? `<p dir="auto">${esc(fmt(TXT.mark, { x: t(MARK_NAME[s.mark]) }))}</p>` : ''}
    <span class="dpflag" dir="auto">${tx(seen ? TXT.seen : TXT.newC)}${w ? ' · ' + esc(fmt(TXT.works, { x: t(w.n) })) : ''}</span>${mobNote}${lock}
  </button>`;
}

// the draft gate; resolves with the confirmed id, or null when closed for later
export function showDraft(g, D, gate, offer) {
  style();
  return new Promise((resolve) => {
    const wasPaused = g.paused; g.paused = true; g.draftOpen = true;
    const el = document.createElement('div'); el.id = 'dpdraft'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    const cards = offer.ids.map((id) => BY.get(id));
    let sel = -1, open = -1, done = false;
    el.innerHTML = `<h2 dir="auto">${tx(TXT.title)}</h2><div class="dpsub" dir="auto">${esc(fmt(TXT.gate, { n: gate }))} · ${tx(TXT.choose)}</div>
      <div class="dprow">${cards.map((s, i) => cardHtml(D, gate, offer, s, i)).join('')}</div>
      <div class="dpbtns"><button type="button" class="later">${tx(TXT.later)}</button><button type="button" class="go" disabled>${tx(TXT.confirm)}</button></div>
      <div class="dpsub" dir="auto" style="margin-top:8px;font-size:12px">${tx(TXT.passiveNote)}</div>`;
    (document.getElementById('ui') || document.body).appendChild(el);
    const btns = [...el.querySelectorAll('.dpcard')], go = el.querySelector('.go');
    const mark = () => { btns.forEach((b, i) => { b.classList.toggle('sel', i === sel); b.classList.toggle('open', i === open); }); go.disabled = open < 0; };
    const focus = (i) => { sel = (i + 3) % 3; btns[sel].focus(); mark(); };
    const finish = (id) => { if (done) return; done = true; window.removeEventListener('keydown', key, true); el.remove(); g.draftOpen = false; g.paused = wasPaused; resolve(id); };
    btns.forEach((b, i) => b.addEventListener('click', () => { if (open === i) { finish(cards[i].id); return; } sel = i; open = i; mark(); }));
    go.addEventListener('click', () => { if (open >= 0) finish(cards[open].id); });
    el.querySelector('.later').addEventListener('click', () => finish(null));
    const key = (e) => {
      const k = e.key;
      if (k === 'ArrowRight' || k === 'ArrowDown') focus(sel + 1); else if (k === 'ArrowLeft' || k === 'ArrowUp') focus(sel - 1);
      else if (k === '1' || k === '2' || k === '3') focus(+k - 1);
      else if (k === 'Enter' || k === ' ') { if (sel < 0) focus(0); else if (open === sel) finish(cards[sel].id); else { open = sel; mark(); } }
      else if (k === 'Escape') { if (open >= 0) { open = -1; mark(); } else finish(null); }
      else return;
      e.preventDefault(); e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    setTimeout(() => focus(0), 30);
    g.ui?.kit?.sfx?.('inv_open');
  });
}

// ---------------------------------------------------------------- the skills window (campaign)
let win = null, pick = null;
export function closePaths() { if (!win) return; win.remove(); win = null; pick = null; }
export function togglePaths(g) { if (win) closePaths(); else openPaths(g); }
export function openPaths(g) {
  style(); if (win) { render(g); return; }
  win = document.createElement('div'); win.className = 'dpwin'; win.id = 'dpwin'; win.setAttribute('role', 'dialog');
  (document.getElementById('ui') || document.body).appendChild(win);
  win.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('dpx')) { closePaths(); return; }
    if (b.dataset.att) { const r = g.divine.attune(b.dataset.att); if (r) g.ui?.toast?.(tx(r === 'unsafe' ? TXT.unsafe : TXT.owned), 2500); render(g); return; }
    if (b.dataset.own) { pick = pick === b.dataset.own ? null : b.dataset.own; render(g); return; }
    if (b.dataset.kind) {
      const kind = b.dataset.kind, i = +b.dataset.i, D = g.divine.state;
      const cur = kind === 'mob' ? D.load.mob : D.load[kind][i];
      const id = pick || null;
      if (!id && !cur) return;
      const r = g.divine.equip(id, kind, i);
      if (r) g.ui?.toast?.(tx(r === 'unsafe' ? TXT.unsafe : r === 'notMobility' ? TXT.notMob : r === 'mobEmpty' ? TXT.mobEmpty : TXT.pickPlace), 2600);
      pick = null; render(g);
    }
  });
  render(g);
}
function slotBtn(D, kind, i, id, key) {
  const s = id && BY.get(id);
  return `<button type="button" class="dps" data-kind="${kind}" data-i="${i}">${key ? `<kbd>${esc(key)}</kbd>` : ''}${s ? `<img src="${ICON(id)}" alt=""><span dir="auto">${tx(s.n)}</span>` : `<span dir="auto">${tx(kind === 'mob' ? TXT.roll : TXT.empty)}</span>`}</button>`;
}
function render(g) {
  if (!win) return;
  const D = g.divine.state, en = g.divine.enabled();
  const AK = [0, 1, 2, 4, 5].map((n) => actionKey('skill' + n));
  const own = D.owned.map((id) => BY.get(id));
  const det = pick && BY.get(pick);
  const srcOf = (s) => (s.src === 'reward' ? fmt(TXT.reward, { n: s.ch }) + ' · ' + fmt(TXT.from, { x: t(REWARDS[s.ch].from) }) : s.src === 'draft' ? t(TXT.drafted) : t(TXT.starter));
  const atts = BASE.filter((el) => D.owned.some((id) => BY.get(id).src === 'draft' && BY.get(id).el === el));
  win.innerHTML = `<h2 dir="auto">${tx(TXT.title)} <small dir="ltr">${D.owned.length}/40</small></h2><button type="button" class="dpb dpx" aria-label="close">✕</button>
    <h3 dir="auto">${tx(TXT.actives)}</h3><div class="dpslots">${D.load.act.map((id, i) => slotBtn(D, 'act', i, id, AK[i])).join('')}</div>
    <h3 dir="auto">${tx(TXT.mob)}</h3><div class="dpslots">${slotBtn(D, 'mob', 0, D.load.mob, actionKey('dodge'))}</div>
    <h3 dir="auto">${tx(TXT.pas)}</h3><div class="dpslots">${D.load.pas.map((id, i) => slotBtn(D, 'pas', i, id, null)).join('')}</div>
    <h3 dir="auto">${tx(TXT.att)}${D.aff ? ' · ' + esc(fmt(TXT.affLock, { x: t(EL_NAME[D.aff]) })) : ''}</h3>
    <div class="dpatt">${atts.map((el) => `<button type="button" data-att="${el}" class="${D.att === el ? 'on' : ''}" style="--el:${EL_LOOK[el].c}">${EL_LOOK[el].g} <span dir="auto">${tx(EL_NAME[el])}</span></button>`).join('')}</div>
    <h3 dir="auto">${tx(TXT.owned)}</h3><p dir="auto" style="margin:0 0 4px;font-size:12px">${tx(TXT.pickPlace)}</p>
    <div class="dpgrid">${own.map((s) => `<button type="button" class="dpo${pick === s.id ? ' sel' : ''}${en.has(s.id) ? ' on' : ''}" data-own="${esc(s.id)}" style="--el:${EL_LOOK[s.el].c}"><span class="eg" aria-hidden="true">${EL_LOOK[s.el].g}</span><img src="${ICON(s.id)}" alt=""><span dir="auto">${tx(s.n)}</span></button>`).join('')}</div>
    ${det ? `<div class="dpdet"><b dir="auto">${tx(det.n)}</b> · ${elTag(det)}<span class="dptag" dir="auto">${tx(ROLE_NAME[det.role])}</span> <small dir="auto">${esc(srcOf(det))}</small>
      <p dir="auto"><b>${tx(TXT.active)}:</b> ${tx(det.a)}</p><p dir="auto"><b>${tx(TXT.passive)}:</b> ${tx(det.p)}</p>
      <p dir="ltr" style="font-size:12px">${tx(TXT.cd)} ${det.cd}${t(TXT.sec)} · ${tx(TXT.sta)} ${det.sta}${det.cap ? ' · ' + tx(TXT.cap) + ' ' + det.cap : ''}${det.ticks ? ' · ' + tx(TXT.ticks) + ' ' + det.ticks : ''}</p></div>` : ''}
    <p dir="auto" style="font-size:12px;margin-top:6px">${tx(TXT.passiveNote)}</p>`;
}
