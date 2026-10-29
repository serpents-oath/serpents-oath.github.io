// cores (Roy 29.10: "the game is too heavy for players' PCs"): still things keep their matrices. three works out every
// object's matrix (compose) and world matrix (multiply) every frame, whether it moved or not: in a settled Athens that
// was ~16% of the main thread's work, for ~1300 nodes of houses, walls, stalls and statues that never move. A world
// feature's subtree (overworld.js build) is watched for its first frames; every node that held still all that time stops
// updating its own matrix (matrixAutoUpdate off: its world matrix still follows a parent that moves). Flames, flags and
// anything else seen moving stay as they are. A frozen node is still checked now and then (a few hundred a frame, round
// robin): one that has moved after all (a door opened later) is handed back to three at once, its matrix brought up to
// date, a few frames late at worst and only that once. Nothing about how anything looks or plays changes.
//
// Small still things far from the point of interest cast no shadow (cores, item 3): a stool, an amphora or a crate more
// than SHADOW_R metres from it (most of the shadow pass's draw calls in a town were such props near the edge of the
// shadow box); everything near her, and everything big, casts as before.
const WATCH_FRAMES = 60, WATCH_MS = 2500, CHECK = 300;
const SMALL_R = 1.2, SHADOW_R = 24; // (radius of a 'small' thing, m; how far from the point of interest small things cast) // watched for at least this many frames and ms; frozen nodes checked a frame
const S = 10; // numbers per node: position, quaternion, scale
function sig(o, a, k) { const p = o.position, q = o.quaternion, s = o.scale; a[k] = p.x; a[k + 1] = p.y; a[k + 2] = p.z; a[k + 3] = q.x; a[k + 4] = q.y; a[k + 5] = q.z; a[k + 6] = q.w; a[k + 7] = s.x; a[k + 8] = s.y; a[k + 9] = s.z; }
function same(o, a, k) { const p = o.position, q = o.quaternion, s = o.scale; return a[k] === p.x && a[k + 1] === p.y && a[k + 2] === p.z && a[k + 3] === q.x && a[k + 4] === q.y && a[k + 5] === q.z && a[k + 6] === q.w && a[k + 7] === s.x && a[k + 8] === s.y && a[k + 9] === s.z; }

