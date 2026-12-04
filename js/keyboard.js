// The key-binding window (round 23, Roy): a keyboard drawn in the game's parchment-and-bronze language. Click a key to
// lift its action, then click (or press) the key to put it on. Whatever that key held and is left without a key drops
// into the tray under the keyboard, to be bound again from there. BIND in the skills window (K) opens it holding
// that skill. "Reset to default" brings back today's keys. The table itself lives in keys.js; this file only draws.
// Roy 06.11: the mouse is drawn beside the keyboard (left, middle and right buttons, the two side buttons): its buttons
// take any action as a key does (click the drawn button; with an action lifted, a press of the real right, middle or side
// button anywhere in the window puts it there too; the real left button picks the drawn cap under it, as on any key).
import { t } from './i18n.js';
import { keys, keyLabel, ACTION, ACTIONS, LOCKED, BROWSER, isMouseCode } from './keys.js';
import { campSta } from './campsta.js'; // Roy 03.12: no mana potion key in the campaign
import { audio } from './audio.js';
import { input } from './input.js';
import { makeDraggable } from './winmgr.js';
import { DND, DX } from './dragdrop.js'; // Roy 09.11: every key cap, chip and bar slot here drags (skills, items, default actions)

const sfx = (n) => { try { audio.sfxPlay(n); } catch { /* audio not started */ } };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tx = (o) => esc(t(o));
const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');

export const KX = {
  title: { he: 'מקשים', en: 'Key bindings' },
  close: { he: 'סגירה', en: 'Close' },
  done: { he: 'סיום', en: 'Done' },
  reset: { he: 'חזרה לברירת המחדל', en: 'Reset to default' },
  resetDone: { he: 'כל המקשים חזרו למקומם המקורי.', en: 'Every key is back where it started.' },
  tray: { he: 'בלי מקש', en: 'Unbound' },
  trayEmpty: { he: 'לכל פעולה יש מקש.', en: 'Every action has a key.' },
  trayDrop: { he: 'שחררי כאן כדי להוריד מהמקש', en: 'Drop here to take it off its key' },
  idle: { he: 'לחצי על מקש או על לחצן של העכבר כדי להרים את מה שעליו, ואז על המקש החדש. אפשר גם ללחוץ על המקש במקלדת. קליק ימני מוריד פעולה מהמקש.', en: 'Click a key or a mouse button to lift what is on it, then click its new key (or press it on your keyboard). Right-click a key to clear it.', es: 'Haz clic en una tecla o un botón del ratón para levantar lo que tiene, luego en su nueva tecla (o púlsala en el teclado). Clic derecho en una tecla la vacía.' },
  holding: { he: 'בחרי מקש או לחצן עכבר בשביל <b>{a}</b> (לחיצה או הקשה). Esc לביטול.', en: 'Choose a key or mouse button for <b>{a}</b> (click or press it). Esc to cancel.', es: 'Elige una tecla o un botón del ratón para <b>{a}</b> (haz clic o púlsala). Esc para cancelar.' },
  placed: { he: '<b>{a}</b> על <kbd>{k}</kbd>.', en: '<b>{a}</b> is on <kbd>{k}</kbd>.' },
  dropped: { he: '<b>{a}</b> ירד למגש: צריך לתת לו מקש חדש.', en: '<b>{a}</b> went to the tray: give it a new key.' },
  offBar: { he: '<b>{a}</b> ירד מסרגל הכישורים.', en: '<b>{a}</b> left the skill bar.' },
  cleared: { he: '<b>{a}</b> הורד מהמקש.', en: '<b>{a}</b> is off its key.' },
  locked: { he: 'המקש <kbd>{k}</kbd> שמור: {a}.', en: '<kbd>{k}</kbd> is reserved: {a}.' },
  lockedPause: { he: 'הפסקה וסגירת חלונות', en: 'pause and close windows' },
  lockedEnter: { he: 'המשך דיאלוג', en: 'continue dialogue' },
  lockedBrowser: { he: 'של הדפדפן', en: "the browser's own" },
  barFull: { he: 'חמשת המקומות לכישורים תפוסים: שימי אותו על מקש שכבר יש עליו כישור כדי להחליף ביניהם.', en: 'All five skill places are taken: put it on a key that already holds a skill to swap them.' },
  empty: { he: 'מקש ריק', en: 'Empty key' },
  barTitle: { he: 'סרגל הקיצורים (גררי לכאן)', en: 'The bar (drop things here)', es: 'La barra (suelta aquí)' },
  palTitle: { he: 'כל הפעולות (גררי למקש או לסרגל)', en: 'All actions (drag to a key or the bar)', es: 'Todas las acciones (arrastra a una tecla o a la barra)' },
  barSlot: { he: 'מקום בסרגל', en: 'Bar slot', es: 'Hueco de la barra' },
  barNew: { he: 'מקום חדש', en: 'New slot', es: 'Hueco nuevo' },
  onBar: { he: '<b>{a}</b> על הסרגל.', en: '<b>{a}</b> is on the bar.', es: '<b>{a}</b> está en la barra.' },
  emptySlot: { he: 'מקום ריק לכישור', en: 'Empty skill place' },
  emptySlotNote: { he: 'כישור חדש שתלמדי יישב כאן.', en: 'A newly learnt skill lands here.' },
  groups: { move: { he: 'תנועה', en: 'Move' }, fight: { he: 'קרב', en: 'Combat' }, skill: { he: 'כישורים', en: 'Skills' }, item: { he: 'שיקויים', en: 'Potions' }, quick: { he: 'מקומות מהירים', en: 'Quick slots', es: 'Huecos rápidos' }, world: { he: 'עולם', en: 'World' }, menu: { he: 'תפריטים', en: 'Menus' } },
};

