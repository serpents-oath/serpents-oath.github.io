// BETA ONLINE (Roy 29.10): "The right button also needs an Info option to see the character's details: her preview, the items
// she wears (this should open as a separate window after the main Info window), name, level and job. If someone is already
// the archer's job 2, show only job 2, it's obvious it's an archer."
// Info on the right-click menu (playermenu.js) opens a window with the player's figure (her own body, hair, outfit, worn gear and
// weapon, built by the same code as her figure in the world: heroes.js, avatars.js gearOf), her name, level, the title of her
// job's CURRENT tier only (in the Hebrew form of her body; no job: "no job yet"), and her guild. Its Equipment button opens a
// second window with what she wears, each piece with its icon and the satchel's own hover card (ui.js itemTipFor).
// Where the data comes from: nothing is asked for. Her name, look and level are the server's (rt_who); her weapon, worn gear
// (ids) and outfit already ride in her presence for her figure in the world (layer.js mine); her job rides there too now
// (`jb`: 'archer:2', 'mage:3:hecate', a dozen bytes, sent only when it changes). The guild is the server's (rt_guilds).
// What a player says of her own job is shown as she says it (a modified page could claim another title: it is only a label).
// The figure is drawn as a still, again when she changes what she wears and while it is turned by hand (Roy 27.10, online:
// "don't show me my character LIVE; a picture is enough"); one renderer for every Info window, made on the first one.
// Online only: layer.js installs it.
import * as THREE from '../three.module.min.js';
import { makeDraggable } from '../winmgr.js';
import { createPreview } from '../preview.js';
import { setDress } from '../models.js';
import { WEAPONS, GEAR, forgedWeapon, itemOf, iconFor, FISTS } from '../weapons.js';
import { parseId as parsePotion, iconName as potionIcon } from '../potions.js';
import { t } from '../i18n.js';
import { L } from '../text.js';
import { heroOf, settle, GEAR_SLOTS } from './heroes.js';
import { gearOf } from './avatars.js';
import { WEAPON_ITEM } from './appearance.js';
import { JOB_NAME, TIER_NAME } from './jobs.js';

