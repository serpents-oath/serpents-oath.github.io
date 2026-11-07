// BETA ONLINE JOBS: the halls' land as biomes (Artemis' Grove a new forest with its clearing, Marathon an open plain, the
// healer's garden, the den's trodden floor, Hecate's paved crossroads), out of jobplaces.js so it can be rebuilt from plain
// numbers: cores (Roy 29.10) builds the chunks in a worker (chunkworker.js), which makes this same hook from the same spec
// (terrain.js setBiomeHook journals it). Only terrain.js here: the worker loads nothing of the online game.
import * as T from '../terrain.js';
const TAU = Math.PI * 2;
// S: { G: {x, z, clear}, M: {x, z}, garden: {x, z}, DN: {x, z, pad}, HK: {x, z} } (the halls' spots, jobplaces.js)
export function jobBiomeHook(S) {
  const { G, M, garden, DN, HK } = S, MV = S.mv ? [].concat(S.mv).map(mvPaint) : null;
  return (x, z, h) => {
    if (MV) for (const f of MV) { const b = f(x, z); if (b != null) return b; } // (dev only: the masters' village mockups, js/online/mastervil.js)
    let d = Math.hypot(x - G.x, z - G.z);
    if (d < 260 && h < 60) { const edge = 215 + Math.sin(Math.atan2(z - G.z, x - G.x) * 5 + 1.3) * 22 + Math.sin(x * .05) * 8; if (d < G.clear + 2) return T.B.MEADOW; if (d < edge && T.coastDist(x, z) > 22) return T.B.FOREST; }
    d = Math.hypot(x - M.x, z - M.z); if (d < 95) return T.B.MEADOW;
    if (Math.hypot(x - garden.x, z - garden.z) < 9) return T.B.GARDEN;
    d = Math.hypot(x - DN.x, z - DN.z); if (d < DN.pad + 1.5) return T.B.HEROES; // the den's floor: trodden earth
    // Hecate's crossroads (Trivia: three roads meet at her door), stone-paved arms from the temple's steps
    d = Math.hypot(x - HK.x, z - HK.z - 2); if (d > 4 && d < 34) { const a = Math.atan2(x - HK.x, z - HK.z - 2); for (const a0 of [0, 2.1, -2.1]) { let da = Math.abs(a - a0); da = Math.min(da, TAU - da); if (Math.sin(da) * d < 1.7 + Math.sin(d * .7) * .25 && da < 1.5) return T.B.ROCK; } }
    return null;
  };
}

// DEV ONLY (Roy 06.11, js/online/mastervil.js ?mastervil=<job> or all): a master's village's ground painted as biomes, so its
// courts, lanes and yards blend into the land round them. mv: {x, z, c, s, shapes}: the layout's origin and its rotation's
// cos/sin; shapes (layout metres, later ones on top): ['c', x, z, r, biome, jag] a ragged disc, ['r', x, z, w, d, ry, biome,
// jag] a ragged rectangle, ['p', [[x, z], ...], width, biome, jag] a lane along a polyline. biome: a key of T.B.
function mvPaint(mv) {
  const sh = mv.shapes.map((q) => ({ q, b: T.B[q[0] === 'p' ? q[3] : q[0] === 'c' ? q[4] : q[6]] })).reverse();
  const n = (x, z) => Math.sin(x * 1.7 + z * .9) * .6 + Math.sin(x * .55 - z * 1.3) * .8 + Math.sin(x * 3.1 + z * 2.3) * .3;
  let R = 0; for (const { q } of sh) R = Math.max(R, q[0] === 'p' ? Math.max(...q[1].map(([a, b]) => Math.hypot(a, b))) + q[2] : Math.hypot(q[1], q[2]) + (q[0] === 'c' ? q[3] : Math.hypot(q[3], q[4])));
  return (x, z) => {
    const dx = x - mv.x, dz = z - mv.z; if (dx * dx + dz * dz > (R + 4) * (R + 4)) return null;
    const lx = dx * mv.c - dz * mv.s, lz = dx * mv.s + dz * mv.c, e = n(x, z);
    for (const { q, b } of sh) {
      if (q[0] === 'c') { if (Math.hypot(lx - q[1], lz - q[2]) < q[3] + e * (q[5] ?? 1)) return b; }
      else if (q[0] === 'r') { const c = Math.cos(q[5]), s = Math.sin(q[5]), ux = lx - q[1], uz = lz - q[2], ax = Math.abs(ux * c - uz * s), az = Math.abs(ux * s + uz * c), j = e * (q[7] ?? .8); if (ax < q[3] / 2 + j && az < q[4] / 2 + j) return b; }
      else { const P = q[1], w = q[2] / 2 + e * (q[4] ?? .5); for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((lx - ax) * vx + (lz - az) * vz) / L2)); if (Math.hypot(lx - ax - vx * t, lz - az - vz * t) < w) return b; } }
    }
    return null;
  };
}
