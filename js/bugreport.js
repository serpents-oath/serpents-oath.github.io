// "Report a bug" (Roy 26.10: "add an option in the settings: REPORT A BUG. At the end of each day I want a list of
// everything people wrote, and I decide what to fix"). The window: a text box, a kind (optional), a note on what goes with
// the report by itself, Send and Cancel. It opens from the settings window (main.js togglePause, the Game topic) on the
// home screen and in the pause menu, in the campaign and online alike. Sending, the offline queue and the server call are
// js/online/bugreport.js; the server side is server/supabase/migrations/20261026180000_bug_reports.sql.
// Keys: while it is open no key reaches the game or the windows under it (W, A, S, D, digits, M, I... type into the text
// box); Tab / Shift+Tab stay inside it, Esc cancels, Ctrl+Enter sends. What was typed is kept until it is sent, so a
// cancelled report comes back when the window opens again.
import { LANG } from './i18n.js';
import { audio } from './audio.js';
import { input } from './input.js';
import { makeDraggable } from './winmgr.js';
import { BUG, CATEGORIES, createBugReporter, textLength } from './online/bugreport.js';

const sfx = (n) => { try { audio.sfxPlay(n); } catch { /* audio not started */ } };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tr = (o) => (o == null ? '' : typeof o === 'string' ? o : (o[LANG] ?? o.en));
const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const X = (he, en, es) => ({ he, en, es });