export const IX = {
  info: L('מידע', 'Info'), equip: L('ציוד', 'Equipment'), eqShow: L('הצגת הציוד', 'Show equipment'), eqHide: L('הסתרת הציוד', 'Hide equipment'), close: L('סגירה', 'Close'),
  level: L('רמה', 'Level'), second: L('משני', 'Second'), noJob: L('עוד בלי מקצוע', 'No job yet'), guild: L('גילדה', 'Guild'),
  worn: L('מה שהיא לובשת', 'What she wears'), wornM: L('מה שהוא לובש', 'What he wears'), turn: L('גררו כדי לסובב', 'Drag to turn'),
  gone: L('השחקן כבר לא כאן.', 'That player is not here any more.'), none: L('כלום', 'Nothing'),
  slot: { main: L('נשק', 'Weapon'), head: L('ראש', 'Head'), body: L('גוף', 'Body'), feet: L('רגליים', 'Feet'), back: L('גב', 'Back'), shield: L('יד שנייה', 'Off hand') },
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tx = (o) => esc(t(o));

// her job as she publishes it ('archer:2', 'mage:3:hecate'), checked; null with no job (or anything else)
export function jobOf(p) {
  const m = /^(warrior|archer|rogue|mage):([1-5])(?::(hecate|asclepius))?$/.exec(typeof p?.jb === 'string' ? p.jb : '');
  return m ? { job: m[1], tier: +m[2], path: m[3] || null } : null;
}
// the title of that tier only (jobs.js J.title: the tier's name, the mage's path from tier 2), in the form of her body
export function jobTitle(j, body = 'f') {
  if (!j) return '';
  const b = body === 'm' ? 'm' : 'f';
  const P = j.job === 'mage' && j.tier >= 2 ? TIER_NAME[j.path || 'hecate'] : TIER_NAME[j.job];
  const x = P?.[j.tier] || TIER_NAME[j.job]?.[1];
  return x ? t(x[b]) : t(JOB_NAME[j.job][b]);
}
// the weapon in her hand (avatars.js: the one she says she holds, else her starter)
export const weaponOf = (p) => {
  if (p?.weapon === FISTS) return FISTS; // (body76: nothing in her hand)
  const id = p?.weapon && forgedWeapon(p.weapon) ? p.weapon : WEAPON_ITEM[p?.appearance?.weapon];
  return id && (WEAPONS[id] || forgedWeapon(id)) ? id : 'village_spear';
};
// what she wears, as satchel-style records: [{ slot, id, src, o }] (weapon first, then the gear slots)
export function wornOf(p) {
  const out = [], w = weaponOf(p), G = gearOf(p);
  if (w !== FISTS) out.push({ slot: 'main', id: w, src: 'weapon', o: { ...(WEAPONS[w] || forgedWeapon(w)), id: w, equipped: true } });
  for (const s of GEAR_SLOTS) if (G[s]) { const d = GEAR[G[s]] || itemOf(G[s]); out.push({ slot: s, id: G[s], src: 'gear', o: { ...d, id: G[s], equipped: true } }); }
  return out;
}
const lookKey = (p) => [weaponOf(p), ...GEAR_SLOTS.map((s) => gearOf(p)[s] || ''), p?.dress || '', JSON.stringify(p?.appearance || {})].join('|');

// an icon into an element's background (iconFor gives a data URL, or a promise of one); until it comes, the satchel's own
// small sprite for its kind (ui.js fbIcon: an icon can take a while to be drawn the first time)
const FB_SLOT = { head: 'helm', body: 'armor', feet: 'boots', shield: 'shield', back: 'chevrons' };
function fbOf(id) {
  const w = WEAPONS[id] || forgedWeapon(id); if (w) return w.style === 'dual' ? 'dual' : w.style === 'twohand' || w.style === 'polearm' ? 'axe' : 'sword';
  let G = null; try { G = GEAR[id] || itemOf(id); } catch { /* */ } if (G?.slot && FB_SLOT[G.slot]) return FB_SLOT[G.slot];
  if (parsePotion(id)) return potionIcon(id); // (a tier of a draught: its own colour, potions.js)
  return /^potion_mp/.test(id) ? 'potion-mp' : /^potion/.test(id) ? 'potion' : 'diamond';
}
export function putIcon(el, id) {
  el.dataset.ick = id; // (itemicons: an icon drawn again later, ui.js "so:icon", finds this square too)
  if (!el.style.backgroundImage) { el.style.backgroundImage = `var(--pi-${fbOf(id)})`; el.style.backgroundSize = '28px 28px'; }
  const real = (u) => { el.style.backgroundImage = `url('${u}')`; el.style.backgroundSize = ''; };
  try { const u = iconFor(id); if (typeof u === 'string') real(u); else u?.then?.((x) => { if (x) real(x); }).catch(() => {}); } catch { /* no icon */ }
}
export function onlineCss() {
  if (!import.meta.url) return; // the launcher's one-file build: these sheets are in its style.css (launcher/build/build-content.mjs)
  for (const [id, href] of [['so-social-css', new URL('./social/social.css', import.meta.url).href], ['so-trade-css', new URL('./trade.css', import.meta.url).href]]) {
    if (document.getElementById(id)) continue;
    const l = document.createElement('link'); l.id = id; l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l);
  }
}
// a window in the look of the party / guild windows (social.css .sowin): head with the title and ✕, a body
export function gameWindow({ id, title, cls = '', root = document.getElementById('ui'), onClose, onMove = null }) {
  const el = document.createElement('div');
  el.className = `win sowin ${cls}`; el.id = id; el.setAttribute('role', 'dialog'); el.setAttribute('aria-labelledby', id + '-t');
  el.innerHTML = `<div class="whead"><h2 class="ribbon" id="${id}-t"><span></span></h2><span class="sub"></span>
    <button type="button" class="mt x" data-a="close" aria-label="${tx(IX.close)}" title="${tx(IX.close)}">✕</button></div><div class="sobody"></div>`;
  el.querySelector('.ribbon span').textContent = title;
  (root || document.body).appendChild(el);
  el.style.position = 'fixed';
  const win = makeDraggable(el, { id, handle: el.querySelector('.whead'), onMove }); // (onMove: a window docked to this one follows it)
  const W = { el, win, body: el.querySelector('.sobody'), sub: el.querySelector('.sub'),
    close() { if (!el.isConnected) return; win.destroy(); el.remove(); onClose?.(); },
    setTitle(s) { el.querySelector('.ribbon span').textContent = s; } };
  el.querySelector('[data-a="close"]').addEventListener('click', () => W.close());
  return W;
}

