// BETA ONLINE (Roy 27.10 08:01): the members of my party on the minimap and on the world map, wherever they are in the
// world, in any zone and at any distance. A member in a place the map does not show (the underworld, a cave, a temple, the
// ferry's crossing: any realm) is not drawn. Online only: js/online/social/index.js makes one (g.partyMap); the
// campaign never has one, so its maps draw exactly what they drew before (js/maps.js calls g.partyMap?.…).
//
// How the positions travel: the zone channels (js/online/realtime.js) carry positions only between players in the same or
// a neighbouring zone, so each member also tells the party where they are, on the party's own signed channel
// (party:<id>, rt.send signs it; js/online/social/rt.js lets only signed messages through):
//   { type: 'pos', x, z, w, zn }   x, z: where I stand (0.1 m); w: 1 when I am on the world map (the overworld), 0 in a
//                                   realm; zn: my zone (rt.zoneOf: 'w.<i>.<j>' or 'r.<realm>')
// sent about every 1.5 s while I move (2 m or more), when I go in or out of a realm, at once when someone new joins my
// party or tells me where they are for the first time, and otherwise as a beat every 8 s. A member heard from no more for
// 30 s (closed the game, a stalled tab) is dropped, as is anyone who leaves the party. Where the zone channel has a
// fresher position (a member near me), that one is used. Nothing new on the server: the party channel and its policy are
// Phase I's.
//
// The mark: a small round hoplite shield, its bronze rim lit from the upper left like the other map art, its face in the
// member's own colour (a colour per member, the same on every member's screen: taken by the order of the party's ids).
// On the minimap it stands on the member's spot, or rides the rim with a point aimed out toward them (as the waypoint and
// the quests do); on the world map it carries the member's name under it, and the name and distance on hover.
import { t, LANG } from '../../i18n.js';
import { L } from '../../text.js';

