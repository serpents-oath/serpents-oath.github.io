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
// Roy 05.11, the second pass ("it didn't work and wasn't realistic to use it"): Settings > Controls > Controller (prefs.js)
//   padLayout   'standard' (above) or 'triggers' (RT strike, LT shield, A roll, X use, Y / B / LB skills 1-3, RB ultimate)
//   padSens     the left stick's response (higher: full speed sooner), the zoom and the scroll speed
//   padInvY     the right stick's up / down the other way (aim, zoom, scroll)
//   padRumble   a short rumble on heavy blows (rumble(), from main.js g.shake)
//   aimAssist   the right stick, else the walk, else her facing, bent toward a foe in a narrow cone (aimassist.js)
// and in windows: A on a text field opens the on-screen keyboard (padosk.js; the chat line opens it by itself, with quick
// messages); the world map pans with the right stick and zooms with LT / RT, and the focus there follows the places on it;
// every key hint drawn as a keyboard key (<kbd>Enter</kbd>, Esc, Space ...) shows the pad's own button while the pad is used
// (padui.js swapKbd); the dialogue's "Space or click to continue" says the pad's button (ui.js).
import { input, pressEdge } from './input.js';
import { raise } from './winmgr.js';
import { padKind, setKind, getKind, menuIsOpen, menuEl, openMenu, closeMenu, refreshMenu, padHints, padWindowList, swapKbd } from './padui.js';
import { pref } from './prefs.js';
import { isOnline } from './mode.js';
import { openOsk, closeOsk, oskOpen, oskEl, oskBack, oskSpace, oskAlpha, oskDone, isTextField } from './padosk.js';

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
// the one-press actions of play (Menu opens the side menu, padui.js; the settings are one of its entries), per layout
// (prefs.js padLayout). In every layout: X use, LT the shield (held; LT + a skill button: the second bank, skills 6 to 8),
// the D-pad potions / mount / skill 4, L3 run, R3 map, View satchel (View held: a shift), Menu the side menu.
const LAYOUTS = {
  standard: {
    press: { [B]: 'dodge', [X]: 'interact', [Y]: 'skill0', [LB]: 'skill1', [RB]: 'skill2', [RT]: 'skill3', [UP]: 'potion0', [DOWN]: 'potion1', [LEFT]: 'whistle', [RIGHT]: 'skill4', [R3]: 'map', [MENU]: 'padmenu' },
    hold: { [A]: 'attack', [LT]: 'block' }, bank2: { [Y]: 'skill5', [LB]: 'skill6', [RB]: 'skill7' }, adv: [B, X],
  },
  triggers: {
    press: { [A]: 'dodge', [X]: 'interact', [Y]: 'skill0', [B]: 'skill1', [LB]: 'skill2', [RB]: 'skill3', [UP]: 'potion0', [DOWN]: 'potion1', [LEFT]: 'whistle', [RIGHT]: 'skill4', [R3]: 'map', [MENU]: 'padmenu' },
    hold: { [RT]: 'attack', [LT]: 'block' }, bank2: { [Y]: 'skill5', [B]: 'skill6', [LB]: 'skill7' }, adv: [A, X],
  },
};
// with View held: the windows that have no button of their own (the keys K and U)
const SHIFT = { [Y]: 'skills', [X]: 'quests' };
const TOGGLE = { [L3]: 'sprint' };
const btnOf = (tbl, a) => +Object.keys(tbl).find((i) => tbl[i] === a);
let LAY = null, layName = '', PLAY = null, HOLD = null, BANK2 = null, ADV = null, ATK = A, SHD = LT;
const RUN = btnOf(TOGGLE, 'sprint');
function layout() {
  const n = LAYOUTS[pref('padLayout')] ? pref('padLayout') : 'standard';
  if (n === layName) return LAY;
  layName = n; LAY = LAYOUTS[n]; PLAY = LAY.press; HOLD = LAY.hold; BANK2 = LAY.bank2; ADV = new Set(LAY.adv);
  ATK = btnOf(HOLD, 'attack'); SHD = btnOf(HOLD, 'block');
  return LAY;
}
layout();
// the whole mapping as data, for the controller picture in Settings > Controls (paddiagram.js) and the HUD's labels
// (controls.js): what they show is read from the same tables pollPad uses, so the picture and the controller never disagree
const mapOf = (L) => Object.freeze({
  buttons: Object.freeze({ A, B, X, Y, LB, RB, LT, RT, VIEW, MENU, L3, R3, UP, DOWN, LEFT, RIGHT }),
  press: Object.freeze({ ...L.press }), hold: Object.freeze({ ...L.hold }), toggle: Object.freeze({ ...TOGGLE }),
  view: Object.freeze({ tap: 'inventory', shift: Object.freeze({ ...SHIFT }), zoom: true }),
  bank2: Object.freeze({ ...L.bank2 }),
  sticks: Object.freeze({ left: 'move', right: 'aim' }),
});
export const PAD_MAP = mapOf(LAYOUTS.standard);
export const PAD_MAPS = Object.freeze({ standard: PAD_MAP, triggers: mapOf(LAYOUTS.triggers) });
export const padMap = () => (layout(), PAD_MAPS[layName] || PAD_MAP);
const NAME = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D▲', 'D▼', 'D◀', 'D▶'];
// the HUD's button names for each action in the current layout (controls.js PAD_LABELS: { action: 'A', skill5: 'LT+Y', ... })
export function padActionNames(L = (layout(), LAY)) {
  const out = {};
  for (const [i, a] of Object.entries(L.press)) if (a !== 'padmenu') out[a] = NAME[+i];
  for (const [i, a] of Object.entries(L.hold)) out[a] = NAME[+i];
  for (const [i, a] of Object.entries(TOGGLE)) out[a] = NAME[+i];
  for (const [i, a] of Object.entries(L.bank2)) out[a] = 'LT+' + NAME[+i];
  out.inventory = 'View'; out.pause = 'Menu'; out.skills = 'View+Y'; out.quests = 'View+X';
  return out;
}

