// Click-to-move, the pure part (Roy 08.11, docs/input/MOUSE_MOVEMENT_IMPLEMENTATION_PLAN.md): no three.js, no DOM, no game object, so the
// tests run it in node on a made-up world. Three jobs:
//   pickGround   a screen point -> the point on the TERRAIN under it (the ground height function, never a roof or a decoration):
//                the camera ray is marched down to the heightfield and bisected, so a hill or a bridge deck is hit where it is
//   validateDest the clicked point -> a standable spot, or null. Only a SMALL snap (SNAP m) is allowed, never a "nearest open
//                place" across a wall; water deeper than a wade, a wall, a too-steep face, outside the map: rejected
//   planPath     the smallest bounded solution the game's own rules allow (the game has no navmesh, docs/input/MOUSE_MOVEMENT_AUDIT.md):
//                a straight walk when the line is clear (the common case, no search at all), else one A* on a coarse 1 m grid
//                over the probe's own blocked / slope / water tests, capped in cells, expansions and milliseconds, then pulled taut
//                by line of sight. Not found inside the cap = rejected, never a partial route
//   Nav          the follower: one frame of "where does she steer now" (waypoints, an arrival radius with a slow-down ramp that
//                the game's own Movement V2 smoothing turns into a smooth stop, a stuck watchdog with a bounded repath count)
// The probe (what the game supplies, clickmove.js worldProbe): { stand(x, z): bool, edge(x0, z0, x1, z1): bool (one short step is
// walkable: slope, water, bounds), seg(x0, z0, x1, z1): bool (a whole line is walkable, sampled), r: body radius }.
export const CFG = Object.freeze({
  SNAP: 1.2,        // m: the most a click is moved to find standing room
  CELL: 1,          // m: the search grid
  MARGIN: 12,       // m (+ a quarter of the trip): how far round the start-goal box the search may go (a detour round a house, a pond)
  MAX_SPAN: 96,     // cells: the search window never exceeds MAX_SPAN x MAX_SPAN (9216 cells)
  MAX_EXPAND: 6000, // nodes taken off the queue, per click
  MAX_MS: 8,        // ms of planning per click (checked every 128 nodes)
  MAX_DIST: 90,     // m: a click further than this is not planned (it is off the screen anyway)
  ARRIVE: .32,      // m: stop within this radius of the destination
  WP: .5,           // m: a waypoint (not the last) is reached within this
  SLOW: 1.15,       // m: the speed eases down over the last SLOW m
  MIN_K: .32,       // the slowest the ramp goes (a fraction of the stick), so she never creeps
  STUCK_T: .55,     // s of walking with no progress -> stuck
  STUCK_D: .1,      // m: the progress that counts
  REPATHS: 2,       // bounded repaths per destination
});

// ------------------------------------------------------------------------------------------------ picking
// ray: origin (ox, oy, oz) and unit direction (dx, dy, dz) in world space; ground(x, z) the terrain height. Returns {x, y, z} or null.
export function marchGround(ox, oy, oz, dx, dy, dz, ground, { max = 400, step = .75 } = {}) {
  if (dy >= -1e-4) return null; // a ray that never comes down meets no floor (the sky)
  let t0 = 0, f0 = oy - ground(ox, oz);
  if (f0 <= 0) return null; // the eye is under the ground
  for (let t = step; t <= max; t += step) {
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t, f = y - ground(x, z);
    if (f <= 0) {
      let a = t0, b = t; // (the crossing lies between the last sample above the ground and this one below it)
      for (let i = 0; i < 14; i++) { const m = (a + b) / 2, fm = oy + dy * m - ground(ox + dx * m, oz + dz * m); if (fm > 0) a = m; else b = m; }
      const tt = (a + b) / 2, hx = ox + dx * tt, hz = oz + dz * tt;
      return { x: hx, y: ground(hx, hz), z: hz };
    }
    t0 = t; f0 = f;
  }
  return null;
}

// ------------------------------------------------------------------------------------------------ destination
const RING = [[1, 0], [.7071, .7071], [0, 1], [-.7071, .7071], [-1, 0], [-.7071, -.7071], [0, -1], [.7071, -.7071]];
export function validateDest(probe, x, z, snap = CFG.SNAP) {
  if (probe.stand(x, z)) return { x, z, snapped: 0 };
  for (const r of [.4, .8, snap]) {
    if (r > snap + 1e-9) break;
    for (const [ux, uz] of RING) { const qx = x + ux * r, qz = z + uz * r; if (probe.stand(qx, qz)) return { x: qx, z: qz, snapped: r }; }
  }
  return null;
}

