// Round 33 (Roy's monster-ecology spec, section 7): a small sign beside every dungeon (cave) entrance: a weathered post with a
// painted board that reads the recommended level and the monster range, from the same numbers the cave spawns with
// (monsterdb.js caveConfig: the band of the cave's place and the story's floor). It stands beside the mouth, never in the way in,
// faces whoever comes up the path, and redraws itself when the band changes (a new chapter lifts the floor) or the language does.
// Built only near the player and hidden past a short distance (phones).
// BETA ONLINE (Roy 27.10, 28.10): every cave runs on the shared 15-minute cycle (caverest.js): a little sand hourglass floats
// over its sign and drains to the next cycle ("the sign's hourglass shows time to the next cycle"); when she fell in there
// this cycle (no way in until the next) a red tag with the time left hangs over it, and a word comes as she nears the mouth.
// A sign can be read up close: a click or a tap on it (or the use key beside it, the controller's X) brings the camera in on
// the board for a moment and shows the recommended level large (and the cycle's time, cleared or locked), then eases back.
// The campaign's signs stay as they were.
import * as THREE from '../three.module.min.js';
import { tcyl, box, ball, cone, band, rivets, dress, shade, PI, NS } from './kit.js';
import { t, LANG } from '../i18n.js';
import { L } from '../text.js';
import { isOnline } from '../mode.js';
import { input } from '../input.js';
import { signState, restText, lockText, lockEntrance, sweep as sweepCaves } from '../caverest.js';