// a character rig (rigbatch.js) learns which of its parts move by watching them, and a part with its matrix frozen would
// read to it as one set by hand (moving): a rig is never frozen, and one batched after its feature froze is thawed first
const FROZEN = new WeakMap(); // node -> its record
const underRig = (o, top) => { for (let a = o; a; a = a.parent) { if (a.userData.rb) return true; if (a === top) return false; } return false; };
const _v = { x: 0, y: 0, z: 0 };
function unSmall(r, o) { const k = r.small?.findIndex((e) => e.o === o) ?? -1; if (k < 0) return; if (r.small[k].off) o.castShadow = true; r.small.splice(k, 1); }
export function thawTree(root) {
  root.traverse((o) => {
    const r = FROZEN.get(o); if (!r) return;
    FROZEN.delete(o); o.matrixAutoUpdate = true; o.updateMatrix();
    const i = r.nodes.indexOf(o); r.moving[i] = 1; const j = r.frozen.indexOf(i); if (j >= 0) { r.frozen[j] = r.frozen[r.frozen.length - 1]; r.frozen.pop(); }
    unSmall(r, o);
  });
}
export class Freezer {
  constructor() { this.recs = []; this.ci = 0; this.cj = 0; this.off = /[?&]nofreeze\b/.test(globalThis.location?.search || ''); }
  // start watching a subtree (a world feature's root, just built)
  add(root) {
    if (this.off || !root) return;
    const nodes = []; root.traverse((o) => { if (o.matrixAutoUpdate && !o.isCamera && !o.isLight) nodes.push(o); });
    if (!nodes.length) return;
    const snap = new Float64Array(nodes.length * S); nodes.forEach((o, i) => sig(o, snap, i * S));
    this.recs.push({ root, nodes, snap, moving: new Uint8Array(nodes.length), frames: 0, t0: performance.now(), frozen: null });
  }
  remove(root) { const i = this.recs.findIndex((r) => r.root === root); if (i >= 0) { this.thaw(this.recs[i]); this.recs.splice(i, 1); } }
  thaw(r) { if (r.frozen) for (const i of r.frozen) { const o = r.nodes[i]; o.matrixAutoUpdate = true; FROZEN.delete(o); } r.frozen = null; for (const e of r.small || []) if (e.off) e.o.castShadow = true; r.small = null; }
  // once a frame
  tick() {
    if (this.off) return;
    const now = performance.now();
    for (const r of this.recs) {
      if (r.frozen) continue;
      const { nodes, snap, moving } = r;
      for (let i = 0; i < nodes.length; i++) if (!moving[i] && !same(nodes[i], snap, i * S)) moving[i] = 1;
      if (++r.frames < WATCH_FRAMES || now - r.t0 < WATCH_MS) continue;
      // the watch is over: the still ones freeze, their matrices as they stand now
      r.frozen = [];
      for (let i = 0; i < nodes.length; i++) if (!moving[i]) { const o = nodes[i]; if (underRig(o, r.root)) { moving[i] = 1; continue; } o.updateMatrix(); o.matrixAutoUpdate = false; r.frozen.push(i); FROZEN.set(o, r); }
      // its small casters that stand still all the way up (their place in the world is fixed): where each one is
      r.small = [];
      for (const i of r.frozen) {
        const o = nodes[i], gs = o.isMesh && !o.isInstancedMesh && o.castShadow && o.geometry?.boundingSphere; if (!gs) continue;
        let fixed = true; for (let a = o.parent; a && a !== r.root.parent; a = a.parent) if (a.matrixAutoUpdate) { fixed = false; break; }
        if (!fixed) continue;
        o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements, rad = gs.radius * o.matrixWorld.getMaxScaleOnAxis(); if (rad >= SMALL_R) continue;
        const c = gs.center; _v.x = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12]; _v.z = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14];
        r.small.push({ o, x: _v.x, z: _v.z, off: false });
      }
    }
    // the check: a few hundred frozen nodes a frame, round robin over the subtrees
    let n = CHECK;
    for (let tries = 0; n > 0 && tries < this.recs.length; tries++) {
      if (this.ci >= this.recs.length) { this.ci = 0; this.cj = 0; }
      const r = this.recs[this.ci], F = r.frozen;
      if (!F || !F.length) { this.ci++; this.cj = 0; continue; }
      while (n > 0 && this.cj < F.length) {
        const i = F[this.cj], o = r.nodes[i];
        if (!same(o, r.snap, i * S)) { o.matrixAutoUpdate = true; o.updateMatrix(); FROZEN.delete(o); r.moving[i] = 1; unSmall(r, o); for (const e of r.small || []) for (let a = e.o.parent; a; a = a.parent) if (a === o) { e.gone = true; break; } if (r.small) r.small = r.small.filter((e) => { if (e.gone && e.off) e.o.castShadow = true; return !e.gone; }); F[this.cj] = F[F.length - 1]; F.pop(); n--; continue; } // it moves after all: three's again
        this.cj++; n--;
      }
      if (this.cj >= F.length) { this.ci++; this.cj = 0; }
    }
  }
  // small still casters far from the point of interest (fx, fz) cast no shadow; a little give at the edge (no flicker)
  shadows(fx, fz) {
    if (this.off) return;
    const R0 = SHADOW_R * SHADOW_R, R1 = (SHADOW_R + 2) * (SHADOW_R + 2);
    for (const r of this.recs) if (r.small) for (const e of r.small) {
      const dx = e.x - fx, dz = e.z - fz, d = dx * dx + dz * dz;
      if (!e.off && d > R1 && e.o.castShadow) { e.off = true; e.o.castShadow = false; }
      else if (e.off && d < R0) { e.off = false; e.o.castShadow = true; }
    }
  }
  stats() { let watched = 0, frozen = 0; let small = 0, off = 0; for (const r of this.recs) { watched += r.nodes.length; frozen += r.frozen?.length || 0; for (const e of r.small || []) { small++; if (e.off) off++; } } return { roots: this.recs.length, watched, frozen, small, off }; }
}
