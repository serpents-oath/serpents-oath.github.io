// Round 33 (Roy): V's own waypoint. A right-click on the world map (a long-press on touch screens) plants her mark there;
// a right-click on it again (or a long-press on it, or its popup's button, or Delete on the map) takes it away, and a
// right-click anywhere else moves it. It is her standard, not a quest's: a little bronze laurel wreath with a teal
// enamel "V" on a planted spear-shaft, teal ribbons at its knot. On the map it stands where she planted it over a pulsing
// leaf-green ellipse; on the minimap it stands on its spot, or rides the rim as the wreath with its ribbons trailing back
// toward her; in the world a pale teal pillar of light rises from a slowly turning laurel ring on the ground, the wreath
// floats over it and a parchment tag gives the distance in metres. It fades with a soft chime and a scatter of leaves
// when she arrives. Saved in g.flags.waypoint = {x, z} (the save keeps g.flags as it is).
// Hooks: maps.js (open -> attachMap, drawMinimap -> drawMini), main.js (new Waypoint, update each frame).
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import { t, LANG } from './i18n.js';
import { L } from './text.js';
import { audio } from './audio.js';
import { input } from './input.js';
const cls = (el, c) => { if (el.className !== c) el.className = c; }; // perf164: a class written only when it changes (a write restyles the page)