const NEAR = 140, SHOW = 95;
const TXT = { rec: L('רמה מומלצת', 'Recommended Level'), range: L('טווח מפלצות', 'Monster Range'), den: L('מאורה', 'Den') };
function paint(cv, D, den) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height, he = LANG === 'he';
  x.fillStyle = '#d8c09a'; x.fillRect(0, 0, W, H);
  // planks with grain, a dark burnt frame, nail heads: the V style's warm light and violet shade
  for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#cdb48c' : '#d8c09a'; x.fillRect(0, i * H / 4, W, H / 4); x.fillStyle = '#a88a64'; x.fillRect(0, (i + 1) * H / 4 - 2, W, 2); }
  for (let k = 0; k < 40; k++) { x.fillStyle = k % 3 ? '#c2a67e' : '#e6d2ae'; x.fillRect((k * 53) % W, (k * 29) % H, 10 + (k % 4) * 4, 1); }
  x.strokeStyle = '#4a3448'; x.lineWidth = 8; x.strokeRect(4, 4, W - 8, H - 8);
  x.fillStyle = '#3a2a3a'; for (const [a, b] of [[14, 14], [W - 14, 14], [14, H - 14], [W - 14, H - 14]]) { x.beginPath(); x.arc(a, b, 4, 0, PI * 2); x.fill(); }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = he ? 'rtl' : 'ltr'; x.fillStyle = '#2a1a2a';
  const font = (px, w = 600) => (he ? `${w} ${px}px Rubik, sans-serif` : `${w} ${px}px "Pixelify Sans", monospace`);
  const fit = (s, px, w, y) => { let p = px; x.font = font(p, w); while (p > 10 && x.measureText(s).width > W - 34) { p -= 1; x.font = font(p, w); } x.fillText(s, W / 2, y); }; // (inside the frame, either language)
  fit(t(TXT.rec), 24, 600, H * .27);
  x.fillStyle = '#7a1a22'; fit(String(D.recommendedLevel), 54, 700, H * .55);
  x.fillStyle = '#2a1a2a'; fit(t(TXT.range) + '  \u2066' + D.min + '–' + D.max + '\u2069', 22, 600, H * .83); // (the range reads low to high in Hebrew too)
}
function build(c) {
  const g = new THREE.Group(), S = Math.min(1.4, c.S || 1);
  const wood = '#6a4a32', dark = '#4a3424', stone = '#7a746a';
  ball(g, .32, stone, 0, .05, 0, 0).scale.set(1, .45, 1); // a stone at its foot
  tcyl(g, .07, .09, 1.5, wood, 0, .75, 0, 6); band(g, .085, .018, dark, 0, .3, 0, PI / 2);
  cone(g, .09, .12, dark, 0, 1.56, 0, 6);
  const brd = new THREE.Group(); brd.position.set(0, 1.18, .1); g.add(brd);
  box(brd, 1.16, .62, .07, wood, 0, 0, 0); box(brd, 1.24, .07, .09, dark, 0, .33, 0); box(brd, 1.24, .07, .09, dark, 0, -.33, 0);
  rivets(brd, 2, .5, .25, .05, '#b4822e', .03, PI, -PI / 2, 'z');
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 136;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.08, .56), new THREE.MeshBasicMaterial({ map: tex, fog: true }));
  face.position.set(0, 0, .04); face.userData.fx = true; brd.add(face);
  const r = { root: g }; try { dress(r, [[wood, 'wood'], [dark, 'wood'], [stone, 'stone'], ['#b4822e', 'metal']]); } catch (err) { /* plain colours are fine */ }
  g.scale.setScalar(S); g.userData.seeThru = { y: 1.2, rx: 1.0, ry: .9 }; // (seethru.js: kept in view)
  return { g, cv, tex, key: '', brd };
}
// the hourglass (online, over a resting cave's sign): wooden caps and posts, a glass waist, sand that runs from the top bulb
// into a pile at the bottom (sand(frac): 1 full on top .. 0 all down); it floats over the board, bobbing and turning slowly
function hourglass() {
  const hg = new THREE.Group(), own = [], wood = '#6a4a32';
  tcyl(hg, .15, .15, .04, wood, 0, .02, 0, 10); tcyl(hg, .15, .15, .04, wood, 0, .48, 0, 10);
  for (let k = 0; k < 3; k++) { const a = k / 3 * PI * 2; tcyl(hg, .013, .013, .44, '#5a3a26', Math.sin(a) * .125, .25, Math.cos(a) * .125, 5); }
  const prof = [[.1, .04], [.112, .09], [.088, .17], [.02, .25], [.088, .33], [.112, .41], [.1, .46]].map(([r, y]) => new THREE.Vector2(r, y));
  const gg = new THREE.LatheGeometry(prof, 16), gm = new THREE.MeshBasicMaterial({ color: '#e4f4ff', transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide });
  const sm = new THREE.MeshBasicMaterial({ color: '#f2c766' }), stm = new THREE.MeshBasicMaterial({ color: '#f2c766', transparent: true, opacity: .9 });
  const tg = new THREE.ConeGeometry(.082, .1, 14); tg.rotateX(PI); tg.translate(0, .05, 0); // (apex at the waist: it shrinks into it)
  const bg = new THREE.ConeGeometry(.092, .085, 14); bg.translate(0, .0425, 0); // (the pile grows from the floor)
  const sg = new THREE.CylinderGeometry(.006, .006, .2, 5);
  own.push(gg, gm, sm, stm, tg, bg, sg);
  const top = new THREE.Mesh(tg, sm); top.position.y = .252; hg.add(top);
  const pile = new THREE.Mesh(bg, sm); pile.position.y = .042; hg.add(pile);
  const stream = new THREE.Mesh(sg, stm); stream.position.y = .145; hg.add(stream);
  const glass = new THREE.Mesh(gg, gm); glass.renderOrder = 2; hg.add(glass);
  hg.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.userData.fx = true; } });
  const sand = (f) => { const a = Math.cbrt(Math.max(.001, f)), b = Math.cbrt(Math.max(.001, 1 - f)); top.scale.setScalar(a); top.visible = f > .01; pile.scale.setScalar(b); stream.visible = f > .01; };
  return { hg, own, sand, stream: stm };
}
// her lock (online: she fell in there this cycle): a red tag over the hourglass, a padlock and the time left
export function lockTag() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mt = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
  const sp = new THREE.Sprite(mt); sp.scale.set(3.4, .64, 1); sp.renderOrder = 3; sp.userData.fx = true;
  let key = '';
  const set = (txt) => {
    if (txt === key) return; key = txt;
    const x = cv.getContext('2d'), W = cv.width, H = cv.height, he = LANG === 'he';
    x.clearRect(0, 0, W, H);
    x.font = he ? '700 40px Rubik, sans-serif' : '700 40px "Pixelify Sans", monospace';
    x.direction = he ? 'rtl' : 'ltr';
    const tw = Math.min(W - 124, x.measureText(txt).width), bw = tw + 116, bx = (W - bw) / 2;
    x.fillStyle = 'rgba(122,20,26,.92)'; x.strokeStyle = '#2a0a0e'; x.lineWidth = 5;
    x.beginPath(); x.roundRect(bx, 8, bw, H - 16, 18); x.fill(); x.stroke();
    const lx = he ? bx + bw - 42 : bx + 42; // (the padlock on the reading side)
    x.strokeStyle = '#ffe2c8'; x.lineWidth = 6; x.beginPath(); x.arc(lx, 40, 11, PI, 0); x.stroke();
    x.fillStyle = '#ffe2c8'; x.fillRect(lx - 16, 40, 32, 26);
    x.fillStyle = '#fff4ea'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = he ? 'rtl' : 'ltr';
    x.fillText(txt, he ? bx + 14 + (bw - 84) / 2 : bx + 70 + (bw - 84) / 2, H / 2 + 2, tw);
    tex.needsUpdate = true;
  };
  return { sp, set, dispose: () => { tex.dispose(); mt.dispose(); } };
}
// the read-up-close card's look (once)
const CSS = `#signzoom{--tf:translateX(-50%);position:fixed;left:50%;top:5%;z-index:60;transform:var(--tf);transform-origin:center top;pointer-events:auto;cursor:pointer;min-width:240px;max-width:min(86vw,360px);
 padding:16px 26px 18px;text-align:center;color:#2a1a2a;background:#d8c09a;border:6px solid #4a3448;border-radius:6px;box-shadow:0 10px 30px rgba(0,0,0,.45),inset 0 0 0 2px #e6d2ae;
 font-family:var(--font-body,Rubik,sans-serif);animation:szIn .42s cubic-bezier(.2,1.3,.4,1) both}
#signzoom.out{animation:szOut .28s ease-in both}
#signzoom .nm{font-family:var(--font-title,"Pixelify Sans",sans-serif);font-size:18px;opacity:.8;margin-bottom:2px}
#signzoom .rl{font-size:15px;font-weight:600;letter-spacing:.02em}
#signzoom .lv{font-family:var(--font-title,"Pixelify Sans",sans-serif);font-size:76px;line-height:1;font-weight:700;color:#7a1a22;margin:4px 0 6px;font-variant-numeric:tabular-nums}
#signzoom .rg{font-size:14px;font-weight:600;opacity:.85}
#signzoom .rest{margin-top:10px;padding-top:9px;border-top:2px dashed #a88a64;font-size:15px;font-weight:600;display:flex;gap:8px;align-items:center;justify-content:center}
#signzoom .rest svg{flex:none}
#signzoom .rest.lock{color:#8a1a1a;font-size:14px;line-height:1.35;max-width:300px;margin-inline:auto}
#signtip{position:fixed;z-index:59;pointer-events:none;padding:4px 9px;border-radius:5px;background:#d8c09a;color:#2a1a2a;border:2px solid #4a3448;font:600 13px var(--font-body,Rubik,sans-serif);white-space:nowrap;transform:translate(14px,14px)}
@media (min-width:760px){#signzoom{--tf:translateY(-50%);left:auto;right:calc(50% + 175px);top:50%;transform-origin:right center}} /* (beside the sign the camera frames, on a wide screen) */
@keyframes szIn{from{opacity:0;transform:var(--tf) scale(.55)}to{opacity:1;transform:var(--tf) scale(1)}}
@keyframes szOut{to{opacity:0;transform:var(--tf) scale(.9)}}
@media (prefers-reduced-motion:reduce){#signzoom,#signzoom.out{animation-duration:.01s}}`;
const HG_SVG = (f) => `<svg width="20" height="26" viewBox="0 0 20 26" aria-hidden="true"><rect x="1" y="0" width="18" height="3" rx="1" fill="#6a4a32"/><rect x="1" y="23" width="18" height="3" rx="1" fill="#6a4a32"/><path d="M3 3h14c0 6-5 8-6 10 1 2 6 4 6 10H3c0-6 5-8 6-10-1-2-6-4-6-10z" fill="#e4f4ff" stroke="#4a3448" stroke-width="1.2"/><path d="M${10 - 6 * f} ${12.5 - 8 * f}h${12 * f}L10 12.5z" fill="#e0a63a"/><path d="M${10 - 6 * (1 - f)} 23h${12 * (1 - f)}L10 ${23 - 7 * (1 - f)}z" fill="#e0a63a"/></svg>`;
const _v = new THREE.Vector3();
export class CaveSigns {
  constructor(g, cfg) {
    this.g = g; this.cfg = cfg; this.t = 0; this.list = new Map(); this.Z = null; this.tipT = 0;
    this.on = isOnline(); // (the hourglass and the read-up-close: online only)
    if (this.on && typeof window !== 'undefined') this.listen();
  }
  // the spot beside the mouth: clear of the arch to its side, a little out on the doorstep, facing out along the path
  spot(c) { const S = c.S || 1, f = c.face || 0, sx = Math.cos(f), sz = -Math.sin(f), fx = Math.sin(f), fz = Math.cos(f), side = 3.4 * S + .8, out = 1.6; return { x: c.x + sx * side + fx * out, z: c.z + sz * side + fz * out }; }
  update(dt) {
    if (this.on) this.frame(dt);
    const g = this.g, p = g.player; this.t -= dt; if (this.t > 0 || !p || !g.caves || !g.scene) return; this.t = .5;
    const out = !!g.world.realm;
    if (this.on) sweepCaves(g, g.interiors?.cur?.def?.id ?? null); // (rests that are over end out here too: the hourglass goes)
    for (const c of g.caves) {
      const d = Math.hypot(c.x - p.pos.x, c.z - p.pos.z); let s = this.list.get(c.id);
      if (!s && (out || d > NEAR)) continue;
      if (!s) { s = build(c); const at = this.spot(c); s.g.position.set(at.x, g.world.ground(at.x, at.z), at.z); s.g.rotation.y = c.face || 0; g.scene.add(s.g); this.list.set(c.id, s); s.c = c; if (this.on) this.extras(s, at); }
      s.g.visible = !out && d < SHOW;
      // online: she fell in there this cycle: a word as she comes up to the mouth (once each time she comes)
      if (this.on) { if (d < 40) lockEntrance(g, c); const lk = !out && signState(g, c.id)?.lock; if (lk && d < 14 && !s.warned) { s.warned = true; g.ui?.toast?.(t(lockText(lk, L)), 4800); } else if (!lk || d > 26) s.warned = false; }
      if (!s.g.visible) continue;
      const D = this.cfg(c), key = D.recommendedLevel + ':' + D.min + ':' + D.max + ':' + LANG;
      if (key !== s.key) { s.key = key; paint(s.cv, D, c.den); s.tex.needsUpdate = true; s.D = D; }
    }
  }
  // online: the hourglass over the board (shown while the cave rests) and the use key beside the sign
  extras(s, at) {
    const g = this.g, H = hourglass(); s.H = H; H.hg.visible = false; H.hg.position.set(0, 2.0, .1); H.hg.scale.setScalar(2.2); s.g.add(H.hg); // (big enough to read from the follow camera)
    s.lk = lockTag(); s.lk.sp.position.set(0, 3.5, .1); s.lk.sp.visible = false; s.g.add(s.lk.sp); // (her lock: over the hourglass)
    s.it = g.addInteract?.({ pos: { x: at.x, z: at.z }, r: 1.9, h: 2, kind: 'quiet', label: L('לקרוא את השלט', 'Read the sign'), cond: () => !g.world.realm && s.g.visible && !this.Z, onUse: () => this.zoom(s.c.id) });
  }
  // every frame (online): the hourglasses run, the card keeps its time, the zoom ends, the hover word follows the mouse
  frame(dt) {
    const g = this.g, T = performance.now() / 1000;
    for (const s of this.list.values()) {
      if (!s.H) continue;
      const st = s.g.visible ? signState(g, s.c.id) : null, f = st ? Math.max(.002, st.frac) : 0; s.H.hg.visible = !!st;
      if (s.lk) { s.lk.sp.visible = !!st?.lock; if (st?.lock) s.lk.set(t(L('נעולה בשבילך · ', 'Locked for you · ')) + t(restText(st.lock, L))); }
      if (st) { s.H.sand(f); s.H.hg.position.y = 2.0 + Math.sin(T * 1.6 + s.g.position.x) * .045; s.H.hg.rotation.y = T * .5; s.H.hg.rotation.z = Math.sin(T * 1.1) * .08; s.H.stream.opacity = .65 + .3 * Math.sin(T * 23); }
    }
    if (this.Z) this.zoomTick();
    this.hoverTick();
  }
  // the sign under screen point (mx, my): its board (and the hourglass over it) projected onto the screen, a little margin round
  hitAt(mx, my) {
    const g = this.g, cam = g.R?.camera, p = g.player; if (!cam || !p) return null;
    let best = null, bd = Infinity;
    for (const s of this.list.values()) {
      if (!s.g.visible || Math.hypot(s.g.position.x - p.pos.x, s.g.position.z - p.pos.z) > 45) continue;
      const r = this.rect(s, cam); if (!r) continue;
      if (mx >= r.x0 - 12 && mx <= r.x1 + 12 && my >= r.y0 - 12 && my <= r.y1 + 12) { const d = cam.position.distanceTo(s.g.position); if (d < bd) { bd = d; best = s; } }
    }
    return best;
  }
  rect(s, cam) {
    s.g.updateMatrixWorld(true);
    const W = innerWidth, Hh = innerHeight, top = s.lk?.sp.visible ? 2.64 : s.H?.hg.visible ? 1.95 : .36; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of [[-.62, -1.18], [.62, -1.18], [-.62, top], [.62, top]]) { // (the board, the post down to its foot, the hourglass)
      _v.set(x, y, .05); s.brd.localToWorld(_v); _v.project(cam); if (_v.z > 1 || _v.z < -1) return null;
      const sx = (_v.x + 1) / 2 * W, sy = (1 - _v.y) / 2 * Hh; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    return { x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  // where sign `id` sits on screen now (tests click it)
  screenOf(id) { const s = this.list.get(id), cam = this.g.R?.camera; return s && cam && s.g.visible ? this.rect(s, cam) : null; }
  free() { const g = this.g; return g.state === 'play' && !g.paused && !g.cutscene && !g.world?.realm && !!g.player && !g.player.dead && !document.querySelector('#ui > .overlay:not(.hidden), #ui > .kbov:not(.hidden)'); }
  // a click or a tap on a sign reads it (and does not swing at the air); a click while one is read puts it back
  listen() {
    const down = (e) => {
      const tg = e.target; if (!(tg?.tagName === 'CANVAS' || tg?.classList?.contains('stick-zone')) || e.button > 0) return;
      if (this.Z) { this.unzoom(); this.eat(e); return; }
      if (!this.free()) return;
      const s = this.hitAt(e.clientX, e.clientY); if (!s) return;
      this.eat(e); this.zoom(s.c.id);
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('mousedown', (e) => { if (performance.now() < (this.swallow || 0)) { this.swallow = 0; e.stopPropagation(); } }, true);
  }
  eat(e) { e.stopPropagation(); e.preventDefault(); this.swallow = performance.now() + 600; }
  // the camera in on the board: in front of it, a little above, for a moment (game time, as the camera's pull); the card with the level, large
  zoom(id) {
    const g = this.g, s = this.list.get(id), C = g.cam;
    if (!s || !s.g.visible || this.Z || g.cutscene || g.world?.realm || !C || C.mode !== 'follow') return false;
    const f = s.c.face || 0, nx = Math.sin(f), nz = Math.cos(f), look = new THREE.Vector3(); s.brd.getWorldPosition(look);
    const hgOn = !!s.H?.hg.visible, lkOn = !!s.lk?.sp.visible, back = lkOn ? 9.5 : hgOn ? 7.5 : 5.5; look.y += lkOn ? 1 : hgOn ? .5 : .3; // (the hourglass over it in the shot too, and her lock's tag, all of it clear of the dock)
    const pos = new THREE.Vector3(look.x + nx * back, look.y + .55, look.z + nz * back), gy = g.world.ground(pos.x, pos.z) + .7; if (pos.y < gy) pos.y = gy;
    C.mode = 'manual'; C.locked = false; C.tPos.copy(pos); C.tLook.copy(look); C.k = 3.2; C.kT = g.time;
    const p = g.player.pos; this.Z = { id, s, t0: g.time, hold: 3.6, px: p.x, pz: p.z, pos };
    this.card(s); try { g.audio?.sfxPlay?.('ui'); } catch (e) { /* a quiet read */ }
    return true;
  }
  zoomTick() {
    const Z = this.Z, g = this.g, C = g.cam, p = g.player;
    if (C.mode !== 'manual' || g.cutscene) { this.unzoom(false); return; } // (a scene took the camera: it keeps it)
    if (!p || p.dead || Math.hypot(p.pos.x - Z.px, p.pos.z - Z.pz) > .6 || g.time - Z.t0 > Z.hold) { this.unzoom(); return; }
    const el = this.el?.querySelector('.rest'); if (el) this.restLine(el, Z.s);
  }
  unzoom(cam = true) {
    const g = this.g, C = g.cam, Z = this.Z; if (!Z) return;
    this.Z = null;
    if (cam && C.mode === 'manual') { C.mode = 'follow'; C.locked = false; C.kT = g.time; C.k = 4; }
    const el = this.el; this.el = null; if (el) { el.classList.add('out'); setTimeout(() => el.remove(), 300); }
  }
  card(s) {
    if (!document.getElementById('signzoomcss')) { const st = document.createElement('style'); st.id = 'signzoomcss'; st.textContent = CSS; document.head.appendChild(st); }
    this.el?.remove();
    const D = s.D || this.cfg(s.c), el = document.createElement('div'); el.id = 'signzoom'; el.setAttribute('role', 'status');
    el.innerHTML = `<div class="nm"></div><div class="rl"></div><div class="lv"></div><div class="rg"></div><div class="rest"></div>`;
    el.querySelector('.nm').textContent = t(s.c.name || L('מערה', 'Cave'));
    el.querySelector('.rl').textContent = t(TXT.rec);
    el.querySelector('.lv').textContent = String(D.recommendedLevel);
    el.querySelector('.rg').innerHTML = t(TXT.range) + ' ⁦' + D.min + '–' + D.max + '⁩';
    this.restLine(el.querySelector('.rest'), s);
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.unzoom(); });
    document.body.appendChild(el); this.el = el;
  }
  restLine(el, s) {
    const st = signState(this.g, s.c.id); el.style.display = st ? '' : 'none'; if (!st) return;
    el.classList.toggle('lock', st.lock > 0);
    const txt = st.lock > 0 ? t(lockText(st.lock, L)) : st.cleared ? t(L('נוקתה במחזור הזה · המפלצות חוזרות בעוד ', 'Cleared this cycle · monsters return in ')) + t(restText(st.left, L)) : t(L('מחזור חדש בעוד ', 'Next cycle in ')) + t(restText(st.left, L)), k = txt + '|' + Math.round(st.frac * 20);
    if (el._k !== k) { el._k = k; el.innerHTML = HG_SVG(st.frac) + '<span></span>'; el.lastChild.textContent = txt; }
  }
  // the mouse over a sign: a small word by the pointer with its level (and the time left while it rests)
  hoverTick() {
    const now = performance.now(); if (now - this.tipT < 120) return; this.tipT = now;
    const s = !this.Z && !input.touch && input.mouseMoved && this.free() ? this.hitAt(input.mx, input.my) : null;
    if (!s) { if (this.tip) this.tip.style.display = 'none'; this.hovered = null; return; }
    if (!this.tip) { if (!document.getElementById('signzoomcss')) { const st = document.createElement('style'); st.id = 'signzoomcss'; st.textContent = CSS; document.head.appendChild(st); } this.tip = document.createElement('div'); this.tip.id = 'signtip'; document.body.appendChild(this.tip); }
    const D = s.D || this.cfg(s.c), st = signState(this.g, s.c.id);
    this.tip.textContent = t(L('רמה מומלצת ', 'Recommended level ')) + D.recommendedLevel + (st ? ' · ⌛ ' + t(restText(st.left, L)) : '') + (st?.lock ? ' · ' + t(L('נעולה בשבילך', 'locked for you')) : '');
    this.tip.style.display = ''; this.tip.style.left = input.mx + 'px'; this.tip.style.top = input.my + 'px'; this.hovered = s.c.id;
  }
  // the numbers on a sign right now (the tests read these against the cave's spawns)
  read(id) { return this.list.get(id)?.D || null; }
  dispose() { this.unzoom(); for (const s of this.list.values()) { s.g.removeFromParent(); s.tex.dispose(); if (s.H) for (const o of s.H.own) o.dispose(); s.lk?.dispose(); if (s.it) this.g.removeInteract?.(s.it); } this.list.clear(); this.tip?.remove(); }
}
