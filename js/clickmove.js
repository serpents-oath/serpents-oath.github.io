// Mouse-only movement (Roy 08.11: "I want the keyboard-and-mouse option to be a bit more extreme: movement WITHOUT AWSD. Movement becomes
// mouse-only"; the brief skillrefs/SerpentsOath_Mouse_Movement_Only.md; audit and plan in docs/input/). Settings > Controls > Movement,
// pref controlMode 'wasd' (default, exactly as it always was) | 'mouse' (prefs.js DEFAULT_CONTROL_MODE is the one constant to flip;
// ?mouse=1 / ?mouse=0 decide for one page). It is a movement SCHEME of the Mouse and keyboard control mode (controls.js): the keyboard
// only mode, the controller and touch keep their own movement and never see any of this.
//   in 'mouse':  WASD and the arrows no longer walk her (input.js moveVector); a right-click (single press) on the ground is MoveTo:
//                the click is picked on the terrain (clickpath.js), validated (small snap only), planned (a straight walk, or one
//                bounded A*), and then followed by feeding the game's OWN walk the direction each frame (ctl.move): so Movement V2's
//                acceleration, the turn, run / sprint (Left Shift), the walk animation, rolls (Space), wading, slopes and every
//                blocker are exactly the ones a key press would use. Nothing new is sent to the network: her position goes out as it
//                always did (realtime.js), so there is no per-click message and no database write.
//                The right button no longer raises the shield there: Guard is the keyboard key it already had (L, keys.js 'block').
//   in 'wasd':   nothing here runs; the right button is the Guard as always.
// The destination dies on: death, a cutscene or dialogue, a teleport (a jump of more than 5 m in a frame), a realm change, a mount or a
// boat, the stick / pad being used, a mode switch, a lost focus (blur / tab hidden), being stuck after the bounded repaths.
import * as THREE from './three.module.min.js';
import { input } from './input.js';
import { pref, setPref, onPref } from './prefs.js';
import { ctlMode, onCtlChange } from './controls.js';
import { keys, isMouseCode, keyLabel } from './keys.js';
import { overUI } from './mouseaim.js';
import { t } from './i18n.js';
import { CFG, marchGround, validateDest, planPath, Nav, Throttle } from './clickpath.js';
import { DestMarker } from './clickmarker.js';

const Q = (() => { try { return new URLSearchParams(location.search).get('mouse'); } catch { return null; } })();
const qOn = Q === '1' ? true : Q === '0' ? false : null;
export const HOLD = (() => { try { return new URLSearchParams(location.search).get('mousehold') === '1'; } catch { return false; } })(); // RMB-hold retargeting (optional, off): <= 4 Hz when on
const HOLD_GAP = 250; // ms (4 Hz)
const CLICK_GAP = 90; // ms between planned clicks; the last click in a gap is kept
const FLAG_KEY = 'so_mm_notice';
const DEPTH_OK = .35; // m of water a destination may have (ankle deep); deeper is "water"

// Roy 10.11: "really cancel it, as it was: WASD to walk, right button guards, left attacks". Right-click-to-move is RETIRED:
// it never turns on, whatever an old stored pref (prefs.js used to save controlMode 'mouse' with any other setting) or ?mouse=1 says.
export const MOUSE_MOVE_RETIRED = true;
export const mouseModeOn = () => !MOUSE_MOVE_RETIRED && (qOn ?? pref('controlMode') === 'mouse') && ctlMode() === 'mouse' && !input.touch;

export const MM_TEXT = {
  wasd: { he: 'תנועה: WASD', en: 'Movement: WASD', es: 'Movimiento: WASD' },
  mouse: { he: 'תנועה: עכבר (קליק ימני כדי ללכת)', en: 'Movement: Mouse (right-click to move)', es: 'Movimiento: Ratón (clic derecho para ir)' },
  help: { he: 'במצב עכבר ומקלדת בלבד. בתנועת עכבר WASD והחצים לא מזיזים את הדמות; המגן נשאר על המקש שלו ({g}).', en: 'Mouse and keyboard mode only. With Mouse movement, WASD and the arrows no longer walk you; the shield stays on its own key ({g}).', es: 'Solo en modo ratón y teclado. Con movimiento de ratón, WASD y las flechas ya no te mueven; el escudo sigue en su tecla ({g}).' },
  notice: { he: 'קליק ימני — תנועה | {g} — מגן | רווח — גלגול | Shift שמאלי — ריצה', en: 'RMB — Move | {g} — Guard | Space — Roll | Left Shift — Sprint', es: 'Clic derecho — Mover | {g} — Guardia | Espacio — Rodar | Shift izq. — Correr' },
};
// the keyboard key the shield is on (never the right button: that one is the move button here)
export const guardKey = () => { const c = keys.keysOf('block').find((k) => !isMouseCode(k)); return c ? keyLabel(c, true) : '—'; };