let prev = [];
let attack = false, block = false, menuWas = false;
let view = 0; // View: 1 held in play, 2 held and used as a shift (its release opens nothing)
let navDir = null, navNext = 0, navN = 0, navN0 = false, usedPrev = false, curRoot = null, panT = 0, zoomT = 0;
let oskFor = null, oskChat = false; // the text field the on-screen keyboard was opened for (by itself once per opening)
const lastFocus = new WeakMap(); // a window -> the button the pad had chosen in it

function firstPad() {
  const list = navigator.getGamepads?.() || [];
  for (const p of list) if (p && p.connected) return p;
  return null;
}
const pressed = (p, i) => { const b = p.buttons[i]; return !!b && (b.pressed || b.value > .45); };
// a stick with a round deadzone (dz) rescaled so it starts from 0 at its edge; resp: the response curve (1 linear, <1 sooner)
function stickOf(p, ix, iy, dz = .2, resp = 1) {
  const x = p.axes[ix] || 0, y = p.axes[iy] || 0, l = Math.hypot(x, y);
  if (l < dz) return { x: 0, y: 0, l: 0 };
  const m = Math.pow(Math.min(1, (l - dz) / (1 - dz * 1.08)), resp), k = Math.min(1, m) / l;
  return { x: x * k, y: y * k, l: Math.min(1, m) };
}
const sens = () => pref('padSens') || 1;
const invY = () => (pref('padInvY') ? -1 : 1);
// let go of everything the pad holds (switched off, a window opened, the pad unplugged)
function release() {
  input.padStick.x = input.padStick.y = 0; input.padAim = null;
  if (attack) { attack = false; input.attackHeld = false; }
  if (block) { block = false; input.blockHeld = false; }
}
// a short rumble (main.js g.shake: heavy blows); strength 0..1; nothing without the setting or a pad that rumbles
export function rumble(strength = .5, ms = 140) {
  if (!on || !input.padUsed || !pref('padRumble')) return false;
  const p = firstPad(), act = p?.vibrationActuator; if (!act?.playEffect) return false;
  const s = Math.max(0, Math.min(1, strength));
  try { act.playEffect('dual-rumble', { duration: Math.round(ms), startDelay: 0, strongMagnitude: s, weakMagnitude: Math.min(1, s * 1.3) })?.catch?.(() => {}); } catch { return false; }
  return true;
}