const TX = {
  name: L('הסימון שלך', 'Your mark'),
  hintDesk: L('קליק ימני: לסמן יעד משלך (קליק ימני עליו מסיר)', 'Right-click: plant your own mark (right-click it to remove)'),
  hintTouch: L('לחיצה ארוכה: לסמן יעד משלך', 'Long-press: plant your own mark'),
  remove: L('הסרת הסימון', 'Remove mark'),
  arrived: L('הגעת ליעד שסימנת', 'You reached your mark'),
  keys: L('Delete: הסרת הסימון', 'Delete: remove the mark'),
  away: L('מכאן', 'from here'),
};
const fmtDist = (m) => {
  const he = LANG === 'he';
  if (m < 1000) return `${Math.max(1, Math.round(m))} ${he ? 'מ׳' : 'm'}`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} ${he ? 'ק״מ' : 'km'}`;
};
const ARRIVE = 4.5;     // metres from the mark that count as "there"
const SHOW = 170;       // the world marker shows within this many metres (the camera sees no further)

// ------------------------------------------------------------------ the pixel art (painted once, nearest-neighbour)
// 4-6 tones per material: cool violet shadow up to a warm light from the upper left, a dark ink outline (round 33 look)
const P = {
  o: '#1a110b',
  b: ['#3b2a3a', '#6a4518', '#a8742c', '#d9a441', '#f6dc8a'],          // bronze
  l: ['#2f3346', '#3f5a34', '#5f823c', '#8fae4e', '#c9d978'],          // laurel leaves
  e: ['#26304f', '#1d6a75', '#2aa69a', '#5fe0cf', '#d2fff4'],          // teal enamel / ribbon (V's own colour)
};
function paint({ R = 6, pole = 0, ribbon = 4, mono = true }) {
  const hw = Math.ceil(R + 3.5), w = hw * 2 + 1, cx = hw, cy = Math.ceil(R + 3), ky = cy + Math.round(R);
  const h = ky + Math.max(ribbon + 3, pole + 3) + 1;
  const G = Array.from({ length: h }, () => new Array(w).fill(null));
  const put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) G[y][x] = c; };
  const tone = (arr, k) => arr[Math.max(0, Math.min(arr.length - 1, Math.round(k)))];
  const LX = -.6, LY = -.8; // the light, from the upper left
  // the planted spear-shaft with a bright point in the ground
  if (pole) {
    for (let y = ky; y < ky + pole; y++) { put(cx, y, P.b[3]); put(cx + 1, y, P.b[1]); }
    put(cx, ky + pole, P.b[4]); put(cx + 1, ky + pole, P.b[2]); put(cx, ky + pole + 1, P.b[2]);
  }
  // ribbons: two teal tails from the knot, fluttering out and down, forked at the ends; the left one in the light
  if (ribbon) {
    for (const sd of [-1, 1]) {
      let x = cx + sd;
      for (let i = 0; i <= ribbon; i++) {
        const y = ky + 1 + i; if (i && i % 2 === 0) x += sd;
        put(x, y, sd < 0 ? P.e[3] : P.e[2]); put(x + sd, y, sd < 0 ? P.e[2] : P.e[1]);
      }
      const y = ky + 2 + ribbon; put(x, y, sd < 0 ? P.e[2] : P.e[1]); put(x + sd * 2, y, sd < 0 ? P.e[1] : P.e[0]);
    }
  }
  // the laurel: two branches rising from the knot round both sides to an opening at the top. Each branch is a band of
  // overlapping leaves: every leaf runs dark at its base to light at its tip (pointing up the branch) and its tip
  // stands out of the band's outer edge, so the ring reads as leaves, not as a hoop
  const n = R >= 6 ? 5.5 : 4.5, gapA = R >= 6 ? .5 : .6, r0 = R - (R >= 6 ? 1.4 : 1), r1 = R + .7;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy); if (r < r0 || r > r1 + 1.6) continue;
    const sAng = Math.acos(Math.max(-1, Math.min(1, dy / (r || 1)))); // 0 at the bottom, pi at the top
    if (sAng > Math.PI - gapA) continue;
    const f = (sAng / (Math.PI - gapA) * n) % 1; // 0 = a leaf's base, 1 = its tip
    const tipOut = f > .45 && f < .95 ? (f - .45) * 3.2 : 0;
    if (r > r1 + tipOut) continue;
    const lam = -(dx * LX + dy * LY) / r; // the lit side of the ring
    let k = 1 + f * 2.4 + lam * .8;
    if (r < r0 + .8) k -= 1;              // the inner edge in shade
    if (f < .12) k = 0;                   // where the next leaf tucks under
    put(x, y, tone(P.l, k));
  }
  // the bronze knot that ties both branches
  for (let x = cx - 1; x <= cx + 1; x++) { put(x, ky - 1, P.o); put(x, ky + 1, P.o); }
  put(cx - 1, ky, P.b[4]); put(cx, ky, P.b[3]); put(cx + 1, ky, P.b[2]); put(cx - 2, ky, P.o); put(cx + 2, ky, P.o);
  // the teal enamel disc in its bronze rim, a bronze V for Val on the bigger ones
  const er = R >= 6 ? R * .42 : R * .4;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy), sh = -(dx * LX + dy * LY) / er;
    if (r > er + .6) continue;
    if (r > er - .4) put(x, y, tone(P.b, 2 + sh * 1.6));
    else put(x, y, tone(P.e, 2 + sh * 1.8));
  }
  put(cx - Math.round(er * .45), cy - Math.round(er * .45), P.e[4]);
  if (mono && er >= 2.8) { put(cx - 1, cy - 1, P.b[4]); put(cx - 1, cy, P.b[3]); put(cx, cy + 1, P.b[3]); put(cx + 1, cy, P.b[2]); put(cx + 1, cy - 1, P.b[3]); }
  // ink outline round everything
  const O = G.map((row) => row.slice());
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (G[y][x]) continue;
    if ((x > 0 && G[y][x - 1]) || (x < w - 1 && G[y][x + 1]) || (y > 0 && G[y - 1][x]) || (y < h - 1 && G[y + 1][x])) O[y][x] = P.o;
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) if (O[y][i]) { x.fillStyle = O[y][i]; x.fillRect(i, y, 1, 1); }
  c.tip = pole ? ky + pole + 1.5 : null; // where the spear-point meets the ground, in art pixels
  return c;
}
export const _paintWaypointArt = paint; // (tests)
const scaled = (src, k) => {
  const c = document.createElement('canvas'); c.width = src.width * k; c.height = src.height * k;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(src, 0, 0, c.width, c.height); c.tip = src.tip != null ? src.tip * k : null; return c;
};
// a ring of laurel lying on the ground round the spot (painted pale, drawn additive)
function paintGroundRing() {
  const S = 48, c = document.createElement('canvas'); c.width = S; c.height = S;
  const x = c.getContext('2d'), cx = S / 2 - .5, R = S / 2 - 6, N = 14;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = i - cx, dy = j - cx, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), d = r - R;
    const lobe = .5 + .5 * Math.cos(a * N * 2 + (d > 0 ? 0 : Math.PI));
    if (Math.abs(d) < .8) { x.fillStyle = 'rgba(150,240,220,.55)'; x.fillRect(i, j, 1, 1); continue; }
    if (Math.abs(d) < .8 + 2.6 * lobe * lobe) { x.fillStyle = lobe > .7 ? 'rgba(210,255,236,.95)' : 'rgba(120,220,200,.75)'; x.fillRect(i, j, 1, 1); }
  }
  return c;
}
// the pillar's light: stepped bands (no smooth gradient), brightest low, fading up
function paintPillar() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const x = c.getContext('2d');
  for (let j = 0; j < 64; j++) {
    const u = 1 - j / 63, band = Math.floor(u * 8) / 8, a = Math.pow(1 - band, 1.6) * (j > 60 ? .6 : 1) * ((j >> 2) % 3 === 0 ? .78 : 1);
    x.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`; x.fillRect(0, j, 4, 1);
  }
  return c;
}
const tex = (cnv) => { const tx = new THREE.CanvasTexture(cnv); tx.magFilter = tx.minFilter = THREE.NearestFilter; tx.generateMipmaps = false; return tx; }; // raw colours: the renderer's output is linear and the post pass grades it (as fx.js)