// what the game gives the planner: the world's own rules, through its own functions
export function worldProbe(g, p) {
  const W = g.world, C = W.collide, r = Math.max(.3, p?.radius || .45), pa = { wade: DEPTH_OK + .2, climb: p?.climb ?? 1.35, flying: false, g };
  const flat = (x, z) => { const e = .3, gx = W.ground(x + e, z) - W.ground(x - e, z), gz = W.ground(x, z + e) - W.ground(x, z - e); return Math.hypot(gx, gz) / (2 * e) <= pa.climb; };
  const okAt = (x, z, rad) => W.inBounds(x, z) && W.depthAt(x, z) <= DEPTH_OK + .2 && !(W.realm?.blocked?.(x, z)) && !C.blocked(x, z, rad);
  return {
    r,
    stand: (x, z) => okAt(x, z, r) && W.depthAt(x, z) <= DEPTH_OK && flat(x, z),
    edge: (x0, z0, x1, z1) => W.walkable(pa, x0, z0, x1, z1) && okAt((x0 + x1) / 2, (z0 + z1) / 2, r),
    seg(x0, z0, x1, z1) {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / .4)); let px = x0, pz = z0;
      for (let i = 1; i <= n; i++) {
        const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n;
        if (!okAt(x, z, r) || !W.walkable(pa, px, pz, x, z)) return false;
        px = x; pz = z;
      }
      return true;
    },
  };
}

