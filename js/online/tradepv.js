// BETA ONLINE, tradeprev (Roy 20.11): "When you TRADE with someone, there's me with my INVENTORY on the right side.. show a
// PREVIEW of them on the left side. Only the character, but in a window identical in size to mine (without the INVENTORY)."
// While a trade window is open (trade.js), a panel stands docked on its LEFT with the other trader's figure: her own body,
// hair, outfit, worn gear and weapon, built by the same code as her figure in the world and in the Info window (heroes.js
// heroOf, avatars.js gearOf, inspect.js weaponOf), her name and level above it. Nothing else: no worn places, no satchel.
// The panel is the satchel's own figure panel in size and look (style.css #inventory .invside: 340 px wide, as tall as the
// satchel and the trade window); on a screen with no room for that beside the trade window and the satchel it is narrower
// (trade.js moves the pair right as far as the screen lets it), and with less than MIN px free it is not shown at all: it
// never covers the trade window. Left in every language (the layout is not mirrored). It opens with the trade window and
// goes with it; dragged by its frame it stays where it was put (until then it follows the trade window).
// Where the data comes from: nothing is asked for and nothing new is sent. Name, look and level are the server's (rt_who);
// weapon, worn gear (head, body, feet, back, off hand: ids) and outfit ride in her presence for her figure in the world
// (layer.js mine). What is not sent is not shown: her mount, and a piece her level or job may not wear (gearOf's gate).
// The picture is a still (Roy 27.10, online: "a picture is enough"), drawn on the SATCHEL'S OWN renderer, lent for the one
// draw (ui.js ui.previewLend) and copied into this panel's 2D canvas: no WebGL context of its own, the same look and
// framing as my own figure on the right, and no draw at all while nothing changes (drawn when the panel opens or changes
// size, when what she wears changes, and while she is turned by hand). The world's own pass is untouched.
import * as THREE from '../three.module.min.js';
import { makeDraggable } from '../winmgr.js';
import { setDress } from '../models.js';
import { t } from '../i18n.js';
import { L } from '../text.js';
import { heroOf, settle, GEAR_SLOTS } from './heroes.js';
import { gearOf } from './avatars.js';
import { weaponOf } from './inspect.js';

export const TPV = {
  w: 340,   // px: the satchel's figure panel (style.css #inventory .invbook --pvw)
  min: 160, // px: narrower than this it is not shown
};
export const TPX = {
  level: L('רמה {n}', 'Level {n}', 'Nivel {n}'),
  title: L('הדמות של {name}', "{name}'s character", 'Personaje de {name}'),
  turn: L('גרירה מסובבת את הדמות, לחיצה כפולה מחזירה אותה לחזית', 'Drag to turn the character, double-click to face the front again', 'Arrastra para girar el personaje; doble clic para verlo de frente'),
};
const fmt = (o, v) => t(o).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const lookKey = (p) => [weaponOf(p), ...GEAR_SLOTS.map((s) => gearOf(p)[s] || ''), p?.dress || '', JSON.stringify(p?.appearance || {})].join('|');

