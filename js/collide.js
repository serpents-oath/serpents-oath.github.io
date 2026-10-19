// Static obstacles (trees, walls, rocks) in a spatial hash, so movement checks only touch what's nearby.
const CELL = 8;
const key = (i, j) => (i + 4096) * 8192 + (j + 4096);
const LAST = new WeakMap(); // where resolve last left each moving point (see resolve)

export class Collide {
  constructor() { this.map = new Map(); }
  add(c) {
    // c: {type:'circle', x, z, r} or {type:'box', x, z, hw, hd, rot}
    if (c.type === 'box') { c.c = Math.cos(c.rot || 0); c.s = Math.sin(c.rot || 0); c.R = Math.hypot(c.hw, c.hd); } else c.R = c.r;
    const i0 = Math.floor((c.x - c.R) / CELL), i1 = Math.floor((c.x + c.R) / CELL), j0 = Math.floor((c.z - c.R) / CELL), j1 = Math.floor((c.z + c.R) / CELL);
    c.keys = [];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j); let a = this.map.get(k); if (!a) this.map.set(k, (a = [])); a.push(c); c.keys.push(k); }
    return c;
  }
  remove(c) {
    for (const k of c.keys || []) { const a = this.map.get(k); if (!a) continue; const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); if (!a.length) this.map.delete(k); }
    c.keys = null;
  }
  addAll(list) { for (const c of list) this.add(c); }
  removeAll(list) { for (const c of list) this.remove(c); }
  // push a circle of radius rad at p (x,z) out of every obstacle. Roy (round 19): "make sure you can't walk through walls".
  // A stride that carried her centre past the middle of a thin wall or post (a fence rail, the horse's 1.2 m strides
  // under the speed cheat) used to push her out of its far side, the nearer one by then; LAST keeps where the last
  // resolve left each p, and a centre that crossed a box's middle (or ended inside it) leaves by the side it came from,
  // one that crossed a post's centre stops where it first touched it
  resolve(p, rad, track = true) {
    const q0 = track ? LAST.get(p) : null;
    const i0 = Math.floor((p.x - rad) / CELL), i1 = Math.floor((p.x + rad) / CELL), j0 = Math.floor((p.z - rad) / CELL), j1 = Math.floor((p.z + rad) / CELL);
    let hit = false;
    for (let pass = 0; pass < 2; pass++) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = this.map.get(key(i, j)); if (!a) continue;
      for (const c of a) {
        if (c.off) continue;
        if (c.type === 'box') {
          const dx = p.x - c.x, dz = p.z - c.z, lx = dx * c.c + dz * c.s, lz = -dx * c.s + dz * c.c;
          const nx = Math.max(-c.hw, Math.min(lx, c.hw)), nz = Math.max(-c.hd, Math.min(lz, c.hd));
          let ox = lx - nx, oz = lz - nz; const d2 = ox * ox + oz * oz;
          if (d2 >= rad * rad) continue;
          let px = null, pz;
          if (q0 && Math.abs(q0[0] - p.x) + Math.abs(q0[1] - p.z) < 3) { // came from outside and crossed the middle (or is in): back out that side
            const qx = q0[0] - c.x, qz = q0[1] - c.z, qlx = qx * c.c + qz * c.s, qlz = -qx * c.s + qz * c.c, ex = Math.abs(qlx) - c.hw, ez = Math.abs(qlz) - c.hd;
            if (ex > 0 && ex >= ez && Math.abs(lz) <= c.hd && (d2 < 1e-8 || lx * qlx < 0)) { px = Math.sign(qlx) * (c.hw + rad); pz = lz; }
            else if (ez > 0 && ez > ex && Math.abs(lx) <= c.hw && (d2 < 1e-8 || lz * qlz < 0)) { px = lx; pz = Math.sign(qlz) * (c.hd + rad); }
          }
          if (px != null) { /* backed out */ } else if (d2 < 1e-8) { // inside: nearest face
            if (c.hw - Math.abs(lx) < c.hd - Math.abs(lz)) { px = Math.sign(lx || 1) * (c.hw + rad); pz = lz; } else { px = lx; pz = Math.sign(lz || 1) * (c.hd + rad); }
          } else { const d = Math.sqrt(d2); px = nx + ox / d * rad; pz = nz + oz / d * rad; }
          p.x = c.x + px * c.c - pz * c.s; p.z = c.z + px * c.s + pz * c.c; hit = true;
        } else {
          const dx = p.x - c.x, dz = p.z - c.z, m = c.r + rad, d2 = dx * dx + dz * dz;
          if (d2 >= m * m) continue;
          hit = true;
          if (q0 && Math.abs(q0[0] - p.x) + Math.abs(q0[1] - p.z) < 3) {
            const qx = q0[0] - c.x, qz = q0[1] - c.z, ux = p.x - q0[0], uz = p.z - q0[1], L = Math.hypot(ux, uz);
            if (dx * qx + dz * qz <= 0 && qx * qx + qz * qz > m * m * .98 && L > 1e-4) { // passed the centre: stop where the stride first touched
              const t = -(qx * ux + qz * uz) / L, h2 = qx * qx + qz * qz - t * t, te = Math.max(0, t - Math.sqrt(Math.max(0, m * m - h2)) - .01);
              p.x = q0[0] + ux / L * te; p.z = q0[1] + uz / L * te; continue;
            }
          }
          if (d2 < 1e-8) { p.x = c.x + m; continue; } // dead centre: any way out
          const d = Math.sqrt(d2); p.x = c.x + dx / d * m; p.z = c.z + dz / d * m;
        }
      }
    }
    if (q0) { q0[0] = p.x; q0[1] = p.z; } else if (track) LAST.set(p, [p.x, p.z]);
    return hit;
  }
  // is a point inside any obstacle (with margin)?
  blocked(x, z, rad = 0) { const p = { x, z }; return this.resolve(p, rad || .01, false) && Math.hypot(p.x - x, p.z - z) > .001; }
}
