// Controller (Roy 27.10: "an option in the settings for whoever wants to play with a controller"), campaign and online.
// Settings > Controls > "Controller", kept in this browser. Off by default; while off nothing is polled. While on, the
// first connected pad (the browser's standard mapping: Xbox / PlayStation layouts) is read once a frame (main.js loop):
//   in play   left stick walks, right stick aims (else the nearest foe, as on touch), the buttons press the same
//             actions as the keys (input.js): A strike (hold: charged), B roll, X use, Y / LB / RB skills 1-3,
//             RT the ultimate, LT shield, D-pad potions, mount and skill 4, L3 run on/off, R3 map, View satchel, Menu pause;
//             View held is a shift (every button is taken alone): View + Y the skills window, View + X the quest log (a tap
//             of View alone, let go with nothing else pressed, still opens the satchel)
//   in a window (any open dialog, overlay or the home screen) the D-pad or left stick moves the focus between its
//             buttons, A presses the focused one, B closes (Escape), LB / RB switch tabs, the right stick scrolls
import { input, pressEdge } from './input.js';
import { raise } from './winmgr.js';
import { padKind, setKind, getKind, menuIsOpen, menuEl, openMenu, closeMenu, refreshMenu, padHints, padWindowList } from './padui.js';

// so_pad: '1' on, '0' switched off by the player, nothing: never chosen. Never chosen = armed: the first press on a connected
// pad turns the controller on for this session by itself (Roy 03.11: "basically nothing works": it used to be off until found
// in Settings, and a pad that is plugged in but not yet pressed is invisible to the browser anyway)
const KEY = 'so_pad';
const stored = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
let on = stored() === '1';
let armed = stored() === null;
let autoHook = null, kindHook = null, usedHook = null;
export const padOn = () => on;
export const padArmed = () => armed && !on;
export const onPadAuto = (fn) => { autoHook = fn; };   // the pad woke up by itself (main.js: the toast, the control mode)
export const onPadKind = (fn) => { kindHook = fn; };   // the connected pad's make changed (the HUD's button names)
export const onPadUsed = (fn) => { usedHook = fn; };   // the last-used device changed (pad <-> keyboard / mouse)
export function setPad(v) {
  on = !!v; armed = false; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage off: this session only */ }
  if (!on) { release(); closeMenu(); padHints(false); }
  document.body.classList.toggle('padnav', false);
}
export const padConnected = () => !!firstPad();

// standard mapping button numbers
const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, VIEW = 8, MENU = 9, L3 = 10, R3 = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
// the one-press actions of play (Menu opens the side menu, padui.js; the settings are one of its entries)
const PLAY = { [B]: 'dodge', [X]: 'interact', [Y]: 'skill0', [LB]: 'skill1', [RB]: 'skill2', [RT]: 'skill3', [UP]: 'potion0', [DOWN]: 'potion1', [LEFT]: 'whistle', [RIGHT]: 'skill4', [R3]: 'map', [MENU]: 'padmenu' };
// with View held: the windows that have no button of their own (the keys K and U)
const SHIFT = { [Y]: 'skills', [X]: 'quests' };
// with LT (the shield) held: the second bank of skill places, 6 to 8 (the shield stays up while they are cast)
const BANK2 = { [Y]: 'skill5', [LB]: 'skill6', [RB]: 'skill7' };
const ADV = new Set([B, X]); // these move dialogue on too, like their keys
// held (not pressed once): the strike (held: the charged blow) and the shield; a press of L3 turns running on or off
const HOLD = { [A]: 'attack', [LT]: 'block' }, TOGGLE = { [L3]: 'sprint' };
const btnOf = (tbl, a) => +Object.keys(tbl).find((i) => tbl[i] === a);
const ATK = btnOf(HOLD, 'attack'), SHD = btnOf(HOLD, 'block'), RUN = btnOf(TOGGLE, 'sprint');
// the whole mapping as data, for the controller picture in Settings > Controls (paddiagram.js): what it draws is read from
// the same tables pollPad uses, so the picture and the controller never disagree
export const PAD_MAP = Object.freeze({
  buttons: Object.freeze({ A, B, X, Y, LB, RB, LT, RT, VIEW, MENU, L3, R3, UP, DOWN, LEFT, RIGHT }),
  press: Object.freeze({ ...PLAY }), hold: Object.freeze({ ...HOLD }), toggle: Object.freeze({ ...TOGGLE }),
  view: Object.freeze({ tap: 'inventory', shift: Object.freeze({ ...SHIFT }), zoom: true }),
  bank2: Object.freeze({ ...BANK2 }),
  sticks: Object.freeze({ left: 'move', right: 'aim' }),
});