export function tradePreview(g, rt) {
  let P = null; // the open panel: { id, name, el, win, cv, view, free, css, yaw, raf, sig }
  let scene = null, rig = null, rigK = '';
  const st = { draws: 0, builds: 0 }; // (tests: how often it drew / built her figure)
  const player = (id) => rt.players().get(id) || null;

  function head() {
    if (!P) return;
    const p = player(P.id), name = p?.name || P.name, lv = p?.level || P.level || 0;
    P.level = lv;
    const sig = name + '|' + lv; if (sig === P.sig) return; P.sig = sig;
    P.el.querySelector('.trpv-name').textContent = name;
    const l = P.el.querySelector('.trpv-lv'); l.textContent = lv ? fmt(TPX.level, { n: lv }) : ''; l.hidden = !lv;
    const lab = fmt(TPX.title, { name }); P.el.setAttribute('aria-label', lab); P.cv.setAttribute('aria-label', lab);
  }
  // her figure, drawn now (only when the panel shows and has a size)
  function draw() {
    if (!P || P.el.hidden) return;
    const p = player(P.id); if (!p) return; // (gone for a moment: the last picture stays; the trade itself ends when she is gone)
    const w = P.view.clientWidth, h = P.view.clientHeight; if (w < 40 || h < 40) return;
    const k = lookKey(p);
    if (k !== rigK || !rig) {
      rig?.root.removeFromParent(); rig = null;
      try {
        rig = heroOf({ appearance: p.appearance, gear: gearOf(p), weapon: weaponOf(p), dress: p.dress });
        if (typeof p.dress === 'string') try { setDress(rig, p.dress); } catch { /* a rig without the two outfits */ }
        settle(rig, 40, { moving: false, calm: true }, false); // (standing at ease, as my own figure in the satchel: stillpic.js)
      } catch (e) { console.warn('trade figure', e); rig = null; return; }
      scene ||= new THREE.Scene(); scene.add(rig.root); rigK = k; st.builds++;
    }
    P.css = [w, h];
    g.ui?.previewLend?.([w, h], (pv) => {
      pv.state.yaw = (pv.state.yaw0 || 0) + P.yaw; pv.state.zoom = 1; pv.state.auto = false;
      pv.refit();
      if (!pv.render(scene, rig, 0)) return;
      const [pw, ph] = pv.size(), cv = P.cv;
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      const c = cv.getContext('2d'); c.clearRect(0, 0, pw, ph); c.drawImage(pv.canvas, 0, 0, pw, ph);
      const fy = Math.round((1 - pv.state.foot) * 50); if (Number.isFinite(fy)) P.view.parentElement.style.setProperty('--pvfoot', Math.max(50, Math.min(99, fy)) + '%'); // (the ground shadow under her feet, as the satchel's)
      st.draws++;
    });
  }
  const later = () => { if (P && !P.raf) P.raf = requestAnimationFrame(() => { if (P) { P.raf = 0; draw(); } }); };

  function open(id, name) {
    close();
    const el = document.createElement('div');
    el.className = 'win sowin trpv'; el.id = 'trpv'; el.setAttribute('role', 'group'); el.hidden = true;
    el.innerHTML = `<h3 class="trpv-head"><span class="trpv-name" dir="auto"></span><span class="trpv-lv"></span></h3>
      <div class="trpv-doll"><div class="trpv-view" data-nodrag><canvas></canvas></div></div>`;
    (document.getElementById('ui') || document.body).appendChild(el);
    const view = el.querySelector('.trpv-view'), cv = el.querySelector('canvas');
    view.title = t(TPX.turn);
    P = { id, name, level: 0, el, cv, view, free: false, placing: false, css: null, yaw: 0, raf: 0, sig: null };
    const me = P;
    // dragged by hand (a move while the pointer is held on it): it stays there. A move the screen makes (a new size) is not that
    let held = false;
    el.addEventListener('pointerdown', (e) => { if (e.button === 0) held = true; }, true);
    for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, () => { held = false; }, true);
    P.win = makeDraggable(el, { id: null, onMove: () => { if (held && !me.placing) me.free = true; } });
    // turned by a drag (the camera goes round her), a double-click faces her front again; drawn once a frame while it turns
    let drag = null;
    view.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; drag = { x: e.clientX, yaw: me.yaw, id: e.pointerId }; view.setPointerCapture(e.pointerId); view.classList.add('turning'); e.preventDefault(); });
    view.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) { me.yaw = drag.yaw + (e.clientX - drag.x) * .012; later(); } });
    const up = (e) => { if (drag && e.pointerId === drag.id) { drag = null; view.classList.remove('turning'); } };
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
    view.addEventListener('dblclick', () => { me.yaw = 0; later(); });
    head();
    return P;
  }
  function close() {
    if (!P) return;
    const was = P; P = null;
    cancelAnimationFrame(was.raf); was.win.destroy(); was.el.remove();
    rig?.root.removeFromParent(); rig = null; rigK = ''; // (her figure is let go with the panel)
  }
  // the room the panel asks for on the trade window's left (trade.js, when it centres the pair): 0 while no panel is open
  const room = (gap) => (P && !P.free ? 4 + TPV.w + gap : 0);
  // docked: on the trade window's left, top edges level, as tall as it, as wide as the room there (TPV.w at the most);
  // hidden when the satchel stands there (a narrow screen) or the room is under TPV.min. `r`: the trade window's rect
  function dock(r, gap, satchel = null) {
    if (!P || !r) return;
    const el = P.el;
    if (!P.free) {
      const taken = satchel && satchel.right <= r.left + 1; // (trade.js follow: the satchel on the left when the right has no room)
      const w = Math.min(TPV.w, Math.floor(r.left - gap - 4));
      const show = !taken && w >= TPV.min;
      if (el.hidden === show) el.hidden = !show;
      if (!show) return;
      el.style.width = w + 'px';
    } else if (el.hidden) return;
    el.style.height = Math.round(r.height) + 'px';
    if (!P.free) { P.placing = true; try { P.win.place(r.left - gap - el.offsetWidth, r.top); } finally { P.placing = false; } }
    const w = P.view.clientWidth, h = P.view.clientHeight;
    if (!P.css || P.css[0] !== w || P.css[1] !== h) later(); // (a new size, or the first time it shows: drawn)
  }
  // her name, her level, what she wears: again only when it changed
  rt.onPlayers((list, ev) => {
    if (!P || !ev?.ids?.includes(P.id)) return;
    head();
    const p = player(P.id); if (p && lookKey(p) !== rigK) later();
  });
  return { open, close, dock, room, draw, stats: st, get panel() { return P; } };
}
