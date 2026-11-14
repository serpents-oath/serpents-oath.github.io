// v31b (Roy, cursor option 1): what the mouse is over in the world. Over a live hostile monster the pointer turns into the
// steel xiphos (#view.hot-foe), over someone V can talk to the dart wears a speech bubble (#view.hot-npc); anywhere else,
// and over every window, the gold dart stays (style.css, the --cur-* cursors from js/ui.js installCursors).
// Cheap by design: no raycast. Each candidate near V is projected to the screen as a short upright capsule (feet to head,
// as wide as its body) and the mouse is tested against it; at most ~16 times a second, and only while the mouse is used.
// The sword shows only when a click would swing at it: never in town (g.townPeace), before she is armed, in a scene or a menu.
import * as THREE from './three.module.min.js';

const box = new THREE.Box3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), right = new THREE.Vector3();
const shape = new WeakMap(); // entity -> { lo, hi, r }: its height above and below its pos, and its body's half width (m)
const FOE_R = 45, NPC_R = 40; // how far from V a monster or a person is looked at (m)
const STEP = 60; // ms between looks

// perf158: three's Box3.setFromObject, less rigbatch.js's merged copies (userData.rbProxy): each is made of the rig's own parts,
// which stay in the tree and are measured here anyway, so the box is theirs; a merged copy is a skinned mesh, and three
// measured each new one vertex by vertex (a fight makes new ones often: ~0.3 MB of garbage a frame with the mouse over it)
const _bb = new THREE.Box3();
function expand(o) {
  if (o.userData.rbProxy) return;
  o.updateWorldMatrix(false, false);
  const g = o.geometry;
  if (g !== undefined) {
    if (o.boundingBox !== undefined) { if (o.boundingBox === null) o.computeBoundingBox(); _bb.copy(o.boundingBox); } else { if (g.boundingBox === null) g.computeBoundingBox(); _bb.copy(g.boundingBox); }
    _bb.applyMatrix4(o.matrixWorld); box.union(_bb);
  }
  const ch = o.children; for (let i = 0; i < ch.length; i++) expand(ch[i]);
}
function shapeOf(o, rig, r0) {
  let s = shape.get(o);
  if (s && performance.now() - s.t < 3000) return s;
  const root = rig?.root;
  if (!root) return null;
  box.makeEmpty(); expand(root); // (was box.setFromObject(root))
  if (box.isEmpty()) return null;
  const y = root.matrixWorld.elements[13], w = Math.min(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
  s = { lo: Math.max(-.5, box.min.y - y), hi: Math.min(6, Math.max(.6, box.max.y - y)), r: Math.max(r0, Math.min(1.6, w)), t: performance.now() };
  shape.set(o, s);
  return s;
}
// screen px distance from (mx, my) to o's capsule, divided by its width (<= 1: under the mouse); Infinity when off screen
// (the rig's own root gives the place: a villager's pos may carry no height)
function hitScore(cam, root, s, mx, my, W, H) {
  const e = root.matrixWorld.elements, x = e[12], y = e[13], z = e[14];
  a.set(x, y + s.lo + s.r * .5, z).project(cam);
  b.set(x, y + s.hi - s.r * .4, z).project(cam);
  if (a.z > 1 || b.z > 1 || a.z < -1) return Infinity;
  c.set(x, y + (s.lo + s.hi) / 2, z).addScaledVector(right, s.r).project(cam);
  const ax = (a.x + 1) / 2 * W, ay = (1 - a.y) / 2 * H, bx = (b.x + 1) / 2 * W, by = (1 - b.y) / 2 * H;
  const m = { x: (ax + bx) / 2, y: (ay + by) / 2 };
  const rad = Math.hypot((c.x + 1) / 2 * W - m.x, (1 - c.y) / 2 * H - m.y) + 4;
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  const u = L2 > 0 ? Math.max(0, Math.min(1, ((mx - ax) * dx + (my - ay) * dy) / L2)) : 0;
  return Math.hypot(mx - (ax + dx * u), my - (ay + dy * u)) / rad;
}
// perf158: could o's capsule be under the mouse at all? The widest capsule any shape gives (feet .5 m under its root to 6 m
// over it, 1.6 m half width, half as wide again for the projection's slant) holds every real one, so a "no" here is a "no"
// from hitScore too; only a "maybe" measures its shape (shapeOf: a skinned rig's bounds, bone by bone, was the costly part)
const SUPER = { lo: -.5 - 1.2, hi: 6 + .96, r: 1.6 * 1.5 }; // (its segment: .5 m under the root to 6 m over it, as hitScore lays it)
const mayHit = (cam, root, mx, my, W, H) => { const k = hitScore(cam, root, SUPER, mx, my, W, H); return k <= 1 || k === Infinity; }; // (off screen: shapeOf decides, as before)
// an interactable that is live now (shown, its condition met)
const live = (it) => !it.hidden && (!it.cond || it.cond());
const TALK_KINDS = new Set(['story', 'quest', 'trader']);
function talkable(g, n) {
  if (n.hidden || n.asleep || n.talking || n.rig?.root?.visible === false) return false;
  const own = n.interact || n.it; if (own) return live(own); // a villager (poi.js), a hall's or the square's person online (n.it): their own talk spot
  for (const it of g.interactables) {
    if (it.pos === n.pos) { if (live(it)) return true; continue; }
    if (TALK_KINDS.has(it.kind) && Math.hypot(it.pos.x - n.pos.x, it.pos.z - n.pos.z) < 1.2 && live(it)) return true;
  }
  return false;
}

export function createHover(g, canvas, input) {
  const H = { state: '', who: null, t: -1e9, mx: -1, my: -1 };
  const set = (st, who) => {
    H.who = who;
    if (st === H.state) return;
    canvas.classList.toggle('hot-foe', st === 'foe'); canvas.classList.toggle('hot-npc', st === 'npc');
    H.state = st;
  };
  // free: play is running with V in hand (no menu, scene, death); armed: a click would swing (main.js loop)
  H.tick = (cam, free, armed) => {
    if (cam) H.cam = cam; // (tests read it)
    if (input.touch || !input.mouseMoved || !free || !cam || !g.player) return set('', null);
    const now = performance.now();
    if (now - H.t < STEP && input.mx === H.mx && input.my === H.my) return;
    if (now - H.t < 16) return; // once a frame at most
    H.t = now; H.mx = input.mx; H.my = input.my;
    const W = innerWidth, Hh = innerHeight, p = g.player.pos, mx = input.mx, my = input.my;
    right.setFromMatrixColumn(cam.matrixWorld, 0).normalize();
    let best = null, bs = 1, kind = '';
    if (armed) for (const e of g.enemies) {
      if (e.dead || e.state === 'spawn' || e.noAim || e.hidden || e.rig?.root?.visible === false) continue;
      if (Math.abs(e.pos.x - p.x) > FOE_R || Math.abs(e.pos.z - p.z) > FOE_R) continue;
      if (!mayHit(cam, e.rig.root, mx, my, W, Hh)) continue;
      const s = shapeOf(e, e.rig, Math.max(.35, (e.radius || .5) * .8)); if (!s) continue;
      const k = hitScore(cam, e.rig.root, s, mx, my, W, Hh);
      if (k <= bs) { bs = k; best = e; kind = 'foe'; }
    }
    if (!best) {
      const folk = [];
      if (g.villagers) for (const n of g.villagers.values()) folk.push(n);
      for (const n of Object.values(g.npcs || {})) folk.push(n);
      if (g.encounters?.trader) folk.push(g.encounters.trader);
      for (const n of g.talkFolk || []) folk.push(n); // online: the halls' people, Chiron, the guild master, the banker (Roy 04.11)
      for (const n of folk) {
        if (!n?.pos || !n.rig || Math.abs(n.pos.x - p.x) > NPC_R || Math.abs(n.pos.z - p.z) > NPC_R) continue;
        if (!mayHit(cam, n.rig.root, mx, my, W, Hh)) continue;
        const s = shapeOf(n, n.rig, .32); if (!s) continue;
        const k = hitScore(cam, n.rig.root, s, mx, my, W, Hh);
        if (k <= bs && talkable(g, n)) { bs = k; best = n; kind = 'npc'; }
      }
    }
    set(kind, best);
  };
  return H;
}