const CSS = `
#worldmap .wp-mk { position: absolute; left: 0; top: 0; width: 0; height: 0; padding: 0; border: 0; background: none; z-index: 2; pointer-events: none; }
#worldmap .wp-mk.hidden { display: none; }
#worldmap .wp-mk .wp-hit { position: absolute; left: -18px; top: -54px; width: 36px; height: 58px; padding: 0; border: 0; background: none; pointer-events: auto; cursor: var(--cur-hand, pointer); }
#worldmap .wp-mk .wp-hit:focus-visible { outline: 3px solid var(--teal); outline-offset: 2px; }
#worldmap .wp-mk canvas { position: absolute; image-rendering: pixelated; pointer-events: none; filter: drop-shadow(0 2px 0 rgba(10, 6, 3, .45)); transform-origin: 50% 100%; animation: wpSway 2.4s steps(4) infinite alternate; }
#worldmap .wp-mk .wp-ring { position: absolute; left: -22px; top: -9px; width: 44px; height: 18px; border-radius: 50%; pointer-events: none;
  border: 3px dashed #b9dc6c; box-shadow: 0 0 0 2px rgba(26, 17, 11, .8), inset 0 0 0 2px rgba(26, 17, 11, .8); animation: wpRing 1.8s steps(8) infinite; }
#worldmap .wp-mk .wp-ring.r2 { animation-delay: -.9s; }
#worldmap .wp-mk .wp-lb { position: absolute; top: 12px; left: 0; transform: translateX(-50%); white-space: nowrap; pointer-events: none;
  padding: 2px 8px 1px; font: 700 15px/1.15 var(--font-body); color: var(--parch-hi); background: var(--leather, #2b1d13);
  border: 2px solid var(--night, #160e08); box-shadow: inset 0 0 0 2px #5f823c, 0 2px 0 rgba(0, 0, 0, .4); }
#worldmap .wp-mk .wp-lb b { font: 400 11px/1 var(--font-num); color: #c9d978; margin-inline-start: 6px; }
#worldmap .wp-mk .wp-art { position: absolute; left: 0; top: 0; }
#worldmap .wp-mk.pop .wp-art { animation: wpPlant .45s steps(5) both; }
@keyframes wpSway { 0% { transform: rotate(-3deg); } 100% { transform: rotate(3deg); } }
@keyframes wpRing { 0% { transform: scale(.45); opacity: 1; } 100% { transform: scale(1.5); opacity: 0; } }
@keyframes wpPlant { 0% { transform: translateY(-26px); opacity: 0; } 60% { transform: translateY(2px); opacity: 1; } 100% { transform: none; } }
#worldmap .wp-pop .pophead canvas { image-rendering: pixelated; flex: none; }
#worldmap .wp-hint { display: block; margin-top: 2px; font-size: 14px; color: #4d6a2c; }
#worldmap .legend li.lg-wp canvas { width: 24px; height: 24px; object-fit: contain; image-rendering: pixelated; }
#wp-tag { position: absolute; left: 0; top: 0; z-index: 4; pointer-events: none; white-space: nowrap; direction: ltr;
  padding: 2px 6px 1px; font: 400 11px/1.3 var(--font-num); color: var(--ink, #2b1a0e); background: var(--parch-hi, #f2e9d3);
  border: 2px solid var(--night, #160e08); box-shadow: inset 0 0 0 1px #5fe0cf, 0 2px 0 rgba(10, 6, 3, .45); transform: translate(-50%, 0); }
#wp-tag.hidden { display: none; }
#wp-tag .ic, #wp-tag .pt { display: none; }
#wp-tag.edge { display: flex; align-items: center; gap: 4px; padding: 3px 7px 2px 3px; font-size: 12px; }
#wp-tag.edge .ic { display: block; width: 26px; height: auto; image-rendering: pixelated; }
#wp-tag.edge .pt { display: block; position: absolute; left: 50%; top: 50%; width: 10px; height: 12px; margin: -6px 0 0 -5px; background: #5fe0cf;
  clip-path: polygon(0 0, 100% 50%, 0 100%); filter: drop-shadow(1px 0 0 #160e08); transform: rotate(var(--a, 0rad)) translateX(42px); }
@media (prefers-reduced-motion: reduce) { #worldmap .wp-mk canvas, #worldmap .wp-mk .wp-ring, #worldmap .wp-mk .wp-art { animation: none !important; } }
`;

