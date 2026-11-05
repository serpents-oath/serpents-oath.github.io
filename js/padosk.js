// The controller's on-screen keyboard (Roy 05.11, the controller pass: "the chat, at least quick messages or an on-screen
// keyboard"), campaign and online. Opened by gamepad.js when A is pressed on a text field (a character's name, a search, the
// chat line) or when the chat line opens while the controller is the device in use. Laid out left to right in every
// language (only the Hebrew letters themselves are Hebrew); nothing here reads the pad:
//   the keys       letters of the chosen alphabet (Hebrew / English / Spanish), digits and a few marks, Shift, Space,
//                  Backspace, the alphabet switch, and Done (Send on the chat line)
//   quick lines    on the chat line, a row of ready messages ("Hello!", "Thanks!", "Follow me" ...): A sends one at once
//   the pad        (gamepad.js) D-pad / stick choose a key, A types it, X backspace, Y space, LB / RB the alphabet,
//                  Menu Done / Send, B closes (the chat line too)
// What it types goes into the field itself (its value, an 'input' event: the field's own checks run as for typing), at its
// end, never past its maxlength. Send on the chat line is the chat's own Enter (online/chat.js); Done hands the focus back.
import { t, LANG } from './i18n.js';
import { glyph } from './padui.js';

const X3 = (he, en, es) => ({ he, en, es });
export const OSK_TEXT = {
  title: X3('מקלדת', 'Keyboard', 'Teclado'), done: X3('סיום', 'Done', 'Listo'), send: X3('שליחה', 'Send', 'Enviar'),
  space: X3('רווח', 'Space', 'Espacio'), back: X3('מחיקה', 'Delete', 'Borrar'), shift: X3('אותיות גדולות', 'Shift', 'Mayús'),
  quick: X3('הודעות מהירות', 'Quick messages', 'Mensajes rápidos'), close: X3('סגירה', 'Close', 'Cerrar'),
  hint: X3('{A} הקלדה · {X} מחיקה · {Y} רווח · {LB}/{RB} שפה · {Menu} סיום · {B} סגירה', '{A} type · {X} delete · {Y} space · {LB}/{RB} alphabet · {Menu} done · {B} close', '{A} escribir · {X} borrar · {Y} espacio · {LB}/{RB} alfabeto · {Menu} listo · {B} cerrar'),
};
// the ready messages of the chat line (each in the three languages: the player's own is sent)
export const QUICK = [
  X3('שלום!', 'Hello!', '¡Hola!'), X3('תודה!', 'Thanks!', '¡Gracias!'), X3('בואו אחריי', 'Follow me', 'Seguidme'),
  X3('צריך עזרה', 'I need help', 'Necesito ayuda'), X3('מוכן/ה', 'Ready', 'Listo'), X3('רגע, מחכים', 'Wait a moment', 'Un momento'),
  X3('בואו לדאנג׳ן?', 'Dungeon?', '¿Mazmorra?'), X3('משחק טוב!', 'Good game!', '¡Buena partida!'),
];
const ROWS = {
  en: ['1234567890', 'qwertyuiop', 'asdfghjkl\'', 'zxcvbnm,.?'],
  es: ['1234567890', 'qwertyuiop', 'asdfghjklñ', 'zxcvbnm,.?'],
  he: ['1234567890', 'קראטוןםפ-', 'שדגכעיחלךף', 'זסבהנמצתץ.'],
};
const ALPHA = { en: 'ABC', es: 'ABÑ', he: 'אבג' };
const ORDER = ['he', 'en', 'es'];