let prev = [];
let attack = false, block = false, menuWas = false;
let view = 0; // View: 1 held in play, 2 held and used as a shift (its release opens nothing)
let navDir = null, navNext = 0, navN = 0, navN0 = false, usedPrev = false, curRoot = null;
const lastFocus = new WeakMap(); // a window -> the button the pad had chosen in it

function firstPad() {
  const list = navigator.getGamepads?.() || [];
  for (const p of list) if (p && p.connected) return p;
  return null;
}
const pressed = (p, i) => { const b = p.buttons[i]; return !!b && (b.pressed || b.value > .45); };
function stickOf(p, ix, iy) {
  const x = p.axes[ix] || 0, y = p.axes[iy] || 0, l = Math.hypot(x, y), dz = .22;
  if (l < dz) return { x: 0, y: 0, l: 0 };
  const k = Math.min(1, (l - dz) / (1 - dz)) / l;
  return { x: x * k, y: y * k, l: Math.min(1, (l - dz) / (1 - dz)) };
}
// let go of everything the pad holds (switched off, a window opened, the pad unplugged)
function release() {
  input.padStick.x = input.padStick.y = 0; input.padAim = null;
  if (attack) { attack = false; input.attackHeld = false; }
  if (block) { block = false; input.blockHeld = false; }
}

// the window the controller works in: the newest open dialog, overlay or window; the home screen; else none (play)
const WIN_SEL = '#ui > .overlay:not(.hidden), #ui > .kbov:not(.hidden), .win:not(.hidden), [role="dialog"], [role="alertdialog"], #dialog.choice:not(.hidden)';
const shown = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden], .hidden');
// every open window that has something to choose, in the order they were made
function winRoots() {
  const seen = new Set(), out = [];
  for (const el of document.querySelectorAll(WIN_SEL)) {
    if (el.id === 'padmenu' || !shown(el) || !focusables(el).length) continue;
    out.push(el); seen.add(el);
  }
  return out.filter((el) => !out.some((o) => o !== el && el.contains(o) && !o.contains(el) && o.matches('[role="dialog"], .win') && el.matches('.overlay, .win')) || el.matches('.win'));
}
function menuRoot(state) {
  if (menuIsOpen()) return menuEl();
  const all = winRoots();
  if (all.length) {
    const act = document.activeElement;
    const own = all.filter((el) => el.contains(act));
    if (own.length) return own[own.length - 1];
    if (curRoot && all.includes(curRoot)) return curRoot;
    return all[all.length - 1];
  }
  curRoot = null;
  if (state !== 'play') { const t = document.getElementById('title') || document.body; return focusables(t).length ? t : null; }
  return null;
}
const FOC = 'button, a[href], input, select, textarea, [tabindex], [role="tab"], [role="button"]';
function focusables(root) {
  return [...root.querySelectorAll(FOC)].filter((el) => !el.disabled && el.getAttribute('aria-disabled') !== 'true' && !(el.tabIndex < 0 && el.getAttribute('role') !== 'tab') && shown(el) && el.id !== 'fpsmeter');
}
const centre = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
// the nearest button in that direction (a little off to the side counts double)
function move(root, dx, dy) {
  const list = focusables(root); if (!list.length) return;
  const cur = document.activeElement;
  if (!list.includes(cur)) { const mem = lastFocus.get(root); focus(list.includes(mem) ? mem : list.find((el) => el.matches('[aria-selected="true"], .slab:not(.ghost), .bcell.sel, .snode.sel')) || list[0]); return; }
  if (cur.matches('input[type="range"]') && dx) { step(cur, dx); return; }
  const c = centre(cur);
  let best = null, bs = Infinity;
  for (const el of list) {
    if (el === cur) continue;
    const e = centre(el), vx = e.x - c.x, vy = e.y - c.y;
    const along = vx * dx + vy * dy; if (along < 4) continue;
    const s = along + Math.abs(vx * dy - vy * dx) * 2;
    if (s < bs) { bs = s; best = el; }
  }
  if (best) focus(best);
}
function focus(el) {
  try { el.focus({ preventScroll: true, focusVisible: true }); } catch { el.focus(); }
  el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}