// ------------------------------------------------------------------------------------------------ the search
// a binary min-heap over (f, id) in typed arrays: no allocation per node
class Heap {
  constructor(n) { this.f = new Float32Array(n); this.id = new Int32Array(n); this.n = 0; }
  push(f, id) {
    let i = this.n++; const F = this.f, I = this.id;
    while (i > 0) { const p = (i - 1) >> 1; if (F[p] <= f) break; F[i] = F[p]; I[i] = I[p]; i = p; }
    F[i] = f; I[i] = id;
  }
  pop() {
    const F = this.f, I = this.id, top = I[0], n = --this.n; if (!n) return top;
    const f = F[n], id = I[n]; let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && F[c + 1] < F[c]) c++; if (F[c] >= f) break; F[i] = F[c]; I[i] = I[c]; i = c; }
    F[i] = f; I[i] = id; return top;
  }
}
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// from (sx, sz) to (gx, gz). Returns { ok, path: [{x, z}...] (the first is NOT the start, the last is the goal), how, expanded, ms, why }
export function planPath(probe, sx, sz, gx, gz, o = {}) {
  const C = { ...CFG, ...o }, t0 = now();
  const dist = Math.hypot(gx - sx, gz - sz);
  if (dist > C.MAX_DIST) return { ok: false, why: 'far', expanded: 0, ms: 0 };
  if (dist < 1e-3) return { ok: true, path: [{ x: gx, z: gz }], how: 'line', expanded: 0, ms: 0 };
  if (probe.seg(sx, sz, gx, gz)) return { ok: true, path: [{ x: gx, z: gz }], how: 'line', expanded: 0, ms: now() - t0 };
  // the window: the start-goal box plus a margin, clipped to MAX_SPAN cells
  const cs = C.CELL;
  const mg = C.MARGIN + dist * .25; // (a longer trip may go further round)
  let x0 = Math.min(sx, gx) - mg, x1 = Math.max(sx, gx) + mg, z0 = Math.min(sz, gz) - mg, z1 = Math.max(sz, gz) + mg;
  const cap = C.MAX_SPAN * cs;
  if (x1 - x0 > cap) { const m = (sx + gx) / 2; x0 = m - cap / 2; x1 = m + cap / 2; }
  if (z1 - z0 > cap) { const m = (sz + gz) / 2; z0 = m - cap / 2; z1 = m + cap / 2; }
  const NX = Math.ceil((x1 - x0) / cs), NZ = Math.ceil((z1 - z0) / cs), N = NX * NZ;
  const cx = (i) => x0 + (i % NX + .5) * cs, cz = (i) => z0 + (((i / NX) | 0) + .5) * cs;
  const cellOf = (x, z) => { const i = Math.floor((x - x0) / cs), j = Math.floor((z - z0) / cs); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; };
  const si = cellOf(sx, sz), gi = cellOf(gx, gz);
  if (si < 0 || gi < 0) return { ok: false, why: 'window', expanded: 0, ms: now() - t0 };
  const gS = new Float32Array(N).fill(Infinity), par = new Int32Array(N).fill(-1), closed = new Uint8Array(N), okc = new Int8Array(N); // okc: 0 unknown, 1 standable, 2 not
  const standable = (i) => (okc[i] || (okc[i] = probe.stand(cx(i), cz(i)) ? 1 : 2)) === 1;
  const hOf = (i) => { const dx = Math.abs(cx(i) - gx), dz = Math.abs(cz(i) - gz); return ((dx + dz) - .5858 * Math.min(dx, dz)) / cs; }; // octile (in cells)
  const heap = new Heap(N * 8 + 8);
  gS[si] = 0; heap.push(hOf(si), si); okc[si] = 1; // (the start cell is where she stands: never refused)
  let expanded = 0, found = false, why = 'none';
  const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
  while (heap.n) {
    const cur = heap.pop(); if (closed[cur]) continue; closed[cur] = 1;
    if (cur === gi) { found = true; break; }
    if (++expanded > C.MAX_EXPAND) { why = 'cap'; break; }
    if ((expanded & 127) === 0 && now() - t0 > C.MAX_MS) { why = 'time'; break; }
    const ci = cur % NX, cj = (cur / NX) | 0, px = cx(cur), pz = cz(cur);
    for (const [di, dj, w] of D) {
      const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= NX || nj >= NZ) continue;
      const n = nj * NX + ni; if (closed[n]) continue;
      const ng = gS[cur] + w; if (ng >= gS[n]) continue;
      if (!standable(n)) continue;
      if (di && dj && !(standable(cj * NX + ni) && standable(nj * NX + ci))) continue; // (no cutting a corner of a wall)
      if (!probe.edge(px, pz, cx(n), cz(n))) continue;
      gS[n] = ng; par[n] = cur; heap.push(ng + hOf(n), n);
    }
  }
  if (!found) return { ok: false, why, expanded, ms: now() - t0 };
  // the cells back to the start, then the goal's own spot in place of the last cell's centre
  const cells = []; for (let c = gi; c !== -1; c = par[c]) cells.push(c); cells.reverse();
  const pts = [{ x: sx, z: sz }]; for (let k = 1; k < cells.length - 1; k++) pts.push({ x: cx(cells[k]), z: cz(cells[k]) }); pts.push({ x: gx, z: gz });
  // pulled taut: from each anchor the furthest point it sees along the way
  // (inside the same time budget: if it runs out, the rest stays as the raw cell route, which was checked edge by edge)
  const out = []; let a = 0;
  while (a < pts.length - 1) {
    let b = a + 1;
    if (now() - t0 > C.MAX_MS * 1.5) { for (let k = a + 1; k < pts.length; k++) out.push({ x: pts[k].x, z: pts[k].z }); break; }
    while (b + 1 < pts.length && probe.seg(pts[a].x, pts[a].z, pts[b + 1].x, pts[b + 1].z)) b++;
    out.push({ x: pts[b].x, z: pts[b].z }); a = b;
  }
  return { ok: true, path: out, how: 'astar', expanded, ms: now() - t0 };
}

