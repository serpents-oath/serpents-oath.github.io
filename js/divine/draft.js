// Roy 05.12 (CAMPAIGN ONLY, DIVINE PATHS): the two windows of the campaign's skills.
//   showDraft   the draft gate (spec 3): three equal cards, nothing hidden, no default pick. Roy 06.12: in the game's window language
//               (style.css uilang: the dark plum plate, gold hairline, gold title, the one gold confirm), the HUD's colours; the pick is
//               mandatory (no Later, Esc does not close it); a click (or Enter / Space on the focused card) MARKS a card, which lights
//               up gold; Confirm under the cards commits (Enter on the marked card too). Arrows / 1-3 move the focus. runtime.js saves
//               the pick before the window closes. No "Before chapter N" line. The world is paused while it is open. Later the same day:
//               no window round the cards: three bigger, taller cards stand on their own (each a plate) over the paused game, which shows
//               through a light blur; every line of a card centred, the icon big at the top, the name, then the role and element chips.
//   openPaths   the skills window (K) in the campaign: the loadout, the collection, the attunement. Roy 06.12, later: the loadout is the
//               skill bar itself (state.js v2): its two rows of 10 cells, each on its key (a card, RISE, a draught, an item or an action),
//               and the mobility place on the roll's key; pick a card, then click a cell (or drag a card onto a cell, here or on the HUD).
//               A card joining or leaving the bar waits for a safe moment (runtime.js equip / safe()).
// Every text has Hebrew and English; the layout is never mirrored (only text lines run right to left in Hebrew).
import { t } from '../i18n.js';
import { actionKey } from '../keys.js';
import { DND } from '../dragdrop.js';
import { BY, EL_NAME, EL_LOOK, ROLE_NAME, MARK_NAME, BASE, OVERLAY, OVERLAY_CH, REWARDS } from './registry.js';
import * as ST from './state.js';
import { CP_ICONS } from './icons.js';

