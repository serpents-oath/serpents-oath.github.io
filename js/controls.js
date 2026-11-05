// Control modes (Roy 31.10: "three control modes, a real game option"), campaign and online:
//   mouse     as it always was: blows and the shield turn her toward the cursor (main.js aimPoint), the keys move her
//   keyboard  no mouse at all: every blow goes where she faces (aimPoint gives no point, entities.js Player then keeps her
//             facing), J strikes, L shields, Space rolls, T talks, Q E R X Z the skills, F the ultimate, - and = zoom
//             (the keys' own defaults, keys.js DEFAULTS; the keys window still rebinds any of them)
//   pad       the controller (gamepad.js): turns it on, and the HUD and every hint name its buttons (keys.js setPadLabels)
// Kept in this browser (so_ctl; the controller's own switch, so_pad, follows it), and online also in the character's world
// save (g.flags.ctl, set by whoever picks: the tutorial and Settings), so each character keeps hers. The first time, Elder
// Kleon offers the choice in the tutorial (online/tutorial.js) as a window of three (openCtlPicker); Settings > Controls
// changes it at any time (main.js). The window is laid out left to right in every language (Hebrew too).
import { padOn, setPad, onPadKind, onPadUsed, padActionNames } from './gamepad.js';
import { onPref } from './prefs.js';
import { padLabelSet } from './padui.js';
import { input } from './input.js';
import { setPadLabels } from './keys.js';

const KEY = 'so_ctl';
export const CTL_MODES = ['mouse', 'keyboard', 'pad'];
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
let kb = read() === 'keyboard';
const subs = new Set();
export const ctlMode = () => (padOn() ? 'pad' : kb ? 'keyboard' : 'mouse');
export const ctlChosen = () => CTL_MODES.includes(read());
export const onCtlChange = (fn) => { subs.add(fn); return () => subs.delete(fn); };

// the controller's buttons for the HUD and the hints (gamepad.js PLAY / SHIFT): the standard layout's; the layout in use is
// gamepad.js padActionNames() (Settings > Controls > Controller > Button layout)
export const PAD_LABELS = Object.freeze({
  attack: 'A', dodge: 'B', interact: 'X', block: 'LT', sprint: 'L3', skill0: 'Y', skill1: 'LB', skill2: 'RB', skill3: 'RT', skill4: 'D▶',
  potion0: 'D▲', potion1: 'D▼', whistle: 'D◀', map: 'R3', inventory: 'View', pause: 'Menu', skills: 'View+Y', quests: 'View+X', skill5: 'LT+Y', skill6: 'LT+LB', skill7: 'LT+RB',
});
function apply(m) {
  document.body?.setAttribute('data-ctl', m);
  setPadLabels(m === 'pad' && input.padUsed ? padLabelSet(padActionNames()) : null); // (the keys again while the keyboard or mouse was used last)
}
export function setCtlMode(m, { store = true } = {}) {
  if (!CTL_MODES.includes(m)) return ctlMode();
  kb = m === 'keyboard';
  if (padOn() !== (m === 'pad')) setPad(m === 'pad');
  input.padUsed = m === 'pad';
  if (store) try { localStorage.setItem(KEY, m); } catch { /* storage off: this session only */ }
  apply(m);
  for (const f of subs) { try { f(m); } catch (e) { console.warn('ctl', e); } }
  return m;
}
// the controller switch in Settings turned on or off by itself (main.js): the mode follows
export function syncFromPad(store = true) { const m = padOn() ? 'pad' : kb ? 'keyboard' : 'mouse'; if (store) try { localStorage.setItem(KEY, m); } catch { /* */ } apply(m); for (const f of subs) { try { f(m); } catch { /* */ } } return m; }
// at load: the stored mode (or a character's own, online) set up at once
export function initCtl(saved) { if (CTL_MODES.includes(saved)) return setCtlMode(saved, { store: !ctlChosen() }); apply(ctlMode()); return ctlMode(); }
// "- / =" zoom in keyboard mode (no wheel without a mouse); main.js cameraInput reads it each frame
export function ctlZoom() { if (kb) { const k = input.keys; return (k.has('Equal') || k.has('NumpadAdd') ? -1 : 0) + (k.has('Minus') || k.has('NumpadSubtract') ? 1 : 0); } return 0; }