// ------------------------------------------------------------------------------------------------ the follower
export class Nav {
  constructor() { this.reset(); }
  reset() { this.path = null; this.i = 0; this.goal = null; this.repaths = 0; this.age = 0; this.chk = { t: 0, x: 0, z: 0, n: 0 }; this.state = 'idle'; }
  get active() { return !!this.path; }
  set(path, goal) { this.path = path.map((p) => ({ x: p.x, z: p.z })); this.i = 0; this.goal = { x: goal.x, z: goal.z }; this.age = 0; this.chk.t = 0; this.chk.n = 0; this.state = 'go'; }
  // one frame. (px, pz): where she stands; walking: she is really walking (not rolling, stunned, casting a rooted skill); out gets
  // { x, z, mag } (a unit direction in the world and the fraction of her pace) while active. Returns 'go' | 'arrived' | 'stuck' | 'idle'
  step(px, pz, dt, walking, out) {
    out.x = 0; out.z = 0; out.mag = 0;
    if (!this.path) return 'idle';
    dt = Math.min(.1, Math.max(0, dt)); this.age += dt;
    const last = this.path.length - 1;
    while (this.i < last && Math.hypot(this.path[this.i].x - px, this.path[this.i].z - pz) < CFG.WP) this.i++;
    const w = this.path[this.i], dx = w.x - px, dz = w.z - pz, d = Math.hypot(dx, dz);
    const dg = Math.hypot(this.goal.x - px, this.goal.z - pz);
    if (this.i === last && (d < CFG.ARRIVE || dg < CFG.ARRIVE)) { this.state = 'arrived'; this.path = null; return 'arrived'; }
    // the watchdog: walking for STUCK_T seconds and the position moved less than STUCK_D
    const c = this.chk;
    if (walking) {
      c.t += dt;
      if (c.t >= CFG.STUCK_T) { const moved = Math.hypot(px - c.x, pz - c.z); c.t = 0; c.x = px; c.z = pz; if (moved < CFG.STUCK_D) { this.state = 'stuck'; return 'stuck'; } }
    } else { c.t = 0; c.x = px; c.z = pz; }
    const k = this.i === last ? Math.max(CFG.MIN_K, Math.min(1, (dg - CFG.ARRIVE * .5) / CFG.SLOW)) : 1;
    out.x = dx / (d || 1); out.z = dz / (d || 1); out.mag = k;
    return 'go';
  }
  // a stuck frame: may it repath (bounded)?
  canRepath() { return this.repaths < CFG.REPATHS; }
}

// a click throttle: at most one accepted action per `gap` ms, the LAST click inside the gap kept and released when it ends (so
// a spam of clicks is one plan, and the final intent still wins)
export class Throttle {
  constructor(gap = 90) { this.gap = gap; this.last = -1e9; this.pending = null; }
  offer(t, v) { if (t - this.last >= this.gap) { this.last = t; this.pending = null; return v; } this.pending = v; return null; }
  poll(t) { if (this.pending && t - this.last >= this.gap) { const v = this.pending; this.pending = null; this.last = t; return v; } return null; }
  clear() { this.pending = null; }
}