const L = (he, en) => ({ he, en });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tx = (o) => esc(t(o));
const ICON = (id) => CP_ICONS[id.toLowerCase()] || ''; // (the icons travel in the code: the release ships no loose images, tools/divine_icons.py)
export const TXT = {
  title: L('דרכי האלים', 'Divine Paths'), choose: L('בחרי כישור אחד מתוך שלושה', 'Choose 1 of 3'),
  active: L('פעיל', 'Active'), passive: L('פסיבי', 'Passive'), cd: L('טעינה', 'Cooldown'), dur: L('משך', 'Duration'), ticks: L('פגיעות', 'Hits'),
  cap: L('מטרות', 'Targets'), sta: L('סיבולת', 'Stamina'), range: L('טווח', 'Range'), sec: L('ש׳', 's'), m: L('מ׳', 'm'),
  newC: L('חדש', 'New'), seen: L('נראה בעבר', 'Seen before'), works: L('עובד עם {x}', 'Works with {x}'), mark: L('מחיל {x}', 'Applies {x}'),
  confirm: L('אישור הבחירה', 'Confirm choice'), back: L('חזרה', 'Back'), mobFirst: L('ייכנס למקום הגלגול', 'Takes the roll key'),
  lock: L('בחירת קלף {a} נועלת את קלפי ה{b} בבחירות הבאות.', 'Picking a {a} card locks {b} cards out of later offers.'),
  passiveNote: L('הפסיבי של קלף פועל רק כשהקלף נמצא בסרגל הכישורים (באחת משתי השורות) או במקום התנועה.', 'A card\'s passive works only while the card sits on your skill bar (either row) or in the mobility slot.'),
  bar1: L('סרגל הכישורים', 'Skill bar'), bar2: L('השורה העליונה (נפתחת בחץ שבסרגל)', 'Upper row (the bar\'s arrow opens it)'),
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
#dpdraft{position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:12px;overflow:auto;direction:ltr;pointer-events:auto;font-family:var(--font-body);
  background:rgba(16,8,20,.4);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
body:has(#dpdraft) #toast{top:auto;bottom:6%}/* (Roy 06.12: a toast never covers the draft's title: it drops under the cards) */
/* Roy 06.12: the window language (style.css uilang, the --gw-* tokens), the HUD's plate and gold. Later the same day: no window round
   them; three cards stand on their own over the paused game, which shows through a light blur; every line of a card centred, its
   icon big at the top, the name under it, then the role and element chips */
#dpdraft .dphead{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}
#dpdraft h2{margin:0;font:var(--gw-title);font-size:28px;color:var(--gw-title-c);letter-spacing:.05em;text-shadow:var(--outline),0 3px 0 #000}
html[lang="he"] #dpdraft h2{font-size:30px;letter-spacing:0}
#dpdraft .dpsub{margin:0;font:600 15px/1.2 var(--font-body);color:var(--gw-text-hi);text-shadow:var(--outline)}
#dpdraft .dprow{display:flex;gap:18px;align-items:stretch;justify-content:center}
.dpcard{position:relative;width:min(330px,30vw);min-height:min(540px,calc(100vh - 230px));display:flex;flex-direction:column;align-items:center;gap:12px;padding:22px 18px 16px;
  border:0;border-radius:var(--gw-rad);text-align:center;font:inherit;color:var(--gw-text);background:var(--gw-plate);box-shadow:var(--gw-win);cursor:var(--cur-hand,pointer);
  transition:transform .14s,box-shadow .14s}
.dpcard:hover{transform:translateY(-2px);box-shadow:0 0 0 2px var(--gw-edge),inset 0 0 0 1px var(--gw-gold-soft),var(--gw-lit),var(--gw-drop)}
#dpdraft:focus,.dpcard:focus{outline:none}
.dpcard:focus-visible{box-shadow:var(--gw-frame),var(--gw-drop),0 0 0 4px var(--gw-gold-soft)}
.dpcard.on{transform:translateY(-6px);background:linear-gradient(180deg,#3a2a22,#1f1419);box-shadow:0 0 0 2px var(--gw-edge),inset 0 0 0 2px var(--gold),0 0 30px rgba(246,214,122,.45),var(--gw-drop)}
.dpcard.on::after{content:"✔";position:absolute;top:-11px;right:-11px;width:28px;height:28px;display:grid;place-items:center;border-radius:50%;font:700 15px/1 var(--font-body);color:#1a0f17;background:var(--gw-gold-bg);box-shadow:var(--gw-gold-ring)}
.dpcard .dpic{flex:none;width:104px;height:104px;padding:4px;border-radius:var(--gw-rad-md);background:var(--gw-well);box-shadow:inset 0 0 0 2px var(--el),0 0 0 1px var(--gw-edge),0 0 18px color-mix(in srgb,var(--el) 35%,transparent)}
.dpcard .dpic img{display:block;width:96px;height:96px;border-radius:calc(var(--gw-rad-md) - 4px)}
.dpcard.on .dpic{box-shadow:inset 0 0 0 2px var(--el),0 0 0 1px var(--gw-edge),0 0 26px var(--el)}
.dpcard .dpn{font:700 21px/1.15 var(--font-title);color:var(--gw-text-hi)}
html[lang="he"] .dpcard .dpn{font-size:22px}
.dpcard.on .dpn{color:var(--gold)}
.dpcard .dptags{display:flex;flex-wrap:wrap;justify-content:center;gap:5px}
.dpcard .dptag{display:inline-flex;gap:4px;align-items:center;padding:4px 8px;border-radius:var(--gw-rad-chip);font:600 12px/1 var(--font-body);color:var(--gw-text-2);background:var(--gw-quiet);box-shadow:var(--gw-quiet-ring)}
.dpcard .dptag.el{color:var(--el);box-shadow:inset 0 0 0 1px var(--el)}
.dpcard .dpg{font-weight:700}
.dpcard .dprule{align-self:stretch;height:1px;margin:2px 10px;background:var(--gw-gold-faint)}
.dpcard .dpsec{display:flex;flex-direction:column;align-items:center;gap:4px}
.dpcard .dpsec h4{margin:0;font:700 11px/1 var(--font-body);letter-spacing:.08em;text-transform:uppercase;color:var(--gold)}
html[lang="he"] .dpcard .dpsec h4{font-size:12px;letter-spacing:0}
.dpcard p{margin:0;font-size:13.5px;line-height:1.45;color:var(--gw-text);text-align:center}
.dpcard .dpst{margin-top:auto;max-width:246px;display:flex;flex-wrap:wrap;justify-content:center;gap:6px}/* (three to a row; pushed down, so the numbers stand level across the three cards) */
.dpcard .dpst>span{display:inline-flex;flex-direction:column;align-items:center;gap:3px;width:78px;padding:6px 8px;border-radius:var(--gw-rad-sm);background:var(--gw-well);box-shadow:inset 0 0 0 1px var(--gw-gold-faint);font-size:11px;color:var(--gw-text-3)}
.dpcard .dpst b{font:700 14px/1 var(--font-body);color:var(--gw-text-hi)}
.dpcard .dpft{align-self:stretch;display:flex;flex-direction:column;align-items:center;gap:4px;padding-top:10px;border-top:1px solid var(--gw-gold-faint)}
.dpcard .dpmk{font-size:12px;color:var(--gw-text-2)}
.dpcard .dpflag{font-size:12px;color:var(--gw-ok);font-weight:700}
.dpcard .dpwarn{font-size:12px;color:var(--gw-err);font-weight:700}
.dpcard .dpid{font-size:10px;color:var(--gw-text-3);font-family:var(--font-num)}
#dpdraft .dpbtns{display:flex;justify-content:center}
#dpdraft .dpbtns .go{min-width:240px;box-shadow:var(--gw-gold-ring),var(--gw-drop-sm)}
#dpdraft .dpbtns .go:disabled{opacity:.55}
#dpdraft .dpnote{margin:0;font-size:12px;color:var(--gw-text-hi);text-align:center;text-shadow:var(--outline)}
@media (prefers-reduced-motion: reduce){.dpcard{transition:none}.dpcard.on{transform:none}}
.dpwin .dpb{padding:7px 14px;background:var(--leather-2);color:var(--parch);box-shadow:var(--fr-sm);border:0;font:inherit}
.dpwin{position:fixed;z-index:62;left:50%;top:50%;transform:translate(-50%,-50%);width:min(920px,calc(100vw - 16px));max-height:calc(100vh - 16px);overflow:auto;background:var(--parch);color:var(--ink);box-shadow:var(--fr-lg);padding:12px 14px;direction:ltr;pointer-events:auto;font-family:var(--font-body)}
.dpwin h2{margin:0 0 8px;font-family:var(--font-title)}
.dpwin .dpx{position:absolute;top:8px;right:10px}
.dpwin h3{margin:10px 0 4px;font-size:14px}
.dpwin .dpslots{display:flex;gap:6px;flex-wrap:wrap}
.dpwin .dpslots.cells{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:5px}.dpwin .dpslots.cells .dps{width:auto;min-height:76px}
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
  const stat = (k, v) => `<span><span dir="auto">${tx(TXT[k])}</span><b dir="ltr">${esc(v)}</b></span>`; // (label over value)
  const sec = t(TXT.sec), m = t(TXT.m);
  let lock = '';
  if (gate >= OVERLAY_CH && !D.aff && OVERLAY.includes(s.el)) { const other = OVERLAY.find((x) => x !== s.el); lock = `<p class="dpwarn" dir="auto">${esc(fmt(TXT.lock, { a: t(EL_NAME[s.el]), b: t(EL_NAME[other]) }))}</p>`; }
  const mobNote = s.role === 'MOBILITY' && !D.load.mob && BASE.includes(s.el) ? `<p class="dpflag" dir="auto">${tx(TXT.mobFirst)}</p>` : '';
  // (Roy 06.12) every line centred: the icon big at the top in an element-ringed well, the name, the role and element chips; Active
  // and Passive under captions; the numbers as small wells (label over value); the mark, "new / seen / works with" and the notes at the foot
  return `<button type="button" class="dpcard" data-i="${i}" data-id="${esc(s.id)}" style="--el:${E.c}" aria-label="${tx(s.n)}" aria-pressed="false">
    <span class="dpic"><img src="${ICON(s.id)}" alt="" draggable="false"></span><span class="dpn" dir="auto">${tx(s.n)}</span>
    <span class="dptags"><span class="dptag" dir="auto">${tx(ROLE_NAME[s.role])}</span><span class="dptag el"><span class="dpg" aria-hidden="true">${E.g}</span><span dir="auto">${tx(EL_NAME[s.el])}</span></span></span>
    <span class="dprule" aria-hidden="true"></span>
    ${debug ? `<span class="dpid">${esc(s.id)}</span>` : ''}
    <span class="dpsec"><h4 dir="auto">${tx(TXT.active)}</h4><p dir="auto">${tx(s.a)}</p></span>
    <span class="dpsec"><h4 dir="auto">${tx(TXT.passive)}</h4><p dir="auto">${tx(s.p)}</p></span>
    <span class="dpst">${stat('cd', s.cd + ' ' + sec)}${s.dur ? stat('dur', s.dur + ' ' + sec) : ''}${s.ticks ? stat('ticks', s.ticks) : ''}${s.cap ? stat('cap', s.cap) : ''}${s.range ? stat('range', s.range + ' ' + m) : ''}${stat('sta', s.sta)}</span>
    <span class="dpft">${s.mark ? `<p class="dpmk" dir="auto">${esc(fmt(TXT.mark, { x: t(MARK_NAME[s.mark]) }))}</p>` : ''}
    <span class="dpflag" dir="auto">${tx(seen ? TXT.seen : TXT.newC)}${w ? ' · ' + esc(fmt(TXT.works, { x: t(w.n) })) : ''}</span>${mobNote}${lock}</span>
  </button>`;
}

// the draft gate; resolves with the confirmed id (Roy 06.12: the pick is mandatory, it never resolves without one)
export function showDraft(g, D, gate, offer) {
  style();
  return new Promise((resolve) => {
    const wasPaused = g.paused; g.paused = true; g.draftOpen = true;
    const el = document.createElement('div'); el.id = 'dpdraft'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    const cards = offer.ids.map((id) => BY.get(id));
    let sel = -1, on = -1, done = false;
    el.innerHTML = `<div class="dphead"><h2 dir="auto">${tx(TXT.title)}</h2><p class="dpsub" dir="auto">${tx(TXT.choose)}</p></div>
      <div class="dprow">${cards.map((s, i) => cardHtml(D, gate, offer, s, i)).join('')}</div>
      <div class="dpbtns"><button type="button" class="slab go" disabled>${tx(TXT.confirm)}</button></div>
      <p class="dpnote" dir="auto">${tx(TXT.passiveNote)}</p>`;
    (document.getElementById('ui') || document.body).appendChild(el);
    const btns = [...el.querySelectorAll('.dpcard')], go = el.querySelector('.go');
    const paint = () => { btns.forEach((b, i) => { b.classList.toggle('sel', i === sel); b.classList.toggle('on', i === on); b.setAttribute('aria-pressed', String(i === on)); }); go.disabled = on < 0; };
    const focus = (i) => { sel = (i + 3) % 3; btns[sel].focus(); paint(); };
    const markCard = (i) => { sel = i; on = i; paint(); };
    const finish = (id) => { if (done || !id) return; done = true; window.removeEventListener('keydown', key, true); el.remove(); g.draftOpen = false; g.paused = wasPaused; resolve(id); };
    btns.forEach((b, i) => b.addEventListener('click', () => markCard(i))); // a click marks (a second click keeps it marked); Confirm commits
    go.addEventListener('click', () => { if (on >= 0) finish(cards[on].id); });
    const key = (e) => {
      const k = e.key;
      if (k === 'ArrowRight' || k === 'ArrowDown') focus(sel + 1); else if (k === 'ArrowLeft' || k === 'ArrowUp') focus(sel - 1);
      else if (k === '1' || k === '2' || k === '3') focus(+k - 1);
      else if (k === 'Enter' || k === ' ') { if (document.activeElement === go) { if (on >= 0) finish(cards[on].id); } else if (sel < 0) focus(0); else if (on === sel) finish(cards[sel].id); else markCard(sel); }
      else if (k === 'Escape') { /* the pick is mandatory: Esc never closes it (and never reaches the game's menu) */ }
      else return;
      e.preventDefault(); e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    el.tabIndex = -1; setTimeout(() => el.focus({ preventScroll: true }), 30); // (the focus inside the window, no card looks chosen; arrows / 1-3 then walk the cards)
    g.ui?.kit?.sfx?.('inv_open');
  });
}

// ---------------------------------------------------------------- the skills window (campaign)
let win = null, pick = null, dragWired = false;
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
      const cur = kind === 'mob' ? D.load.mob : D.load.bar[i];
      const id = pick || null;
      if (!id && !cur) return;
      const r = g.divine.equip(id, kind, i);
      if (r) g.ui?.toast?.(tx(r === 'unsafe' ? TXT.unsafe : r === 'notMobility' ? TXT.notMob : r === 'mobEmpty' ? TXT.mobEmpty : TXT.pickPlace), 2600);
      pick = null; render(g);
    }
  });
  if (!dragWired) { // (Roy 06.12, later: a card of the collection, or a cell, drags onto the bar's cells, here or on the HUD)
    dragWired = true;
    DND.source('#dpwin .dpo[data-own]', { payload: (el) => ({ kind: 'skill', id: el.dataset.own, label: el.dataset.own }) });
    DND.source('#dpwin .dps[data-bz]:not(.empty)', { payload: (el) => ({ kind: 'slot', zone: 'S', i: +el.dataset.bi, id: el.dataset.bi, label: el.textContent }), off: (p) => g.ui?.barApi?.off(p) });
  }
  g.divine.onSync = () => { if (win) render(g); }; // (a drop on the HUD's bar, a reward: the window follows)
  render(g);
}
// a place: kind 'bar' (cell i, on the hero's place `pl`) or 'mob'; `v` what sits there (a card; else the bar's own view of that place: RISE,
// a draught, an item, an action)
function slotBtn(D, kind, i, id, key, pl, view) {
  const s = id && BY.get(id), dz = kind === 'bar' ? ` data-bz="S" data-bi="${pl}"` : '';
  const pic = s ? `<img src="${ICON(id)}" alt="">` : view?.icon ? `<img src="${esc(view.icon)}" alt="">` : view?.pi ? `<i class="pi" style="width:44px;height:44px;background:var(--pi-${esc(view.pi)}) center/36px 36px no-repeat"></i>` : '';
  const name = s ? tx(s.n) : id && view?.name ? tx(view.name) : tx(kind === 'mob' ? TXT.roll : TXT.empty);
  return `<button type="button" class="dps${id ? '' : ' empty'}" data-kind="${kind}" data-i="${i}"${dz}>${key ? `<kbd>${esc(key)}</kbd>` : ''}${pic}<span dir="auto">${name}${view?.count != null ? ` <b dir="ltr">×${esc(view.count)}</b>` : ''}</span></button>`;
}
function render(g) {
  if (!win) return;
  const D = g.divine.state, en = g.divine.enabled();
  const CP = g.divine.CELL_PLACE, bv = new Map((g.barView?.() || []).map((e) => [e.i, e]));
  const cell = (c) => slotBtn(D, 'bar', c, D.load.bar[c], actionKey('skill' + CP[c]), CP[c], bv.get(CP[c]));
  const own = D.owned.map((id) => BY.get(id));
  const det = pick && BY.get(pick);
  const srcOf = (s) => (s.src === 'reward' ? fmt(TXT.reward, { n: s.ch }) + ' · ' + fmt(TXT.from, { x: t(REWARDS[s.ch].from) }) : s.src === 'draft' ? t(TXT.drafted) : t(TXT.starter));
  const atts = BASE.filter((el) => D.owned.some((id) => BY.get(id).src === 'draft' && BY.get(id).el === el));
  win.innerHTML = `<h2 dir="auto">${tx(TXT.title)} <small dir="ltr">${D.owned.length}/40</small></h2><button type="button" class="dpb dpx" aria-label="close">✕</button>
    <h3 dir="auto">${tx(TXT.bar1)}</h3><div class="dpslots cells">${D.load.bar.slice(0, ST.ROW).map((_, c) => cell(c)).join('')}</div>
    <h3 dir="auto">${tx(TXT.bar2)}</h3><div class="dpslots cells">${D.load.bar.slice(ST.ROW).map((_, c) => cell(ST.ROW + c)).join('')}</div>
    <h3 dir="auto">${tx(TXT.mob)}</h3><div class="dpslots">${slotBtn(D, 'mob', 0, D.load.mob, actionKey('dodge'))}</div>
    <h3 dir="auto">${tx(TXT.att)}${D.aff ? ' · ' + esc(fmt(TXT.affLock, { x: t(EL_NAME[D.aff]) })) : ''}</h3>
    <div class="dpatt">${atts.map((el) => `<button type="button" data-att="${el}" class="${D.att === el ? 'on' : ''}" style="--el:${EL_LOOK[el].c}">${EL_LOOK[el].g} <span dir="auto">${tx(EL_NAME[el])}</span></button>`).join('')}</div>
    <h3 dir="auto">${tx(TXT.owned)}</h3><p dir="auto" style="margin:0 0 4px;font-size:12px">${tx(TXT.pickPlace)}</p>
    <div class="dpgrid">${own.map((s) => `<button type="button" class="dpo${pick === s.id ? ' sel' : ''}${en.has(s.id) ? ' on' : ''}" data-own="${esc(s.id)}" style="--el:${EL_LOOK[s.el].c}"><span class="eg" aria-hidden="true">${EL_LOOK[s.el].g}</span><img src="${ICON(s.id)}" alt=""><span dir="auto">${tx(s.n)}</span></button>`).join('')}</div>
    ${det ? `<div class="dpdet"><b dir="auto">${tx(det.n)}</b> · ${elTag(det)}<span class="dptag" dir="auto">${tx(ROLE_NAME[det.role])}</span> <small dir="auto">${esc(srcOf(det))}</small>
      <p dir="auto"><b>${tx(TXT.active)}:</b> ${tx(det.a)}</p><p dir="auto"><b>${tx(TXT.passive)}:</b> ${tx(det.p)}</p>
      <p dir="ltr" style="font-size:12px">${tx(TXT.cd)} ${det.cd}${t(TXT.sec)} · ${tx(TXT.sta)} ${det.sta}${det.cap ? ' · ' + tx(TXT.cap) + ' ' + det.cap : ''}${det.ticks ? ' · ' + tx(TXT.ticks) + ' ' + det.ticks : ''}</p></div>` : ''}
    <p dir="auto" style="font-size:12px;margin-top:6px">${tx(TXT.passiveNote)}</p>`;
}
