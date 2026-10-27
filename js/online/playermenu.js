// BETA ONLINE, Phase H: right-click on another player opens a small menu in the game's style (Roy 26.10: party, guild,
// whisper by the right mouse button on a character). Phase H ships Whisper; the social phase registers the rest:
//   import { registerAction } from './online/playermenu.js';
//   registerAction({ id: 'party', label: { he: 'הזמנה לפארטי', en: 'Invite to party' }, order: 20,
//                    show: (target) => !target.party_id, run: (target) => ... });
// target: the player as rt.players() has it ({ character_id, name, level, party_id, guild_id, ... }) plus `entity`, its
// three.js group. Actions show in `order`, lowest first; show() decides per target (left out: always). The menu is picked
// with the mouse or the keys (arrows, Enter, Esc), and Esc closes only the menu.
// The pick: no raycast (as js/hover.js): each figure is an upright capsule from its feet to its head on the screen.
import * as THREE from '../three.module.min.js';
import { t } from '../i18n.js';
import { input } from '../input.js';

const actions = new Map();
export function registerAction(a) {
  if (!a?.id || typeof a.run !== 'function') throw new Error('registerAction: id and run() are needed');
  actions.set(a.id, { order: 50, show: () => true, ...a });
  return () => actions.delete(a.id);
}
export const menuActions = () => [...actions.values()].sort((x, y) => x.order - y.order);

const A = new THREE.Vector3(), B = new THREE.Vector3();
const LV = { he: 'רמה', en: 'Lv' };

export function createPlayerMenu(g, rt, avatars, { root = document.getElementById('ui'), sfx = () => {} } = {}) {
  const canvas = document.getElementById('view');
  let menu = null;

  // the player under the screen point (x, y), or null
  function pick(x, y) {
    const cam = g.R?.camera; if (!cam) return null;
    const W = innerWidth, H = innerHeight;
    let best = null, bd = Infinity;
    for (const a of avatars.shown()) {
      const r = a.rig.root; r.updateMatrixWorld();
      A.setFromMatrixPosition(r.matrixWorld); B.copy(A); B.y += 2.0; A.y += .1;
      A.project(cam); B.project(cam);
      if (A.z > 1 || B.z > 1) continue;
      const ax = (A.x + 1) / 2 * W, ay = (1 - A.y) / 2 * H, bx = (B.x + 1) / 2 * W, by = (1 - B.y) / 2 * H;
      const rad = Math.max(10, Math.abs(ay - by) * .24);
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, u = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)) : 0;
      const d = Math.hypot(x - (ax + dx * u), y - (ay + dy * u)) / rad;
      if (d <= 1 && A.z < bd) { bd = A.z; best = a; }
    }
    if (!best) return null;
    const p = rt.players().get(best.id);
    return p ? { ...p, entity: best.rig.root } : null;
  }

  function close(back) {
    if (!menu) return;
    menu.el.remove(); menu = null;
    window.removeEventListener('keydown', onKey, true);
    if (back) sfx('ui');
  }
  function open(target, x, y) {
    close();
    const list = menuActions().filter((a) => { try { return a.show(target) !== false; } catch { return false; } });
    if (!list.length) return false;
    const el = document.createElement('div');
    el.id = 'rt-pmenu'; el.className = 'parch'; el.setAttribute('role', 'menu'); el.setAttribute('aria-label', target.name);
    const head = document.createElement('div'); head.className = 'rt-pm-head';
    const nm = document.createElement('b'); nm.textContent = target.name; nm.dir = 'auto';
    const lv = document.createElement('span'); lv.textContent = `${t(LV)} ${target.level || 1}`;
    head.append(nm, lv); el.appendChild(head);
    const buttons = list.map((a) => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.dataset.a = a.id;
      b.textContent = t(a.label); b.tabIndex = -1;
      b.addEventListener('click', (e) => { e.stopPropagation(); close(); sfx('ui'); try { a.run(target); } catch (err) { console.error(err); } });
      el.appendChild(b); return b;
    });
    root.appendChild(el);
    // beside the pointer, kept on the screen
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(8, Math.min(innerWidth - w - 8, x + 6)) + 'px';
    el.style.top = Math.max(8, Math.min(innerHeight - h - 8, y - 6)) + 'px';
    menu = { el, target, buttons };
    window.addEventListener('keydown', onKey, true);
    buttons[0].focus({ preventScroll: true });
    sfx('ui');
    return true;
  }
  function onKey(e) {
    if (!menu) return;
    e.stopImmediatePropagation();
    const bs = menu.buttons, i = bs.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); close(true); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Tab') { e.preventDefault(); const d = e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey) ? -1 : 1; bs[(i < 0 ? 0 : i + d + bs.length) % bs.length].focus(); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); (i < 0 ? bs[0] : bs[i]).click(); return; }
    if (!e.repeat && !/^(Shift|Control|Alt|Meta)/.test(e.key)) close(); // any other key: back to the game (this key stays with the menu)
  }
  // the right button on a player (before the canvas raises the shield with it); any press elsewhere closes the menu
  function onDown(e) {
    if (menu && !menu.el.contains(e.target)) close();
    if (e.button !== 2 || e.target !== canvas || g.state !== 'play' || g.paused || g.cutscene) return;
    const target = pick(e.clientX, e.clientY);
    if (!target) return;
    e.preventDefault(); e.stopImmediatePropagation(); input.blockHeld = false;
    open(target, e.clientX, e.clientY);
  }
  window.addEventListener('mousedown', onDown, true);

  return {
    pick, open, close, get isOpen() { return !!menu; }, get el() { return menu?.el || null; },
    dispose() { close(); window.removeEventListener('mousedown', onDown, true); },
  };
}