function step(el, d) {
  const st = +el.step || 1, v = Math.min(+el.max || 100, Math.max(+el.min || 0, +el.value + d * st * Math.max(1, Math.round(((+el.max || 100) - (+el.min || 0)) / st / 20))));
  el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
}
function key(code, k, mods = {}, el = null) {
  const t = el || document.activeElement || document.body;
  t.dispatchEvent(new KeyboardEvent('keydown', { code, key: k, bubbles: true, cancelable: true, ...mods }));
  t.dispatchEvent(new KeyboardEvent('keyup', { code, key: k, bubbles: true, cancelable: true, ...mods }));
}
function tab(root, d) {
  const tabs = [...root.querySelectorAll('[role="tab"]')].filter(shown); if (!tabs.length) return false;
  const i = Math.max(0, tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'));
  const n = tabs[(i + d + tabs.length) % tabs.length]; n.click(); n.focus({ preventScroll: true }); return true;
}
// LB / RB: on to the next open window (when there is more than one; else the tabs of the one there is)
function cycle(root, d) {
  const all = winRoots();
  if (all.length < 2) { tab(root, d); return; }
  const i = Math.max(0, all.indexOf(root)), n = all[(i + d + all.length) % all.length];
  curRoot = n; raise(n);
  const list = focusables(n), mem = lastFocus.get(n);
  focus(list.includes(mem) ? mem : list.find((el) => el.matches('[aria-selected="true"], .bcell.sel, .snode.sel')) || list[0]);
}
function scroll(root, dy) {
  let el = document.activeElement;
  while (el && el !== root.parentElement) { if (el.scrollHeight > el.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) break; el = el.parentElement; }
  if (!el || el === root.parentElement) el = [...root.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) || root;
  el.scrollTop += dy;
}
// A: a click, except where the window keeps its real work for a double click or a key (the satchel's cards and the sale list
// wear / use / sell on Enter, a skill on the tree casts when it is already the chosen one)
function press(el) {
  if (el.matches('.bcell[data-k], .sppick')) { key('Enter', 'Enter', {}, el); return; }
  if (el.matches('.snode')) { if (el.classList.contains('sel')) key('Enter', 'Enter', { shiftKey: true }, el); else el.click(); return; }
  el.click();
}
// X: the second thing (right click: throw a found weapon away, ...); Y: what the mouse hover shows (an item's card)
function second(el) {
  if (el.matches('.bcell[data-k]')) { key('Delete', 'Delete', {}, el); return; }
  el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: centre(el).x, clientY: centre(el).y }));
}
function info(el) {
  el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true, clientX: centre(el).x, clientY: centre(el).y }));
  el.dispatchEvent(new MouseEvent('mouseenter', { cancelable: true, clientX: centre(el).x, clientY: centre(el).y }));
  el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
}
// the close button of a window, else Escape
function closeWin(root) {
  const x = root.querySelector('[data-a="close"], .x, button.close, [aria-label="Close"], [aria-label="סגירה"], [aria-label="Cerrar"]');
  if (x && shown(x)) { x.click(); return; }
  key('Escape', 'Escape', {}, root.contains(document.activeElement) ? null : root);
}

// the pad is only ever read while the page is shown; unplugged mid-game or a hidden tab drops everything it held
function sniff(p) {
  if (!armed) return;
  if (!p.buttons.some((_, i) => pressed(p, i))) return;
  on = true; armed = false; input.padUsed = true; input.mouseMoved = false;
  try { autoHook?.(p); } catch (e) { console.warn('pad', e); }
}

