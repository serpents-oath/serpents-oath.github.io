// The quest log and the quest progress banner (Roy 30.10, campaign and online):
//   "a button that opens a window showing all the quests running now and also all the quests possible right now, so they can
//   understand where to do what. And then all the quests that are currently top-left can be minimised one by one if wanted.
//   ... if you need 20 of a certain item and I picked 1 up from the floor, it shows on the screen nicely and clearly,
//   relatively top-middle, 1/20 + the item's name. In the middle of the screen left-to-right, and vertically exactly halfway
//   between the screen's middle and the top of the screen."
// 1. The quest log (U, the 'quests' action in keys.js, or the HUD's quest button): two lists, Active (every running quest:
//    its step, its count, where to go) and Available now (every quest she could start now: who gives it and where). A quest
//    picked shows all of it: the steps behind her ticked, the one she is on with its count, the ones ahead, the reward, and
//    Track / Minimise in tracker. It never pauses the game (like the skills and stats windows), is dragged by its head
//    (winmgr.js), and closes on Escape, U or its X. On a phone it is one column: the list, then the quest picked, with Back.
// 2. The tracker's minimise buttons live in ui.js (renderTracker); which quests are folded is g.flags.qmin (saved with the
//    world, so it is the character's own); the log folds and unfolds them too (ui.setQuestMin).
// 3. The banner: a kill or an item that counts toward a quest step with a target count ("kill" and "collect" steps,
//    quests.js) shows "1/20 Harpy Feather" centred, its middle at 25% of the screen's height; more within the 2 s update it
//    in place; the last one shows the step complete. It never takes a click (pointer-events: none). Quests.prototype.onKill
//    and onItem are wrapped here once, so every quest, the online jobs' too, is covered with no change to quests.js.
// The quests' own data and flow stay in quests.js; this file only reads them (available(), stepsOf(), progressOf(), ...).
// 4. Roy 05.12 (side quests, CAMPAIGN ONLY: shown only when g.side is installed, js/sidequests.js): two more lists under the
//    quests, Keepsakes (n / N, the keepsakes kept forever: one picked shows its words and, for a song note, its line) and
//    Titles (one picked can be worn); open('keep') opens on the keepsakes (the shelf at home). A side quest given by a story
//    person (q.face) names that person. Online nothing here shows (no g.side).
import * as T from './terrain.js';
import { t, LANG, NAMES, UI } from './i18n.js';
import { QUESTS, Quests } from './quests.js';
import { ITEMS, iconFor } from './weapons.js';
import { ARCHETYPES } from './npcs.js';
import { actionKey } from './keys.js';
import { makeDraggable, frontmost } from './winmgr.js';
import { audio } from './audio.js';
import { isOnline } from './mode.js';
import { reqWord } from './reqword.js'; // Roy 05.12 (campaign only): a quest's level reads as the chapter that opens it

