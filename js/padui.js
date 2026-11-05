// The controller's side of the interface (Roy 03.11: "controller, basically nothing works... we also need a SIDE MENU on a
// button, that you can navigate, between the inventory and all the windows"). Used by gamepad.js; nothing here reads the pad.
//   padKind(id)      'xbox' | 'ps' | 'switch' from the pad's id string (the browser's standard mapping puts every pad on the same
//                    button numbers; only the printed names differ)
//   glyph(name)      what the connected pad prints on that button (A -> a cross on a PlayStation pad, B on a Switch pad ...)
//   bindPadWindows   main.js hands over what opens and closes the windows
//   the side menu    Menu opens a panel on the LEFT edge (always left to right, in every language: only Hebrew text lines flip)
//                    listing the windows; the hint line at its foot names the buttons by the connected pad's own symbols
//   padHints         the one-line hint bar at the foot of the screen while a window is worked with the pad (its buttons
//                    follow the window: the world map pans and zooms, the on-screen keyboard types)
//   swapKbd          Roy 05.11: while the pad is the device in use, every key hint drawn as a keyboard key (<kbd>Enter</kbd>,
//                    Esc, Space, the arrows) shows the pad's own button instead (Xbox letters, PlayStation shapes); the
//                    keyboard or the mouse used again puts the keys back
import { t } from './i18n.js';

const X3 = (he, en, es) => ({ he, en, es });

// ---- the pad's kind and what its buttons are called ----
let kind = 'xbox';
// (Xbox first: an Xbox Series pad calls itself "Xbox Wireless Controller", and "Wireless Controller" alone is a PlayStation pad)
export const padKind = (id = '') => (/xbox|045e|xinput/i.test(id) ? 'xbox' : /054c|dualsense|dualshock|playstation|wireless controller|ps[345]/i.test(id) ? 'ps' : /057e|nintendo|switch|joy-?con|pro controller/i.test(id) ? 'switch' : 'xbox');
const NAMES = {
  xbox: {},
  ps: { A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', View: 'Share', Menu: 'Options' },
  // (the standard mapping numbers a Switch pad by position: its bottom button is "A" here and prints B)
  switch: { A: 'B', B: 'A', X: 'Y', Y: 'X', LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR', View: '−', Menu: '+' },
};
export const getKind = () => kind;
export function setKind(k, onChange) { if (k !== kind) { kind = k; onChange?.(k); refreshText(); } }
export const glyph = (name, k = kind) => NAMES[k]?.[name] || name;
// the HUD's short labels (skill bar, hints) for the connected pad
export function padLabelSet(base, k = kind) {
  const out = {};
  for (const [a, v] of Object.entries(base)) out[a] = String(v).split('+').map((p) => glyph(p, k)).join('+');
  return out;
}
const chip = (name) => `<kbd class="pgl pgl-${name}" data-k="${kind}">${glyph(name)}</kbd>`;

// ---- texts ----
export const PADUI = {
  menu: X3('תפריט', 'Menu', 'Menú'),
  open: X3('פתיחה', 'Open', 'Abrir'), close: X3('סגירה', 'Close', 'Cerrar'), choose: X3('בחירה', 'Choose', 'Elegir'),
  select: X3('בחירה / שימוש', 'Select / use', 'Elegir / usar'), back: X3('חזרה', 'Back', 'Atrás'),
  second: X3('משני', 'Secondary', 'Secundaria'), info: X3('מידע', 'Info', 'Info'),
  wins: X3('חלונות', 'Windows', 'Ventanas'), tabs: X3('לשוניות', 'Tabs', 'Pestañas'), sidemenu: X3('תפריט צד', 'Side menu', 'Menú lateral'),
  inv: X3('התיק', 'Satchel', 'Morral'), equip: X3('ציוד ושריון', 'Equipment', 'Equipo'), use: X3('שיקויים ורכבים', 'Potions and mounts', 'Pociones y monturas'),
  skills: X3('כישורים', 'Skills', 'Habilidades'), quests: X3('יומן המשימות', 'Quest log', 'Diario de misiones'), map: X3('מפת העולם', 'World map', 'Mapa del mundo'),
  stats: X3('דמות ותכונות', 'Character', 'Personaje'), party: X3('פארטי', 'Party', 'Grupo'), guild: X3('גילד', 'Guild', 'Clan'), friends: X3('חברים', 'Friends', 'Amigos'),
  chat: X3('צ׳אט', 'Chat', 'Chat'), help: X3('איך משחקים', 'How to play', 'Cómo jugar'), settings: X3('הגדרות', 'Settings', 'Ajustes'),
  bank: X3('הבנק', 'Bank', 'Banco'), trade: X3('מסחר', 'Trade', 'Comercio'),
  now: X3('פתוח', 'Open', 'Abierto'),
  pan: X3('הזזת המפה', 'Pan', 'Mover'), zoom: X3('זום', 'Zoom', 'Zoom'), mark: X3('סימון', 'Mark', 'Marcar'),
  type: X3('הקלדה', 'Type', 'Escribir'), del: X3('מחיקה', 'Delete', 'Borrar'), space: X3('רווח', 'Space', 'Espacio'), abc: X3('שפה', 'Alphabet', 'Alfabeto'), done: X3('סיום', 'Done', 'Listo'),
  cont: X3('{b} להמשך', '{b} to continue', '{b} para continuar'),
};

// ---- the windows the side menu lists ----
let api = null;
export function bindPadWindows(a) { api = a; }
// each: id, label, icon (pixel icon name), isOpen(), open() (brings it up, or just to the front when it is open already)
function entries() {
  if (!api) return [];
  const { g, ui } = api, on = !!api.online;
  const inv = (tab) => () => { api.openInv(tab); };
  const L = [
    { id: 'inv', l: PADUI.inv, icon: 'bag', isOpen: () => !!ui.invOpen, open: inv('weapons') },
    { id: 'equip', l: PADUI.equip, icon: 'helm', isOpen: () => false, open: inv('gear') },
    { id: 'use', l: PADUI.use, icon: 'potion', isOpen: () => false, open: inv('use') },
    { id: 'skills', l: PADUI.skills, icon: 'bolt', isOpen: () => !!ui.skillsOpen, open: () => { if (!ui.skillsOpen) ui.onOpenSkills?.(); } },
    { id: 'quests', l: PADUI.quests, icon: 'scroll', isOpen: () => !!g.questLog?.isOpen, open: () => { if (!g.questLog?.isOpen) g.questLog?.toggle(); } },
    { id: 'map', l: PADUI.map, icon: 'compass', isOpen: () => !!ui.mapOpen, open: () => { if (!ui.mapOpen) api.openMap(); } },
  ];
  if (on) {
    const soc = (k) => ({ id: k, l: PADUI[k], icon: k === 'party' ? 'player' : k === 'guild' ? 'emblem' : 'star', isOpen: () => !!g.social?.wins?.isOpen?.(k), open: () => { if (!g.social?.wins?.isOpen?.(k)) g.social?.wins?.toggle?.(k); g.social?.refresh?.(); } });
    L.push({ id: 'stats', l: PADUI.stats, icon: 'star', isOpen: () => !!g.statsWin?.isOpen, open: () => { if (!g.statsWin?.isOpen) g.statsWin?.toggle(); } });
    if (g.social) L.push(soc('party'), soc('guild'), soc('friends'));
    L.push({ id: 'chat', l: PADUI.chat, icon: 'quest', isOpen: () => false, open: () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true, cancelable: true })); } });
  }
  L.push({ id: 'help', l: PADUI.help, icon: 'quest', isOpen: () => !!document.getElementById('howto'), open: () => { if (!document.getElementById('howto')) api.showHowTo(); } });
  L.push({ id: 'settings', l: PADUI.settings, icon: 'pause', isOpen: () => !!document.getElementById('pause'), open: () => { if (!document.getElementById('pause')) api.togglePause(); } });
  return L;
}
export const padWindowList = entries;

