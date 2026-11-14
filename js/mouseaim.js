// Roy 03.11: "skills too must aim toward the mouse, in the keyboard + mouse option". In Mouse and keyboard mode (controls.js
// 'mouse'; the keyboard-only, controller and touch schemes keep their own aim) every blow and every skill goes toward the
// cursor's place on the ground:
//   * mouseAim(g, reach) -> { pt, foe, dist } | null. pt is the point on the ground (at her own height) under the cursor, foe the
//     monster under the cursor (hover.js's capsule test, else the nearest one standing at the point) within reach, dist her
//     flat distance to pt. null when the scheme is not Mouse and keyboard, the mouse was never moved or is outside the window,
//     or the cursor is over a window / HUD box (then a cast falls back to where she faces, as it always did).
//   * castSkill (skills.js) turns her to it at once and hands the cast the point (Cast.aim, skillcore.js): projectiles and
//     lines fly along her facing, ground skills land on the point clamped to their range (Cast.aimPoint), leaps land on it.
//   * the ranged basic blow (online/jobarms.js, jobt1.js spark) takes the foe under the cursor, else flies at the cursor.
//   * the controller and Keyboard only (Roy 05.11): the same mark under the aim assist's soft target (aimassist.js), full
//     when the bent aim meets it, faint when it only pulls.
//   * the reticle (aimReticle): a small pixel-art mark on the ground at the aim point (clamped to the reach of what she holds)
//     while a skill key is held (aim78: held past MARK_HOLD, never on a tap), the attack is held or a bow / staff is in hand; Settings > Display "Aim mark" (prefs.js aimHint).
// The server is untouched: what is sent is her facing and position (realtime.js), which is now the aimed way; every range the
// server checks is measured from her, and the point is clamped to the skill's own range before it is used.
import * as THREE from './three.module.min.js';
import { input } from './input.js';
import { ctlMode } from './controls.js';
import { padOn } from './gamepad.js';
import { pref } from './prefs.js';
import { keys, skillSlotOf } from './keys.js';
import { SKILLS } from './weapons.js';
import { CAT } from './skillcat.js';
import { hitR } from './hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ndc = new THREE.Vector2(), hit = new THREE.Vector3();
const FOE_PAD = 1.1; // m: a monster this close to the point (beyond its own body) counts as under the cursor

// the scheme that aims at the cursor: Mouse and keyboard, on a computer, the mouse used (not the controller last)
export const mouseScheme = () => ctlMode() === 'mouse' && !input.touch && !input.padUsed && !padOn();

// a window, a HUD box or a tooltip is under the cursor (not the game's own canvas)
// perf164 (Roy 14.11: "15-20 FPS ... in COMBAT"): elementFromPoint makes the browser bring its style and layout up to date
// first, and the game asked it 2-4 times a frame (the aim, the aim mark, every blow and skill) between the HUD's own writes,
// so the page's layout was worked out again each time. The answer is kept for the rest of the frame at the same point
// (main.js loop calls overUIFrame() as a frame starts, and the cursor's point is asked right then, while the layout is still
// the one on screen: cheap); any key, click or wheel turn, any new pointer point and any box added, taken away, shown or
// hidden asks again. ?opt164=0: asked every
// time, as before
const OVC = { on: !/[?&]opt164=0\b/.test(globalThis.location?.search || ''), tok: 0, at: -1, x: NaN, y: NaN, v: false, asked: 0, kept: 0 };
export const overUIStats = OVC; // (tests)
export function overUIFrame() { OVC.tok++; if (OVC.on && input.mouseMoved && input.mouseIn !== false) overUI(input.mx, input.my); }
if (typeof addEventListener === 'function') for (const ev of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'wheel', 'resize']) addEventListener(ev, () => { OVC.at = -1; }, { capture: true, passive: true });
// (a box added, taken away, shown or hidden anywhere on the page asks again too, once the script that did it has finished)
if (typeof MutationObserver === 'function' && typeof document !== 'undefined') new MutationObserver(() => { OVC.at = -1; }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'id'] });
export function overUI(x, y) {
  if (OVC.on && OVC.at === OVC.tok && x === OVC.x && y === OVC.y) { OVC.kept++; return OVC.v; }
  const v = overUI0(x, y); OVC.asked++;
  OVC.at = OVC.tok; OVC.x = x; OVC.y = y; OVC.v = v; return v;
}
function overUI0(x, y) {
  let el = null;
  try { el = document.elementFromPoint(x, y); } catch { return false; }
  if (!el || el === document.body || el === document.documentElement) return false;
  if (el.tagName === 'CANVAS') return false;
  return true;
}

// the ground point under screen (mx, my), on the plane at height y (null: the ray never meets it)
export function groundAt(camera, mx, my, y, W = innerWidth, H = innerHeight) {
  ndc.set(mx / W * 2 - 1, -(my / H) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  plane.constant = -y;
  return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, y, z: hit.z } : null;
}

const liveFoe = (e) => e && !e.dead && e.state !== 'spawn' && !e.noAim && !e.hidden;

// the monster under the cursor: hover.js's pick when it holds one, else the nearest to the point
export function foeAt(g, pt, reach) {
  const p = g.player.pos, inReach = (e) => Math.hypot(e.pos.x - p.x, e.pos.z - p.z) <= reach + hitR(e);
  const hv = g.hover;
  if (hv?.state === 'foe' && liveFoe(hv.who) && inReach(hv.who)) return hv.who;
  let best = null, bd = Infinity;
  for (const e of [...(g.enemies || []), ...(g.dummies || [])]) { // (the training dummies too, jobplaces.js)
    if (!liveFoe(e) || e.peaceful || !inReach(e)) continue;
    const d = Math.hypot(e.pos.x - pt.x, e.pos.z - pt.z) - hitR(e);
    if (d < FOE_PAD && d < bd) { bd = d; best = e; }
  }
  return best;
}