// once a frame from the main loop, before the game reads its input
export function pollPad(state) {
  if (document.hidden) { if (on) release(); return; }
  const p = firstPad();
  if (p) setKind(padKind(p.id || ''), kindHook);
  if (!on) { if (p) sniff(p); if (!on) return; }
  if (input.padUsed !== usedPrev) { usedPrev = input.padUsed; try { usedHook?.(usedPrev); } catch { /* */ } }
  if (!p) { release(); prev = []; if (menuIsOpen()) closeMenu(); padHints(false); document.body.classList.remove('padnav'); return; }
  const now = performance.now();
  const down = p.buttons.map((_, i) => pressed(p, i));
  const hit = (i) => down[i] && !prev[i];
  const any = down.some(Boolean) || Math.abs(p.axes[0] || 0) > .3 || Math.abs(p.axes[1] || 0) > .3 || Math.abs(p.axes[2] || 0) > .3 || Math.abs(p.axes[3] || 0) > .3;
  if (any) { input.padUsed = true; input.mouseMoved = false; }
  const g = window.__g;
  const canMenu = state === 'play' && !g?.cutscene && !document.getElementById('pause');
  // Menu: the side menu (a second press, or B, puts it away); in the settings window it closes that, as B does
  if (hit(MENU) && !(document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && !menuIsOpen())) {
    if (menuIsOpen()) { closeMenu(); prev = down; return; }
    if (canMenu) { release(); openMenu(); menuWas = true; prev = down; document.body.classList.toggle('padnav', input.padUsed); padHints(false); return; }
  }
  if (menuIsOpen()) refreshMenu();
  const root = menuRoot(state);
  document.body.classList.toggle('padnav', !!root && input.padUsed);
  padHints(!!root && input.padUsed && state === 'play' && !menuIsOpen() && !document.getElementById('title'));
  if (root) {
    if (!menuWas) release();
    menuWas = true; view = 0; // (a View held into a window opens nothing when it is let go)
    const act0 = document.activeElement; if (act0 && root.contains(act0) && act0 !== root) lastFocus.set(root, act0);
    const ls = stickOf(p, 0, 1);
    let dir = down[UP] ? [0, -1] : down[DOWN] ? [0, 1] : down[LEFT] ? [-1, 0] : down[RIGHT] ? [1, 0] : null;
    if (!dir && ls.l > .55) dir = Math.abs(ls.x) > Math.abs(ls.y) ? [Math.sign(ls.x), 0] : [0, Math.sign(ls.y)];
    const id = dir && dir.join();
    if (!id) { navDir = null; navN0 = false; }
    else if (id !== navDir) { navDir = id; navNext = now + 380; navN = 0; navN0 = false; move(root, dir[0], dir[1]); }
    else if (++navN >= (navN0 ? 3 : 14) && now >= navNext) { navNext = now + 130; navN0 = true; navN = 0; move(root, dir[0], dir[1]); } // (held: after a pause, and never from one slow frame)
    const a = document.activeElement, onItem = a && a !== document.body && root.contains(a) && focusables(root).includes(a);
    if (hit(A)) {
      if (onItem) press(a); else focus(focusables(root)[0]);
      pressEdge('advance');
    }
    if (menuIsOpen()) { if (hit(B)) closeMenu(); prev = down; return; }
    if (hit(X) && onItem) second(a);
    if (hit(Y) && onItem) info(a);
    if (hit(B) || hit(MENU)) closeWin(root);
    if (hit(LB)) cycle(root, -1);
    if (hit(RB)) cycle(root, 1);
    if (hit(LT)) tab(root, -1);
    if (hit(RT)) tab(root, 1);
    const rs = stickOf(p, 2, 3); if (rs.l) scroll(root, rs.y * 18);
    prev = down; return;
  }
  menuWas = false; navDir = null;
  if (state !== 'play') { prev = down; view = 0; return; }
  // a text field has the focus (the chat): B puts it away, the rest is typing
  const fa = document.activeElement;
  if (fa && /^(INPUT|TEXTAREA)$/.test(fa.tagName)) { release(); if (hit(B)) key('Escape', 'Escape'); prev = down; return; }
  // play
  const ls = stickOf(p, 0, 1); input.padStick.x = ls.x; input.padStick.y = ls.y;
  const rs = stickOf(p, 2, 3);
  input.padAim = rs.l > .3 && !down[VIEW] ? { x: rs.x, y: rs.y } : null;
  if (down[VIEW] && rs.l > .3) input.wheel += Math.sign(rs.y) * (now - (zoomT || now) > 120 ? 1 : 0) || 0, zoomT = now > zoomT + 120 ? now : zoomT; // View + right stick up / down: zoom
  if (hit(ATK)) { pressEdge('attack'); pressEdge('advance'); attack = true; input.attackHeld = true; }
  if (!down[ATK] && attack) { attack = false; input.attackHeld = false; }
  if (down[SHD] && !block) { block = true; input.blockHeld = true; }
  if (!down[SHD] && block) { block = false; input.blockHeld = false; }
  if (hit(RUN)) input.sprintHeld = !input.sprintHeld;
  // View: the satchel on its release, unless it was held as a shift for another button meanwhile
  if (hit(VIEW)) view = 1;
  if (view && down[VIEW]) for (const i in SHIFT) if (hit(+i)) { pressEdge(SHIFT[i]); view = 2; down[i] = 'shift'; }
  if (view && down[VIEW] && rs.l > .3) view = 2;
  if (view && !down[VIEW]) { if (view === 1) pressEdge('inventory'); view = 0; }
  // the shield held: Y / LB / RB cast skill places 6 to 8
  if (down[SHD]) for (const i in BANK2) if (hit(+i)) { pressEdge(BANK2[i]); pressEdge('advance'); down[i] = 'shift'; }
  for (const i in PLAY) if (hit(+i) && down[i] !== 'shift') { if (PLAY[i] === 'padmenu') continue; pressEdge(PLAY[i]); if (ADV.has(+i)) pressEdge('advance'); }
  prev = down;
}
let zoomT = 0;