// ---- the side menu ----
let menu = null, hintBar = null, hintKey = '';
export const menuIsOpen = () => !!menu;
export const menuEl = () => menu;
const CSS = `
.padmenu{position:fixed;z-index:9100;left:0;top:0;bottom:0;width:min(300px,86vw);box-sizing:border-box;display:flex;flex-direction:column;direction:ltr;text-align:left;
  padding:14px 12px 10px;background:linear-gradient(180deg,#2b1a24,#1a0f17);border-right:3px solid var(--gold,#f6d67a);box-shadow:6px 0 0 rgba(0,0,0,.35),0 0 0 2px #0d070b;
  color:var(--parch-hi,#f5ecd6);font-family:var(--font-body,sans-serif);animation:padmenuin .12s steps(3) both}
@keyframes padmenuin{from{transform:translateX(-24px);opacity:.2}to{transform:none;opacity:1}}
.padmenu h2{margin:0 0 10px;padding:0 4px 8px;font:700 22px/1.1 var(--font-title,sans-serif);color:var(--gold,#f6d67a);border-bottom:2px solid rgba(246,214,122,.35);letter-spacing:.5px}
.padmenu ul{list-style:none;margin:0;padding:0;overflow-y:auto;flex:1;min-height:0}
.padmenu li{margin:0 0 4px}
.padmenu .pmi{display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;padding:8px 10px;border:2px solid transparent;border-radius:0;background:rgba(255,255,255,.04);color:inherit;
  font:600 17px/1.15 var(--font-body,sans-serif);text-align:left;cursor:pointer}
.padmenu .pmi .pi{width:24px;height:24px;flex:none}
.padmenu .pmi .pml{flex:1;min-width:0;unicode-bidi:plaintext;text-align:start}
.padmenu .pmi .pmo{flex:none;width:9px;height:9px;background:var(--ally-hi,#93e383);box-shadow:0 0 0 2px #0d070b;visibility:hidden}
.padmenu .pmi.open .pmo{visibility:visible}
.padmenu .pmi:hover{background:rgba(246,214,122,.1)}
.padmenu .pmh,.padhints{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;font:500 13px/1.2 var(--font-body,sans-serif);color:var(--parch-2,#d9caa8);direction:ltr}
.padmenu .pmh{margin-top:10px;padding-top:8px;border-top:2px solid rgba(246,214,122,.35)}
.padhints{position:fixed;z-index:9050;left:50%;transform:translateX(-50%);bottom:calc(8px + env(safe-area-inset-bottom,0px));max-width:calc(100vw - 16px);justify-content:center;padding:6px 12px;
  background:rgba(26,15,23,.92);border:2px solid var(--gold,#f6d67a);box-shadow:0 0 0 2px #0d070b,4px 4px 0 rgba(0,0,0,.4);pointer-events:none}
.padhints.hidden{display:none}
.padhints span,.padmenu .pmh span{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.padhints span b,.padmenu .pmh span b{font-weight:500;unicode-bidi:plaintext}
kbd.pgl{display:inline-block;min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:11px;background:#41302f;color:#fff;border:2px solid #0d070b;
  font:700 12px/16px var(--font-num,sans-serif);text-align:center;direction:ltr}
kbd.pgl-A[data-k=xbox]{background:#3f9a45}kbd.pgl-B[data-k=xbox]{background:#c43c3c}kbd.pgl-X[data-k=xbox]{background:#2f6fd0}kbd.pgl-Y[data-k=xbox]{background:#c89a1c;color:#201000}
kbd.pgl-A[data-k=ps]{background:#3b6fc4}kbd.pgl-B[data-k=ps]{background:#c43c3c}kbd.pgl-X[data-k=ps]{background:#c455a8}kbd.pgl-Y[data-k=ps]{background:#2f9a6a}
kbd.pgl-LB,kbd.pgl-RB,kbd.pgl-LT,kbd.pgl-RT,kbd.pgl-View,kbd.pgl-Menu{border-radius:5px}
/* the focus frame: a gold pixel frame with a dark outer edge, on whatever the controller has chosen */
body.padnav :focus,body.padnav .padfocus{outline:3px solid #ffd36b !important;outline-offset:2px;box-shadow:0 0 0 2px #1a0f14,0 0 0 5px rgba(255,211,107,.55) !important;animation:padpulse 1s steps(2) infinite}
@keyframes padpulse{50%{outline-color:#fff0b0}}
body.padnav input[type=text]:focus,body.padnav textarea:focus{animation:none}
@media (prefers-reduced-motion:reduce){body.padnav :focus,body.padnav .padfocus{animation:none}.padmenu{animation:none}}
`;
function css() { if (document.getElementById('padui-css')) return; const s = document.createElement('style'); s.id = 'padui-css'; s.textContent = CSS; document.head.appendChild(s); }