onPadKind(() => apply(ctlMode()));
onPadUsed(() => apply(ctlMode()));
onPref((k) => { if (k === 'padLayout') apply(ctlMode()); });
export const CTL_TEXT = {
  title: { he: 'איך תרצי לשחק?', en: 'How would you like to play?', es: '¿Cómo quieres jugar?' },
  sub: { he: 'אפשר לשנות את זה בכל רגע בהגדרות > שליטה.', en: 'You can change this at any time in Settings > Controls.', es: 'Puedes cambiarlo cuando quieras en Ajustes > Controles.' },
  label: { he: 'מצב שליטה', en: 'Control mode', es: 'Modo de control' },
  mouse: { he: 'עכבר ומקלדת', en: 'Mouse and keyboard', es: 'Ratón y teclado' },
  mouseD: { he: 'המקשים מזיזים, המכות פונות אל סמן העכבר. קליק מכה, קליק ימני מגן.', en: 'Keys move you, blows go toward the mouse cursor. Click to strike, right-click to shield.', es: 'Las teclas te mueven, los golpes van hacia el cursor. Clic golpea, clic derecho escudo.' },
  keyboard: { he: 'מקלדת בלבד', en: 'Keyboard only', es: 'Solo teclado' },
  keyboardD: { he: 'בלי עכבר: המכות הולכות לאן שהדמות פונה. J מכה, L מגן, רווח גלגול, Q E R כישורים, - ו־= זום.', en: 'No mouse: blows go where you face. J strike, L shield, Space roll, Q E R skills, - and = zoom.', es: 'Sin ratón: los golpes van hacia donde miras. J golpe, L escudo, Espacio rodar, Q E R habilidades, - y = zoom.' },
  pad: { he: 'שלט', en: 'Controller', es: 'Mando' },
  padD: { he: 'סטיק שמאלי תנועה, סטיק ימני כיוון. A מכה, B גלגול, X פעולה, Y / LB / RB כישורים.', en: 'Left stick moves, right stick aims. A strike, B roll, X use, Y / LB / RB skills.', es: 'Stick izquierdo mueve, derecho apunta. A golpe, B rodar, X usar, Y / LB / RB habilidades.' },
  set: { he: 'מצב השליטה: ', en: 'Control mode: ', es: 'Modo de control: ' },
};
const ICON = {
  mouse: '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="9" y="3" width="14" height="26" rx="7" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16 3v10M9 13h14" stroke="currentColor" stroke-width="2.4"/><rect x="14.6" y="6.5" width="2.8" height="4.5" rx="1.4" fill="currentColor"/></svg>',
  keyboard: '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="8" width="28" height="17" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.4"/><g fill="currentColor"><rect x="6" y="12" width="3" height="3"/><rect x="11" y="12" width="3" height="3"/><rect x="16" y="12" width="3" height="3"/><rect x="21" y="12" width="5" height="3"/><rect x="6" y="17" width="3" height="3"/><rect x="11" y="17" width="10" height="3"/><rect x="23" y="17" width="3" height="3"/></g></svg>',
  pad: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 9h14c4 0 6.5 3.5 7 8l.6 5c.4 3.4-3.4 5-5.6 2.6L22 21H10l-3 3.6C4.8 27 1 25.4 1.4 22L2 17c.5-4.5 3-8 7-8z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M9 13v6M6 16h6" stroke="currentColor" stroke-width="2.4"/><circle cx="22" cy="14" r="1.7" fill="currentColor"/><circle cx="25" cy="17.5" r="1.7" fill="currentColor"/></svg>',
};
const CSS = `#ctlpick .frame{max-width:min(980px,calc(100vw - 32px));direction:ltr}
#ctlpick h2{margin:0 0 4px}#ctlpick .ctlsub{margin:0 0 14px;opacity:.85}
#ctlpick .ctlopts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;direction:ltr}
#ctlpick .ctlopt{display:flex;flex-direction:column;align-items:center;gap:8px;min-width:0;height:auto;padding:16px 14px 18px;text-align:center;white-space:normal}
#ctlpick .ctlopt svg{width:64px;height:64px;color:var(--bronze-dk)}
#ctlpick .ctlopt b{font-size:24px;line-height:1.1}#ctlpick .ctlopt small{font:500 17px/1.3 var(--font-body);color:var(--ink-2)}
#ctlpick .ctlopt[aria-checked=true]{outline:4px solid var(--bronze-hi);outline-offset:2px}
#ctlpick .ctlopt:focus-visible{outline:4px solid var(--gold);outline-offset:3px}
@media (max-width:700px){#ctlpick .ctlopts{grid-template-columns:1fr}}
.ctlrow{display:flex;gap:8px;direction:ltr;flex-wrap:wrap}.ctlrow .slab{flex:1 1 0;min-width:0;font-size:20px;padding:10px 12px}
.ctlrow .slab[aria-checked=true]{background-color:#fff6df;box-shadow:inset 0 0 0 3px var(--bronze-hi),0 4px 0 0 var(--night)}
.ctlrow .slab svg{width:22px;height:22px;vertical-align:-4px;margin-inline-end:6px}`;
function css() { if (document.getElementById('ctl-css')) return; const s = document.createElement('style'); s.id = 'ctl-css'; s.textContent = CSS; document.head.appendChild(s); }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// the choice, as a window of three (each with its icon and a short explanation). Resolves with the mode picked (already set
// up). ui: the game's ui (ui.overlay / closeOverlay); t: the text function (i18n.js); sfx(name): a click sound
export function openCtlPicker(ui, t, { sfx } = {}) {
  css();
  const cur = ctlMode();
  const o = ui.overlay('ctlpick', `<h2>${esc(t(CTL_TEXT.title))}</h2><p class="ctlsub">${esc(t(CTL_TEXT.sub))}</p>
    <div class="ctlopts" role="radiogroup" aria-label="${esc(t(CTL_TEXT.label))}">${CTL_MODES.map((m) => `<button type="button" class="slab ghost ctlopt" role="radio" data-m="${m}" aria-checked="${m === cur}">${ICON[m]}<b>${esc(t(CTL_TEXT[m]))}</b><small>${esc(t(CTL_TEXT[m + 'D']))}</small></button>`).join('')}</div>`);
  o.setAttribute('dir', 'ltr');
  const opts = [...o.querySelectorAll('.ctlopt')];
  return new Promise((res) => {
    const pick = (m) => { sfx?.('ui'); setCtlMode(m); ui.closeOverlay('ctlpick'); res(m); };
    opts.forEach((b, i) => {
      b.onclick = () => pick(b.dataset.m);
      b.addEventListener('keydown', (e) => { // left / right (and up / down) move between the three, Enter or Space picks
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
        e.preventDefault(); e.stopPropagation(); opts[(i + d + opts.length) % opts.length].focus();
      });
    });
    (opts.find((b) => b.dataset.m === cur) || opts[0]).focus();
  });
}
// the row of three in Settings > Controls (main.js): returns the element; onPick(mode) after it is set up
export function ctlRow(t, onPick) {
  // (Roy 2.11) three rounded tiles side by side across the window, each its icon over its name and one line; a tile is
  // marked with a click and the mark is kept with Save (the mode in use, stored, is the one with the gold tick)
  css();
  const el = document.createElement('div');
  el.className = 'ctlwrap'; el.dir = 'ltr';
  let mark = ctlMode(), saved = false;
  const S = { save: { he: 'שמירת הבחירה', en: 'Save choice', es: 'Guardar elección' }, done: { he: 'נשמר', en: 'Saved', es: 'Guardado' }, inUse: { he: 'בשימוש', en: 'In use', es: 'En uso' } };
  const draw = () => {
    const cur = ctlMode(), dirty = mark !== cur;
    el.innerHTML = `<div class="ctlrow" role="radiogroup" aria-label="${esc(t(CTL_TEXT.label))}">${CTL_MODES.map((m) => `<button type="button" class="slab ghost ctltile${m === cur ? ' inuse' : ''}" role="radio" data-ctl="${m}" aria-checked="${m === mark}"><span class="ti" aria-hidden="true">${ICON[m]}</span><span class="tx"><b>${esc(t(CTL_TEXT[m]))}</b><small>${esc(t(CTL_TEXT[m + 'D']))}</small></span>${m === cur ? `<i class="tick" title="${esc(t(S.inUse))}" aria-label="${esc(t(S.inUse))}"></i>` : ''}</button>`).join('')}</div>`
      + `<div class="ctlsave"${dirty || saved ? '' : ' hidden'}><button type="button" class="slab ctlsavebtn${dirty ? '' : ' off'}" data-ctlsave${dirty ? '' : ' disabled aria-disabled="true"'}>${dirty ? esc(t(S.save)) : '✓ ' + esc(t(S.done))}</button></div>`; // (shown only with a choice to keep, then "Saved" for a moment)
  };
  draw();
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-ctlsave]')) { if (mark === ctlMode()) return; setCtlMode(mark); saved = true; draw(); el.querySelector('[data-ctlsave]')?.focus(); onPick?.(mark); setTimeout(() => { if (saved && mark === ctlMode()) { saved = false; draw(); el.querySelector(`[data-ctl="${mark}"]`)?.focus(); } }, 1600); return; }
    const b = e.target.closest('[data-ctl]'); if (!b) return; mark = b.dataset.ctl; saved = false; draw(); el.querySelector(`[data-ctl="${mark}"]`)?.focus(); el.dispatchEvent(new CustomEvent('ctlmark', { detail: mark, bubbles: true }));
  });
  return el;
}
