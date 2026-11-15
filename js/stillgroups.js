// perfmd166 items 2 and 3 (Roy 14.11, 160 FPS on HIGH: 6.2 ms of main thread a frame). three walks every node of the scene
// three times a frame whether it can matter or not: its matrix update (scene.updateMatrixWorld, the whole tree), the view's
// gather (projectObject) and the sun's shadow pass. In a fight by Elaia that was ~2,100 nodes of still things (town parts,
// planted fields, ferries at rest, scenery) in 129 top-level groups, 77 of them neither on screen nor in the sun's shadow
// box. Here a top-level group of the scene that holds still is
//   3. not walked for matrices: once it has been in the scene AGE frames (most effects are gone by then) and every node of
//      it has held still a while (WATCH frames and ms, like freeze.js), its
//      still nodes keep their matrices (matrixAutoUpdate off, as freeze.js does for a feature), the parts seen moving
//      (a flame, a flag) are walked on their own every frame under their still parents, and the group's own
//      updateMatrixWorld stops at itself. It is walked again, all of it and at once, when something says it changed:
//      a child added or taken away (Object3D add/remove), a node thawed by freeze.js, stillDirty(o) from code that moves a
//      still thing on purpose. What says nothing (a frozen node moved by hand, a matrix set and updateMatrix() called) is
//      found by a round-robin check, CHECK nodes a frame, as freeze.js already finds it: a few frames late at worst, once.
//   2. left out of the frame when neither the camera nor the sun's shadow box (viewcull.js, as for the monsters) can see
//      its bounds: its root is hidden for the draw (three's gather and shadow pass skip a hidden subtree whole) and shown
//      again after it. Groups with a light (hiding it would change the lighting), a mesh three never culls
//      (frustumCulled off: its bounds can't be trusted), instanced, skinned or point meshes are never hidden.
// Never touched: character rigs (userData.rb, rbCull: rigbatch.js has them) or anything under one, lights and cameras at the
// top, nodes with their own updateMatrixWorld. Nothing that can be seen changes: the same frame pixel for pixel.
// ?nostill (or ?opt166=0) turns it off.
import * as THREE from './three.module.min.js';
import { renderHooks, OPT166 } from './render.js';
import { viewBegin, viewSees } from './viewcull.js';
import { THAW, isWatched, freezeDone, thawNode } from './freeze.js';

export const STILL = { bypass: false, on: OPT166.on && !(typeof location !== 'undefined' && /[?&]nostill\b/.test(location.search)), cull: true, ms: 0, groups: 0, still: 0, culled: 0, nodes: 0, culledNodes: 0, woke: 0 };
const WATCH_FRAMES = 60, WATCH_MS = 2500, CHECK = 400, MIN_NODES = 4, MARGIN = 3, RETRY = 240, AGE = 90; // MARGIN (m): the shadow box is last frame's
const OBJ_UMW = THREE.Object3D.prototype.updateMatrixWorld;
const S = 10;
function sig(o, a, k) { const p = o.position, q = o.quaternion, s = o.scale; a[k] = p.x; a[k + 1] = p.y; a[k + 2] = p.z; a[k + 3] = q.x; a[k + 4] = q.y; a[k + 5] = q.z; a[k + 6] = q.w; a[k + 7] = s.x; a[k + 8] = s.y; a[k + 9] = s.z; }
function same(o, a, k) { const p = o.position, q = o.quaternion, s = o.scale; return a[k] === p.x && a[k + 1] === p.y && a[k + 2] === p.z && a[k + 3] === q.x && a[k + 4] === q.y && a[k + 5] === q.z && a[k + 6] === q.w && a[k + 7] === s.x && a[k + 8] === s.y && a[k + 9] === s.z; }

const RECS = new Map(); // top-level group -> its record
export const STILL_RECS = RECS; // (tests, tools)
const NODE = new WeakMap(); // node of a still group -> its record (add/remove, stillDirty)
let scene = null, rafN = 0, done = -1, ci = 0, cj = 0;
if (typeof requestAnimationFrame !== 'undefined') { const tick = () => { rafN++; requestAnimationFrame(tick); }; requestAnimationFrame(tick); }

// the still group's own matrix update: itself, and its subtree only when something in it changed
function stillMW(force) {
  const r = RECS.get(this);
  if (!r || r.state !== 'still' || r.dirty || force || STILL.bypass) { if (r) r.dirty = false; return OBJ_UMW.call(this, force); }
  if (this.matrixAutoUpdate) this.updateMatrix();
  if (this.matrixWorldNeedsUpdate) return OBJ_UMW.call(this, force); // (it moved: all of it, with the new matrix)
  const M = r.movers; for (let i = 0; i < M.length; i++) M[i].updateMatrixWorld(false); // (the parts that move, under parents that don't)
}

