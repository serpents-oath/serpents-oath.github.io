// Unified input: keyboard + mouse, and on-screen touch controls.
export const input = {
  keys: new Set(), mx: 0, my: 0, mouseMoved: false,
  attackHeld: false, blockHeld: false, sprintHeld: false,
  edges: new Set(), // one-frame presses: attack, dodge, interact, advance, pause
  touch: false, stick: { x: 0, y: 0 }, wheel: 0, rotL: false, rotR: false, dragX: 0,
  enabled: true,
};
const press = (e) => input.edges.add(e);
export const consume = (e) => { if (input.edges.has(e)) { input.edges.delete(e); return true; } return false; };
export const clearEdges = () => input.edges.clear();

export function moveVector() {
  let x = 0, y = 0;
  const k = input.keys;
  if (k.has('KeyW') || k.has('ArrowUp')) y -= 1;
  if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
  if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
  x += input.stick.x; y += input.stick.y;
  const l = Math.hypot(x, y);
  if (l > 1) { x /= l; y /= l; }
  return { x, y };
}

// one-press actions on the keyboard
const KEYMAP = {
  KeyQ: 'skill0', KeyE: 'skill1', KeyR: 'skill2', KeyF: 'skill3', KeyX: 'skill4', KeyZ: 'skill5', Digit1: 'potion0', Digit2: 'potion1', Numpad1: 'potion0', Numpad2: 'potion1',
  KeyH: 'whistle', KeyM: 'map', KeyI: 'inventory', Tab: 'inventory',
};
export const pressEdge = press;
let ctrlTap = false;

export function initInput(canvas) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) { if (e.code === 'Space' || e.code === 'Enter') e.preventDefault(); return; }
    input.keys.add(e.code);
    if (e.code === 'Space') { press('dodge'); press('advance'); e.preventDefault(); }
    if (e.code === 'Enter') press('advance');
    if (e.code === 'KeyT') { press('interact'); press('advance'); }
    if (e.code === 'KeyJ') { press('attack'); input.attackHeld = true; } // held, like the left button, it winds up a charged strike
    if (e.code === 'KeyK') input.blockHeld = true;
    if (e.code === 'Escape' || e.code === 'KeyP') press('pause');
    if (e.ctrlKey && /^(Key|Digit)/.test(e.code) && !/^(INPUT|TEXTAREA)$/.test(e.target?.tagName || '')) e.preventDefault(); // Ctrl+S/R/D/F mid-game do nothing (the browser keeps Ctrl+W/T/N)
    ctrlTap = e.code === 'ControlLeft'; // left Ctrl toggles the x1.5 speed-up on release, if no other key went with it (Ctrl+W stays the browser's)
    const k = KEYMAP[e.code]; if (k) { press(k); if (e.code === 'Tab') e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => { input.keys.delete(e.code); if (e.code === 'ControlLeft' && ctrlTap) press('fast'); ctrlTap = false; if (e.code === 'KeyK') input.blockHeld = false; if (e.code === 'KeyJ') input.attackHeld = false; });
  window.addEventListener('blur', () => { input.keys.clear(); input.blockHeld = false; if (input.attackHeld) press('attackCancel'); input.attackHeld = false; }); // a lost focus drops a wind-up, it doesn't fire it
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('wheel', (e) => { input.wheel += Math.sign(e.deltaY); }, { passive: true });
  window.addEventListener('mousemove', (e) => { input.mx = e.clientX; input.my = e.clientY; input.mouseMoved = true; });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) { press('attack'); press('advance'); input.attackHeld = true; }
    if (e.button === 2) input.blockHeld = true;
    if (e.button === 1) e.preventDefault();
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) input.attackHeld = false; if (e.button === 2) input.blockHeld = false; });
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
