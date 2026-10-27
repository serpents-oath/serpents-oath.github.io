// TEMPORARY STAND-IN for js/online/realtime.js and js/online/playermenu.js (branch `realtime`, built in parallel).
// It has the same API, kept in this one tab, so the social features (js/online/social/) run and are tested before the
// real layer is merged. AT MERGE: point js/online/social/rt.js at the real modules and remove this file (nothing else
// imports it).
//   rt.players()            Map character_id -> {character_id, name, level, zone, x, z, hp, maxHp, party_id, guild_id, guild_emblem, ...}
//   rt.onPlayers(fn)        fn(players) whenever someone appears, moves, changes or goes; returns an unsubscribe
//   rt.setMyState(patch)    what others see of me (party_id, guild_id, guild_emblem, ...)
//   rt.on(topic, fn)        messages on a topic (party:<id>, player:<character id>); returns an unsubscribe
//   rt.send(topic, payload) broadcast on a topic
//   rt.playerEntity(id)     the 3D body of another player ({ rig, pos }) or null
//   rt.me()                 my own entry
//   rt.setOverhead(id, o)   what the line over that player's head shows: { hpBar, hp, maxHp, emblem, guild }
//   registerAction({ id, label: {he, en}, order, show(target), run(target) })   the right-click menu on a player
// Here, other players exist only when a test (or a developer) adds them: window.__rtStub.addPlayer({...}). Messages
// sent go to window.__rtStub.sent; window.__rtStub.deliver(topic, payload) plays one in as if another player sent it.
import * as THREE from '../three.module.min.js';
import { makeVillager } from '../cast.js';
import { animateRig } from '../models.js';
import { t } from '../i18n.js';
import { createPlates } from './social/overhead.js';

const G = () => globalThis.__g;
const others = new Map(), ents = new Map(), subs = new Set(), topics = new Map(), overheads = new Map(), actions = [];
let mine = {}, plates = null, menu = null, ticking = false;
const sent = [];

function zoneOf(g) { const r = g?.world?.realm; return r ? 'realm:' + (r.id || r.name || r) : 'world'; }
function emit() { for (const f of subs) { try { f(others); } catch (e) { console.warn('rt stub', e); } } }

export const rt = {
  stub: true,
  players: () => others,
  onPlayers(fn) { subs.add(fn); return () => subs.delete(fn); },
  setMyState(patch) { Object.assign(mine, patch || {}); plate(rt.me()?.character_id); },
  on(topic, fn) { if (!topics.has(topic)) topics.set(topic, new Set()); topics.get(topic).add(fn); return () => topics.get(topic)?.delete(fn); },
  send(topic, payload) { sent.push({ topic, payload, at: Date.now() }); },
  playerEntity: (id) => ents.get(id) || null,
  me() {
    const g = G(); if (!g?.onlineChar?.id) return null;
    const p = g.player?.pos, H = g.hero;
    return { character_id: g.onlineChar.id, name: g.onlineChar.name, level: H?.level, zone: zoneOf(g), x: p?.x, z: p?.z, hp: H?.hp, maxHp: H?.maxHp, ...mine };
  },
  setOverhead(id, o) { if (!id) return; overheads.set(id, { ...(overheads.get(id) || {}), ...o }); plate(id); },
};

export function registerAction(a) {
  const i = actions.findIndex((x) => x.id === a.id); if (i >= 0) actions.splice(i, 1);
  actions.push(a); actions.sort((x, y) => (x.order ?? 50) - (y.order ?? 50));
  hookMenu();
}