// the window the controller works in: the newest open dialog, overlay or window; the home screen; else none (play)
const WIN_SEL = '#ui > .overlay:not(.hidden), #ui > .kbov:not(.hidden), .win:not(.hidden), [role="dialog"], [role="alertdialog"], #dialog.choice:not(.hidden)';
const shown = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden], .hidden');
// every open window that has something to choose, in the order they were made
function winRoots() {
  const seen = new Set(), out = [];
  for (const el of document.querySelectorAll(WIN_SEL)) {
    if (el.id === 'padmenu' || el.id === 'padosk' || !shown(el) || !focusables(el).length) continue;
    out.push(el); seen.add(el);
  }
  return out.filter((el) => !out.some((o) => o !== el && el.contains(o) && !o.contains(el) && o.matches('[role="dialog"], .win') && el.matches('.overlay, .win')) || el.matches('.win'));
}
function menuRoot(state) {
  if (oskOpen()) return oskEl();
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
  return [...root.querySelectorAll(FOC)].filter((el) => !el.disabled && el.getAttribute('aria-disabled') !== 'true' && !(el.tabIndex < 0 && el.getAttribute('role') !== 'tab') && shown(el) && el.id !== 'fpsmeter' && !(el.type === 'hidden'));
}
const centre = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
// the nearest button in that direction (a little off to the side counts double); none that way: the far side of the same
// row or column (wraps round, as console menus do), so a long list never traps the focus at its end
function move(root, dx, dy) {
  const list = focusables(root); if (!list.length) return;
  const cur = document.activeElement;
  if (!list.includes(cur)) { const mem = lastFocus.get(root); focus(list.includes(mem) ? mem : list.find((el) => el.matches('[aria-selected="true"], .slab:not(.ghost), .bcell.sel, .snode.sel')) || list[0], root); return; }
  if (cur.matches('input[type="range"]') && dx) { step(cur, dx); return; }
  if (cur.tagName === 'SELECT' && dy && !root.matches('.padmenu')) { // a list of choices: up / down picks the next one (as the keys do)
    const n = cur.selectedIndex + dy; if (n >= 0 && n < cur.options.length) { cur.selectedIndex = n; cur.dispatchEvent(new Event('input', { bubbles: true })); cur.dispatchEvent(new Event('change', { bubbles: true })); return; }
  }
  const c = centre(cur);
  let best = null, bs = Infinity;
  for (const el of list) {
    if (el === cur) continue;
    const e = centre(el), vx = e.x - c.x, vy = e.y - c.y;
    const along = vx * dx + vy * dy; if (along < 4) continue;
    const s = along + Math.abs(vx * dy - vy * dx) * 2;
    if (s < bs) { bs = s; best = el; }
  }
  if (!best && dy) { // the end of a list: round to its other end (the button furthest back, nearest in line)
    let fs = -Infinity;
    for (const el of list) { if (el === cur) continue; const e = centre(el), back = -((e.x - c.x) * dx + (e.y - c.y) * dy), side = Math.abs((e.x - c.x) * dy - (e.y - c.y) * dx); if (back < 4) continue; const s = back - side; if (s > fs) { fs = s; best = el; } }
  }
  if (best) focus(best, root);
}
// the focus dropped to the page (its button was disabled or redrawn): the remembered button, else the one nearest where it was
let lastRect = null;
function regain(root) {
  const list = focusables(root); if (!list.length) return;
  const mem = lastFocus.get(root); if (mem && list.includes(mem)) { focus(mem, root); return; }
  let best = list[0];
  if (lastRect) { const cx = lastRect.left + lastRect.width / 2, cy = lastRect.top + lastRect.height / 2; let bd = Infinity; for (const el of list) { const e = centre(el), d = Math.hypot(e.x - cx, e.y - cy); if (d < bd) { bd = d; best = el; } } }
  focus(best, root);
}
// a direction in a window: first the focused button's own arrow key (a window that walks its own grid or list, steps a
// creator's row, turns a tab row, does it as for the keyboard); a key nobody took: the nearest button that way (move)
const ARROW = { '0,-1': 'ArrowUp', '0,1': 'ArrowDown', '-1,0': 'ArrowLeft', '1,0': 'ArrowRight' };
function nav(root, dx, dy) {
  const a = document.activeElement, k = ARROW[dx + ',' + dy];
  if (k && a && a !== document.body && root.contains(a) && !root.matches('#worldmap, #padosk, .padmenu') && !a.matches('input, select, textarea, .mapview')) {
    const ev = new KeyboardEvent('keydown', { code: k, key: k, bubbles: true, cancelable: true });
    a.dispatchEvent(ev); a.dispatchEvent(new KeyboardEvent('keyup', { code: k, key: k, bubbles: true, cancelable: true }));
    const now = document.activeElement; // (taken: the focus moved, or a row that steps its own value took it)
    if (ev.defaultPrevented && now !== document.body && (now !== a || a.matches('.crow'))) return;
  }
  move(root, dx, dy);
}
function focus(el, root = null) {
  try { el.focus({ preventScroll: true, focusVisible: true }); } catch { el.focus(); }
  el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  // the world map: a place out of sight is brought into the middle (its markers ride a transform, not a scroll)
  const map = (root || el).closest?.('#worldmap') || el.closest?.('#worldmap');
  if (map && el.matches('.mk') && map.__centerOn) { const v = map.querySelector('.mapview')?.getBoundingClientRect(), r = el.getBoundingClientRect(); if (v && (r.left < v.left + 20 || r.right > v.right - 20 || r.top < v.top + 20 || r.bottom > v.bottom - 20)) map.__centerOn(el); }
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
// LB / RB: the window's tabs when it has any (the console way); else on to the next open window
function cycle(root, d) {
  if (tab(root, d)) return;
  const all = winRoots();
  if (all.length < 2) return;
  const i = Math.max(0, all.indexOf(root)), n = all[(i + d + all.length) % all.length];
  curRoot = n; raise(n);
  const list = focusables(n), mem = lastFocus.get(n);
  focus(list.includes(mem) ? mem : list.find((el) => el.matches('[aria-selected="true"], .bcell.sel, .snode.sel')) || list[0], n);
}
// LT / RT: the next open window (when there is more than one), else the tabs
function cycleWin(root, d) {
  const all = winRoots();
  if (all.length < 2) { tab(root, d); return; }
  const i = Math.max(0, all.indexOf(root)), n = all[(i + d + all.length) % all.length];
  curRoot = n; raise(n);
  const list = focusables(n), mem = lastFocus.get(n);
  focus(list.includes(mem) ? mem : list.find((el) => el.matches('[aria-selected="true"], .bcell.sel, .snode.sel')) || list[0], n);
}
function scroll(root, dy) {
  let el = document.activeElement;
  while (el && el !== root.parentElement) { if (el.scrollHeight > el.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) break; el = el.parentElement; }
  if (!el || el === root.parentElement) el = [...root.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) || root;
  el.scrollTop += dy;
}
// A: a click, except where the window keeps its real work for a double click or a key (the satchel's cards and the sale list
// wear / use / sell on Enter, a skill on the tree casts when it is already the chosen one); a text field: the on-screen keyboard
function press(el) {
  if (isTextField(el)) { openOsk(el, { send: null }); oskFor = el; oskChat = false; return; }
  if (el.matches('.bcell[data-k], .sppick')) { key('Enter', 'Enter', {}, el); return; }
  if (el.matches('.snode')) { if (el.classList.contains('sel')) key('Enter', 'Enter', { shiftKey: true }, el); else el.click(); return; }
  if (el.matches('input[type="checkbox"], input[type="radio"]')) { el.click(); return; }
  if (el.tagName === 'SELECT') { const n = (el.selectedIndex + 1) % Math.max(1, el.options.length); el.selectedIndex = n; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return; }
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
  const bk = root.querySelector('.sfoot .back'); if (bk && shown(bk)) { bk.click(); return; } // (the sale window: back to the shop's wares)
  const x = root.querySelector('[data-a="close"], .x, button.close, [aria-label="Close"], [aria-label="סגירה"], [aria-label="Cerrar"]');
  if (x && shown(x)) { x.click(); return; }
  key('Escape', 'Escape', {}, root.contains(document.activeElement) ? null : root);
}
// the chat line (online/chat.js): Send is its own Enter, B its own Escape
const chatField = (el) => !!el?.closest?.('.rt-entry');
function openChatOsk(el) {
  oskFor = el; oskChat = true;
  openOsk(el, { quick: true, send: (f) => { oskChat = false; f.focus({ preventScroll: true }); key('Enter', 'Enter', {}, f); } });
}

// the pad is only ever read while the page is shown; unplugged mid-game or a hidden tab drops everything it held
function sniff(p) {
  if (!armed) return;
  if (!p.buttons.some((_, i) => pressed(p, i))) return;
  on = true; armed = false; input.padUsed = true; input.mouseMoved = false;
  try { autoHook?.(p); } catch (e) { console.warn('pad', e); }
}

// the on-screen keyboard open: its own buttons (padosk.js)
function oskButtons(hit) {
  if (hit(X)) oskBack();
  if (hit(Y)) oskSpace();
  if (hit(LB)) oskAlpha(-1);
  if (hit(RB)) oskAlpha(1);
  if (hit(MENU)) { oskDone(); return true; }
  if (hit(B)) { const f = oskFor, chat = oskChat; oskChat = false; closeOsk(!chat); if (chat && f?.isConnected) { f.focus({ preventScroll: true }); key('Escape', 'Escape', {}, f); } return true; }
  return false;
}
// the world map: the right stick pans (its own arrow keys), LT / RT zoom, so a place far off is reached without the mouse
function mapStick(root, p, now) {
  const view = root.querySelector('.mapview'); if (!view) return;
  const rs = stickOf(p, 2, 3, .25);
  if (rs.l && now >= panT) {
    panT = now + 90 / sens();
    const kx = Math.abs(rs.x) > .35 ? (rs.x > 0 ? 'ArrowRight' : 'ArrowLeft') : null, ky = Math.abs(rs.y) > .35 ? (rs.y * invY() > 0 ? 'ArrowDown' : 'ArrowUp') : null;
    if (kx) key(kx, kx, {}, view); if (ky) key(ky, ky, {}, view);
  }
}

// once a frame from the main loop, before the game reads its input
export function pollPad(state) {
  if (document.hidden) { if (on) release(); return; }
  const p = firstPad();
  if (p) setKind(padKind(p.id || ''), kindHook);
  if (!on) { if (p) sniff(p); if (!on) return; }
  layout();
  if (input.padUsed !== usedPrev) { usedPrev = input.padUsed; swapKbd(usedPrev); try { usedHook?.(usedPrev); } catch { /* */ } }
  if (!p) { release(); prev = []; if (menuIsOpen()) closeMenu(); if (oskOpen()) closeOsk(); padHints(false); document.body.classList.remove('padnav'); return; }
  const now = performance.now();
  const down = p.buttons.map((_, i) => pressed(p, i));
  const hit = (i) => down[i] && !prev[i];
  const any = down.some(Boolean) || Math.abs(p.axes[0] || 0) > .3 || Math.abs(p.axes[1] || 0) > .3 || Math.abs(p.axes[2] || 0) > .3 || Math.abs(p.axes[3] || 0) > .3;
  if (any) { input.padUsed = true; input.mouseMoved = false; }
  if (input.padUsed) swapKbd(true, now);
  const g = window.__g;
  const canMenu = state === 'play' && !g?.cutscene && !document.getElementById('pause');
  // Menu: the side menu (a second press, or B, puts it away); in the settings window it closes that, as B does
  if (hit(MENU) && !oskOpen() && !(document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && !menuIsOpen())) {
    if (menuIsOpen()) { closeMenu(); prev = down; return; }
    if (canMenu) { release(); openMenu(); menuWas = true; prev = down; document.body.classList.toggle('padnav', input.padUsed); padHints(false); return; }
  }
  if (menuIsOpen()) refreshMenu();
  // the chat line opened while the pad is in use (Enter on the side menu's Chat, or by the keys): the keyboard comes with it
  const fa0 = document.activeElement;
  if (input.padUsed && !oskOpen() && chatField(fa0) && isTextField(fa0) && oskFor !== fa0) openChatOsk(fa0);
  if (!chatField(fa0) && oskFor && !oskOpen() && fa0 !== oskFor) oskFor = null;
  const root = menuRoot(state);
  document.body.classList.toggle('padnav', !!root && input.padUsed);
  padHints(!!root && input.padUsed && state === 'play' && !menuIsOpen() && !document.getElementById('title'), root);
  if (root) {
    if (!menuWas) release();
    menuWas = true; view = 0; // (a View held into a window opens nothing when it is let go)
    const act0 = document.activeElement; if (act0 && root.contains(act0) && act0 !== root) { lastFocus.set(root, act0); lastRect = act0.getBoundingClientRect(); }
    else if (input.padUsed && root.id !== 'title' && root !== document.body && (!act0 || act0 === document.body)) regain(root); // the focus fell out (a button sold out, a list redrawn): back to the nearest
    const ls = stickOf(p, 0, 1, .3);
    let dir = down[UP] ? [0, -1] : down[DOWN] ? [0, 1] : down[LEFT] ? [-1, 0] : down[RIGHT] ? [1, 0] : null;
    if (!dir && ls.l > .5) dir = Math.abs(ls.x) > Math.abs(ls.y) ? [Math.sign(ls.x), 0] : [0, Math.sign(ls.y)];
    const id = dir && dir.join(), rep = 130 / Math.sqrt(sens());
    if (!id) { navDir = null; navN0 = false; }
    else if (id !== navDir) { navDir = id; navNext = now + 380; navN = 0; navN0 = false; nav(root, dir[0], dir[1]); }
    else if (++navN >= (navN0 ? 3 : 14) && now >= navNext) { navNext = now + rep; navN0 = true; navN = 0; nav(root, dir[0], dir[1]); } // (held: after a pause, and never from one slow frame)
    const a = document.activeElement, onItem = a && a !== document.body && root.contains(a) && focusables(root).includes(a);
    if (hit(A)) {
      if (onItem) press(a); else focus(focusables(root)[0], root);
      pressEdge('advance');
    }
    if (oskOpen() && root === oskEl()) { oskButtons(hit); prev = down; return; }
    if (menuIsOpen()) { if (hit(B)) closeMenu(); prev = down; return; }
    if (hit(X) && onItem) second(a);
    if (hit(Y) && onItem) info(a);
    if (hit(B) || hit(MENU)) closeWin(root);
    if (hit(LB)) cycle(root, -1);
    if (hit(RB)) cycle(root, 1);
    const map = root.id === 'worldmap' ? root : null;
    if (map) {
      if (hit(LT)) key('Minus', '-', {}, map.querySelector('.mapview'));
      if (hit(RT)) key('Equal', '+', {}, map.querySelector('.mapview'));
      mapStick(map, p, now);
    } else {
      if (hit(LT)) cycleWin(root, -1);
      if (hit(RT)) cycleWin(root, 1);
      const rs = stickOf(p, 2, 3, .25); if (rs.l) scroll(root, rs.y * invY() * 18 * sens());
    }
    prev = down; return;
  }
  menuWas = false; navDir = null;
  if (state !== 'play') { prev = down; view = 0; return; }
  // a text field has the focus (the chat): A brings the keyboard back, B puts the field away, the rest is typing
  const fa = document.activeElement;
  if (fa && /^(INPUT|TEXTAREA)$/.test(fa.tagName)) {
    release();
    if (hit(A) && isTextField(fa)) { if (chatField(fa)) openChatOsk(fa); else { openOsk(fa); oskFor = fa; } }
    else if (hit(B)) key('Escape', 'Escape');
    prev = down; return;
  }
  // play
  const ls = stickOf(p, 0, 1, .2, 1 / Math.max(.5, sens())); input.padStick.x = ls.x; input.padStick.y = ls.y;
  const rs = stickOf(p, 2, 3, .25);
  input.padAim = rs.l > .25 && !down[VIEW] ? { x: rs.x, y: rs.y * invY() } : null;
  if (down[VIEW] && rs.l > .3 && Math.abs(rs.y) > Math.abs(rs.x) && now - zoomT > 120 / sens()) { input.wheel += Math.sign(rs.y * invY()); zoomT = now; } // View + right stick up / down: zoom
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
  // the shield held: the bank-2 buttons cast skill places 6 to 8
  if (down[SHD]) for (const i in BANK2) if (hit(+i)) { pressEdge(BANK2[i]); pressEdge('advance'); down[i] = 'shift'; }
  for (const i in PLAY) if (hit(+i) && down[i] !== 'shift') { if (PLAY[i] === 'padmenu') continue; pressEdge(PLAY[i]); if (ADV.has(+i)) pressEdge('advance'); }
  prev = down;
}

// a real key press (the synthetic ones above are not trusted) hands the hints and the aim back to the keyboard
addEventListener('keydown', (e) => { if (e.isTrusted) input.padUsed = false; }, true);
addEventListener('gamepaddisconnected', () => { release(); input.padUsed = false; });
// a window lost: nothing stays held
addEventListener('blur', () => { release(); prev = []; });

// the help line in Settings > Controls
export const PAD_HELP = {
  he: 'שלט: סטיק שמאלי תנועה, סטיק ימני כיוון · A מכה (החזקה: טעונה) · B גלגול · X פעולה · Y / LB / RB כישורים 1-3 · RT כוח עליון · LT מגן · LT + Y / LB / RB כישורים 6-8 · חיצים: שיקוי חיים, שיקוי מאנה, רכוב, כישור 4 · L3 ריצה · R3 מפה · View תיק · View + Y חלון הכישורים · View + X יומן המשימות · View + סטיק ימני זום · Menu תפריט צד עם כל החלונות. בחלונות: חיצים או סטיק לבחירה, A בחירה / שימוש, X משני, Y מידע, B חזרה, LB / RB לשוניות, LT / RT בין חלונות, A על שדה טקסט: מקלדת.',
  en: 'Controller: left stick moves, right stick aims · A strike (hold: charged) · B roll · X use · Y / LB / RB skills 1-3 · RT ultimate · LT shield · LT + Y / LB / RB skills 6-8 · D-pad: health potion, mana potion, mount, skill 4 · L3 run · R3 map · View satchel · View + Y skills window · View + X quest log · View + right stick zoom · Menu side menu with every window. In windows: D-pad or stick to choose, A select / use, X secondary, Y info, B back, LB / RB tabs, LT / RT between windows, A on a text field: on-screen keyboard.',
  es: 'Mando: stick izquierdo mueve, stick derecho apunta · A golpe (mantener: cargado) · B rodar · X usar · Y / LB / RB habilidades 1-3 · RT definitiva · LT escudo · LT + Y / LB / RB habilidades 6-8 · cruceta: poción de vida, de maná, montura, habilidad 4 · L3 correr · R3 mapa · View morral · View + Y ventana de habilidades · View + X diario de misiones · View + stick derecho zoom · Menu menú lateral con todas las ventanas. En ventanas: cruceta o stick para elegir, A elegir / usar, X secundaria, Y info, B atrás, LB / RB pestañas, LT / RT entre ventanas, A en un campo de texto: teclado en pantalla.',
};
// charge65 (Roy 10.11): online the held, charged blow is the archer's only (the Kneeling Shot, js/online/kneelshot.js)
// Roy 06.12 (campaign: no heavy attack any more, main.js g.chargeGate): A strikes, held it strikes on; LT stays the shield
if (!isOnline()) { PAD_HELP.he = PAD_HELP.he.replace('A מכה (החזקה: טעונה)', 'A מכה'); PAD_HELP.en = PAD_HELP.en.replace('A strike (hold: charged)', 'A strike'); if (PAD_HELP.es) PAD_HELP.es = PAD_HELP.es.replace('A golpe (mantener: cargado)', 'A golpe'); }
if (isOnline()) { PAD_HELP.he = PAD_HELP.he.replace('A מכה (החזקה: טעונה)', 'A מכה (קשתים עם קשת, החזקה: הירייה המכריעה)'); PAD_HELP.en = PAD_HELP.en.replace('A strike (hold: charged)', 'A strike (archers with a bow, hold: Kneeling Shot)'); if (PAD_HELP.es) PAD_HELP.es = PAD_HELP.es.replace('A golpe (mantener: cargado)', 'A golpe (arqueros con arco, mantener: disparo de rodilla)'); }