export function installInspect(g, rt, { registerAction, sfx = () => {} } = {}) {
  onlineCss();
  let info = null, eq = null, pv = null, scene = null, rig = null, rigK = '';
  const ui = () => g.ui;
  const player = (id) => rt.players().get(id) || null;
  const bodyOf = (p) => (p?.appearance?.body === 'm' ? 'm' : 'f');

  // ---- her figure: one preview renderer for every Info window (preview.js, as the satchel's), a scene of its own
  function draw(force = false) {
    if (!info || !pv) return;
    const p = player(info.id); if (!p) return;
    const k = lookKey(p);
    if (k !== rigK || !rig || force) {
      if (k !== rigK || !rig) {
        rig?.root.removeFromParent();
        try {
          rig = heroOf({ appearance: p.appearance, gear: gearOf(p), weapon: weaponOf(p), dress: p.dress });
          if (typeof p.dress === 'string') try { setDress(rig, p.dress); } catch { /* a rig without the two outfits */ }
          settle(rig);
        } catch (e) { console.warn('info figure', e); rig = null; return; }
        scene ||= new THREE.Scene(); scene.add(rig.root); rigK = k;
      }
      pv.refit();
    }
    pv.render(scene, rig, 0);
  }
  function infoHtml(p) {
    const j = jobOf(p), title = jobTitle(j, bodyOf(p));
    const guild = p.guild_name ? `<p class="trg-guild">${p.guild_emblem ? `<i class="em" style="background-image:url('${esc(p.guild_emblem)}')"></i>` : ''}<span>${tx(IX.guild)}:</span> <b dir="auto">${esc(p.guild_name)}</b></p>` : '';
    // her other job and its level (rt_who: the server's), subtler than the main one; nothing with no second job
    const j2 = /^(warrior|archer|rogue|mage)$/.test(p.job2 || '') ? p.job2 : null;
    const second = j2 ? `<p class="trg-j2" data-job2="${j2}"><span>${tx(IX.second)}:</span> <span>${esc(t(JOB_NAME[j2][bodyOf(p)]))}</span> <b dir="ltr">${esc(p.job2_level || 1)}</b></p>` : '';
    return `<p class="trg-name" dir="auto">${esc(p.name)}</p>
      <p class="trg-lv"><span>${tx(IX.level)}</span> <b dir="ltr">${esc(p.level || 1)}</b></p>
      <p class="trg-job${j ? '' : ' none'}" data-job="${esc(j ? `${j.job}:${j.tier}` : '')}">${esc(title || t(IX.noJob))}</p>${second}${guild}`;
  }
  function renderInfo() {
    if (!info) return;
    const p = player(info.id);
    if (!p) { info.W.el.querySelector('.trg-facts').innerHTML = `<p class="trg-gone">${tx(IX.gone)}</p>`; info.W.el.querySelector('.trg-eq').disabled = true; return; }
    const sig = [p.name, p.level, p.jb, p.job2, p.job2_level, p.guild_name, p.guild_emblem ? 1 : 0].join('|');
    if (sig !== info.sig) { info.sig = sig; info.W.el.querySelector('.trg-facts').innerHTML = infoHtml(p); }
    draw();
  }
  function openInfo(target) {
    const id = target?.character_id; if (!id) return null;
    if (info?.id === id) { info.W.win.front(); return info; }
    closeInfo();
    const p = player(id) || target;
    const W = gameWindow({ id: 'trinfo', title: t(IX.info), cls: 'trinfo', onClose: () => { info = null; closeEq(); sfx('inv_close'); } });
    // Roy 29.10 (2): compact; Equipment is a small pixel arrow on the figure's outer side (the side it opens on)
    W.body.innerHTML = `<div class="trg-wrap"><div class="trg-facts"></div><div class="trg-figbox"><div class="trg-fig" data-nodrag title="${tx(IX.turn)}"><canvas aria-label="${esc(p.name)}"></canvas></div>
      <button type="button" class="trg-eq" data-a="equip" aria-controls="treqwin" aria-expanded="false" title="${tx(IX.eqShow)}" aria-label="${tx(IX.eqShow)}"><svg viewBox="0 0 5 9" width="10" height="18" shape-rendering="crispEdges" aria-hidden="true"><path d="M0 0h1v9H0zM1 1h1v7H1zM2 2h1v5H2zM3 3h1v3H3zM4 4h1v1H4z"/></svg></button></div></div>`;
    info = { id, W, sig: '' };
    const cv = W.el.querySelector('canvas'), fig = W.el.querySelector('.trg-fig');
    // one renderer for every Info window: its canvas moves into the new window (a WebGL context is not made per window)
    try { if (!pv) pv = createPreview(cv, { size: [120, 160] }); else cv.replaceWith(pv.canvas); } catch (e) { console.warn('info preview', e); pv = null; }
    if (pv) { pv.state.yaw = 0; pv.state.zoom = 1; }
    // turned by a drag (the camera goes round her), drawn again while it turns
    let drag = null;
    fig.addEventListener('pointerdown', (e) => { if (e.button !== 0 || !pv) return; drag = { x: e.clientX, yaw: pv.state.yaw, id: e.pointerId }; fig.setPointerCapture(e.pointerId); e.preventDefault(); });
    fig.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) { pv.state.yaw = drag.yaw + (e.clientX - drag.x) * .012; draw(); } });
    const up = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
    fig.addEventListener('pointerup', up); fig.addEventListener('pointercancel', up);
    fig.addEventListener('dblclick', () => { if (pv) { pv.state.yaw = 0; draw(); } });
    W.el.querySelector('.trg-eq').addEventListener('click', () => { sfx('ui'); if (eq?.id === id) closeEq(); else openEq(id); });
    rigK = ''; renderInfo();
    const r = W.el.getBoundingClientRect(); if (!W.win.restore()) W.win.place((innerWidth - r.width) / 2 - 165, Math.max(60, (innerHeight - r.height) / 2 - 30)); // (room beside it for Equipment)
    sfx('inv_open');
    return info;
  }
  function closeInfo() { info?.W.close(); info = null; }

  // ---- the second window: what she wears, with the satchel's hover card
  function eqHtml(p) {
    const list = wornOf(p);
    return `<ul class="treq-list">${list.map((x, i) => `<li class="treq-row" data-i="${i}" tabindex="0"><span class="tic treq-ic" data-id="${esc(x.id)}"></span><span class="treq-sl">${tx(IX.slot[x.slot])}</span><b class="treq-nm" dir="auto">${esc(t(x.o.name || x.id))}</b></li>`).join('')}</ul>`;
  }
  function renderEq() {
    if (!eq) return;
    const p = player(eq.id); if (!p) { eq.W.body.innerHTML = `<p class="trg-gone">${tx(IX.gone)}</p>`; return; }
    const k = lookKey(p); if (k === eq.k) return; eq.k = k;
    eq.list = wornOf(p);
    eq.W.body.innerHTML = eqHtml(p);
    for (const el of eq.W.body.querySelectorAll('.treq-ic')) putIcon(el, el.dataset.id);
    eq.W.sub.textContent = p.name;
  }
  function openEq(id) {
    if (eq?.id === id) { eq.W.win.front(); return eq; }
    closeEq();
    const p = player(id); if (!p) return null;
    const W = gameWindow({ id: 'treqwin', title: t(IX.equip), cls: 'treq', onClose: () => { eq = null; ui()?.itemTipHide?.(); eqArrow(false); } });
    eq = { id, W, k: '' }; eqArrow(true);
    const tip = (row) => { const x = eq?.list?.[+row.dataset.i]; if (x) ui()?.itemTipFor?.(row, { ...x.o, icon: iconFor(x.id) }, x.src); };
    W.body.addEventListener('mouseover', (e) => { const r = e.target.closest('.treq-row'); if (r) tip(r); });
    W.body.addEventListener('mouseout', (e) => { const r = e.target.closest('.treq-row'); if (r && !r.contains(e.relatedTarget)) ui()?.itemTipHide?.(); });
    W.body.addEventListener('focusin', (e) => { const r = e.target.closest('.treq-row'); if (r) tip(r); });
    W.body.addEventListener('focusout', () => ui()?.itemTipHide?.());
    renderEq();
    // beside the Info window (after it: to its right, in every language)
    const a = info?.W.el.getBoundingClientRect(), r = W.el.getBoundingClientRect();
    const after = a && a.right + 10, before = a && a.left - r.width - 10;
    const fits = (x) => x != null && x >= 0 && x + r.width <= innerWidth;
    if (!W.win.restore()) W.win.place(!a ? (innerWidth - r.width) / 2 : fits(after) ? after : fits(before) ? before : after, a ? a.top : 80);
    sfx('inv_open');
    return eq;
  }
  function closeEq() { eq?.W.close(); eq = null; eqArrow(false); }
  // the arrow beside the figure: points out while Equipment is shut, back while it is open
  function eqArrow(open) {
    const b = info?.W.el.querySelector('.trg-eq'); if (!b) return;
    const lab = t(open ? IX.eqHide : IX.eqShow);
    b.setAttribute('aria-expanded', String(open)); b.classList.toggle('open', open); b.title = lab; b.setAttribute('aria-label', lab);
  }

  rt.onPlayers((list, ev) => { if (info && ev.ids?.includes(info.id)) renderInfo(); if (eq && ev.ids?.includes(eq.id)) renderEq(); });
  // Escape: these close first (the front one), before the settings open
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || g.state !== 'play') return;
    const w = eq || info; if (!w) return;
    e.preventDefault(); e.stopImmediatePropagation(); w.W.close();
  }, true);

  registerAction({ id: 'info', label: IX.info, order: 5, run: (p) => openInfo(p) });
  const api = { openInfo, closeInfo, openEq, closeEq, get info() { return info; }, get eq() { return eq; }, jobOf, jobTitle, wornOf, draws: () => pv };
  g.inspect = api;
  return api;
}
