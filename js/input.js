// Unified input: keyboard + mouse, and on-screen touch controls. Keys go through the binding table in keys.js.
import { keys, isModifier } from './keys.js';
export const input = {
  keys: new Set(), mx: 0, my: 0, mouseMoved: false, mouseIn: false,
  attackHeld: false, blockHeld: false, sprintHeld: false,
  edges: new Set(), // one-frame presses: attack, dodge, interact, advance, pause
  touch: false, stick: { x: 0, y: 0 }, wheel: 0,
  padStick: { x: 0, y: 0 }, padAim: null, padUsed: false, // the controller (gamepad.js): its left stick, its right stick's aim, and whether it was the last thing used
  rotL: false, rotR: false, dragX: 0,
  enabled: true,
  keyMove: true, rmbHook: null, // Roy 08.11 (clickmove.js): keyMove false = WASD / arrows do not walk her (Mouse movement mode); rmbHook(e) -> true = the right button was taken as MoveTo, not the Guard
};
const press = (e) => input.edges.add(e);
export const consume = (e) => { if (input.edges.has(e)) { input.edges.delete(e); return true; } return false; };
export const clearEdges = () => input.edges.clear();

// held actions go through the key table (keys.js): any key the action sits on
export const held = (action) => { for (const c of keys.keysOf(action)) if (input.keys.has(c)) return true; return false; };
export function moveVector() {
  let x = 0, y = 0;
  if (input.keyMove) { // (Mouse movement mode, clickmove.js: the keys do not walk her; the stick and the pad still do)
    if (held('up')) y -= 1;
    if (held('down')) y += 1;
    if (held('left')) x -= 1;
    if (held('right')) x += 1;
  }
  x += input.stick.x + input.padStick.x; y += input.stick.y + input.padStick.y;
  const l = Math.hypot(x, y);
  if (l > 1) { x /= l; y /= l; }
  return { x, y };
}

// one-press actions: the key's action is pressed as an edge of the same name (skill0..5, potion0/1, whistle, map, inventory, pause)
export const pressEdge = press;
let tapKey = null; // the speed key on a modifier fires on release, if no other key went with it (left Ctrl: x1.5; Ctrl+W stays the browser's)
const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') || e.target?.isContentEditable;
// nopause (Roy 26.10: "nothing pauses"): the game runs on under every window (map, satchel, skills, shops, scrolls, keys, the
// online settings). While a window has the focus, the keys it uses itself (arrows, Home / End, Page keys, Space and Enter on
// its buttons, Delete) stay the window's and never reach her; everything else (WASD, skills, potions, Esc) still does. A text
// field keeps every key (typing() above). moveKey(e): a walking key that is not one of those, so a window that swallows its
// keys (the shops and scrolls) still lets her walk away.
const WIN_SEL = '.overlay, .win, .kbov, [role="dialog"], [role="alertdialog"]';
const WIN_KEYS = /^(Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown|Space|Enter|NumpadEnter|Delete|Backspace)$/;
// an arrow key bound to walking, pressed on the world map: it walks her, the map does not swallow it
const mapWalkKey = (e) => /^Arrow/.test(e.code || '') && /^(up|down|left|right)$/.test(keys.actionOf(e.code) || '') && !!e.target?.closest?.('#worldmap');
export const windowKey = (e) => WIN_KEYS.test(e.code || '') && !!e.target?.closest?.(WIN_SEL) && !mapWalkKey(e);
export const moveKey = (e) => !WIN_KEYS.test(e.code || '') && /^(up|down|left|right|sprint)$/.test(keys.actionOf(e.code) || '');