// the layout, in key units: [code, x, y, w, h]. Main block 15 wide, the arrows' cluster and the number pad beside it.
const lockWhy = (code) => t(code === 'Escape' ? KX.lockedPause : code === 'Enter' ? KX.lockedEnter : KX.lockedBrowser);
const isLock = (code) => !!(LOCKED[code] || BROWSER[code]);
// a 1-unit cap writes a long key name short (Home -> HOM, Num 7 -> N7)
const legend = (code, w) => { const l = keyLabel(code); return isMouseCode(code) || (w < 1.5 && (l.length > 5 || /^Numpad/.test(code))) ? keyLabel(code, true) : l; };
const LAYOUT = (() => {
  const L = [], row = (y, x0, list) => { let x = x0; for (const k of list) { if (typeof k === 'number') { x += k; continue; } const [c, w = 1, h = 1] = Array.isArray(k) ? k : [k]; L.push([c, x, y, w, h]); x += w; } };
  const Y = [0, 1.3, 2.3, 3.3, 4.3, 5.3];
  row(Y[0], 0, ['Escape', 1, 'F1', 'F2', 'F3', 'F4', .5, 'F5', 'F6', 'F7', 'F8', .5, 'F9', 'F10', 'F11', 'F12']);
  row(Y[1], 0, ['Backquote', ...'1234567890'.split('').map((d) => 'Digit' + d), 'Minus', 'Equal', ['Backspace', 2]]);
  row(Y[2], 0, [['Tab', 1.5], ...'QWERTYUIOP'.split('').map((d) => 'Key' + d), 'BracketLeft', 'BracketRight', ['Backslash', 1.5]]);
  row(Y[3], 0, [['CapsLock', 1.75], ...'ASDFGHJKL'.split('').map((d) => 'Key' + d), 'Semicolon', 'Quote', ['Enter', 2.25]]);
  row(Y[4], 0, [['ShiftLeft', 2.25], ...'ZXCVBNM'.split('').map((d) => 'Key' + d), 'Comma', 'Period', 'Slash', ['ShiftRight', 2.75]]);
  row(Y[5], 0, [['ControlLeft', 1.5], 1.25, ['AltLeft', 1.25], ['Space', 6.5], ['AltRight', 1.25], 1.75, ['ControlRight', 1.5]]);
  const nx = 15.5;
  row(Y[1], nx, ['Insert', 'Home', 'PageUp']); row(Y[2], nx, ['Delete', 'End', 'PageDown']);
  row(Y[4], nx, [1, 'ArrowUp']); row(Y[5], nx, ['ArrowLeft', 'ArrowDown', 'ArrowRight']);
  const px = 19;
  row(Y[1], px, [1, 'NumpadDivide', 'NumpadMultiply', 'NumpadSubtract']);
  row(Y[2], px, ['Numpad7', 'Numpad8', 'Numpad9', ['NumpadAdd', 1, 2]]);
  row(Y[3], px, ['Numpad4', 'Numpad5', 'Numpad6']);
  row(Y[4], px, ['Numpad1', 'Numpad2', 'Numpad3', ['NumpadEnter', 1, 2]]);
  row(Y[5], px, [['Numpad0', 2], 'NumpadDecimal']);
  // Roy 06.11: the mouse, right of the number pad: left, wheel and right buttons on top, the two side buttons under them
  const mx = 23.4;
  L.push(['Mouse0', mx, Y[1], 1.25, 1.9], ['Mouse1', mx + 1.25, Y[1], .9, 1.2], ['Mouse2', mx + 2.15, Y[1], 1.25, 1.9]);
  L.push(['Mouse4', mx, Y[3] + .3, 1.8, 1], ['Mouse3', mx, Y[4] + .3, 1.8, 1]);
  return L;
})();
const KB_W = 26.8, KB_H = 6.3;
const ON_BOARD = new Set(LAYOUT.map((k) => k[0]));