export class Waypoint {
  constructor(g) {
    this.g = g;
    this.art = { map: scaled(paint({ R: 6, pole: 9, ribbon: 4 }), 2), mini: paint({ R: 5, pole: 6, ribbon: 3, mono: false }), rim: paint({ R: 5, ribbon: 3, mono: false }), float: paint({ R: 7, ribbon: 5 }), icon: paint({ R: 4, pole: 4, ribbon: 2, mono: false }) };
    if (!document.getElementById('wp-css')) { const s = document.createElement('style'); s.id = 'wp-css'; s.textContent = CSS; document.head.appendChild(s); }
    document.getElementById('wp-tag')?.remove(); // a new game builds a new Waypoint
    this.tag = document.createElement('div'); this.tag.id = 'wp-tag'; this.tag.className = 'hidden'; this.tag.setAttribute('aria-hidden', 'true');
    (document.getElementById('ui') || document.body).appendChild(this.tag);
    this.fade = 0; this.lastAct = 0; this.prj = new THREE.Vector3(); this.prj2 = new THREE.Vector3();
  }
  get pos() { const w = this.g.flags?.waypoint; return w && Number.isFinite(w.x) && Number.isFinite(w.z) ? w : null; }
  set(x, z) {
    if (Math.abs(x) > T.HALF || Math.abs(z) > T.HALF) return;
    this.g.flags.waypoint = { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 };
    this.fade = 0; this.planted = performance.now();
    audio.sfxPlay('item', .55);
  }
  clear(why) {
    if (!this.pos) return;
    const w = this.pos; delete this.g.flags.waypoint;
    if (why === 'arrive') {
      this.fade = 1; this.fadeAt = { ...w };
      audio.sfxPlay('thread', .85);
      const gy = this.g.world.ground(w.x, w.z);
      this.g.fx?.spawn(new THREE.Vector3(w.x, gy + 2.6, w.z), 22, { colors: ['#8fae4e', '#c9d978', '#5fe0cf', '#d9a441', '#f6dc8a'], speed: 3.2, life: 1.1, gravity: -.6, size: .13, spread: 1 });
      this.g.ui.toast?.(t(TX.arrived), 2400);
    } else audio.sfxPlay('ui');
  }
  dist() { const w = this.pos, p = this.g.player?.pos; return w && p ? Math.hypot(w.x - p.x, w.z - p.z) : 0; }