export function initInput(canvas) {
  window.addEventListener('keydown', (e) => {
    const a = keys.actionOf(e.code);
    if (typing(e) || windowKey(e)) return; // nopause: a text field's keys, and a focused window's own keys, are not hers
    if (e.repeat) { if (a) e.preventDefault(); return; }
    input.keys.add(e.code);
    if (e.ctrlKey && /^(Key|Digit)/.test(e.code) && !typing(e)) e.preventDefault(); // Ctrl+S/R/D/F mid-game do nothing (the browser keeps Ctrl+W/T/N)
    const tap = tapKey === null && a === 'fast' && isModifier(e.code) ? e.code : null; tapKey = tap;
    if (e.code === 'Space' && !typing(e)) { press('advance'); e.preventDefault(); } // Space always moves dialogue on too ("Space or click to continue"), whatever it is bound to
    if (!a || typing(e)) return;
    if (!tap && !/^(Escape|Enter|F5|F11|F12)$/.test(e.code)) e.preventDefault(); // a bound key does only its game job (Space doesn't scroll, Tab doesn't move focus)
    if (tap) return; // fires on release
    fire(a);
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
    const a = keys.actionOf(e.code);
    if (tapKey && tapKey === e.code && a) fire(a);
    tapKey = null;
    letGo(a);
  });
  window.addEventListener('blur', () => { input.keys.clear(); input.blockHeld = false; if (input.attackHeld) press('attackCancel'); input.attackHeld = false; }); // a lost focus drops a wind-up, it doesn't fire it
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // round 33 WIN (Roy): the wheel zooms the game only when it turns over the game itself (the canvas) and no full-screen menu
  // (pause, map, satchel, shop, key window, scrolls: the #ui overlays) is open. Over any window, panel, HUD box or tooltip it
  // only scrolls that element (the browser does it), so windows added later are covered too
  window.addEventListener('wheel', (e) => { if (e.target === canvas && !document.querySelector('#ui > .overlay:not(.hidden), #ui > .kbov:not(.hidden)')) input.wheel += Math.sign(e.deltaY); }, { passive: true });
  window.addEventListener('mousemove', (e) => { input.mx = e.clientX; input.my = e.clientY; input.mouseMoved = true; input.padUsed = false; input.mouseIn = true; input.overCanvas = e.target === canvas; }); // (overCanvas: not over the HUD or a window: the Hades camera leans to the cursor only then)
  // Roy 02.11: the free camera pans at the window's edges (main.js edgePan) only while the cursor is inside the window
  document.documentElement.addEventListener('mouseleave', () => { input.mouseIn = false; });
  window.addEventListener('blur', () => { input.mouseIn = false; });
  // Roy 06.11: the mouse's buttons go through the key table too (keys.js Mouse0..Mouse4: by default the left strikes, the right
  // shields). Only a press on the game itself counts: a click on a HUD button, a window or a panel lands on that element, never
  // on the canvas, so it fires nothing. The left button still moves dialogue on (as Space does) whatever it holds, and 'lmb'
  // tells main.js it was the left button (a click on someone in town talks to them, hover.js)
  canvas.addEventListener('mousedown', (e) => {
    const b = e.button; if (!(b >= 0 && b <= 4)) return;
    if (b !== 0) e.preventDefault(); // (the middle button's autoscroll, the side buttons' back / forward)
    if (b === 0) { press('advance'); press('lmb'); }
    if (b === 2 && input.rmbHook?.(e)) return; // Mouse movement mode (clickmove.js): the right button is MoveTo, the Guard sits on its keyboard key
    const code = 'Mouse' + b; input.keys.add(code);
    const a = keys.actionOf(code); if (a) fire(a);
  });
  window.addEventListener('mouseup', (e) => {
    const b = e.button; if (!(b >= 0 && b <= 4)) return;
    if (b >= 3 && e.target === canvas) e.preventDefault();
    const code = 'Mouse' + b; if (!input.keys.has(code)) return;
    input.keys.delete(code); letGo(keys.actionOf(code));
  });
  canvas.addEventListener('auxclick', (e) => { if (e.button >= 1) e.preventDefault(); });
}
// a key or button let go: a held action ends once nothing it sits on is still down
function letGo(a) {
  if (a === 'block' && !held('block')) input.blockHeld = false;
  if (a === 'attack' && !held('attack')) input.attackHeld = false;
  if (a === 'sprint' && !held('sprint')) input.sprintHeld = false; // letting go of Shift ends the run, even if a pad / touch toggle had left it latched
}