export function mouseAim(g, reach = 8) {
  const p = g.player, cam = g.R?.camera;
  if (!p || !cam || !mouseScheme() || !input.mouseMoved || input.mouseIn === false) return null;
  if (overUI(input.mx, input.my)) return null;
  const pt = groundAt(cam, input.mx, input.my, p.pos.y);
  if (!pt) return null;
  return { pt, foe: foeAt(g, pt, reach), dist: Math.hypot(pt.x - p.pos.x, pt.z - p.pos.z) };
}

// turn her to face the aim point at once
export const faceAim = (p, pt) => { if (Math.hypot(pt.x - p.pos.x, pt.z - p.pos.z) > .05) p.facing = Math.atan2(pt.x - p.pos.x, pt.z - p.pos.z); };

// ------------------------------------------------------------------------------------------------ the aim mark
function markTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const x = c.getContext('2d');
  const px = (a, b, col) => { x.fillStyle = col; x.fillRect(a, b, 1, 1); };
  // four corner brackets and a centre dot, a dark edge under a gold one
  for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const cells = [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [0, 2], [0, 3]];
    for (const [a, b] of cells) { const X = sx ? 15 - a : a, Y = sy ? 15 - b : b; px(X, Y, '#ffe28a'); }
    for (const [a, b] of [[4, 0], [4, 1], [1, 1], [0, 4], [1, 4]]) { const X = sx ? 15 - a : a, Y = sy ? 15 - b : b; px(X, Y, '#5a3a10'); }
  }
  px(7, 7, '#ffe28a'); px(8, 8, '#ffe28a'); px(7, 8, '#5a3a10'); px(8, 7, '#5a3a10');
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// the reach of what she holds: a held skill key's range, else a bow / staff's, else 0 (no mark)
const skillRange = (id) => CAT[id]?.range || CAT[id]?.move || SKILLS[id]?.aim || 8;
// aim78 (Roy 10.11: "when you spam Q it shows an unclear square on the floor, other skills too"): a skill casts on the key's
// press, so the mark that popped up the moment a skill key went down only flashed on the ground after each tap, a blurry
// square at the cursor with every press. A skill key now counts only once it has been held MARK_HOLD s (a deliberate hold,
// never a tap or a spam); heldFor: code -> seconds held (createAimMark keeps it), none given = every held key counts
export const MARK_HOLD = .3;
export function holdReach(g, heldFor = null) {
  const H = g.hero; if (!H) return 0;
  let r = 0;
  for (const code of input.keys) {
    if (heldFor && (heldFor.get(code) || 0) < MARK_HOLD) continue;
    const i = skillSlotOf(keys.actionOf(code)); if (i < 0) continue;
    const id = H.slots?.[i]; if (id) r = Math.max(r, skillRange(id));
  }
  if (!r && H.W?.ranged && !g.townPeace) r = (H.W.reach || 8) + 1;
  return r;
}
export function createAimMark(g, scene) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: markTexture(), transparent: true, depthTest: false, depthWrite: false, fog: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 999; m.visible = false; m.frustumCulled = false; m.name = 'aimMark';
  scene.add(m);
  let t = 0;
  const heldFor = new Map(); // aim78: how long each held key has been down (holdReach)
  return {
    mesh: m,
    update(dt) {
      for (const c of heldFor.keys()) if (!input.keys.has(c)) heldFor.delete(c);
      for (const c of input.keys) heldFor.set(c, (heldFor.get(c) || 0) + dt);
      const p = g.player;
      if (!p || !pref('aimHint') || g.state !== 'play' || g.cutscene || g.paused || p.dead) { m.visible = false; return; }
      if (!mouseScheme()) { // Roy 05.11: the controller / Keyboard only: the mark stands under the aim assist's soft target (aimassist.js)
        const W = g.hero?.W, busy = input.padAim || input.attackHeld || input.blockHeld || (W?.ranged && !g.townPeace);
        const am = busy ? g.assistAim?.(W?.ranged ? (W.reach || 8) + 1 : 6) : null, f = am?.soft;
        if (!f) { m.visible = false; return; }
        t += dt; m.position.set(f.pos.x, (g.world?.ground?.(f.pos.x, f.pos.z) ?? f.pos.y) + .08, f.pos.z); m.rotation.z = Math.round(t * 1.5) * Math.PI / 2;
        m.material.opacity = am.foe ? 1 : .55; m.visible = true; return;
      }
      const reach = holdReach(g, heldFor); if (!reach) { m.visible = false; return; }
      const am = mouseAim(g, reach); if (!am) { m.visible = false; return; }
      let { x, z } = am.pt; const d = am.dist;
      if (d > reach) { x = p.pos.x + (x - p.pos.x) / d * reach; z = p.pos.z + (z - p.pos.z) / d * reach; }
      t += dt;
      const gy = g.world?.ground?.(x, z) ?? p.pos.y;
      m.position.set(x, gy + .08, z); m.rotation.z = Math.round(t * 1.5) * Math.PI / 2; // (a quarter turn at a time: pixel art does not rotate smoothly)
      m.material.opacity = am.foe ? 1 : .8; m.visible = true;
    },
  };
}