// Hebrew without a gender (impersonal and infinitive forms), as the rest of the online UI
export const BUGX = {
  button: X('דיווח על באג', 'Report a bug', 'Informar de un error'),
  title: X('דיווח על באג', 'Report a bug', 'Informar de un error'),
  intro: X('מה קרה, ומה היה רגע לפני? כל פרט עוזר.', 'What happened, and what was going on just before? Every detail helps.', '¿Qué pasó y qué ocurría justo antes? Cualquier detalle ayuda.'),
  textLabel: X('מה קרה?', 'What happened?', '¿Qué pasó?'),
  placeholder: X('למשל: נכנסתי לבית בקורינתוס והמצלמה נתקעה בתוך הקיר.', 'For example: I walked into a house in Corinth and the camera got stuck in the wall.', 'Por ejemplo: entré en una casa de Corinto y la cámara se quedó atascada en la pared.'),
  more: X('עוד {k} תווים לפחות', 'at least {k} more characters', 'faltan al menos {k} caracteres'),
  catLabel: X('סוג', 'Kind', 'Tipo'),
  cats: {
    '': X('לא חובה', 'Optional', 'Opcional'),
    gameplay: X('משחקיות', 'Gameplay', 'Jugabilidad'),
    visual: X('גרפיקה ותצוגה', 'Graphics and display', 'Gráficos'),
    performance: X('ביצועים ואיטיות', 'Performance, slowness', 'Rendimiento'),
    crash: X('קריסה או תקיעה', 'Crash or freeze', 'Cierre o bloqueo'),
    other: X('אחר', 'Other', 'Otro'),
  },
  autoTitle: X('נשלח אוטומטית', 'Sent automatically', 'Se envía automáticamente'),
  auto: X('גרסת המשחק ({build}), מצב המשחק, מערכת ודפדפן, שפה, ואיפה זה קרה: אזור, רמה, מיקום משוער וקצב פריימים. בלי שם, בלי סיסמה ובלי קובץ השמירה.',
    'The game version ({build}), the mode, the system and browser, the language, and where it happened: area, level, rough position and frame rate. No name, no password, no save file.',
    'La versión del juego ({build}), el modo, el sistema y el navegador, el idioma, y dónde pasó: zona, nivel, posición aproximada y FPS. Sin nombre, sin contraseña, sin partida guardada.'),
  autoAccount: X('בנוסף: החשבון המחובר, כדי שאפשר יהיה לחזור לדיווח.', 'Also: the signed-in account, so the report can be followed up.', 'Además: la cuenta conectada, para poder dar seguimiento al informe.'),
  waiting: X('דיווחים שממתינים לחיבור: {n}', 'Reports waiting for a connection: {n}', 'Informes esperando conexión: {n}'),
  keysHint: X('Ctrl+Enter לשליחה · Esc לביטול', 'Ctrl+Enter to send · Esc to cancel', 'Ctrl+Enter para enviar · Esc para cancelar'),
  send: X('שליחה', 'Send', 'Enviar'),
  sending: X('שולחים…', 'Sending…', 'Enviando…'),
  cancel: X('ביטול', 'Cancel', 'Cancelar'),
  close: X('סגירה', 'Close', 'Cerrar'),
  sentTitle: X('תודה!', 'Thank you!', '¡Gracias!'),
  sent: X('הדיווח נשלח (מס׳ {id}). כל דיווח נקרא.', 'Report #{id} was sent. Every report gets read.', 'Se envió el informe n.º {id}. Se leen todos los informes.'),
  sentNoId: X('הדיווח נשלח. כל דיווח נקרא.', 'The report was sent. Every report gets read.', 'Se envió el informe. Se leen todos los informes.'),
  queuedTitle: X('נשמר לשליחה', 'Saved for later', 'Guardado para después'),
  queued: X('אין חיבור כרגע. הדיווח נשמר במכשיר הזה ויישלח לבד בפעם הבאה שיהיה חיבור.', 'No connection right now. The report is saved on this device and will be sent by itself the next time the game is online.', 'Sin conexión ahora. El informe se guardó en este dispositivo y se enviará solo la próxima vez que el juego tenga conexión.'),
  err: {
    TEXT_LENGTH: X(`צריך לכתוב לפחות ${BUG.min} תווים (ועד ${BUG.max}).`, `Write at least ${BUG.min} characters (and at most ${BUG.max}).`, `Escribe al menos ${BUG.min} caracteres (y como máximo ${BUG.max}).`),
    RATE_LIMITED: X('נשלחו הרבה דיווחים בשעה האחרונה. אפשר לנסות שוב מאוחר יותר; הטקסט נשאר כאן.', 'Too many reports in the last hour. Try again later; the text stays here.', 'Demasiados informes en la última hora. Inténtalo más tarde; el texto se queda aquí.'),
    QUEUE_FULL: X('אין חיבור, וגם לא הצלחנו לשמור את הדיווח במכשיר. הטקסט נשאר כאן.', 'No connection, and the report could not be saved on this device. The text stays here.', 'Sin conexión, y no se pudo guardar el informe en este dispositivo. El texto se queda aquí.'),
    other: X('השליחה נכשלה ({code}). הטקסט נשאר כאן, אפשר לנסות שוב.', 'Sending failed ({code}). The text stays here; try again.', 'No se pudo enviar ({code}). El texto se queda aquí; inténtalo de nuevo.'),
  },
};

// frames per second, measured all the time (one tiny callback a frame), so a report says how the game was running
const fpsMeter = { n: 0, t0: 0, fps: null };
function fpsTick(now) {
  if (!fpsMeter.t0) fpsMeter.t0 = now;
  fpsMeter.n++;
  if (now - fpsMeter.t0 >= 2000) { fpsMeter.fps = Math.round(fpsMeter.n * 1000 / (now - fpsMeter.t0)); fpsMeter.n = 0; fpsMeter.t0 = now; }
  requestAnimationFrame(fpsTick);
}
export const currentFps = () => fpsMeter.fps;

// the game's one reporter (made on first use: main.js passes the online client and the mode)
let reporter = null, cfg = null;
export function initBugReports({ client, mode, storage } = {}) {
  cfg = { client, mode };
  reporter = createBugReporter({ client, mode, storage });
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(fpsTick);
  // anything written offline last time goes now (a moment after the start, not in the way of loading), and whenever the
  // browser says the line is back
  setTimeout(() => reporter.flush().catch(() => {}), 3000);
  globalThis.addEventListener?.('online', () => reporter.flush().catch(() => {}));
  return reporter;
}
export const bugReporter = () => reporter;