const hintsHtml = (pairs) => pairs.map(([b, l]) => `<span>${b.split('/').map(chip).join('')}<b>${t(l)}</b></span>`).join('');
const MENU_HINTS = [['A', PADUI.open], ['B', PADUI.close], ['Menu', PADUI.close]];
const WIN_HINTS = [['A', PADUI.select], ['X', PADUI.second], ['Y', PADUI.info], ['B', PADUI.back], ['LB/RB', PADUI.tabs], ['LT/RT', PADUI.wins], ['Menu', PADUI.sidemenu]];
const MAP_HINTS = [['A', PADUI.select], ['B', PADUI.back], ['RS', PADUI.pan], ['LT/RT', PADUI.zoom], ['X', PADUI.mark]];
const OSK_HINTS = [['A', PADUI.type], ['X', PADUI.del], ['Y', PADUI.space], ['LB/RB', PADUI.abc], ['Menu', PADUI.done], ['B', PADUI.close]];

function fillMenu() {
  if (!menu) return;
  const list = entries(), cur = menu.querySelector('.pmi:focus')?.dataset.w;
  menu.querySelector('ul').innerHTML = list.map((w) => `<li><button type="button" class="pmi${w.isOpen() ? ' open' : ''}" data-w="${w.id}"><i class="pi" aria-hidden="true" style="background-image:var(--pi-${w.icon})"></i><span class="pml" dir="auto">${esc(t(w.l))}</span><i class="pmo" aria-hidden="true" title="${esc(t(PADUI.now))}"></i></button></li>`).join('');
  menu.querySelectorAll('.pmi').forEach((b) => { b.onclick = () => { const w = entries().find((x) => x.id === b.dataset.w); closeMenu(); try { w?.open(); } catch (e) { console.warn('padmenu', e); } }; });
  menu.querySelector('h2 span').textContent = t(PADUI.menu);
  menu.querySelector('.pmh').innerHTML = hintsHtml(MENU_HINTS);
  const want = (cur && menu.querySelector(`.pmi[data-w="${cur}"]`)) || menu.querySelector('.pmi.open') || menu.querySelector('.pmi');
  want?.focus({ preventScroll: true });
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function openMenu() {
  if (menu || !api) return !!menu;
  css();
  menu = document.createElement('nav'); menu.className = 'padmenu'; menu.id = 'padmenu'; menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', t(PADUI.menu)); menu.dir = 'ltr';
  menu.innerHTML = '<h2><span></span></h2><ul></ul><div class="pmh"></div>';
  menu.prevFocus = document.activeElement;
  document.body.appendChild(menu);
  fillMenu();
  menu.querySelector('.pmi:focus') || menu.querySelector('.pmi')?.focus({ preventScroll: true });
  return true;
}
export function closeMenu() {
  if (!menu) return;
  const m = menu; menu = null; m.remove();
  const p = m.prevFocus; if (p && p.isConnected && p !== document.body) p.focus?.({ preventScroll: true }); else document.activeElement?.blur?.();
}
export const toggleMenu = () => (menu ? (closeMenu(), false) : openMenu());
// the open windows' marks follow what happens behind the menu
export const refreshMenu = () => { if (menu) { const open = new Set(entries().filter((w) => w.isOpen()).map((w) => w.id)); menu.querySelectorAll('.pmi').forEach((b) => b.classList.toggle('open', open.has(b.dataset.w))); } };
function refreshText() { if (menu) { menu.querySelector('.pmh').innerHTML = hintsHtml(MENU_HINTS); } hintKey = ''; if (swapOn) { swapKbd(false); swapKbd(true); } }

// ---- the hint bar (windows) ----
export function padHints(show, root = null) {
  css();
  if (!show) { if (hintBar) hintBar.classList.add('hidden'); hintKey = ''; return; }
  if (!hintBar) { hintBar = document.createElement('div'); hintBar.className = 'padhints hidden'; hintBar.setAttribute('aria-hidden', 'true'); hintBar.dir = 'ltr'; document.body.appendChild(hintBar); }
  const ctx = root?.id === 'worldmap' ? 'map' : root?.id === 'padosk' ? 'osk' : 'win';
  const key = kind + '|' + document.documentElement.lang + '|' + (menu ? 'm' : ctx);
  if (key !== hintKey) { hintKey = key; hintBar.innerHTML = hintsHtml(ctx === 'map' ? MAP_HINTS : ctx === 'osk' ? OSK_HINTS : WIN_HINTS); }
  hintBar.classList.toggle('hidden', !!menu || ctx === 'osk'); // (the menu and the keyboard carry their own hints)
}

// ---- keyboard keys drawn in hints, shown as the pad's buttons while the pad is used ----
// what each key is on the pad (the confirm button, back, the D-pad); anything else stays a key
const KEY_PAD = { enter: 'A', space: 'A', 'רווח': 'A', esc: 'B', escape: 'B', backspace: 'B', tab: 'RB', '↑↓': '✛', '←→': '✛', '↑': '✛', '↓': '✛' };
let swapOn = false, swapT = 0;
export function swapKbd(onNow, now = performance.now()) {
  if (!onNow) {
    if (!swapOn) return; swapOn = false;
    for (const k of document.querySelectorAll('kbd[data-key0]')) { k.textContent = k.dataset.key0; k.removeAttribute('data-key0'); k.className = k.dataset.cls0 || ''; k.removeAttribute('data-cls0'); k.removeAttribute('data-k'); if (!k.className) k.removeAttribute('class'); }
    return;
  }
  if (swapOn && now - swapT < 350) return; // (a light pass a few times a second: new hints come and go with the windows)
  swapOn = true; swapT = now;
  for (const k of document.querySelectorAll('kbd:not(.pgl)')) {
    if (k.closest('#keybinds, .keyhelp')) continue; // (the key-binding window and the keys' own help are about the keyboard)
    const b = KEY_PAD[(k.textContent || '').trim().toLowerCase()]; if (!b) continue;
    k.dataset.key0 = k.textContent; k.dataset.cls0 = k.className || '';
    k.textContent = b === '✛' ? '✛' : glyph(b); k.className = `${k.className} pgl pgl-${b === '✛' ? 'D' : b}`.trim(); k.dataset.k = kind;
  }
}
// the dialogue's "… to continue" with the pad's confirm button (ui.js)
export const padContinue = () => t(PADUI.cont).replace('{b}', glyph('A'));