let box = null, st = null;
export const oskOpen = () => !!box;
export const oskEl = () => box;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const OSK_CSS = `
.padosk{position:fixed;z-index:9200;left:50%;bottom:calc(10px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);width:min(720px,calc(100vw - 16px));box-sizing:border-box;
  direction:ltr;padding:10px 10px 8px;background:linear-gradient(180deg,#2b1a24,#1a0f17);border:3px solid var(--gold,#f6d67a);box-shadow:0 0 0 2px #0d070b,6px 6px 0 rgba(0,0,0,.4);
  color:var(--parch-hi,#f5ecd6);font-family:var(--font-body,sans-serif)}
.padosk .okline{display:flex;align-items:center;gap:8px;margin:0 0 8px;padding:6px 8px;min-height:30px;background:#0d070b;border:2px solid rgba(246,214,122,.45);font:600 18px/1.2 var(--font-body,sans-serif);
  unicode-bidi:plaintext;text-align:start;overflow:hidden;white-space:nowrap}
.padosk .okline .okv{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
.padosk .okline .okv:empty::before{content:attr(data-ph);opacity:.5}
.padosk .okline .okv::after{content:'';display:inline-block;width:2px;height:1em;margin-inline-start:2px;vertical-align:-2px;background:var(--gold,#f6d67a);animation:okblink 1s steps(2) infinite}
@keyframes okblink{50%{opacity:0}}
.padosk .okquick{display:flex;flex-wrap:wrap;gap:5px;margin:0 0 8px}
.padosk .okquick button{flex:1 1 auto;padding:5px 8px;font:600 14px/1.15 var(--font-body,sans-serif);unicode-bidi:plaintext}
.padosk .okrow{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:5px;margin:0 0 5px}
.padosk .okrow.ctl{grid-template-columns:1.2fr 1.2fr 3.4fr 1.4fr 1.8fr}
.padosk button{box-sizing:border-box;min-width:0;height:38px;padding:0 4px;border:2px solid #0d070b;border-radius:0;background:#4a3540;color:#fff;font:700 18px/1 var(--font-num,sans-serif);cursor:pointer;
  box-shadow:inset 0 -3px 0 rgba(0,0,0,.35)}
.padosk button:hover{background:#5d4450}
.padosk button.okgo{background:#3f7a3f}.padosk button.okon{background:#8a6a2a}
.padosk .okhint{margin:4px 0 0;font:500 12px/1.2 var(--font-body,sans-serif);color:var(--parch-2,#d9caa8);text-align:center;unicode-bidi:plaintext}
@media (max-height:480px){.padosk button{height:30px;font-size:15px}.padosk .okquick{display:none}}
`;
function css() { if (document.getElementById('padosk-css')) return; const s = document.createElement('style'); s.id = 'padosk-css'; s.textContent = OSK_CSS; document.head.appendChild(s); }

const maxOf = (el) => { const m = +el.getAttribute('maxlength'); return m > 0 ? m : 200; };
// the field typed into: a window that redraws itself (the party / guild / friends windows refresh their rows) puts a new one in
// its place, found again by its id, else its name inside the same window
const fieldSel = (el) => el.id ? `#${CSS.escape(el.id)}` : el.name ? `${el.tagName.toLowerCase()}[name="${CSS.escape(el.name)}"]` : '';
function live() {
  if (!st) return null;
  if (st.el.isConnected) return st.el;
  const n = st.sel && ((st.win?.isConnected && st.win.querySelector(st.sel)) || document.querySelector(st.sel));
  if (n && isTextField(n)) st.el = n;
  return st.el.isConnected ? st.el : null;
}
function put(v) {
  const el = live(); if (!el) return;
  el.value = v.slice(0, maxOf(el));
  el.dispatchEvent(new Event('input', { bubbles: true }));
  draw(false);
}
export function oskType(ch) {
  if (!st) return;
  const c = st.shift ? ch.toLocaleUpperCase(st.alpha === 'he' ? 'en' : st.alpha) : ch;
  put((live()?.value || '') + c);
  if (st.shift && st.shiftOnce) { st.shift = false; st.shiftOnce = false; draw(true); }
}
export const oskBack = () => { if (st) put((live()?.value || '').slice(0, -1)); };
export const oskSpace = () => oskType(' ');
export function oskAlpha(d = 1) { if (!st) return; st.alpha = ORDER[(ORDER.indexOf(st.alpha) + d + ORDER.length) % ORDER.length]; draw(true); }
function shift() { if (!st) return; st.shift = !st.shift; st.shiftOnce = st.shift; draw(true); }