  // ------------------------------------------------------------------ the world map
  attachMap() {
    const el = document.getElementById('worldmap'); if (!el || el._wp) return;
    const g = this.g, view = el.querySelector('.mapview'), img = el.querySelector('.mimg'); if (!view || !img) return;
    el._wp = true;
    const mk = document.createElement('div'); mk.className = 'wp-mk hidden';
    const art = this.art.map, cv = document.createElement('canvas');
    cv.width = art.width; cv.height = art.height; cv.getContext('2d').drawImage(art, 0, 0);
    cv.style.left = -art.width / 2 + 'px'; cv.style.top = -art.tip + 'px';
    mk.innerHTML = '<span class="wp-ring" aria-hidden="true"></span><span class="wp-ring r2" aria-hidden="true"></span>';
    const artW = document.createElement('span'); artW.className = 'wp-art'; artW.appendChild(cv); mk.appendChild(artW);
    const hit = document.createElement('button'); hit.type = 'button'; hit.className = 'wp-hit'; mk.appendChild(hit);
    const lb = document.createElement('span'); lb.className = 'wp-lb'; lb.setAttribute('aria-hidden', 'true'); mk.appendChild(lb);
    const pops = view.querySelector('.mappop');
    view.insertBefore(mk, pops ? pops.nextSibling : null);
    const pop = document.createElement('div'); pop.className = 'mappop parch wp-pop hidden'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', t(TX.name));
    view.insertBefore(pop, mk.nextSibling);
    // the hint under the map, and a legend row while the mark stands
    const hintP = el.querySelector('.maphint');
    if (hintP) { const s = document.createElement('span'); s.className = 'wp-hint'; s.textContent = t(input.touch ? TX.hintTouch : TX.hintDesk); hintP.appendChild(s); }
    const B = () => g.map.bounds;
    const toWorld = (cx, cy) => {
      const M = el._M, b = B(); if (!M || !M.iw) return null;
      const vr0 = view.getBoundingClientRect(), [u, v] = M.uvAt(cx - vr0.left, cy - vr0.top); if (u < 0 || v < 0 || u > 1 || v > 1) return null;
      return { x: b.x0 + u * (b.x1 - b.x0), z: b.z0 + v * (b.z1 - b.z0) };
    };
    const toView = (w) => {
      const b = B(); // (the map is turned by the camera yaw: ui.js M.at does the turn)
      return el._M.at((w.x - b.x0) / (b.x1 - b.x0), (w.z - b.z0) / (b.z1 - b.z0));
    };
    const onMark = (cx, cy) => {
      const w = this.pos; if (!w) return false;
      const [mx, my] = toView(w), vr = view.getBoundingClientRect(), x = cx - vr.left, y = cy - vr.top;
      return Math.abs(x - mx) < 20 && y > my - 58 && y < my + 12;
    };
    const hidePop = () => { pop.classList.add('hidden'); pop._open = false; };
    const act = (cx, cy) => { // a right-click or a long-press at client (cx, cy)
      const now = performance.now(); if (now - this.lastAct < 700) return; this.lastAct = now;
      hidePop();
      if (onMark(cx, cy)) { this.clear(); return; }
      const w = toWorld(cx, cy); if (!w) return;
      this.set(w.x, w.z); mk.classList.remove('pop'); void mk.offsetWidth; mk.classList.add('pop');
    };
    view.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); act(e.clientX, e.clientY); });
    // touch / pen: a long-press, still, on the map
    let lp = null;
    const lpEnd = () => { if (lp) { clearTimeout(lp.t); lp = null; } };
    view.addEventListener('pointerdown', (e) => {
      lpEnd(); if (e.pointerType === 'mouse' || e.button > 0 || !e.isPrimary) return;
      lp = { x: e.clientX, y: e.clientY, t: setTimeout(() => {
        const at = lp; lp = null; if (!at) return;
        act(at.x, at.y); navigator.vibrate?.(18);
        // the lifted finger's click must not also open a marker or drop the map's popups
        const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
        el.addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => el.removeEventListener('click', eat, { capture: true }), 600);
      }, 550) };
    });
    view.addEventListener('pointermove', (e) => { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 9) lpEnd(); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) view.addEventListener(ev, lpEnd);
    view.addEventListener('pointerdown', (e) => { if (e.isPrimary === false) lpEnd(); }, true);
    // keyboard: Delete / Backspace on the map takes the mark away
    view.addEventListener('keydown', (e) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.pos) { e.preventDefault(); e.stopPropagation(); hidePop(); this.clear(); view.focus({ preventScroll: true }); }
      else if (e.key === 'Escape' && pop._open) { e.stopPropagation(); hidePop(); }
    });
    // a left click (or Enter) on the mark: a small popup with its distance and a Remove button
    hit.addEventListener('click', (e) => {
      e.stopPropagation();
      if (pop._open) { hidePop(); return; }
      const ic = this.art.icon;
      pop.innerHTML = `<div class="pophead"></div><button type="button" class="slab wp-rm"></button><p class="dim">${t(TX.keys)}</p>`;
      const head = pop.querySelector('.pophead'), c = scaled(ic, 2); head.appendChild(c);
      head.insertAdjacentHTML('beforeend', `<div><b>${t(TX.name)}</b><small></small></div>`);
      head.querySelector('small').textContent = `${fmtDist(this.dist())} ${t(TX.away)}`;
      const rm = pop.querySelector('.wp-rm'); rm.textContent = t(TX.remove);
      rm.onclick = (ev) => { ev.stopPropagation(); hidePop(); this.clear(); view.focus({ preventScroll: true }); };
      pop.classList.remove('hidden'); pop._open = true; place(true);
      setTimeout(() => rm.focus(), 20);
    });
    el.addEventListener('click', (e) => { if (pop._open && !e.target.closest('.wp-pop, .wp-hit')) hidePop(); }, true);
    const place = (force) => {
      const w = this.pos;
      if (!w) { mk.classList.add('hidden'); if (pop._open) hidePop(); return; }
      const [x, y] = toView(w), vr = view.getBoundingClientRect();
      const out = x < -20 || y < -10 || x > vr.width + 20 || y > vr.height + 60;
      mk.classList.toggle('hidden', out);
      mk.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      const d = fmtDist(this.dist());
      if (lb._d !== d || force) {
        lb._d = d; lb.innerHTML = ''; lb.append(t(TX.name)); const bb = document.createElement('b'); bb.textContent = d; lb.appendChild(bb);
        hit.setAttribute('aria-label', `${t(TX.name)}, ${d}`); hit.title = `${t(TX.name)} · ${d}`;
      }
      if (pop._open) {
        const pw = pop.offsetWidth, ph = pop.offsetHeight;
        let left = Math.max(6, Math.min(vr.width - pw - 6, x - pw / 2)), top = y - ph - 66; if (top < 6) top = y + 34;
        pop.style.transform = `translate(${left.toFixed(0)}px,${top.toFixed(0)}px)`;
      }
      // the legend lists the mark while it stands (ui.js rewrites the legend on refresh, so check each frame)
      const ul = el.querySelector('.legend ul');
      if (ul && !ul.querySelector('.lg-wp')) {
        const li = document.createElement('li'); li.className = 'lg-wp';
        const c = scaled(this.art.icon, 2); li.appendChild(c); const s = document.createElement('span'); s.textContent = t(TX.name); li.appendChild(s);
        ul.insertBefore(li, ul.children[1] || null);
      }
    };
    const loop = () => { if (!el.isConnected) return; const w = this.pos; place(); el.querySelector('.lg-wp')?.toggleAttribute('hidden', !w); requestAnimationFrame(loop); };
    loop();
  }

  // ------------------------------------------------------------------ the minimap (drawn over ui.js's minimap each time it draws)
  drawMini(c, pos, rot, R) {
    const w = this.pos, ui = this.g.ui;
    if (!w || !c || ui.minimap?.classList.contains('hidden') || document.getElementById('hud')?.classList.contains('hidden')) return;
    const W = c.width, sc = W / 2 / R, cs = Math.cos(rot), sn = Math.sin(rot);
    const dx = (w.x - pos.x) * sc, dz = (w.z - pos.z) * sc;
    let sx = dx * cs - dz * sn, sy = dx * sn + dz * cs; const d = Math.hypot(sx, sy), rim = W / 2 - 15;
    const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.imageSmoothingEnabled = false;
    const tm = performance.now() / 1000;
    if (d <= rim) {
      // on its spot: the little standard planted on it, a leaf-green ellipse pulsing round its foot
      const px = Math.round(W / 2 + sx), py = Math.round(W / 2 + sy), ph = (tm * .9) % 1, k = Math.floor(ph * 5) / 5;
      x.save(); x.globalAlpha = 1 - k; x.strokeStyle = '#1a110b'; x.lineWidth = 3; x.beginPath(); x.ellipse(px, py, 4 + k * 8, 2 + k * 4, 0, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = '#b9dc6c'; x.lineWidth = 1.5; x.stroke(); x.restore();
      const a = this.art.mini; x.drawImage(a, px - Math.floor(a.width / 2), Math.round(py - a.tip));
    } else {
      // beyond the minimap's reach: the wreath rides the rim, its ribbons trailing back in toward her
      const ux = sx / d, uy = sy / d, px = W / 2 + ux * rim, py = W / 2 + uy * rim, a = this.art.rim, bob = Math.floor(tm * 2.5) % 2;
      x.save(); x.translate(Math.round(px + ux * bob), Math.round(py + uy * bob)); x.rotate(Math.atan2(uy, ux) + Math.PI / 2);
      x.drawImage(a, -Math.floor(a.width / 2), -Math.floor(a.height * .38)); x.restore();
    }
  }

  // ------------------------------------------------------------------ in the world
  build() {
    const g = this.g, grp = new THREE.Group(); grp.name = 'waypoint';
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(.42, .62, 26, 8, 1, true).translate(0, 13, 0),
      new THREE.MeshBasicMaterial({ map: tex(paintPillar()), color: '#7fe8d6', transparent: true, opacity: .42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    pil.renderOrder = 5;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(.14, .2, 18, 6, 1, true).translate(0, 9, 0),
      new THREE.MeshBasicMaterial({ map: pil.material.map, color: '#e6fff6', transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    core.renderOrder = 5;
    const ringT = tex(paintGroundRing());
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: ringT, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    ring.position.y = .18; ring.renderOrder = 6;
    const ring2 = new THREE.Mesh(ring.geometry, ring.material.clone()); ring2.position.y = .2; ring2.renderOrder = 6;
    const fl = this.art.float;
    const emb = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(fl), transparent: true, depthTest: false, depthWrite: false, fog: false }));
    emb.renderOrder = 999; emb.center.set(.5, .3);
    this.flAspect = fl.height / fl.width;
    // a few motes of light drifting up the pillar (2x2 game pixels each)
    const moteC = document.createElement('canvas'); moteC.width = moteC.height = 2; const mx = moteC.getContext('2d'); mx.fillStyle = '#e6fff6'; mx.fillRect(0, 0, 2, 2);
    const moteM = new THREE.SpriteMaterial({ map: tex(moteC), color: '#bff7ea', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const motes = []; for (let i = 0; i < 7; i++) { const s = new THREE.Sprite(moteM); s.scale.setScalar(.14); s.userData.o = i / 7; s.userData.a = i * 2.4; motes.push(s); grp.add(s); }
    grp.add(pil, core, ring, ring2, emb);
    Object.assign(this, { grp, pil, core, ring, ring2, emb, motes });
    g.scene.add(grp);
  }
  update(dt) {
    const g = this.g, p = g.player, w = this.pos;
    const ok = g.state === 'play' && p && !g.world.realm && !g.cutscene && !g.interiors?.cur;
    // she arrives: it goes away with a chime and a scatter of leaves
    if (w && ok && !p.dead && Math.hypot(w.x - p.pos.x, w.z - p.pos.z) < ARRIVE && (!this.planted || performance.now() - this.planted > 400)) this.clear('arrive');
    const at = w || (this.fade > 0 ? this.fadeAt : null);
    if (!at || !ok) { if (this.grp) this.grp.visible = false; cls(this.tag, 'hidden'); return; }
    const d = Math.hypot(at.x - p.pos.x, at.z - p.pos.z), cam = g.R?.camera;
    let gy = p.pos.y, s = 1.5;
    if (d > SHOW && !this.fade) { if (this.grp) this.grp.visible = false; }
    else {
      if (!this.grp) this.build();
      if (this.grp.parent !== g.scene) g.scene.add(this.grp);
      const tm = g.time || performance.now() / 1000; gy = g.world.ground(at.x, at.z);
      this.grp.visible = true; this.grp.position.set(at.x, gy, at.z);
      const cd = cam ? cam.position.distanceTo(this.grp.position) : 40;
      // fading out after she arrived: the wreath swells and goes, the light sinks
      let f = 1;
      if (this.fade > 0) { this.fade = Math.max(0, this.fade - dt * 1.8); f = this.fade; if (!this.fade) { this.grp.visible = false; cls(this.tag, 'hidden'); return; } }
      const near = Math.min(1, Math.max(0, (d - 3) / 10)); // the light thins as she walks into it
      this.pil.material.opacity = (.34 + .08 * Math.sin(tm * 3.1)) * f * (.35 + .65 * near);
      this.core.material.opacity = (.42 + .1 * Math.sin(tm * 4.3)) * f * (.35 + .65 * near);
      this.pil.scale.y = this.core.scale.y = .25 + .75 * f;
      this.ring.rotation.y = tm * .35; this.ring.material.opacity = .85 * f;
      const k = (tm * .55) % 1, ks = Math.floor(k * 6) / 6; this.ring2.scale.setScalar(.5 + ks * 1.1); this.ring2.material.opacity = .7 * (1 - ks) * f; this.ring2.rotation.y = -tm * .2;
      s = Math.max(1.05, Math.min(4.5, cd * .03)) * (1 + (1 - f) * .9);
      this.emb.scale.set(s, s * this.flAspect, 1);
      this.emb.position.y = 2.9 + Math.round(Math.sin(tm * 2) * 3) * .06 + (d > 60 ? 2 : 0);
      this.emb.material.opacity = f;
      for (const m of this.motes) {
        const u = (tm * .22 + m.userData.o) % 1, a = m.userData.a + tm * .6;
        m.position.set(Math.cos(a) * .55, .3 + u * 7, Math.sin(a) * .55); m.material.opacity = .9 * f;
        m.visible = u < .92 && f > .2;
      }
    }
    // the distance tag: under the floating wreath while it is on screen; off screen, a parchment chip with the little
    // wreath waits at the screen's edge on the way to it, a teal notch pointing out
    const hudOff = document.getElementById('hud')?.classList.contains('hidden');
    if (!cam || this.fade > 0 || g.ui.mapOpen || g.ui.modal || hudOff || d < ARRIVE) { cls(this.tag, 'hidden'); return; }
    cam.updateMatrixWorld();
    const v = this.prj.set(at.x, gy + (this.emb?.position.y ?? 3.3) - .2 * s, at.z);
    const behind = this.prj2.copy(v).applyMatrix4(cam.matrixWorldInverse).z > 0;
    v.project(cam);
    const W = innerWidth, H = innerHeight;
    let sx = (v.x * .5 + .5) * W, sy = (-v.y * .5 + .5) * H;
    const x0 = 64, x1 = W - 64, y0 = 96, y1 = H - Math.min(200, H * .3);
    const onScreen = !behind && d <= SHOW && sx > 20 && sx < W - 20 && sy > 20 && sy < H - 20;
    if (!this.tag._built) {
      this.tag._built = true; this.tag.innerHTML = '<i class="pt"></i>';
      const ic = scaled(this.art.rim, 2); ic.className = 'ic'; this.tag.appendChild(ic);
      this.tag._txt = document.createElement('span'); this.tag.appendChild(this.tag._txt);
    }
    const txt = fmtDist(d); if (this.tag._t !== txt) { this.tag._t = txt; this.tag._txt.textContent = txt; }
    if (onScreen) { cls(this.tag, 'on'); this.tag.style.transform = `translate(calc(${sx.toFixed(0)}px - 50%), ${(sy + 6).toFixed(0)}px)`; return; }
    if (behind) { sx = W - sx; sy = H - sy; }
    const cx = W / 2, cy = H / 2, ang = Math.atan2(sy - cy, sx - cx), ca = Math.cos(ang), sa = Math.sin(ang);
    const kx = ca > 0 ? (x1 - cx) / ca : ca < 0 ? (x0 - cx) / ca : Infinity, ky = sa > 0 ? (y1 - cy) / sa : sa < 0 ? (y0 - cy) / sa : Infinity, kk = Math.min(kx, ky);
    cls(this.tag, 'edge');
    this.tag.style.transform = `translate(calc(${(cx + ca * kk).toFixed(0)}px - 50%), calc(${(cy + sa * kk).toFixed(0)}px - 50%))`;
    this.tag.style.setProperty('--a', ang.toFixed(3) + 'rad');
  }
}