// ---------------------------------------------------------------- the lines over heads
function plate(id) {
  if (!id) return; const g = G(); if (!g?.R) return;
  plates ||= createPlates({ camera: () => g.R.camera, root: document.getElementById('ui') || document.body });
  const me = rt.me(), isMe = id === me?.character_id, p = isMe ? me : others.get(id); if (!p) return;
  const o = overheads.get(id) || {};
  plates.set(id, {
    name: p.name, me: isMe, emblem: o.emblem ?? p.guild_emblem ?? null, guild: o.guild || '',
    hpBar: !!o.hpBar, hp: p.hp, maxHp: p.maxHp,
    at: isMe ? () => (g.player?.pos ? { x: g.player.pos.x, y: g.player.pos.y + 2.35, z: g.player.pos.z } : null)
      : () => { const e = ents.get(id); return e ? { x: e.pos.x, y: e.pos.y + 2.3, z: e.pos.z } : null; },
  });
  tick();
}
function tick() {
  if (ticking) return; ticking = true;
  const loop = () => {
    requestAnimationFrame(loop);
    const g = G(); if (!g || g.state !== 'play') { if (plates) plates.layer.style.display = 'none'; return; }
    if (plates) plates.layer.style.display = '';
    for (const [id, e] of ents) { const p = others.get(id); if (!p) continue; animateRig(e.rig, 1 / 60, { moving: false }); if (p.hp != null) plates?.set(id, { hp: p.hp, maxHp: p.maxHp }); }
    const me = rt.me(); if (me && plates?.get(me.character_id)) plates.set(me.character_id, { hp: me.hp, maxHp: me.maxHp });
    plates?.tick();
  };
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- the right-click menu on a player
let hooked = false;
function hookMenu() {
  if (hooked) return; hooked = true;
  const cv = document.getElementById('view');
  cv?.addEventListener('contextmenu', (e) => {
    const g = G(); if (!g || g.state !== 'play' || !plates) return;
    let best = null, bd = 60;
    for (const id of ents.keys()) { const el = plates.get(id)?.el; if (!el || el.style.display === 'none') continue; const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.bottom + 40; const d = Math.hypot(e.clientX - cx, e.clientY - cy); if (d < bd) { bd = d; best = id; } }
    if (best) openMenu(best, e.clientX, e.clientY);
  });
  addEventListener('pointerdown', (e) => { if (menu && !menu.contains(e.target)) closeMenu(); }, true);
  addEventListener('keydown', (e) => { if (menu && e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); closeMenu(); } }, true);
}
function closeMenu() { menu?.remove(); menu = null; }
function openMenu(id, x, y) {
  closeMenu();
  const target = others.get(id); if (!target) return null;
  const list = actions.filter((a) => { try { return a.show ? a.show(target) : true; } catch { return false; } });
  menu = document.createElement('div'); menu.className = 'sopmenu'; menu.setAttribute('role', 'menu');
  menu.innerHTML = `<div class="pmh">${String(target.name).replace(/[<>&]/g, '')}<small>${t({ he: 'רמה', en: 'Lv' })} ${target.level ?? '?'}</small></div>`;
  for (const a of list) {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.dataset.a = a.id; b.textContent = t(a.label);
    b.onclick = () => { closeMenu(); a.run(target); };
    menu.appendChild(b);
  }
  if (!list.length) { const s = document.createElement('div'); s.className = 'pme'; s.textContent = '—'; menu.appendChild(s); }
  (document.getElementById('ui') || document.body).appendChild(menu);
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.min(x, innerWidth - r.width - 6) + 'px'; menu.style.top = Math.min(y, innerHeight - r.height - 6) + 'px';
  menu.querySelector('button')?.focus();
  return menu;
}

// ---------------------------------------------------------------- the test / developer hooks
function addPlayer(p) {
  const g = G(); const id = p.character_id;
  const cur = { zone: 'world', level: 1, hp: 100, maxHp: 100, party_id: null, guild_id: null, guild_emblem: null, ...others.get(id), ...p };
  others.set(id, cur);
  if (!ents.has(id) && g?.scene && cur.x != null) {
    const rig = makeVillager((cur.seed ?? 7) + id.charCodeAt(0));
    const y = g.world?.ground ? g.world.ground(cur.x, cur.z) : 0;
    rig.root.position.set(cur.x, y, cur.z); rig.root.rotation.y = cur.facing ?? 0; g.scene.add(rig.root);
    ents.set(id, { rig, pos: rig.root.position });
  } else if (ents.has(id) && cur.x != null) { const e = ents.get(id); e.pos.x = cur.x; e.pos.z = cur.z; }
  plate(id); emit();
  return cur;
}
function removePlayer(id) { const e = ents.get(id); e?.rig.root.removeFromParent(); ents.delete(id); others.delete(id); plates?.drop(id); emit(); }
function deliver(topic, payload) { for (const f of topics.get(topic) || []) { try { f(payload); } catch (e) { console.warn('rt stub deliver', e); } } }

globalThis.__rtStub = {
  addPlayer, updatePlayer: (id, patch) => addPlayer({ ...others.get(id), ...patch, character_id: id }), removePlayer, deliver, sent,
  openMenu: (id) => { const e = ents.get(id), r = G().R; if (!e) return openMenu(id, 300, 300); const v = new THREE.Vector3(e.pos.x, e.pos.y + 1, e.pos.z).project(r.camera); return openMenu(id, (v.x * .5 + .5) * innerWidth, (-v.y * .5 + .5) * innerHeight); },
  closeMenu, actions, plates: () => plates, mine: () => mine,
};