const L = (he, en, es) => ({ he, en, es: es ?? en });
export const QX = {
  title: L('יומן המשימות', 'Quest log', 'Diario de misiones'),
  showTk: L('הצג משימות', 'Show quests', 'Mostrar misiones'),
  active: L('פעילות', 'Active', 'Activas'),
  avail: L('אפשר להתחיל עכשיו', 'Available now', 'Disponibles ahora'),
  noActive: L('אין משימות פעילות. דברי עם מי שמסומן ב־? מעל הראש.', 'No quests under way. Talk to anyone with a ? over their head.', 'No hay misiones en curso. Habla con quien tenga un ? sobre la cabeza.'),
  noAvail: L('אין כרגע משימה חדשה שאפשר להתחיל. עוד רמות, ועוד ייפתחו.', 'No new quest to start right now. More open as you level up.', 'Ninguna misión nueva por ahora. Se abren más al subir de nivel.'),
  pick: L('בחרי משימה כדי לראות את כולה', 'Pick a quest to see all of it', 'Elige una misión para verla entera'),
  story: L('הסיפור', 'The story', 'La historia'),
  where: L('לאן', 'Where', 'Dónde'),
  giver: L('נותן המשימה', 'Quest giver', 'Quién la da'),
  start: L('כדי להתחיל: דברי עם {who}', 'To start: talk to {who}', 'Para empezar: habla con {who}'),
  steps: L('שלבים', 'Steps', 'Pasos'),
  reward: L('פרס', 'Reward', 'Recompensa'),
  level: L('רמה {n}', 'Level {n}', 'Nivel {n}'),
  lv: L('רמה', 'Lv', 'Nv'),
  track: L('לעקוב', 'Track', 'Seguir'),
  tracked: L('במעקב', 'Tracked', 'Siguiendo'),
  minimise: L('למזער במעקב', 'Minimise in tracker', 'Minimizar en el panel'),
  restore: L('להציג במעקב', 'Show in tracker', 'Mostrar en el panel'),
  minimised: L('ממוזערת', 'Minimised', 'Minimizada'),
  back: L('חזרה', 'Back', 'Volver'),
  close: L('סגירה', 'Close', 'Cerrar'),
  here: L('כאן', 'here', 'aquí'),
  job: L('משימת מקצוע', 'Job quest', 'Misión de clase'),
  complete: L('הושלם', 'Complete', 'Completado'),
  haveAll: L('כבר יש לך', 'You already have', 'Ya tienes'), // (the cap: "You already have 20/20 Harpy Feather")
  keeps: L('מזכרות', 'Keepsakes', 'Recuerdos'), // (Roy 05.12, side quests, campaign only: sidequests.js)
  noKeeps: L('עוד אין מזכרות. משימות הצד משאירות אותן, ונשמרות לתמיד.', 'No keepsakes yet. Side quests leave them, and they are kept forever.', 'Aún no hay recuerdos. Las misiones secundarias los dejan, y se guardan para siempre.'),
  keep: L('מזכרת', 'Keepsake', 'Recuerdo'),
  song: L('מתוך השיר', 'From the song', 'De la canción'),
  titles: L('תארים', 'Titles', 'Títulos'),
  noTitles: L('עוד אין תארים.', 'No titles yet.', 'Aún no hay títulos.'),
  title1: L('תואר', 'Title', 'Título'),
  wear: L('לשאת את התואר', 'Wear this title', 'Llevar este título'),
  worn: L('נישא עכשיו', 'Worn now', 'Llevado ahora'),
  unwear: L('בלי תואר', 'No title', 'Sin título'),
  dirs: { he: ['צפון', 'צפון־מזרח', 'מזרח', 'דרום־מזרח', 'דרום', 'דרום־מערב', 'מערב', 'צפון־מערב'], en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], es: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] },
};
const fmt = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const tx = (o) => esc(t(o));
const sfx = (n) => { try { audio.sfxPlay(n); } catch { /* audio not started */ } };
const byId = (id) => QUESTS.find((q) => q.id === id) || null;
const P = (id) => T.PLACES[id];

// ------------------------------------------------------------------------------------------------- who and where
// a giver or a person to talk to: the villager's own name when she is about, else her trade ("the Smith"), or a named person
// of the online halls (NAMES[role]: Chiron, Hippolyta, ...)
function personName(g, who) {
  if (!who) return null;
  const n = g.quests?.npcFor?.(who);
  if (n?.name) return n.name;
  if (NAMES[who.role]?.n) return NAMES[who.role].n;
  const A = ARCHETYPES[who.role];
  if (A?.title) { const he = A.title[0].trim(), en = A.title[1].trim(); return L(he, en.charAt(0).toUpperCase() + en.slice(1)); }
  const r = String(who.role || ''); return r ? r.charAt(0).toUpperCase() + r.slice(1) : null;
}
const placeName = (id) => (P(id)?.name ? P(id).name : null);
// the nearest named place to a point (a town, a landmark, a hall)
function nearestPlace(x, z) {
  let best = null, bd = Infinity;
  for (const p of T.placeList || []) {
    if (p.x == null || p.kind === 'sea' || !p.name) continue;
    const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; }
  }
  return best;
}
// "320 m NE" from where she stands
function bearing(g, x, z) {
  const p = g.player?.pos; if (!p) return '';
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  if (d < 25) return t(QX.here);
  const a = Math.atan2(dx, -dz), i = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8; // north is -z on the map
  const dirs = QX.dirs[LANG] || QX.dirs.en, m = d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 50) * 50 + ' m';
  return `${m} ${dirs[i]}`;
}
// where a running quest sends her now: the person (a delivery, the way back) or the place, and how far
function whereNow(g, q) {
  const Qs = g.quests, s = Qs.step(q); if (!s) return null;
  let who = null, place = null;
  if (s.k === 'talk') { who = personName(g, s.who); place = placeName(s.who.place); }
  else if (s.k === 'return') { const st = Qs.act[q.id]; who = st?.giver || personName(g, q.giver); place = placeName(q.giver.place); }
  else if (s.at && P(s.at)) place = placeName(s.at);
  else if (s.from === 'prev') { const i = q.steps.indexOf(s); for (let j = i - 1; j >= 0 && !place; j--) if (q.steps[j].at) place = placeName(q.steps[j].at); }
  let tg = null; try { tg = Qs.targetOf(q); } catch { tg = null; }
  if (!place && tg) place = nearestPlace(tg.x, tg.z)?.name || null;
  const far = tg && !tg.inside ? bearing(g, tg.x, tg.z) : tg?.inside ? t(QX.here) : '';
  return { who, place, far };
}