export const PM = {
  every: 1500,  // ms between my position messages while I move
  moved: 2,     // m: less than this is "not moving"
  beat: 8000,   // ms between them while I stand still
  stale: 30000, // ms: a member not heard from for this long is taken off the maps
  live: 4000,   // ms: a position from the zone channel younger than this is used if it is newer than the party's
  answer: 3000, // ms: I tell a member I have just heard from for the first time where I am, at most this often
};
const TX = {
  member: L('חבר בחבורה', 'Party member', 'Miembro del grupo'),
  away: L('מכאן', 'from here', 'de aquí'),
};
// member colours: dark, mid, light, highlight. No yellow or gold (the quests, the story), no teal (her own mark)
export const COLORS = [
  ['#16305e', '#2f6fd0', '#6fb4ff', '#d4ecff'], // azure
  ['#5e1838', '#b8366e', '#ff7aa8', '#ffd6e6'], // rose
  ['#33205e', '#6c49c0', '#b48cff', '#ebdfff'], // violet
  ['#5e2a0e', '#c25a1e', '#ff9e4a', '#ffe2bf'], // orange
  ['#1b4a18', '#3f9a3a', '#93e383', '#e0ffd6'], // green (the party's HP colour)
  ['#30343e', '#737c8c', '#c3cbd8', '#ffffff'], // silver
  ['#4e1210', '#a82a22', '#e8604f', '#ffd0c8'], // crimson
  ['#2c2410', '#6e5a2a', '#b89a5a', '#f2e2b8'], // umber
];
const INK = '#1a110b', BRONZE = ['#3b2a3a', '#6a4518', '#a8742c', '#d9a441', '#f6dc8a'];
const round1 = (v) => Math.round(v * 10) / 10;
const onMap = (zn) => typeof zn === 'string' && zn.startsWith('w.');
const fmtDist = (m) => {
  const he = LANG === 'he';
  if (m < 1000) return `${Math.max(1, Math.round(m))} ${he ? 'מ׳' : 'm'}`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} ${he ? 'ק״מ' : 'km'}`;
};

// ------------------------------------------------------------------ the pixel art (painted once per colour and size)
function paintShield(R, col) {
  const S = R * 2 + 3, c = document.createElement('canvas'); c.width = S; c.height = S;
  const x = c.getContext('2d'), cx = (S - 1) / 2, LX = -.6, LY = -.8;
  const tone = (arr, k) => arr[Math.max(0, Math.min(arr.length - 1, Math.round(k)))];
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = i - cx, dy = j - cx, r = Math.hypot(dx, dy); if (r > R + .5) continue;
    const lam = r ? -(dx * LX + dy * LY) / r : 0;
    let fill;
    if (r > R - .9) fill = tone(BRONZE, 2 + lam * 1.6);                                    // the bronze rim
    else if (r < R * .28) fill = tone(BRONZE, 3 + lam);                                     // the boss in the middle
    else fill = tone(col, 1.4 + lam * 1.1 + (r < R * .55 ? .4 : 0));                        // the painted face
    x.fillStyle = fill; x.fillRect(i, j, 1, 1);
  }
  const hl = Math.max(1, Math.round(R * .45)); x.fillStyle = col[3]; x.fillRect(Math.round(cx - hl), Math.round(cx - hl), 1, 1); // a glint, upper left
  // ink outline
  const d = x.getImageData(0, 0, S, S).data, on = (i, j) => i >= 0 && j >= 0 && i < S && j < S && d[(j * S + i) * 4 + 3] > 0;
  x.fillStyle = INK;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) if (!on(i, j) && (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1))) x.fillRect(i, j, 1, 1);
  return c;
}
const scaled = (src, k) => {
  const c = document.createElement('canvas'); c.width = src.width * k; c.height = src.height * k;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(src, 0, 0, c.width, c.height); return c;
};

const CSS = `
#worldmap .pm-layer { position: absolute; inset: 0; pointer-events: none; z-index: 1; overflow: hidden; } /* over the places, under her own arrow (.mk.t-player, z-index 2) and the pop-ups */
#worldmap .pm-mk { position: absolute; left: 0; top: 0; width: 0; height: 0; pointer-events: none; }
#worldmap .pm-mk.hidden { display: none; }
#worldmap .pm-mk .pm-hit { position: absolute; left: -14px; top: -14px; width: 28px; height: 28px; pointer-events: auto; cursor: var(--cur-arrow, default); }
#worldmap .pm-mk canvas { position: absolute; image-rendering: pixelated; pointer-events: none; filter: drop-shadow(0 2px 0 rgba(10, 6, 3, .45)); }
#worldmap .pm-mk .pm-ring { position: absolute; left: -15px; top: -15px; width: 30px; height: 30px; border-radius: 50%; pointer-events: none;
  border: 2px solid var(--pm-c, #6fb4ff); box-shadow: 0 0 0 1px rgba(26, 17, 11, .8); animation: pmRing 2.2s steps(8) infinite; }
#worldmap .pm-mk .pm-lb { position: absolute; top: 15px; left: 0; transform: translateX(-50%); white-space: nowrap; pointer-events: none;
  padding: 1px 6px 0; font: 700 13px/1.2 var(--font-body); color: var(--parch-hi, #f2e9d3); background: var(--leather, #2b1d13);
  border: 2px solid var(--night, #160e08); box-shadow: inset 0 0 0 1px var(--pm-c, #6fb4ff), 0 2px 0 rgba(0, 0, 0, .4); }
#worldmap .pm-mk:hover { z-index: 3; }
#worldmap .pm-mk:hover .pm-lb b { display: inline; }
#worldmap .pm-mk .pm-lb b { display: none; font: 400 10px/1 var(--font-num); color: var(--pm-c, #6fb4ff); margin-inline-start: 5px; }
#worldmap .legend li.lg-pm canvas { width: 24px; height: 24px; object-fit: contain; image-rendering: pixelated; }
@keyframes pmRing { 0% { transform: scale(.6); opacity: .9; } 100% { transform: scale(1.35); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { #worldmap .pm-mk .pm-ring { animation: none !important; opacity: .5; } }
`;

export function createPartyMap(g, { rt }) {
  if (!document.getElementById('pm-css')) { const s = document.createElement('style'); s.id = 'pm-css'; s.textContent = CSS; document.head.appendChild(s); }
  const pos = new Map();   // character_id -> { x, z, w, zn, at } from the party channel
  let party = null, topic = null, off = null, lastSent = 0, last = null, lastAnswer = 0;
  const art = new Map();   // colour index -> { mini, map, icon }
  const artOf = (k) => {
    let a = art.get(k);
    if (!a) { const col = COLORS[k % COLORS.length]; a = { mini: paintShield(5, col), map: scaled(paintShield(6, col), 2), icon: scaled(paintShield(5, col), 2), col }; art.set(k, a); }
    return a;
  };
  const meId = () => rt.me()?.character_id || null;
  const isMember = (id) => !!party?.members?.some((m) => m.id === id);

  // ---------------------------------------------------------------- telling the party where I am
  function mine() {
    const me = rt.me(); if (!me || !Number.isFinite(me.x) || !Number.isFinite(me.z)) return null;
    const zn = typeof me.zone === 'string' ? me.zone : null;
    return { type: 'pos', x: round1(me.x), z: round1(me.z), w: onMap(zn) && g.state === 'play' ? 1 : 0, zn };
  }
  function tick() {
    const now = performance.now();
    for (const [id, p] of pos) if (now - p.at > PM.stale) pos.delete(id);
    if (!topic || !party || (party.members?.length || 0) < 2 || g.state !== 'play') return;
    const m = mine(); if (!m) return;
    const moved = !last || Math.hypot(m.x - last.x, m.z - last.z) >= PM.moved || m.w !== last.w || m.zn !== last.zn;
    if (now - lastSent < (moved ? PM.every : PM.beat)) return;
    lastSent = now; last = m;
    rt.send(topic, m);
  }
  const soon = () => { lastSent = 0; };
  function onMsg(m, meta) {
    if (!m || m.type !== 'pos') return;
    const id = meta?.from; if (!id || id === meId() || !isMember(id)) return;
    const x = +m.x, z = +m.z; if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 1e7 || Math.abs(z) > 1e7) return;
    const first = !pos.has(id);
    pos.set(id, { x, z, w: !!m.w && onMap(m.zn), zn: typeof m.zn === 'string' ? m.zn.slice(0, 64) : null, at: performance.now() });
    // someone I had no place for (just joined, or just came online): they hear where I am without waiting for my beat
    if (first && performance.now() - lastAnswer > PM.answer) { lastAnswer = performance.now(); soon(); }
  }
  // social (index.js apply) after every look at the server: my party now, and its channel
  function setParty(P, tp) {
    const before = new Set((party?.members || []).map((m) => m.id));
    party = P || null;
    if (tp !== topic) { off?.(); off = tp ? rt.on(tp, onMsg) : null; topic = tp || null; pos.clear(); soon(); }
    for (const id of [...pos.keys()]) if (!isMember(id)) pos.delete(id);
    if ((party?.members || []).some((m) => !before.has(m.id))) soon(); // a new member: they learn where I am at once
  }
  const timer = setInterval(tick, 250);

  // ---------------------------------------------------------------- where each member is now
  // [{ id, name, k (colour), x, z, w (on the world map), zn }] for every other member whose place I know
  function members() {
    const me = meId(), now = performance.now(), out = [];
    if (!party?.members || !me) return out;
    const ids = party.members.map((m) => m.id).sort();
    for (const m of party.members) {
      if (m.id === me) continue;
      let p = pos.get(m.id); if (p && now - p.at > PM.stale) p = null;
      const live = rt.players().get(m.id);
      if (live && Number.isFinite(live.x) && Number.isFinite(live.z) && live.seenAt && now - live.seenAt < PM.live && (!p || live.seenAt >= p.at)) {
        p = { x: live.x, z: live.z, w: onMap(live.zone), zn: live.zone || null, at: live.seenAt };
      }
      if (!p) continue;
      out.push({ id: m.id, name: m.name || live?.name || '?', k: ids.indexOf(m.id), x: p.x, z: p.z, w: p.w, zn: p.zn });
    }
    return out;
  }
  // the ones to draw: on the world map (I am on it too), or, while I am in a realm, the ones in that same realm
  function shown(realm) {
    if (!realm) return members().filter((m) => m.w);
    const z = rt.me()?.zone; return z ? members().filter((m) => !m.w && m.zn === z) : [];
  }

  // her own arrow, as ui.js draws it (its art is on the page as the CSS variable --pi-player): drawn again over a member
  // standing beside her, so no one ever hides her
  let arrow = null;
  const arrowArt = () => {
    if (arrow) return arrow.complete && arrow.naturalWidth ? arrow : null;
    const m = /url\("?(data:[^")]+)"?\)/.exec(getComputedStyle(document.documentElement).getPropertyValue('--pi-player') || '');
    if (!m) return null;
    arrow = new Image(); arrow.src = m[1]; return null;
  };
  // ---------------------------------------------------------------- the minimap (maps.js drawMinimap, after ui.js drew it)
  function drawMini(c, at, rot, R, realm, facing) {
    const ui = g.ui;
    if (!c || !at || ui.minimap?.classList.contains('hidden') || document.getElementById('hud')?.classList.contains('hidden')) return;
    const list = shown(realm); if (!list.length) return;
    const W = c.width, sc = W / 2 / R, cs = Math.cos(rot), sn = Math.sin(rot), rim = W / 2 - 13;
    const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.imageSmoothingEnabled = false;
    let close = false;
    for (const m of list) {
      const dx = (m.x - at.x) * sc, dz = (m.z - at.z) * sc;
      let sx = dx * cs - dz * sn, sy = dx * sn + dz * cs; const d = Math.hypot(sx, sy), a = artOf(m.k);
      if (d > rim) {
        // beyond the minimap's reach: on the rim, a point in their colour aimed out toward them
        const ux = sx / d, uy = sy / d, px = -uy, py = ux; sx = W / 2 + ux * rim; sy = W / 2 + uy * rim;
        const tri = (r0, r1, w) => { x.beginPath(); x.moveTo(sx + ux * r1, sy + uy * r1); x.lineTo(sx + ux * r0 + px * w, sy + uy * r0 + py * w); x.lineTo(sx + ux * r0 - px * w, sy + uy * r0 - py * w); x.closePath(); x.fill(); };
        x.fillStyle = INK; tri(2, 12, 5.5); x.fillStyle = a.col[2]; tri(3.5, 10, 3.2);
      } else { close ||= d < 22; sx += W / 2; sy += W / 2; }
      x.drawImage(a.mini, Math.round(sx - a.mini.width / 2), Math.round(sy - a.mini.height / 2));
    }
    const pl = arrowArt();
    if (close && pl && Number.isFinite(facing)) { x.save(); x.translate(W / 2, W / 2); x.rotate(Math.PI - facing + rot); x.drawImage(pl, -pl.width / 2, -pl.height / 2); x.restore(); }
  }

  // ---------------------------------------------------------------- the world map (maps.js open, as waypoint.js attachMap)
  function attachMap() {
    const el = document.getElementById('worldmap'); if (!el || el._pm) return;
    const view = el.querySelector('.mapview'), img = el.querySelector('.mimg'); if (!view || !img) return;
    el._pm = true;
    const layer = document.createElement('div'); layer.className = 'pm-layer';
    const marks = el.querySelector('.mapmarks'); view.insertBefore(layer, marks ? marks.nextSibling : view.firstChild);
    const els = new Map();
    const make = (m) => {
      const e = document.createElement('div'); e.className = 'pm-mk'; e.dataset.id = m.id;
      const a = artOf(m.k);
      e.style.setProperty('--pm-c', a.col[2]);
      const ring = document.createElement('span'); ring.className = 'pm-ring'; ring.setAttribute('aria-hidden', 'true'); e.appendChild(ring);
      const cv = document.createElement('canvas'); cv.width = a.map.width; cv.height = a.map.height; cv.getContext('2d').drawImage(a.map, 0, 0);
      cv.style.left = -a.map.width / 2 + 'px'; cv.style.top = -a.map.height / 2 + 'px'; e.appendChild(cv);
      const hit = document.createElement('span'); hit.className = 'pm-hit'; hit.setAttribute('role', 'img'); e.appendChild(hit);
      const lb = document.createElement('span'); lb.className = 'pm-lb'; lb.setAttribute('aria-hidden', 'true');
      lb.append(m.name); const b = document.createElement('b'); lb.appendChild(b); e.appendChild(lb);
      e._hit = hit; e._b = b; e._k = m.k; e._name = m.name;
      layer.appendChild(e); els.set(m.id, e); return e;
    };
    const loop = () => {
      if (!el.isConnected) return;
      requestAnimationFrame(loop);
      const r = img.getBoundingClientRect(), vr = view.getBoundingClientRect(), b = g.map?.bounds, me = g.player?.pos;
      const list = r.width && b ? shown(null) : [], seen = new Set();
      for (const m of list) {
        let e = els.get(m.id); if (e && (e._k !== m.k || e._name !== m.name)) { e.remove(); els.delete(m.id); e = null; }
        e ||= make(m); seen.add(m.id);
        const px = r.left - vr.left + (m.x - b.x0) / (b.x1 - b.x0) * r.width, py = r.top - vr.top + (m.z - b.z0) / (b.z1 - b.z0) * r.height;
        e.classList.toggle('hidden', px < -30 || py < -30 || px > vr.width + 30 || py > vr.height + 40);
        e.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`;
        const d = me ? fmtDist(Math.hypot(m.x - me.x, m.z - me.z)) : '';
        if (e._d !== d) { e._d = d; e._b.textContent = d; const s = `${m.name}, ${t(TX.member)}${d ? ', ' + d + ' ' + t(TX.away) : ''}`; e._hit.setAttribute('aria-label', s); e._hit.dataset.tip = m.name; e._hit.dataset.tipSub = `${t(TX.member)}${d ? ' · ' + d : ''}`; } // (the map's hover label, ui.js mapTipFor: Roy 06.11)
      }
      for (const [id, e] of els) if (!seen.has(id)) { e.remove(); els.delete(id); }
      // the legend lists them while any is shown (ui.js rewrites the legend on refresh, so check each frame)
      const ul = el.querySelector('.legend ul');
      if (ul && !ul.querySelector('.lg-pm')) {
        const li = document.createElement('li'); li.className = 'lg-pm';
        li.appendChild(scaled(paintShield(5, COLORS[0]), 2)); const s = document.createElement('span'); s.textContent = t(TX.member); li.appendChild(s);
        ul.insertBefore(li, ul.children[1] || null);
      }
      el.querySelector('.lg-pm')?.toggleAttribute('hidden', !list.length);
    };
    loop();
  }

  function dispose() { clearInterval(timer); off?.(); off = null; topic = null; party = null; pos.clear(); }
  return { setParty, drawMini, attachMap, members, shown, dispose, PM, _pos: pos, _onMsg: onMsg, _tick: tick };
}