// rebuild the keys (keep: the key the focus was on, by its place in the grid)
function draw(keys = true) {
  if (!box || !st) return;
  live(); const v = box.querySelector('.okv'); v.textContent = st.el.type === 'password' ? '•'.repeat((st.el.value || '').length) : st.el.value || ''; v.dataset.ph = st.el.placeholder || '';
  if (!keys) return;
  const at = box.querySelector('button:focus')?.dataset.at;
  const rows = ROWS[st.alpha] || ROWS.en;
  box.querySelector('.okkeys').innerHTML = rows.map((r, ri) => `<div class="okrow">${[...r].map((c, ci) => `<button type="button" data-k="${esc(c)}" data-at="${ri},${ci}">${esc(st.shift ? c.toLocaleUpperCase(st.alpha === 'he' ? 'en' : st.alpha) : c)}</button>`).join('')}</div>`).join('')
    + `<div class="okrow ctl"><button type="button" class="okshift${st.shift ? ' okon' : ''}" data-a="shift" data-at="9,0" aria-label="${esc(t(OSK_TEXT.shift))}">⇧</button>`
    + `<button type="button" data-a="alpha" data-at="9,1">${esc(ALPHA[ORDER[(ORDER.indexOf(st.alpha) + 1) % ORDER.length]])}</button>`
    + `<button type="button" data-a="space" data-at="9,2">${esc(t(OSK_TEXT.space))}</button>`
    + `<button type="button" data-a="back" data-at="9,3" aria-label="${esc(t(OSK_TEXT.back))}">⌫</button>`
    + `<button type="button" class="okgo" data-a="done" data-at="9,4">${esc(t(st.send ? OSK_TEXT.send : OSK_TEXT.done))}</button></div>`;
  box.querySelectorAll('.okkeys button').forEach((b) => { b.onclick = () => {
    const a = b.dataset.a;
    if (!a) oskType(b.dataset.k); else if (a === 'shift') shift(); else if (a === 'alpha') oskAlpha(1); else if (a === 'space') oskSpace(); else if (a === 'back') oskBack(); else if (a === 'done') oskDone();
  }; });
  (at && box.querySelector(`.okkeys [data-at="${at}"]`) || box.querySelector('.okkeys button[data-at="1,0"]'))?.focus({ preventScroll: true });
}

// target: the text field; send: what Send does (the chat line: the chat's Enter), else Done just closes; quick: the ready lines
export function openOsk(target, { send = null, quick = false, onClose = null } = {}) {
  if (!target) return false;
  if (box) closeOsk(false);
  css();
  st = { el: target, sel: fieldSel(target), win: target.closest('.win, [role="dialog"], .overlay'), send, onClose, shift: false, shiftOnce: false, alpha: LANG === 'he' ? 'he' : LANG === 'es' ? 'es' : 'en' };
  box = document.createElement('div'); box.className = 'padosk'; box.id = 'padosk'; box.dir = 'ltr';
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', t(OSK_TEXT.title));
  box.innerHTML = `<div class="okline"><span class="okv" dir="auto"></span></div>${quick ? `<div class="okquick" role="group" aria-label="${esc(t(OSK_TEXT.quick))}">${QUICK.map((q, i) => `<button type="button" data-q="${i}">${esc(t(q))}</button>`).join('')}</div>` : ''}<div class="okkeys"></div><p class="okhint">${esc(t(OSK_TEXT.hint).replace(/\{(\w+)\}/g, (_, b) => glyph(b)))}</p>`;
  document.body.appendChild(box);
  box.querySelectorAll('.okquick button').forEach((b) => { b.onclick = () => { put(t(QUICK[+b.dataset.q])); oskDone(); }; });
  draw(true);
  return true;
}
// Done / Send (Menu, or the green key)
export function oskDone() {
  if (!st) return;
  const { send } = st, el = live() || st.el;
  closeOsk(!send);
  if (send) send(el);
}
// B: put it away (refocus: hand the focus back to the field, else leave it)
export function closeOsk(refocus = true) {
  if (!box) return;
  const el = live(), s = st, b = box; box = null; st = null; b.remove();
  if (refocus && el) el.focus({ preventScroll: true });
  try { s?.onClose?.(); } catch (e) { console.warn('osk', e); }
}
// a text field the keyboard types into
export const isTextField = (el) => !!el && ((el.tagName === 'INPUT' && /^(text|search|password|email|url|tel|)$/.test(el.type || '')) || el.tagName === 'TEXTAREA') && !el.disabled && !el.readOnly;