// ------------------------------------------------------------------------------------------------- what can start now
const JOB_KEY = { war: 'warrior', arc: 'archer', rog: 'rogue', mag: 'mage' };
const jobOfQuest = (q) => { const m = /^q_(?:job|ult|oath)_(war|arc|rog|mag)/.exec(q.id); return m ? JOB_KEY[m[1]] : /^q_arrows_/.test(q.id) ? 'archer' : null; };
const tierOfQuest = (q) => q.tier || +(/^q_(?:job|ult)_\w{3}_(\d)/.exec(q.id)?.[1] || 0);
// BETA ONLINE JOBS: the jobs' quests are begun by their people (jobplaces.js, js/online/jobs/*), never by the quest table's
// own offer, so "could she start it now" is read from the same rules those people use. A module can answer for a quest of
// its own (g.questAvail[id] = (q) => bool); a quest no rule knows is left out rather than promised
function jobAvailable(g, q) {
  const Qs = g.quests, J = g.jobs, H = g.hero, jq = g.jobQuests;
  if (!H || Qs.act[q.id] || Qs.done.has(q.id) || !(q.after || []).every((a) => Qs.done.has(a))) return false;
  const own = g.questAvail?.[q.id]; if (own) return !!own(q);
  if (!J) return false;
  const lv = H.level, job = jobOfQuest(q), tier = tierOfQuest(q);
  if (q.id === 'q_four_paths') return true; // (Chiron begins it the first time she talks to him)
  if (q.first) return !J.active && lv >= 10 && !jq?.firstActive?.();
  if (q.herald) return !!g.heraldRoad?.eligible?.();
  if (q.id === 'q_second_oath') return (g.flags?.secondOath | 0) >= 1 && !!J.active && !J.second;
  const m = /^q_oath_(\w+)$/.exec(q.id); if (m) return !!jq?.trialOpen?.(m[1]);
  if (q.id === 'q_arrows_scythian') return J.active === 'archer' && lv >= 30;
  if (lv < q.lvl || !job || J.active !== job) return false;
  if (q.path && tier > 2 && J.path && J.path !== q.path) return false;
  if (q.ult) return (J.tier || 1) >= tier && !H.skills?.includes?.(q.ult) && (!q.path || !J.path || J.path === q.path);
  if (tier >= 2 && /^q_job_/.test(q.id)) { const nt = J.nextTier?.(); return !!nt && nt.tier === tier; }
  return false;
}
function availableNow(g) {
  const Qs = g.quests, H = g.hero; if (!Qs || !H) return [];
  const out = [];
  for (const q of QUESTS) {
    if (Qs.act[q.id] || Qs.done.has(q.id)) continue;
    let ok = false, at = null;
    if (q.jobs) ok = jobAvailable(g, q);
    else if (q.ext) { const o = Qs.storyOpen?.() && (H.gateLevel ?? H.level) >= q.lvl ? Qs.extOffer?.[q.id]?.() : null; if (o) { ok = true; at = o; } } // (giants.js: the giants themselves)
    else ok = Qs.available(q);
    if (!ok) continue;
    const who = (q.face && NAMES[q.face]?.n) || personName(g, q.giver), pl = P(q.giver?.place), npc = Qs.npcFor?.(q.giver); // (q.face: a side quest's story person, sidequests.js)
    const spot = npc?.pos && !npc.hidden ? npc.pos : at || (pl?.x != null ? pl : null);
    out.push({ id: q.id, q, title: q.title, lvl: q.lvl, who, place: pl?.name || (at ? nearestPlace(at.x, at.z)?.name : null) || null, far: spot ? bearing(g, spot.x, spot.z) : '', job: !!q.jobs });
  }
  return out.sort((a, b) => (a.lvl - b.lvl) || String(t(a.title)).localeCompare(String(t(b.title))));
}
function activeNow(g) {
  const Qs = g.quests; if (!Qs) return [];
  const out = [];
  for (const id of Object.keys(Qs.act)) {
    const q = byId(id); if (!q) continue;
    out.push({ id, q, title: q.title, text: Qs.stepText(q), progress: Qs.progressOf(q), where: whereNow(g, q), tracked: Qs.follow && Qs.tracked === id, job: !!q.jobs, ready: Qs.step(q)?.k === 'return' });
  }
  return out.sort((a, b) => (b.tracked - a.tracked));
}
// Roy 05.12 (side quests, campaign only): the keepsakes and titles as rows (ids 'k:<keepsake>' / 't:<title key>'); null without g.side
function sideNow(g) {
  const S = !isOnline() && g.side; if (!S) return null;
  const k = S.keeps(), ti = S.titles();
  return { n: k.n, of: k.of, k: k.have.map((x) => ({ ...x, id: 'k:' + x.id, k: true })), t: ti.list.map((x) => ({ ...x, id: 't:' + x.key })) };
}
const withIcons = (rv) => (rv ? { ...rv, items: (rv.items || []).map((it) => ({ ...it, icon: iconFor(it.id) })) } : rv);