let open = null, draft = { text: '', category: '' };
export const bugReportOpen = () => !!open?.el.isConnected;
export const closeBugReport = () => open?.close();

// opts: root (#ui), build ('r31', what is stored), version ('1.111126', the label players see; shown with the round),
// launcher, lang, context() -> {area, level, pos, fps, ...}, signedIn (online with a
// session: the note says the account goes too), onClose()
export function openBugReport(opts) {
  if (bugReportOpen()) return open;
  if (!reporter) initBugReports({});
  const prevFocus = document.activeElement;
  const el = document.createElement('div');
  el.id = 'bugrep'; el.className = 'overlay bugov'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'bugrep-h');
  el.innerHTML = `<div class="frame bugframe"><i class="crest" aria-hidden="true"></i>
    <h2 id="bugrep-h">${esc(tr(BUGX.title))}</h2>
    <form class="bugform" novalidate>
      <p class="bugintro" id="bugrep-intro">${esc(tr(BUGX.intro))}</p>
      <label class="buglbl" for="bugrep-text">${esc(tr(BUGX.textLabel))}</label>
      <div class="bugtext"><textarea id="bugrep-text" name="text" dir="auto" rows="6" maxlength="${BUG.max}" spellcheck="true" aria-describedby="bugrep-intro bugrep-count" placeholder="${esc(tr(BUGX.placeholder))}"></textarea></div>
      <div class="bugrow">
        <label class="buglbl" for="bugrep-cat">${esc(tr(BUGX.catLabel))}</label>
        <span class="isel bugsel"><select id="bugrep-cat" name="category">${['', ...CATEGORIES].map((c) => `<option value="${c}">${esc(tr(BUGX.cats[c]))}</option>`).join('')}</select></span>
        <span class="bugcount" id="bugrep-count" aria-live="off"></span>
      </div>
      <fieldset class="volbox bugauto"><legend>${esc(tr(BUGX.autoTitle))}</legend>
        <p>${esc(fmt(tr(BUGX.auto), { build: (opts.version ? `v${opts.version} · ` : '') + (opts.build || '?') }))}${opts.signedIn ? ' ' + esc(tr(BUGX.autoAccount)) : ''}</p>
      </fieldset>
      <p class="bugmsg" role="status" aria-live="polite"></p>
      <p class="bugkeys" aria-hidden="true">${esc(tr(BUGX.keysHint))}</p>
      <div class="pfoot bugfoot"><button type="submit" class="slab" data-a="send">${esc(tr(BUGX.send))}</button><button type="button" class="slab ghost" data-a="cancel">${esc(tr(BUGX.cancel))}</button></div>
    </form>
    <div class="bugdone" hidden><p class="bugdone-h"></p><p class="bugdone-t"></p><div class="pfoot bugfoot one"><button type="button" class="slab" data-a="close">${esc(tr(BUGX.close))}</button></div></div>
  </div>`;
  (opts.root || document.getElementById('ui') || document.body).appendChild(el);
  const $ = (s) => el.querySelector(s);
  // dragall (Roy 19.11: "all the windows in the game can be moved"): a window like the others (winmgr.js), dragged by its title
  const bugWin = makeDraggable($('.bugframe'), { id: 'bugrep', handle: $('#bugrep-h'), layer: el }); bugWin.restore();
  const form = $('form'), ta = $('textarea'), sel = $('select'), msg = $('.bugmsg'), count = $('.bugcount'), sendB = $('[data-a=send]');
  ta.value = draft.text; sel.value = draft.category;
  let busy = false;
  const waiting = reporter.queued();
  if (waiting) { const w = document.createElement('p'); w.className = 'bugwait'; w.textContent = fmt(tr(BUGX.waiting), { n: waiting }); $('.bugauto').after(w); }

  const say = (text, kind = '') => { msg.textContent = text; msg.className = 'bugmsg' + (kind ? ' ' + kind : ''); };
  const recount = () => {
    const n = textLength(ta.value), k = BUG.min - n;
    if (k > 0) count.textContent = fmt(tr(BUGX.more), { k }); else count.innerHTML = `<bdi dir="ltr">${n} / ${BUG.max}</bdi>`; // (left to right in Hebrew too)
    count.classList.toggle('short', k > 0);
    draft.text = ta.value;
  };
  ta.addEventListener('input', () => { recount(); if (msg.classList.contains('bad')) say(''); ta.removeAttribute('aria-invalid'); });
  sel.addEventListener('change', () => { draft.category = sel.value; });
  recount();

  const done = (title, text, kind) => {
    form.hidden = true;
    const d = $('.bugdone'); d.hidden = false; d.className = 'bugdone ' + kind;
    $('.bugdone-h').textContent = title; $('.bugdone-t').textContent = text;
    d.setAttribute('role', 'status');
    $('[data-a=close]').focus({ preventScroll: true });
  };
  async function submit() {
    if (busy || form.hidden) return;
    if (textLength(ta.value) < BUG.min) { say(tr(BUGX.err.TEXT_LENGTH), 'bad'); ta.setAttribute('aria-invalid', 'true'); ta.focus(); sfx('ui'); return; }
    busy = true; sendB.disabled = true; sendB.textContent = tr(BUGX.sending); say('');
    let ctx = null; try { ctx = opts.context?.() || null; } catch { ctx = null; }
    try {
      const r = await reporter.send({ text: ta.value, category: sel.value || null, build: opts.build, launcher: opts.launcher, lang: opts.lang || LANG, context: ctx });
      draft = { text: '', category: '' };
      sfx('equip');
      if (r.status === 'queued') done(tr(BUGX.queuedTitle), tr(BUGX.queued), 'queued');
      else done(tr(BUGX.sentTitle), r.id != null ? fmt(tr(BUGX.sent), { id: r.id }) : tr(BUGX.sentNoId), 'ok');
    } catch (e) {
      const code = e?.code || 'UNEXPECTED';
      say(BUGX.err[code] ? tr(BUGX.err[code]) : fmt(tr(BUGX.err.other), { code }), 'bad');
      if (code === 'TEXT_LENGTH') ta.setAttribute('aria-invalid', 'true');
      sfx('ui');
      ta.focus({ preventScroll: true });
    } finally {
      busy = false; sendB.disabled = false; sendB.textContent = tr(BUGX.send);
    }
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  $('[data-a=cancel]').onclick = () => close();
  $('[data-a=close]').onclick = () => close();

  // the keys: nothing gets past this window (it listens first, on the window, in the capture phase, as keyboard.js does);
  // typing, the list and the buttons still work, since their own handling is the browser's default, not a listener
  const focusables = () => [...el.querySelectorAll('textarea, select, button')].filter((b) => !b.disabled && !b.closest('[hidden]'));
  const onKey = (e) => {
    if (!el.isConnected) return;
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); if (!e.repeat) close(); return; }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!e.repeat) submit(); return; }
    if (e.key === 'Tab') {
      const f = focusables(); if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i < 0 ? 0 : i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      return;
    }
    if (!el.contains(e.target)) { e.preventDefault(); ta.focus(); } // focus lost to the page: back into the window
  };
  const onKeyUp = (e) => { if (!el.isConnected) return; input.keys.delete(e.code); e.stopPropagation(); };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKeyUp, true);

  function close() {
    if (!el.isConnected) return;
    window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onKeyUp, true);
    bugWin.destroy(); el.remove(); open = null; sfx('ui');
    input.keys.clear();
    if (prevFocus && prevFocus.isConnected && prevFocus !== document.body) prevFocus.focus?.({ preventScroll: true });
    opts.onClose?.();
  }
  open = { el, close, submit };
  sfx('ui');
  setTimeout(() => { if (el.isConnected && !el.contains(document.activeElement)) ta.focus({ preventScroll: true }); }, 0);
  return open;
}