let open = null;
export const keyboardOpen = () => !!open;

// opts: { describe(action) -> {name, short, pi, icon, color, empty}, tray() -> [action ids], pickSkill: {id, name, icon, color},
//         bindSkill(id, code) -> {ok, msg, displaced, out}, onChange(), onClose() }
export function openKeyboard(root, opts = {}) {
  if (open) open.close(true);
  const prevFocus = document.activeElement;
  const el = document.createElement('div');
  el.id = 'keybinds'; el.className = 'overlay kbov';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'kbttl');
  el.innerHTML = `<div class="kbbook parch">
      <div class="invhead"><div></div><h2 id="kbttl" class="ribbon"><span>${tx(KX.title)}</span></h2>
        <button class="mt x" aria-label="${tx(KX.close)}" title="${tx(KX.close)}"><i class="pi" aria-hidden="true" style="width:24px;height:24px;background-image:var(--pi-close)"></i></button></div>
      <p class="kbhint" aria-live="polite"></p>
      <div class="kbwrap"><div class="kbd" dir="ltr" style="--kw:${KB_W};--kh:${KB_H}"></div></div>
      <div class="kbtray" role="group"><h4 class="sech"><span>${tx(KX.tray)}</span></h4><div class="chips"></div></div>
      <div class="kbbar" role="group"><h4 class="sech"><span>${tx(KX.barTitle)}</span></h4><div class="bslots"></div></div>
      <div class="kbpal" role="group"><h4 class="sech"><span>${tx(KX.palTitle)}</span></h4><div class="pchips"></div></div>
      <div class="kbfoot"><button class="slab ghost reset">${tx(KX.reset)}</button><button class="slab done">${tx(KX.done)}</button></div>
    </div>`;
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const kbWin = makeDraggable($('.kbbook'), { id: 'keys', handle: $('.invhead'), layer: el }); kbWin.restore(); // round 33: a window like the others (winmgr.js)
  const board = $('.kbd'), hint = $('.kbhint'), chips = $('.chips'), tray = $('.kbtray'), bslots = $('.bslots'), pchips = $('.pchips');
  // what is being moved: {action, from} (a key's action, or a tray chip's with from null) or {skill} from BIND
  let pick = opts.pickSkill ? { skill: opts.pickSkill.id } : opts.pickItem ? { item: opts.pickItem.id } : null;
  let msg = null;
  const D = (a) => (a ? opts.describe?.(a) || { name: ACTION[a]?.name || a } : null);
  const pickName = () => (pick?.skill ? t(opts.pickSkill.name) : pick?.item ? t(opts.pickItem.name) : pick ? t(D(pick.action).name) : '');
  const capHtml = (code, x, y, w, h) => {
    const lock = isLock(code), a = lock ? null : keys.actionOf(code), d = D(a);
    const lifted = pick && !pick.skill && pick.from === code;
    let face = '';
    if (lock) face = `<i class="pi lk" aria-hidden="true" style="background-image:var(--pi-lock)"></i>`;
    else if (d) {
      const art = d.icon ? `<span class="art" style="background-image:url('${esc(d.icon)}')"></span>`
        : d.pi ? `<i class="pi" aria-hidden="true" style="background-image:var(--pi-${esc(d.pi)})"></i>` : '';
      face = `${art}<span class="ka${art ? '' : ' glyph'}">${tx(d.short || '')}</span>`;
    }
    const grp = a ? ACTION[a]?.group : '';
    const name = lock ? lockWhy(code) : d ? t(d.name) : t(KX.empty);
    return `<button type="button" class="kc${a ? ' has g-' + grp : ''}${d?.empty ? ' emptyslot' : ''}${lock ? ' locked' : ''}${lifted ? ' lifted' : ''}${w >= 1.5 && w < 4 ? ' wide' : ''}" data-code="${code}"
      style="--x:${x};--y:${y};--w:${w};--h:${h}${d?.color ? `;--sk:${esc(d.color)}` : ''}" aria-label="${esc(keyLabel(code))}: ${esc(name)}"${lock ? ' aria-disabled="true"' : ''} title="${esc(keyLabel(code))} · ${esc(name)}">
      <span class="lg">${esc(legend(code, w))}</span>${face}</button>`;
  };
  const chipHtml = (a) => {
    const d = D(a), on = pick && !pick.skill && pick.action === a && !pick.from;
    const art = d.icon ? `<span class="art" style="background-image:url('${esc(d.icon)}')"></span>` : d.pi ? `<i class="pi" aria-hidden="true" style="background-image:var(--pi-${esc(d.pi)})"></i>` : `<span class="glyph">${tx(d.short)}</span>`;
    return `<button type="button" class="kchip g-${ACTION[a]?.group || ''}${on ? ' lifted' : ''}" data-a="${a}"${d.color ? ` style="--sk:${esc(d.color)}"` : ''} aria-pressed="${on}">${art}<span>${tx(d.name)}</span></button>`;
  };
  // the bar, mirrored: every slot of the bottom bar as a drop target (data-bz / data-bi: ui.js, quickbar.js) and, empty or not, a source
  const slotFace = (b) => {
    const art = b.icon ? `<span class="ic" style="background-image:url('${esc(b.icon)}')"></span>` : b.pi ? `<span class="ic" style="background-image:var(--pi-${esc(b.pi)})"></span>` : `<span class="ic glyph">${tx(b.short || '')}</span>`;
    return `${art}<kbd class="key">${esc(b.key ? keyLabel(b.key, true) : '—')}</kbd>${b.count != null ? `<span class="cnt">${esc(b.count)}</span>` : ''}`;
  };
  function drawBar() {
    const list = opts.barView?.() || [];
    bslots.innerHTML = list.map((b) => `<button type="button" class="slot mini${b.empty ? ' empty' : ''}" data-bz="${b.zone}" data-bi="${b.i}" data-id="${esc(b.id || '')}" ${b.color ? `style="--sk:${esc(b.color)}"` : ''} title="${esc(b.name ? t(b.name) : t(KX.barSlot))}" aria-label="${esc(b.name ? t(b.name) : t(KX.barSlot))}">${slotFace(b)}</button>`).join('')
      + `<button type="button" class="slot mini qnew2" data-bz="N" data-bi="0" title="${tx(KX.barNew)}" aria-label="${tx(KX.barNew)}"><span class="ic glyph">+</span></button>`;
  }
  function draw() {
    board.innerHTML = LAYOUT.map((k) => capHtml(...k)).join('');
    const list = opts.tray?.() || [];
    // a key the board doesn't draw (a binding from another keyboard): still listed, so nothing hides
    const off = Object.entries(keys.table).filter(([c]) => !ON_BOARD.has(c));
    chips.innerHTML = list.map(chipHtml).join('') + off.map(([c, a]) => `<span class="kchip off"><kbd>${esc(keyLabel(c))}</kbd><span>${tx(D(a).name)}</span></span>`).join('')
      || `<span class="dim">${tx(KX.trayEmpty)}</span>`;
    drawBar();
    pchips.innerHTML = ACTIONS.filter((x) => x.group !== 'skill' && !(x.id === 'potion1' && campSta())).map((x) => chipHtml(x.id)).join('');
    tray.classList.toggle('drop', !!(pick && !pick.skill && pick.from));
    tray.title = pick && pick.from ? t(KX.trayDrop) : '';
    hint.innerHTML = msg || (pick ? fmt(t(KX.holding), { a: esc(pickName()) }) : t(KX.idle));
    el.classList.toggle('holding', !!pick);
  }
  const say = (s) => { msg = s; };
  const after = (r, name, code) => {
    const parts = [fmt(t(KX.placed), { a: esc(name), k: esc(keyLabel(code)) })];
    if (r?.out) parts.push(fmt(t(KX.offBar), { a: esc(t(r.out)) }));
    if (r?.displaced) parts.push(fmt(t(KX.dropped), { a: esc(t(D(r.displaced).name)) }));
    say(parts.join(' '));
    opts.onChange?.();
  };
  function drop(code) {
    if (!pick) return;
    if (isLock(code)) { sfx('ui'); say(fmt(t(KX.locked), { k: esc(keyLabel(code)), a: lockWhy(code) })); draw(); return; }
    if (pick.skill) {
      const name = t(opts.pickSkill.name), r = opts.bindSkill?.(pick.skill, code);
      if (!r || !r.ok) { sfx('ui'); say(r?.msg ? t(r.msg) : ''); draw(); return; }
      pick = null; sfx('equip'); after(r, name, code); draw(); focusKey(code); return;
    }
    if (pick.item) { // an item from the satchel (Put on a key): its quick slot takes the key
      const r = opts.bar.dropKey({ kind: 'item', id: pick.item }, code), nm = t(opts.pickItem.name);
      if (!r.ok) { sfx('ui'); say(r.why ? t(r.why) : ''); draw(); return; }
      pick = null; sfx('equip'); after(r, nm, code); draw(); focusKey(code); return;
    }
    if (pick.from === code) { pick = null; msg = null; sfx('ui'); draw(); focusKey(code); return; }
    const name = t(D(pick.action).name);
    const displaced = keys.place(pick.action, code, { from: pick.from });
    pick = null; sfx('equip'); after({ displaced }, name, code); draw(); focusKey(code);
  }
  function lift(code) {
    if (isLock(code)) { sfx('ui'); say(fmt(t(KX.locked), { k: esc(keyLabel(code)), a: lockWhy(code) })); draw(); return; }
    const a = keys.actionOf(code);
    if (!a) { msg = null; draw(); return; }
    pick = { action: a, from: code }; msg = null; sfx('ui'); draw(); focusKey(code);
  }
  function clearKey(code) {
    const a = keys.actionOf(code); if (!a || isLock(code)) return;
    const name = t(D(a).name); const left = keys.clear(code);
    pick = null; sfx('ui');
    say(left ? fmt(t(KX.dropped), { a: esc(name) }) : fmt(t(KX.cleared), { a: esc(name) }));
    opts.onChange?.(); draw();
  }
  const focusKey = (code) => setTimeout(() => board.querySelector(`.kc[data-code="${code}"]`)?.focus({ preventScroll: true }), 0);
  board.addEventListener('click', (e) => {
    const b = e.target.closest('.kc'); if (!b) return;
    const code = b.dataset.code;
    if (pick) drop(code); else lift(code);
  });
  // with an action lifted, a real right / middle / side button pressed anywhere in the window puts it on that button
  let ateCtx = 0;
  el.addEventListener('mousedown', (e) => {
    if (!pick || !(e.button >= 1 && e.button <= 4)) return;
    e.preventDefault(); e.stopPropagation(); ateCtx = performance.now() + 800;
    drop('Mouse' + e.button);
  });
  el.addEventListener('mouseup', (e) => { if (e.button >= 3) e.preventDefault(); });
  el.addEventListener('auxclick', (e) => e.preventDefault());
  el.addEventListener('contextmenu', (e) => { if (performance.now() < ateCtx) { e.preventDefault(); e.stopPropagation(); ateCtx = 0; } }, true);
  board.addEventListener('contextmenu', (e) => { const b = e.target.closest('.kc'); e.preventDefault(); if (b) clearKey(b.dataset.code); });
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('.kchip[data-a]');
    if (!b) { if (pick && pick.from) clearKey(pick.from); return; }
    e.stopPropagation();
    const a = b.dataset.a;
    if (pick && !pick.skill && pick.action === a && !pick.from) { pick = null; msg = null; draw(); return; }
    pick = { action: a, from: null }; msg = null; sfx('ui'); draw();
    $(`.kchip[data-a="${a}"]`)?.focus({ preventScroll: true });
  });
  // a slot of the bar clicked with something lifted: it goes there (the keyboard / pad way onto the bar)
  const pickPayload = () => pick?.skill ? { kind: 'skill', id: pick.skill } : pick?.item ? { kind: 'item', id: pick.item } : pick ? { kind: 'key', action: pick.action, code: null } : null;
  bslots.addEventListener('click', (e) => {
    const b = e.target.closest('.slot'); if (!b || !pick || !opts.bar) return;
    const P = pickPayload(), z = b.dataset.bz, i = +b.dataset.bi || 0, a = opts.bar.accept(P, z, i);
    if (!a.ok) { sfx('ui'); DND.refuse(b, a.why || DX.refuse); return; }
    const r = opts.bar.drop(P, z, i); if (!r.ok) { sfx('ui'); DND.refuse(b, r.why || DX.refuse); return; }
    const name = pick.skill ? t(opts.pickSkill.name) : pick.item ? t(opts.pickItem.name) : t(D(pick.action).name);
    pick = null; sfx('equip'); say(fmt(t(KX.onBar), { a: esc(name) })); opts.onChange?.(); draw();
  });
  pchips.addEventListener('click', (e) => {
    const b = e.target.closest('.kchip[data-a]'); if (!b) return; e.stopPropagation();
    const a = b.dataset.a;
    if (pick && !pick.skill && pick.action === a && !pick.from) { pick = null; msg = null; draw(); return; }
    pick = { action: a, from: null }; msg = null; sfx('ui'); draw();
    $(`.pchips .kchip[data-a="${a}"]`)?.focus({ preventScroll: true });
  });
  tray.addEventListener('click', (e) => { if (!e.target.closest('.kchip') && pick && pick.from) clearKey(pick.from); });
  $('.reset').onclick = () => { keys.reset(); pick = null; say(t(KX.resetDone)); sfx('equip'); opts.onChange?.(); draw(); };
  $('.done').onclick = () => close();
  $('.x').onclick = () => close();
  el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
  // the real keyboard: while the window is open no key reaches the game. With something lifted, the pressed key takes
  // it; with nothing lifted, the pressed key's action is lifted. Escape cancels, then closes; Tab/Enter/Space keep
  // moving focus and pressing buttons while nothing is lifted.
  const onKey = (e) => {
    if (!el.isConnected) return;
    e.stopPropagation();
    if (DND.active) { e.preventDefault(); return; } // (a drag in progress: Escape puts it back, dragdrop.js; no key lifts anything meanwhile)
    if (e.repeat) { e.preventDefault(); return; }
    if (e.code === 'Escape') { e.preventDefault(); if (pick) { pick = null; msg = null; sfx('ui'); draw(); } else close(); return; }
    if (!pick && /^(Tab|Enter|NumpadEnter|Space|ArrowLeft|ArrowRight|ArrowUp|ArrowDown)$/.test(e.code)) return; // keyboard use of the window itself
    e.preventDefault();
    if (pick) drop(e.code); else lift(e.code);
  };
  const onKeyUp = (e) => { if (!el.isConnected) return; input.keys.delete(e.code); e.stopPropagation(); };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKeyUp, true);
  function close(silent) {
    if (!el.isConnected) return;
    window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onKeyUp, true);
    kbWin.destroy(); el.remove(); open = null; if (!silent) sfx('ui');
    if (prevFocus && prevFocus.isConnected && prevFocus !== document.body) prevFocus.focus?.({ preventScroll: true });
    opts.onClose?.();
  }
  // drag and drop (module level targets below call these): a key cap takes what is dragged, the tray takes a key's action off it
  const dropApi = {
    accept(p, code) {
      if (isLock(code)) return { ok: false, why: fmt(t(KX.locked), { k: keyLabel(code), a: lockWhy(code) }).replace(/<[^>]+>/g, '') };
      if (p.kind === 'key' && p.code === code) return { ok: true };
      return opts.bar ? opts.bar.acceptKey(p, code) : { ok: false };
    },
    drop(p, code) {
      if (p.kind === 'key' && p.code === code) return;
      const r = opts.bar.dropKey(p, code);
      if (!r.ok) { sfx('ui'); if (r.why) DND.refuse(board.querySelector(`.kc[data-code="${code}"]`), r.why); return; }
      pick = null; sfx('equip');
      const nm = r.action ? t(D(r.action).name) : r.nameOf ? t(r.nameOf) : '';
      after(r, nm, code); draw(); focusKey(code);
    },
    clear(p) { if (p.kind === 'key' && p.code) clearKey(p.code); },
  };
  open = { el, close, redraw: draw, dropApi, opts };
  draw();
  setTimeout(() => $('.kbd .kc.has')?.focus({ preventScroll: true }), 30);
  return open;
}
export const closeKeyboard = () => open?.close();
export const redrawKeyboard = () => open?.redraw();
// drag and drop (Roy 09.11): the caps are sources (a bound key's action) and targets; the chips (the tray, the palette of every action) are sources
DND.target('#keybinds .kbd .kc', { accept: (p, el) => open?.dropApi.accept(p, el.dataset.code) ?? false, drop: (p, el) => open?.dropApi.drop(p, el.dataset.code) });
DND.target('#keybinds .kbtray', { accept: () => true, drop: (p) => open?.dropApi.clear(p) });
DND.source('#keybinds .kbd .kc.has:not(.locked)', { payload: (el) => ({ kind: 'key', code: el.dataset.code, action: keys.actionOf(el.dataset.code), label: el.getAttribute('aria-label') }) });
DND.source('#keybinds .kchip[data-a]', { payload: (el) => ({ kind: 'key', code: null, action: el.dataset.a, label: el.textContent }) });
DND.source('#keybinds .kbbar .slot[data-bz]:not(.qnew2):not(.empty)', {
  payload: (el) => ({ kind: 'slot', zone: el.dataset.bz, i: +el.dataset.bi || 0, id: el.dataset.id, label: el.title }),
  off: (p) => { open?.opts?.bar?.off(p); open?.redraw(); },
});