// ------------------------------------------------------------------------------------------------- the window
export function installQuestLog(g, ui) {
  let el = null, win = null, sel = null, phoneDet = false, sig = '', timer = 0, onKey = null, held = false;
  const onUp = () => { held = false; };
  const K = ui.kit;
  const canOpen = () => g.state === 'play' && !g.cutscene && !!g.quests && !document.getElementById('pause');
  const W = {
    get isOpen() { return !!el; },
    toggle() { if (el) W.close(); else if (canOpen()) W.open(); },
    open(id) {
      if (id === 'keep') { const k = g.side?.keeps?.().have?.[0]; id = k ? 'k:' + k.id : null; } // (the shelf at home: sidequests.js)
      if (id) { sel = id; phoneDet = true; }
      if (el) { win.front(); render(true); return; }
      el = document.createElement('div');
      el.id = 'questlog'; el.className = 'win qlwin'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-labelledby', 'qlttl');
      (document.getElementById('ui') || document.body).appendChild(el);
      // the frame once (its head is the drag handle); render() fills the head's words, the list and the quest picked
      el.innerHTML = `<div class="whead"><h2 id="qlttl" class="ribbon"><span></span></h2><span class="kk"></span>
          <button type="button" class="qlbtn qlshowtk" data-a="showtk" hidden></button>
          <button type="button" class="mt x" data-a="close">${K.ico('close', 2)}</button></div>
        <div class="qlbody"><div class="qllist scrolly"></div><div class="qldet scrolly" aria-live="polite"></div></div>`;
      el.querySelector('[data-a=close]').onclick = () => W.close();
      // Roy 30.10: the quest list closed with its X comes back from here
      el.querySelector('[data-a=showtk]').onclick = () => { ui.showTracker?.(); sfx('ui'); render(true); };
      el.addEventListener('pointerdown', () => { held = true; }, true);
      addEventListener('pointerup', onUp, true); addEventListener('pointercancel', onUp, true);
      render(true);
      win = makeDraggable(el, { id: 'questlog', handle: el.querySelector('.whead') });
      if (!win.restore()) win.center();
      sfx('inv_open');
      onKey = (e) => { if (e.key === 'Escape' && el && frontmost()?.id === 'questlog' && !document.getElementById('pause')) { e.preventDefault(); e.stopPropagation(); W.close(); } };
      window.addEventListener('keydown', onKey, true);
      timer = setInterval(() => render(false), 700); // (counts and distances move while it is open: it never pauses the game)
      setTimeout(() => el?.querySelector('.qlrow.sel, .qlrow')?.focus({ preventScroll: true }), 30);
      ui.tip?.('questlog', L('כל משימה שרצה עכשיו, וכל משימה שאפשר להתחיל, עם המקום שלה. בחרי אחת כדי לראות הכל.', 'Every quest under way, and every quest you can start, with where to go. Pick one to see all of it.', 'Cada misión en curso y cada una que puedes empezar, con a dónde ir. Elige una para verla entera.'));
    },
    close() {
      if (!el) return;
      sfx('inv_close'); clearInterval(timer); window.removeEventListener('keydown', onKey, true); removeEventListener('pointerup', onUp, true); removeEventListener('pointercancel', onUp, true); held = false;
      win.destroy(); el.remove(); el = null; win = null; phoneDet = false;
      document.activeElement?.blur?.();
    },
    refresh: () => el && render(true),
    // (tests) the lists as they stand
    lists: () => ({ active: activeNow(g).map((x) => x.id), available: availableNow(g).map((x) => x.id) }),
  };
  ui.onQuestMinChange = () => W.refresh();
  // Escape through the game's own chain too (main.js: 'pause' -> ui.closeFrontWin), when this is the frontmost window
  const prev = ui.closeFrontWin;
  ui.closeFrontWin = () => { if (el && frontmost()?.id === 'questlog') { W.close(); return true; } return prev ? prev() : false; };

  function render(force) {
    if (!el) return;
    if (g.state !== 'play' || !g.quests || (held && !force)) return; // (never rebuilt under a finger or a pressed button)
    const act = activeNow(g), av = availableNow(g), side = sideNow(g), all = [...act, ...av, ...(side ? [...side.k, ...side.t] : [])];
    // a quest done drops its fold (the tracker shows it no more)
    const qm = g.flags?.qmin; if (qm) for (const id of Object.keys(qm)) if (g.quests.done.has(id)) delete qm[id];
    if (!sel || !all.some((x) => x.id === sel)) { sel = all[0]?.id || null; if (!sel) phoneDet = false; }
    const sg = g.story?.target?.();
    const sv = !isOnline() && g.story?.view ? g.story.view() : null; // Roy 01.12: the campaign's Story section (story.js view()); none online
    const s2 = JSON.stringify([LANG, sel, phoneDet, sg?.name ? t(sg.name) : '', sv ? [t(sv.name), sv.objective ? t(sv.objective) : '', sv.marked] : 0, act.map((x) => [x.id, t(x.text), x.progress, x.tracked, ui.questMin?.(x.id)]), av.map((x) => x.id), side ? [side.k.length, side.t.map((x) => x.id + x.worn)] : 0, g.hero?.level]); // (distances follow on the next change: a list rebuilt as she walks would slip from under a finger)
    if (!force && s2 === sig) return; sig = s2;
    const focus = el.contains(document.activeElement) ? document.activeElement.dataset.q || document.activeElement.dataset.a || null : null;
    const scroll = el.querySelector('.qllist')?.scrollTop || 0, dscroll = el.querySelector('.qldet')?.scrollTop || 0;
    const key = actionKey('quests');
    const row = (x, kind) => {
      const mn = kind === 'act' && ui.questMin?.(x.id);
      const sub = kind === 'act' ? t(x.text || '') : [x.who ? t(x.who) : '', x.place ? t(x.place) : ''].filter(Boolean).join(', ');
      return `<button type="button" class="qlrow ${kind}${x.id === sel ? ' sel' : ''}${x.tracked ? ' trk' : ''}" data-q="${esc(x.id)}" aria-pressed="${x.id === sel}">
        ${K.ico(kind === 'act' ? (x.tracked ? 'target' : x.ready ? 'qmark' : 'qmark-dim') : 'quest', 2)}
        <span class="qlt"><b>${tx(x.title)}</b><small>${esc(sub)}</small></span>
        ${kind === 'act' ? `${x.progress != null ? `<em dir="ltr">${esc(x.progress)}</em>` : ''}${mn ? `<i class="qlmin" title="${tx(QX.minimised)}">${tx(QX.minimised)}</i>` : ''}` : `<em class="lv">${tx(QX.lv)} ${esc(x.lvl)}</em>`}
      </button>`;
    };
    el.classList.toggle('det', phoneDet);
    el.querySelector('.whead h2 span').textContent = t(QX.title);
    el.querySelector('.kk').innerHTML = key && key !== '—' ? `<kbd>${esc(key)}</kbd>` : '';
    const xb = el.querySelector('[data-a=close]'); xb.setAttribute('aria-label', t(QX.close)); xb.title = t(QX.close);
    const stk = el.querySelector('[data-a=showtk]'); stk.hidden = !ui.trackerShut?.(); stk.textContent = t(QX.showTk);
    el.querySelector('.qllist').innerHTML = `${storySec(sv)}
          ${sg?.name ? `<div class="qlstory">${K.ico('star', 2)}<span><b>${tx(QX.story)}</b> ${tx(sg.name)}</span></div>` : ''}
          <h3 class="qlh">${tx(QX.active)}<span dir="ltr">${act.length}</span></h3>
          ${act.length ? act.map((x) => row(x, 'act')).join('') : `<p class="qlnone">${tx(QX.noActive)}</p>`}
          <h3 class="qlh">${tx(QX.avail)}<span dir="ltr">${av.length}</span></h3>
          ${av.length ? av.map((x) => row(x, 'av')).join('') : `<p class="qlnone">${tx(QX.noAvail)}</p>`}${side ? sideRows(side) : ''}`;
    const sx = side && [...side.k, ...side.t].find((x) => x.id === sel);
    el.querySelector('.qldet').innerHTML = sx ? sideDetail(sx) : detail(act.find((x) => x.id === sel), av.find((x) => x.id === sel));
    for (const b of el.querySelectorAll('.qlrow')) b.onclick = () => { sel = b.dataset.q; phoneDet = true; sfx('ui'); render(true); el?.querySelector('.qldet')?.scrollTo?.(0, 0); if (matchMedia('(max-width: 640px)').matches) el?.querySelector('[data-a=back]')?.focus({ preventScroll: true }); };
    const bk = el.querySelector('[data-a=back]'); if (bk) bk.onclick = () => { phoneDet = false; sfx('ui'); render(true); el?.querySelector(`.qlrow[data-q="${CSS.escape(sel || '')}"]`)?.focus({ preventScroll: true }); };
    const tr = el.querySelector('[data-a=track]'); if (tr) tr.onclick = () => { if (ui.onTrackPick?.(sel, 'step')) sfx('ui'); render(true); };
    const wr = el.querySelector('[data-a=wear]'); if (wr) wr.onclick = () => { if (g.side?.wear?.(wr.dataset.t || null)) sfx('ui'); render(true); }; // (a title: sidequests.js)
    const mn = el.querySelector('[data-a=min]'); if (mn) mn.onclick = () => { ui.setQuestMin?.(sel, !ui.questMin?.(sel)); sfx('ui'); render(true); };
    el.querySelector('.qllist').scrollTop = scroll; el.querySelector('.qldet').scrollTop = dscroll;
    if (focus) (el.querySelector(`[data-q="${CSS.escape(focus)}"]`) || el.querySelector(`[data-a="${CSS.escape(focus)}"]`))?.focus({ preventScroll: true });
    win?.clamp?.();
  }
  // Roy 01.12 ("after chapter 3 it's not clear what to do"): on top, the story's own task: the chapter, what to do now in
  // plain words (the HUD's objective), and how the way is shown. The quests' lists below are as they were.
  function storySec(s) {
    if (!s) return '';
    return `<div class="qlsec"><h3 class="qlsech">${tx(UI.storySec)}</h3><div class="qlsbody"><b class="qlsch">${K.ico('star', 2)}<span>${tx(s.name)}</span></b>
      <p class="qlsnow"><em>${tx(UI.storyNow)}</em> ${tx(s.objective || UI.storyOn)}</p>${s.marked ? `<p class="qlshint">${tx(UI.storyMark)}</p>` : ''}</div></div>`;
  }
  // Roy 05.12 (side quests, campaign only): the keepsakes and the titles (sidequests.js keeps() / titles()), under the quests
  function sideRows(s) {
    const row = (x) => `<button type="button" class="qlrow av${x.id === sel ? ' sel' : ''}" data-q="${esc(x.id)}" aria-pressed="${x.id === sel}">
        ${K.ico(x.k ? 'scroll' : 'star', 2)}<span class="qlt"><b>${tx(x.name)}</b>${x.worn ? `<small>${tx(QX.worn)}</small>` : ''}</span></button>`;
    return `<h3 class="qlh">${tx(QX.keeps)}<span dir="ltr">${esc(s.n)} / ${esc(s.of)}</span></h3>
      ${s.k.length ? s.k.map(row).join('') : `<p class="qlnone">${tx(QX.noKeeps)}</p>`}
      <h3 class="qlh">${tx(QX.titles)}<span dir="ltr">${s.t.length}</span></h3>
      ${s.t.length ? s.t.map(row).join('') : `<p class="qlnone">${tx(QX.noTitles)}</p>`}`;
  }
  function sideDetail(x) {
    const backBtn = `<button type="button" class="qlback" data-a="back"><span aria-hidden="true">←</span><span>${tx(QX.back)}</span></button>`;
    if (x.k) {
      const lines = (x.lines || []).map((l) => `<p class="qloffer"><i>${tx(l)}</i></p>`).join('');
      return `${backBtn}<div class="qlkick">${tx(QX.keep)}</div><h3 class="qltitle">${tx(x.name)}</h3>
        ${x.text ? `<p class="qloffer">${tx(x.text)}</p>` : ''}${lines ? `<h4>${tx(QX.song)}</h4>${lines}` : ''}`;
    }
    return `${backBtn}<div class="qlkick">${tx(QX.title1)}</div><h3 class="qltitle">${tx(x.name)}</h3>
      <div class="qlbtns">${x.worn ? `<button type="button" class="qlbtn" data-a="wear" data-t="">${K.ico('close', 2)}<span>${tx(QX.unwear)}</span></button>`
        : `<button type="button" class="qlbtn" data-a="wear" data-t="${esc(x.key)}">${K.ico('star', 2)}<span>${tx(QX.wear)}</span></button>`}</div>`;
  }
  function detail(a, v) {
    const backBtn = `<button type="button" class="qlback" data-a="back"><span aria-hidden="true">←</span><span>${tx(QX.back)}</span></button>`; // (← at the left in every language, Roy 31.10)
    if (!a && !v) return `${backBtn}<p class="qlnone">${tx(QX.pick)}</p>`;
    const Qs = g.quests, q = (a || v).q;
    const rv = withIcons(Qs.rewardView(q));
    const rew = rv && (rv.exp || rv.items?.length || rv.text) ? `<div class="qlrew"><h4>${tx(QX.reward)}</h4><div class="chips">${K.rewardHtml(rv)}</div></div>` : '';
    if (a) {
      const steps = Qs.stepsOf(q), w = a.where, mn = ui.questMin?.(a.id);
      const whereLine = w && (w.who || w.place || w.far) ? `<p class="qlwhere">${K.ico('compass', 2)}<span><b>${tx(QX.where)}:</b> ${[w.who ? t(w.who) : '', w.place ? t(w.place) : ''].filter(Boolean).map(esc).join(', ')}${w.far ? ` · <em dir="auto">${esc(w.far)}</em>` : ''}</span></p>` : '';
      const giver = Qs.act[a.id]?.giver || personName(g, q.giver), gp = placeName(q.giver?.place);
      return `${backBtn}<div class="qlkick">${tx(QX.active)}${a.job ? ` · ${tx(QX.job)}` : ''}</div><h3 class="qltitle">${tx(q.title)}</h3>
        ${whereLine}
        ${giver ? `<p class="qlgiver"><span>${tx(QX.giver)}:</span> <b>${tx(giver)}</b>${gp ? `, ${tx(gp)}` : ''}</p>` : ''}
        ${q.offer ? `<p class="qloffer">${tx(q.offer)}</p>` : ''}
        <h4>${tx(QX.steps)}</h4>
        <ol class="qlsteps">${steps.map((s) => `<li class="${s.done ? 'ok' : s.cur ? 'cur' : 'next'}${s.started && !s.done ? ' go' : ''}"><i aria-hidden="true"></i><span>${tx(s.text)}</span>${s.progress != null && !s.done ? `<em dir="ltr">${esc(s.progress)}</em>` : ''}</li>`).join('')}</ol>
        ${rew}
        <div class="qlbtns"><button type="button" class="qlbtn" data-a="track"${a.tracked ? ' disabled' : ''}>${K.ico('target', 2)}<span>${tx(a.tracked ? QX.tracked : QX.track)}</span></button>
          <button type="button" class="qlbtn" data-a="min" aria-pressed="${!!mn}">${K.ico(mn ? 'scroll' : 'chevrons', 2)}<span>${tx(mn ? QX.restore : QX.minimise)}</span></button></div>`;
    }
    const who = v.who ? t(v.who) : '', pl = v.place ? t(v.place) : '';
    return `${backBtn}<div class="qlkick">${tx(QX.avail)}${v.job ? ` · ${tx(QX.job)}` : ''}</div><h3 class="qltitle">${tx(q.title)}</h3>
      <p class="qlwhere">${K.ico('quest', 2)}<span>${esc(fmt(t(QX.start), { who: [who, pl].filter(Boolean).join(', ') || '?' }))}${v.far ? ` · <em dir="auto">${esc(v.far)}</em>` : ''}</span></p>
      <p class="qllv">${K.ico('star', 2)}<span>${esc(reqWord(q.lvl) ? t(reqWord(q.lvl)) : fmt(t(QX.level), { n: q.lvl }))}</span></p>
      ${q.offer ? `<p class="qloffer">${tx(q.offer)}</p>` : ''}
      <h4>${tx(QX.steps)}</h4>
      <ol class="qlsteps">${q.steps.map((s) => `<li class="next"><i aria-hidden="true"></i><span>${tx(s.k === 'return' ? L(`לחזור אל ${who}`, `Return to ${who}`, `Volver con ${who}`) : s.text)}</span>${s.n > 1 && (s.k === 'kill' || s.k === 'collect') ? `<em dir="ltr">0/${esc(s.n)}</em>` : ''}</li>`).join('')}</ol>
      ${rew}`;
  }
  g.questLog = W;
  installBanner(g, ui);
  return W;
}