// can this top-level child be handled at all, and if so can it be hidden when unseen (null: never)
let WHY = '';
function survey(root) {
  WHY = 'top';
  if (root.isLight || root.isCamera || root.userData.rb || root.userData.rbCull || root.matrixWorldAutoUpdate === false) return null;
  const nodes = []; let cull = true, bad = false;
  root.traverse((o) => {
    if (bad) return;
    if (o.userData.rb || o.userData.rbCull || o.isBone || (o !== root && Object.prototype.hasOwnProperty.call(o, 'updateMatrixWorld')) || o.updateMatrixWorld !== OBJ_UMW && o !== root) { bad = true; WHY = o.userData.rb || o.userData.rbCull ? 'rig' : o.isBone ? 'bone' : 'umw:' + o.type; return; }
    if (o.isLight || o.isCamera || o.isInstancedMesh || o.isBatchedMesh || o.isSkinnedMesh || o.isPoints || o.isLOD) cull = false;
    if ((o.isMesh || o.isSprite || o.isLine || o.isPoints) && o.frustumCulled === false) cull = false;
    nodes.push(o);
  });
  if (bad) return null;
  if (nodes.length < MIN_NODES) { WHY = 'small'; return null; }
  if (Object.prototype.hasOwnProperty.call(root, 'updateMatrixWorld') && root.updateMatrixWorld !== stillMW) return null;
  return { nodes, cull };
}

function watch(root, now) {
  const sv = survey(root);
  if (!sv) { RECS.set(root, { root, state: 'off', at: rafN, why: WHY }); return; }
  const snap = new Float64Array(sv.nodes.length * S); sv.nodes.forEach((o, i) => sig(o, snap, i * S));
  RECS.set(root, { root, state: 'watch', nodes: sv.nodes, cull: sv.cull, snap, moving: new Uint8Array(sv.nodes.length), kids: root.children.length, frames: 0, t0: now, mine: [], movers: [], sphere: null, hid: false, dirty: false, at: rafN });
}
const _b = new THREE.Box3();
function settle(r) {
  const { root, nodes, moving } = r;
  // what moves: seen moving in the watch, or (a feature freeze.js watches: its own freezing decides) left to three by it.
  // A mover's subtree is walked as three would, every frame (stillMW); the rest is still.
  let k = 0, same_ = true; root.traverse((o) => { if (nodes[k++] !== o) same_ = false; });
  if (!same_ || k !== nodes.length) return 'tree'; // (its tree changed while it was watched)
  const fz = isWatched(root), mv = new Set();
  if (fz && !freezeDone(root)) return 'wait';
  nodes.forEach((o, i) => { if (moving[i] || (fz && o.matrixAutoUpdate)) mv.add(o); });
  if (mv.has(root)) return 'root moves';
  const under = (o) => { for (let a = o; a && a !== root; a = a.parent) if (mv.has(a)) return a; return null; };
  const still = [], movers = []; let moved = 0;
  for (const o of nodes) { const m = under(o); if (!m) still.push(o); else { moved++; if (m === o) movers.push(o); } }
  if (moved * 2 > nodes.length) return 'mostly moving'; // (mostly moving: not worth it)
  OBJ_UMW.call(root, true); // (every matrix as it stands now)
  for (const o of still) if (o.matrixAutoUpdate) { o.matrixAutoUpdate = false; r.mine.push(o); }
  for (const o of still) NODE.set(o, r);
  r.nodes = still; r.movers = movers; r.all = nodes.length;
  r.snap = new Float64Array(still.length * S); still.forEach((o, i) => sig(o, r.snap, i * S)); r.moving = null;
  if (r.cull) { _b.setFromObject(root); if (_b.isEmpty()) r.cull = false; else { r.sphere = _b.getBoundingSphere(new THREE.Sphere()); r.r0 = r.sphere.radius; r.sphere.radius += MARGIN; } }
  r.geos = still.map((o) => o.geometry || null);
  if (!Object.prototype.hasOwnProperty.call(root, 'updateMatrixWorld')) root.updateMatrixWorld = stillMW;
  r.state = 'still'; r.dirty = false;
  return '';
}
// back to three: every matrix as three would keep it, and watched again from scratch
function wake(r, why) {
  if (r.state !== 'still') { if (r.state === 'watch') { r.state = 'gone'; r.at = rafN; } return; }
  for (const o of r.mine) o.matrixAutoUpdate = true;
  for (const o of r.nodes) NODE.delete(o);
  if (r.hid) { r.root.visible = true; r.hid = false; }
  if (r.root.updateMatrixWorld === stillMW) delete r.root.updateMatrixWorld;
  OBJ_UMW.call(r.root, true);
  r.state = 'gone'; r.at = rafN; r.why = why; STILL.woke++;
}
// code that moves a still thing on purpose says so (the whole group is walked again from this frame, and the node, if
// freeze.js froze it, handed back to three: placed this frame)
export function stillDirty(o) { if (!o) return; const r = NODE.get(o); if (r) wake(r, 'dirty'); thawNode(o); }
THAW.hook = (o) => { const r = NODE.get(o); if (r) wake(r, 'thaw'); }; // (freeze.js thawed one of its nodes: it moves)
// a child added to or taken from a node of a still group: that group is walked again at once (the new child placed)
const ADD = THREE.Object3D.prototype.add, REM = THREE.Object3D.prototype.remove;
THREE.Object3D.prototype.add = function (...a) { const r = NODE.get(this); if (r) wake(r, 'add'); return ADD.apply(this, a); };
THREE.Object3D.prototype.remove = function (...a) { const r = NODE.get(this); if (r) wake(r, 'remove'); return REM.apply(this, a); };

