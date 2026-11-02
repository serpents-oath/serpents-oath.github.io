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

const KEY = 'so_pad';
let on = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
export const padOn = () => on;
export function setPad(v) {
  on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage off: this session only */ }
  if (!on) release();
  document.body.classList.toggle('padnav', false);
}
export const padConnected = () => !!firstPad();

// standard mapping button numbers
const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, VIEW = 8, MENU = 9, L3 = 10, R3 = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
// the one-press actions of play
const PLAY = { [B]: 'dodge', [X]: 'interact', [Y]: 'skill0', [LB]: 'skill1', [RB]: 'skill2', [RT]: 'skill3', [UP]: 'potion0', [DOWN]: 'potion1', [LEFT]: 'whistle', [RIGHT]: 'skill4', [R3]: 'map', [MENU]: 'pause' };
// with View held: the windows that have no button of their own (the keys K and U)
const SHIFT = { [Y]: 'skills', [X]: 'quests' };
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
  view: Object.freeze({ tap: 'inventory', shift: Object.freeze({ ...SHIFT }) }),
  sticks: Object.freeze({ left: 'move', right: 'aim' }),
});

let prev = [];
let attack = false, block = false, menuWas = false;
let view = 0; // View: 1 held in play, 2 held and used as a shift (its release opens nothing)
let navDir = null, navNext = 0;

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
const WIN_SEL = '#ui > .overlay:not(.hidden), #ui > .kbov:not(.hidden), .win:not(.hidden), [role="dialog"], [role="alertdialog"]';
const shown = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden], .hidden');
function menuRoot(state) {
  const all = [...document.querySelectorAll(WIN_SEL)].filter(shown).filter((el) => focusables(el).length);
  if (all.length) {
    const act = document.activeElement;
    const own = all.filter((el) => el.contains(act));
    return own.length ? own[own.length - 1] : all[all.length - 1];
  }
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
  if (!list.includes(cur)) { focus(list.find((el) => el.matches('[aria-selected="true"], .slab:not(.ghost)')) || list[0]); return; }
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
function focus(el) { el.focus({ preventScroll: true }); el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
function step(el, d) {
  const st = +el.step || 1, v = Math.min(+el.max || 100, Math.max(+el.min || 0, +el.value + d * st * Math.max(1, Math.round(((+el.max || 100) - (+el.min || 0)) / st / 20))));
  el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
}
function key(code, k) {
  const t = document.activeElement || document.body;
  t.dispatchEvent(new KeyboardEvent('keydown', { code, key: k, bubbles: true, cancelable: true }));
  t.dispatchEvent(new KeyboardEvent('keyup', { code, key: k, bubbles: true, cancelable: true }));
}
function tab(root, d) {
  const tabs = [...root.querySelectorAll('[role="tab"]')].filter(shown); if (!tabs.length) return;
  const i = Math.max(0, tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'));
  const n = tabs[(i + d + tabs.length) % tabs.length]; n.click(); n.focus({ preventScroll: true });
}
function scroll(root, dy) {
  let el = document.activeElement;
  while (el && el !== root.parentElement) { if (el.scrollHeight > el.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) break; el = el.parentElement; }
  if (!el || el === root.parentElement) el = [...root.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) || root;
  el.scrollTop += dy;
}

// once a frame from the main loop, before the game reads its input
export function pollPad(state) {
  if (!on) return;
  const p = firstPad();
  if (!p) { release(); prev = []; return; }
  const now = performance.now();
  const down = p.buttons.map((_, i) => pressed(p, i));
  const hit = (i) => down[i] && !prev[i];
  const any = down.some(Boolean) || Math.abs(p.axes[0] || 0) > .3 || Math.abs(p.axes[1] || 0) > .3 || Math.abs(p.axes[2] || 0) > .3 || Math.abs(p.axes[3] || 0) > .3;
  if (any) { input.padUsed = true; input.mouseMoved = false; }
  const root = menuRoot(state);
  document.body.classList.toggle('padnav', !!root && input.padUsed);
  if (root) {
    if (!menuWas) release();
    menuWas = true; view = 0; // (a View held into a window opens nothing when it is let go)
    const ls = stickOf(p, 0, 1);
    let dir = down[UP] ? [0, -1] : down[DOWN] ? [0, 1] : down[LEFT] ? [-1, 0] : down[RIGHT] ? [1, 0] : null;
    if (!dir && ls.l > .55) dir = Math.abs(ls.x) > Math.abs(ls.y) ? [Math.sign(ls.x), 0] : [0, Math.sign(ls.y)];
    const id = dir && dir.join();
    if (!id) navDir = null;
    else if (id !== navDir) { navDir = id; navNext = now + 380; move(root, dir[0], dir[1]); }
    else if (now >= navNext) { navNext = now + 130; move(root, dir[0], dir[1]); }
    if (hit(A)) {
      const a = document.activeElement;
      if (a && root.contains(a) && a !== document.body && focusables(root).includes(a)) a.click(); else { focus(focusables(root)[0]); }
      pressEdge('advance');
    }
    if (hit(B) || hit(MENU)) key('Escape', 'Escape');
    if (hit(LB)) tab(root, -1);
    if (hit(RB)) tab(root, 1);
    const rs = stickOf(p, 2, 3); if (rs.l) scroll(root, rs.y * 18);
    prev = down; return;
  }
  menuWas = false; navDir = null;
  if (state !== 'play') { prev = down; view = 0; return; }
  // play
  const ls = stickOf(p, 0, 1); input.padStick.x = ls.x; input.padStick.y = ls.y;
  const rs = stickOf(p, 2, 3); input.padAim = rs.l > .3 ? { x: rs.x, y: rs.y } : null;
  if (hit(ATK)) { pressEdge('attack'); pressEdge('advance'); attack = true; input.attackHeld = true; }
  if (!down[ATK] && attack) { attack = false; input.attackHeld = false; }
  if (down[SHD] && !block) { block = true; input.blockHeld = true; }
  if (!down[SHD] && block) { block = false; input.blockHeld = false; }
  if (hit(RUN)) input.sprintHeld = !input.sprintHeld;
  // View: the satchel on its release, unless it was held as a shift for another button meanwhile
  if (hit(VIEW)) view = 1;
  if (view && down[VIEW]) for (const i in SHIFT) if (hit(+i)) { pressEdge(SHIFT[i]); view = 2; down[i] = 'shift'; }
  if (view && !down[VIEW]) { if (view === 1) pressEdge('inventory'); view = 0; }
  for (const i in PLAY) if (hit(+i) && down[i] !== 'shift') { pressEdge(PLAY[i]); if (ADV.has(+i)) pressEdge('advance'); }
  prev = down;
}

// the help line in Settings > Controls
export const PAD_HELP = {
  he: 'שלט: סטיק שמאלי תנועה, סטיק ימני כיוון · A מכה (החזקה: טעונה) · B גלגול · X פעולה · Y / LB / RB כישורים 1-3 · RT כוח עליון · LT מגן · חיצים: שיקוי חיים, שיקוי מאנה, רכוב, כישור 4 · L3 ריצה · R3 מפה · View תיק · View + Y חלון הכישורים · View + X יומן המשימות · Menu הפסקה. בחלונות: חיצים או סטיק לבחירה, A לחיצה, B סגירה, LB / RB לשוניות.',
  en: 'Controller: left stick moves, right stick aims · A strike (hold: charged) · B roll · X use · Y / LB / RB skills 1-3 · RT ultimate · LT shield · D-pad: health potion, mana potion, mount, skill 4 · L3 run · R3 map · View satchel · View + Y skills window · View + X quest log · Menu pause. In windows: D-pad or stick to choose, A to press, B to close, LB / RB for tabs.',
  es: 'Mando: stick izquierdo mueve, stick derecho apunta · A golpe (mantener: cargado) · B rodar · X usar · Y / LB / RB habilidades 1-3 · RT definitiva · LT escudo · cruceta: poción de vida, de maná, montura, habilidad 4 · L3 correr · R3 mapa · View morral · View + Y ventana de habilidades · View + X diario de misiones · Menu pausa. En ventanas: cruceta o stick para elegir, A pulsar, B cerrar, LB / RB pestañas.',
};