// ------------------------------------------------------------------------------------------------- the progress banner
let BEST = null; // the bestiary's names (bestiary.js), loaded once
import('./bestiary.js').then((m) => { BEST = m.BESTIARY; }).catch(() => {});
function foeName(type, s) {
  const b = BEST?.[type]?.name; if (b) return b;
  return s?.text || L(type, type);
}
let banner = null;
export const questBanner = () => banner;
export function installBanner(g, ui) {
  if (banner) { banner.g = g; return banner; }
  const el = document.createElement('div');
  el.id = 'qbanner'; el.className = 'hidden'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = '<div class="qb-card"><span class="qb-ic" aria-hidden="true"></span><span class="qb-pre"></span><span class="qb-n" dir="ltr"></span><span class="qb-txt"><b class="qb-name"></b><small class="qb-q"></small></span></div>';
  (document.getElementById('ui') || document.body).appendChild(el);
  const B = banner = { g, el, key: null, t1: 0, t2: 0, last: null };
  // show "n/N name" (the same quest's step: updated in place, the timer starts again)
  B.show = ({ key, n, of, name, quest, icon, done }) => {
    const card = el.querySelector('.qb-card'), same = B.key === key && !el.classList.contains('hidden') && !el.classList.contains('out');
    B.key = key; B.last = { n, of, name: t(name), quest: t(quest), done: !!done };
    el.querySelector('.qb-n').textContent = `${n}/${of}`;
    el.querySelector('.qb-name').textContent = t(name);
    el.querySelector('.qb-q').textContent = done ? `${t(QX.complete)} · ${t(quest)}` : t(quest);
    const ic = el.querySelector('.qb-ic');
    if (!same) { ic.style.backgroundImage = ''; ic.className = 'qb-ic' + (icon ? '' : ' foe'); }
    if (icon) Promise.resolve(icon).then((u) => { if (u && B.key === key) ic.style.backgroundImage = `url('${u}')`; }).catch(() => {});
    el.classList.toggle('done', !!done); el.classList.remove('full');
    el.classList.remove('hidden', 'out');
    card.classList.remove('bump'); void card.offsetWidth; card.classList.add('bump');
    clearTimeout(B.t1); clearTimeout(B.t2);
    B.t1 = setTimeout(() => { el.classList.add('out'); B.t2 = setTimeout(() => { el.classList.add('hidden'); el.classList.remove('out'); B.key = null; }, 520); }, done ? 2600 : 2000);
  };
  // the cap (questitems.js): "You already have 15/15 Great Feather" over the quest's name, the same plate with a quieter edge
  B.full = ({ key, n, of, name, quest, icon }) => {
    B.show({ key: 'full:' + key, n, of, name, quest, icon, done: false });
    el.classList.add('full'); el.querySelector('.qb-pre').textContent = t(QX.haveAll);
    B.last.full = true; B.last.text = `${t(QX.haveAll)} ${n}/${of} ${t(name)}`;
  };
  B.hide = () => { clearTimeout(B.t1); clearTimeout(B.t2); el.classList.add('hidden'); el.classList.remove('out'); B.key = null; };
  wrapQuests();
  return B;
}
// the collect steps' counts as last shown, so a pickup shows only when the count went up (and an item already in the
// satchel when the quest was taken does not)
const seen = new Map();
function wrapQuests() {
  const Pr = Quests.prototype; if (Pr._qlWrapped) return; Pr._qlWrapped = true;
  const onItem = Pr.onItem, onKill = Pr.onKill, accept = Pr.accept, advance = Pr.advance;
  // a step entered with items already in hand: that count is where the banner starts from
  const note = (Qs, q) => { const st = Qs.act[q.id]; if (!st) return; for (const i of Qs.countSteps(q)) { const s = q.steps[i]; if (s?.k === 'collect' && Qs.g.hero) seen.set(q.id + ':' + i, Math.min(s.n, Qs.g.hero.count(s.item))); } };
  Pr.accept = function (q, npc) { const r = accept.call(this, q, npc); try { note(this, q); } catch { /* */ } return r; };
  Pr.advance = function (q) { const r = advance.call(this, q); try { note(this, q); } catch { /* */ } return r; };
  Pr.onItem = function (id) {
    const pre = [];
    try {
      for (const qid of Object.keys(this.act)) { const q = byId(qid); for (const i of this.countSteps(q)) { const s = q.steps[i]; if (s?.k === 'collect' && s.item === id && s.n > 1) pre.push({ q, s, i, was: seen.get(q.id + ':' + i) }); } }
    } catch { /* */ }
    const r = onItem.call(this, id);
    try { for (const x of pre) report(this, x, 'item'); } catch (e) { console.warn('questlog banner', e); }
    return r;
  };
  Pr.onKill = function (e) {
    const pre = [];
    try {
      for (const qid of Object.keys(this.act)) { const q = byId(qid); for (const i of this.countSteps(q)) { const s = q.steps[i]; if (s?.k === 'kill' && s.n > 1) pre.push({ q, s, i, n: this.countOf(q, i) }); } }
    } catch { /* */ }
    const r = onKill.call(this, e);
    try { for (const x of pre) report(this, x, 'kill', e); } catch (err) { console.warn('questlog banner', err); }
    return r;
  };
}
function report(Qs, x, kind, e) {
  const B = banner; if (!B || B.g.quests !== Qs) return;
  const { q, s, i } = x, st = Qs.act[q.id], moved = !st || i < st.s; // (an objective ahead counts too, Roy 11.11: not moved past)
  const key = q.id + ':' + i;
  if (kind === 'item') {
    const have = moved ? s.n : Math.min(s.n, Qs.g.hero.count(s.item));
    const was = x.was ?? 0; seen.set(key, have);
    if (!moved && have <= was) return;
    B.show({ key, n: have, of: s.n, name: ITEMS[s.item]?.name || s.text, quest: q.title, icon: iconFor(s.item), done: moved || have >= s.n });
  } else {
    const n = moved ? s.n : Qs.countOf(q, i); if (!moved && n <= x.n) return;
    B.show({ key, n, of: s.n, name: foeName(e?.type, s), quest: q.title, icon: null, done: moved || n >= s.n });
  }
}