export class ClickMove {
  constructor(g, canvas, { ui = null } = {}) {
    this.g = g; this.canvas = canvas; this.ui = ui; this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.nav = new Nav(); this.marker = new DestMarker(); this.thr = new Throttle(CLICK_GAP);
    this.on = false; this.out = { x: 0, z: 0, mag: 0 }; this.last = null; this.realm = null; this.rmbDown = false; this.holdT = 0;
    this.stats = { clicks: 0, accepted: 0, rejected: 0, plans: 0, straight: 0, astar: 0, ms: [], throttled: 0, cancels: {}, lastWhy: '' };
    input.rmbHook = (e) => this.onRmb(e);
    window.addEventListener('mouseup', (e) => { if (e.button === 2) this.rmbDown = false; });
    window.addEventListener('blur', () => this.cancel('blur'));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.cancel('hidden'); });
    onPref((k) => { if (k === 'controlMode') this.sync(); });
    onCtlChange(() => this.sync());
    this.sync(true);
  }
  // the mode as it is now; on a change: a clean slate (no destination, no held Guard, no stale button)
  sync(boot = false) {
    const on = mouseModeOn(), was = this.on; this.on = on;
    const p = this.g.player, veh = !!(p?.mounted || p?.boat);
    input.keyMove = !(on && !veh); // (on a mount or a boat the keys still steer it: the vehicles are not part of this change)
    if (on === was && !boot) return;
    this.cancel('mode'); this.thr.clear(); this.marker.hide();
    input.blockHeld = false; input.keys.delete('Mouse2'); this.rmbDown = false;
    if (on) this.notice();
  }
  notice() {
    let seen = null; try { seen = localStorage.getItem(FLAG_KEY); } catch { seen = null; }
    if (seen) return;
    try { localStorage.setItem(FLAG_KEY, '1'); } catch { /* storage off: shown each time */ }
    this.showNotice();
  }
  showNotice() { const msg = t(MM_TEXT.notice).replace('{g}', guardKey()); this.ui?.toast?.(msg, 7000, 'note'); this.noticeText = msg; }
  // ---------------------------------------------------------------------------------- the click
  gate(e) {
    const g = this.g, p = g.player, a = document.activeElement;
    if (g.state !== 'play' || g.cutscene || !p || p.dead || p.mounted || p.boat) return false;
    if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return false; // typing (chat): no world command
    if (overUI(e.clientX, e.clientY)) return false; // a window, the HUD or a tooltip is under the pointer: the UI has it
    if (document.querySelector('#ui > .overlay:not(.hidden), #ui > .kbov:not(.hidden)')) return false; // a full-screen menu is open
    const u = this.ui; if (u?.talking || (u?.speaker && u.speaker !== 'none')) return false;
    return true;
  }
  // input.js mousedown (button 2): true = the click is ours (so it is not the Guard)
  onRmb(e) {
    if (!this.on) return false;
    this.stats.clicks++;
    if (!this.gate(e)) return true;
    if (this.targetUnder(e.clientX, e.clientY)) { this.stats.onTarget = (this.stats.onTarget || 0) + 1; return false; } // Roy 09.11: on a monster or a person the click is the game's own (its normal cursor, the Guard as in WASD mode): no walk, no marker
    this.rmbDown = true; this.holdT = performance.now();
    const v = this.thr.offer(performance.now(), { x: e.clientX, y: e.clientY });
    if (v) this.moveTo(v.x, v.y); else this.stats.throttled++;
    return true;
  }
  // a foe or a talkable person under the pointer: hover.js's own answer (the sword / speech-bubble cursor), or, when that has not looked yet
  // (unarmed, a stale frame), a foe whose body is within ~34 px of the point on the screen
  targetUnder(cx, cy) {
    const g = this.g, h = g.hover;
    if (h && (h.state === 'foe' || h.state === 'npc') && h.who && Math.hypot((h.mx ?? cx) - cx, (h.my ?? cy) - cy) < 40) return h.who;
    const cam = g.R?.camera, r = this.canvas.getBoundingClientRect(); if (!cam || !r.width) return null;
    const p = g.player.pos, v = this.v3 || (this.v3 = new THREE.Vector3());
    for (const e of g.enemies || []) {
      if (e.dead || e.hidden || e.noAim || e.state === 'spawn' || e.rig?.root?.visible === false || Math.abs(e.pos.x - p.x) > 40 || Math.abs(e.pos.z - p.z) > 40) continue;
      v.set(e.pos.x, (e.pos.y || 0) + .8 * (e.scale || 1), e.pos.z).project(cam);
      if (Math.hypot(r.left + (v.x + 1) / 2 * r.width - cx, r.top + (1 - v.y) / 2 * r.height - cy) < 34) return e;
    }
    return null;
  }
  // screen point -> the terrain point under it (the active camera's ray over the canvas's own rectangle: scale and DPI cancel out)
  pick(cx, cy) {
    const cam = this.g.R?.camera; if (!cam) return null;
    const r = this.canvas.getBoundingClientRect(); if (!r.width || !r.height) return null;
    this.ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, cam);
    const o = this.ray.ray.origin, d = this.ray.ray.direction, W = this.g.world;
    return marchGround(o.x, o.y, o.z, d.x, d.y, d.z, (x, z) => W.ground(x, z), { max: 320 });
  }
  moveTo(cx, cy) {
    const g = this.g, p = g.player; if (!p) return false;
    const S = this.stats, hit = this.pick(cx, cy);
    if (!hit) { S.rejected++; S.lastWhy = 'nohit'; return false; }
    const probe = worldProbe(g, p), d = validateDest(probe, hit.x, hit.z);
    if (!d) { S.rejected++; S.lastWhy = 'invalid'; this.marker.refuse(g.scene, g.world, hit.x, hit.z); return false; }
    return this.plan(probe, d, hit);
  }
  plan(probe, d, hit) {
    const g = this.g, p = g.player, S = this.stats; let r;
    const deep = (g.world.depthAt(p.pos.x, p.pos.z) || 0) > .5; // swimming: she is already out of her depth, a straight line out
    if (deep) r = { ok: true, path: [{ x: d.x, z: d.z }], how: 'line', ms: 0, expanded: 0 };
    else r = planPath(probe, p.pos.x, p.pos.z, d.x, d.z);
    S.plans++; S.ms.push(+(r.ms || 0).toFixed(3)); if (S.ms.length > 400) S.ms.shift();
    if (!r.ok) { S.rejected++; S.lastWhy = r.why; this.marker.refuse(g.scene, g.world, hit?.x ?? d.x, hit?.z ?? d.z); return false; }
    S[r.how === 'line' ? 'straight' : 'astar']++; S.accepted++; S.lastWhy = r.how;
    this.nav.set(r.path, d); this.nav.repaths = 0; this.dest = d;
    this.marker.show(g.scene, g.world, d.x, d.z);
    return true;
  }
  cancel(why = 'cancel') {
    if (this.nav.active) { this.stats.cancels[why] = (this.stats.cancels[why] || 0) + 1; this.marker.end(); }
    this.nav.reset(); this.dest = null;
    if (why === 'blur' || why === 'hidden' || why === 'mode') this.rmbDown = false;
  }
  // ---------------------------------------------------------------------------------- every frame (main.js, after ctl is built)
  // ctl: the frame's control (null while a scene / death holds her). Writes ctl.move while a destination is followed.
  frame(dt, ctl) {
    const g = this.g, p = g.player;
    this.sync();
    this.marker.update(dt);
    if (!this.on || !p) return;
    const now = performance.now();
    // lost-state cancels
    const realm = g.world?.realm || null;
    if (this.realm !== realm) { if (this.realm !== null || realm) this.cancel('realm'); this.realm = realm; }
    if (this.last && Math.hypot(p.pos.x - this.last.x, p.pos.z - this.last.z) > 5) this.cancel('teleport');
    this.last = this.last || { x: 0, z: 0 }; this.last.x = p.pos.x; this.last.z = p.pos.z;
    if (!ctl || p.dead) { this.cancel(p.dead ? 'death' : 'scene'); this.thr.clear(); return; }
    if (p.mounted || p.boat) { this.cancel('vehicle'); return; }
    const u = this.ui; if (u?.talking || (u?.speaker && u.speaker !== 'none')) { this.cancel('dialogue'); return; }
    // a click held back by the throttle goes now; a held button retargets at <= 4 Hz (optional)
    const pend = this.thr.poll(now); if (pend) this.moveTo(pend.x, pend.y);
    else if (HOLD && this.rmbDown && now - this.holdT >= HOLD_GAP && input.mouseMoved && !overUI(input.mx, input.my)) { this.holdT = now; this.moveTo(input.mx, input.my); }
    if (!this.nav.active) return;
    if (Math.hypot(ctl.move.x, ctl.move.y) > .25) { this.cancel('manual'); return; } // a stick or a pad was used: it wins
    if (this.nav.age > 40) { this.cancel('timeout'); return; }
    const st = this.nav.step(p.pos.x, p.pos.z, dt, !!p.anim?.moving, this.out);
    if (st === 'arrived') { this.stats.arrivals = (this.stats.arrivals || 0) + 1; this.marker.end(); this.dest = null; return; }
    if (st === 'stuck') {
      if (this.nav.canRepath()) {
        const n = this.nav.repaths + 1, d = this.dest; const probe = worldProbe(g, p);
        const r = planPath(probe, p.pos.x, p.pos.z, d.x, d.z); this.stats.plans++; this.stats.ms.push(+(r.ms || 0).toFixed(3));
        if (r.ok) { this.nav.set(r.path, d); this.nav.repaths = n; this.stats.repaths = (this.stats.repaths || 0) + 1; return; }
      }
      this.cancel('stuck'); return;
    }
    ctl.move.x = this.out.x * this.out.mag; ctl.move.y = this.out.z * this.out.mag;
  }
  // for the tests: the plan times
  perf() { const a = this.stats.ms.slice().sort((x, y) => x - y), q = (f) => a.length ? a[Math.min(a.length - 1, Math.floor(f * a.length))] : 0; return { n: a.length, p50: q(.5), p95: q(.95), max: a[a.length - 1] || 0 }; }
}

// Settings > Controls > Movement: one button that flips the pref, with its help line. Returns the element; onChange(mode) after.
export function moveModeRow(onChange) {
  const el = document.createElement('div'); el.className = 'mvrow';
  const draw = () => {
    const m = qOn != null ? (qOn ? 'mouse' : 'wasd') : pref('controlMode');
    el.innerHTML = `<button type="button" class="slab ghost" data-a="movemode" aria-pressed="${m === 'mouse'}">${esc(t(MM_TEXT[m]))}</button><small class="sethelp">${esc(t(MM_TEXT.help).replace('{g}', guardKey()))}</small>`;
    el.querySelector('button').onclick = () => { const v = setPref('controlMode', pref('controlMode') === 'mouse' ? 'wasd' : 'mouse'); draw(); onChange?.(v); };
  };
  draw(); return el;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