// a real key press (the synthetic ones above are not trusted) hands the hints and the aim back to the keyboard
addEventListener('keydown', (e) => { if (e.isTrusted) input.padUsed = false; }, true);
addEventListener('gamepaddisconnected', () => { release(); input.padUsed = false; });
// a window lost: nothing stays held
addEventListener('blur', () => { release(); prev = []; });

// the help line in Settings > Controls
export const PAD_HELP = {
  he: 'שלט: סטיק שמאלי תנועה, סטיק ימני כיוון · A מכה (החזקה: טעונה) · B גלגול · X פעולה · Y / LB / RB כישורים 1-3 · RT כוח עליון · LT מגן · LT + Y / LB / RB כישורים 6-8 · חיצים: שיקוי חיים, שיקוי מאנה, רכוב, כישור 4 · L3 ריצה · R3 מפה · View תיק · View + Y חלון הכישורים · View + X יומן המשימות · View + סטיק ימני זום · Menu תפריט צד עם כל החלונות. בחלונות: חיצים או סטיק לבחירה, A בחירה / שימוש, X משני, Y מידע, B חזרה, LB / RB בין חלונות, LT / RT לשוניות.',
  en: 'Controller: left stick moves, right stick aims · A strike (hold: charged) · B roll · X use · Y / LB / RB skills 1-3 · RT ultimate · LT shield · LT + Y / LB / RB skills 6-8 · D-pad: health potion, mana potion, mount, skill 4 · L3 run · R3 map · View satchel · View + Y skills window · View + X quest log · View + right stick zoom · Menu side menu with every window. In windows: D-pad or stick to choose, A select / use, X secondary, Y info, B back, LB / RB between windows, LT / RT tabs.',
  es: 'Mando: stick izquierdo mueve, stick derecho apunta · A golpe (mantener: cargado) · B rodar · X usar · Y / LB / RB habilidades 1-3 · RT definitiva · LT escudo · LT + Y / LB / RB habilidades 6-8 · cruceta: poción de vida, de maná, montura, habilidad 4 · L3 correr · R3 mapa · View morral · View + Y ventana de habilidades · View + X diario de misiones · View + stick derecho zoom · Menu menú lateral con todas las ventanas. En ventanas: cruceta o stick para elegir, A elegir / usar, X secundaria, Y info, B atrás, LB / RB entre ventanas, LT / RT pestañas.',
};