// what a key's action does the moment it goes down
function fire(a) {
  switch (a) {
    case 'up': case 'down': case 'left': case 'right': case 'sprint': return; // held: read every frame (moveVector, held)
    case 'advance': press('advance'); return;
    case 'dodge': press('dodge'); press('advance'); return;
    case 'interact': press('interact'); press('advance'); return;
    case 'attack': press('attack'); input.attackHeld = true; return; // held, like the left button, it winds up a charged strike
    case 'block': input.blockHeld = true; return;
    default: press(a);
  }
}

export function buildTouch(root, labels) {
  input.touch = true;
  const el = document.createElement('div'); el.id = 'touch';
  el.innerHTML = `<div class="stick-zone"></div><div class="stick hidden"><div class="knob"></div></div>
  <div class="btns">
    <button class="tb atk" data-k="attack"></button>
    <button class="tb dodge" data-k="dodge"></button>
    <button class="tb block" data-k="block"></button>
    <button class="tb use hidden" data-k="interact"></button>
    <button class="tb s1 sk" data-k="skill0"><span class="cd"></span></button>
    <button class="tb s2 sk" data-k="skill1"><span class="cd"></span></button>
    <button class="tb s3 sk" data-k="skill2"><span class="cd"></span></button>
    <button class="tb s4 sk" data-k="skill3"><span class="cd"></span></button>
    <button class="tb p1 pot" data-k="potion0"></button>
    <button class="tb p2 pot" data-k="potion1"></button>
    <button class="tb whistle" data-k="whistle"></button>
    <button class="tb run" data-k="run" aria-pressed="false"></button>
  </div>`;
  root.appendChild(el);
  const zone = el.querySelector('.stick-zone'), stick = el.querySelector('.stick'), knob = el.querySelector('.knob');
  let sid = null, sx = 0, sy = 0;
  zone.addEventListener('pointerdown', (e) => {
    sid = e.pointerId; sx = e.clientX; sy = e.clientY; zone.setPointerCapture(sid);
    stick.classList.remove('hidden'); stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; knob.style.transform = '';
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== sid) return;
    let dx = e.clientX - sx, dy = e.clientY - sy; const l = Math.hypot(dx, dy), m = 48;
    if (l > m) { dx = dx / l * m; dy = dy / l * m; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    const dz = 8; const n = Math.max(0, (Math.min(l, m) - dz) / (m - dz));
    input.stick.x = l ? dx / Math.min(l, m) * n : 0; input.stick.y = l ? dy / Math.min(l, m) * n : 0;
  });
  const end = (e) => { if (e.pointerId !== sid) return; sid = null; input.stick.x = input.stick.y = 0; stick.classList.add('hidden'); };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  for (const b of el.querySelectorAll('.tb')) {
    const k = b.dataset.k;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); b.classList.add('on');
      if (k === 'run') { input.sprintHeld = !input.sprintHeld; b.classList.toggle('lit', input.sprintHeld); b.setAttribute('aria-pressed', String(input.sprintHeld)); return; }
      if (k === 'block') input.blockHeld = true; else { press(k); press('advance'); }
      if (k === 'attack') input.attackHeld = true;
    });
    const up = () => { b.classList.remove('on'); if (k === 'block') input.blockHeld = false; if (k === 'attack') input.attackHeld = false; };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  }
  // skill, potion and horse buttons carry icons and badges drawn by the UI, never text
  const setLabels = (L) => { for (const b of el.querySelectorAll('.tb:not(.sk):not(.pot):not(.whistle):not(.run)')) if (L[b.dataset.k] != null) b.textContent = L[b.dataset.k]; };
  setLabels(labels);
  return { el, use: el.querySelector('.use'), setLabels };
}