// all of it back as three had it (?nostill live, a scene change)
export function stillOff() { for (const r of RECS.values()) wake(r, 'off'); RECS.clear(); scene = null; STILL.groups = STILL.still = STILL.nodes = STILL.movers = STILL.culled = STILL.culledNodes = 0; }
export function setStill(on) { if (!on) stillOff(); STILL.on = !!on; }

const hid = [], LIST = []; // (reused every frame)
renderHooks.pre.push((R) => {
  if (!STILL.on || R.fixed || R.only || !R.scene) return;
  if (scene !== R.scene) { stillOff(); scene = R.scene; }
  const main = done !== rafN; done = rafN;
  if (main) {
    const now = performance.now(), t0 = now;
    // new top-level children watched; gone ones forgotten
    const kids = scene.children;
    // (a child is first only noted, and watched once it has stayed AGE frames: most effects are gone before that)
    for (let i = 0; i < kids.length; i++) {
      const c = kids[i], r = RECS.get(c);
      if (!r) RECS.set(c, { root: c, state: 'new', at: rafN });
      else if ((r.state === 'new' && rafN - r.at > AGE) || (r.state === 'gone' && rafN - r.at > RETRY) || (r.state === 'off' && rafN - r.at > RETRY * 4)) watch(c, now);
    }
    let groups = 0, still = 0, nodes = 0, movers = 0; LIST.length = 0;
    for (const r of RECS.values()) { // (values: no array per entry)
      const c = r.root;
      if (c.parent !== scene) { wake(r, 'left'); RECS.delete(c); continue; }
      if (r.state === 'watch' && c.children.length !== r.kids) { r.state = 'gone'; r.at = rafN; r.why = 'kids'; continue; } // (it grew or shrank while watched)
      if (r.state === 'gone' || r.state === 'off' || r.state === 'new') continue;
      groups++;
      if (r.state !== 'watch') { if (r.state === 'still') { still++; nodes += r.nodes.length; movers += r.movers.length; LIST.push(r); } continue; }
      // the watch: every node held still? (as freeze.js)
      const N = r.nodes, mvg = r.moving;
      for (let i = 0; i < N.length; i++) if (!mvg[i] && !same(N[i], r.snap, i * S)) mvg[i] = 1;
      if (++r.frames < WATCH_FRAMES || now - r.t0 < WATCH_MS) continue;
      const no = settle(r); if (no && no !== 'wait') { r.state = 'gone'; r.at = rafN; r.why = no; }
    }
    STILL.groups = groups; STILL.still = still; STILL.nodes = nodes; STILL.movers = movers;
    // the check, round robin: a still node moved by hand, its matrix changed, a geometry swapped
    let n = CHECK; const list = LIST;
    for (let tries = 0; n > 0 && tries <= list.length && list.length; tries++) {
      if (ci >= list.length) { ci = 0; cj = 0; }
      const r = list[ci], N = r.nodes; let woke = false;
      while (n > 0 && cj < N.length) {
        const o = N[cj];
        if (o.matrixAutoUpdate || o.matrixWorldNeedsUpdate || !same(o, r.snap, cj * S) || (o.geometry || null) !== r.geos[cj]) { wake(r, 'moved'); woke = true; break; }
        cj++; n--;
      }
      if (woke || cj >= N.length) { ci++; cj = 0; }
    }
    STILL.ms = performance.now() - t0; // (its own cost this frame: the watch and the check)
  }
  // the cull: only for the main view, as it decided this frame
  STILL.culled = 0; STILL.culledNodes = 0;
  if (!STILL.cull || STILL.bypass) return;
  viewBegin(R.camera, scene);
  for (let i = 0; i < LIST.length; i++) {
    const r = LIST[i]; if (r.state !== 'still' || !r.cull || !r.root.visible) continue;
    const s = r.sphere.center, M = r.movers;
    for (let i = 0; i < M.length; i++) { const e = M[i].matrixWorld.elements, dx = e[12] - s.x, dy = e[13] - s.y, dz = e[14] - s.z; if (dx * dx + dy * dy + dz * dz > r.r0 * r.r0) { r.cull = false; break; } } // (a mover gone past the bounds: never hidden)
    if (!r.cull) continue;
    if (viewSees(s.x, s.y, s.z, r.sphere.radius)) continue;
    r.root.visible = false; r.hid = true; hid.push(r); STILL.culled++; STILL.culledNodes += r.all;
  }
});
renderHooks.post.push(() => { for (const r of hid) if (r.hid) { r.root.visible = true; r.hid = false; } hid.length = 0; });
