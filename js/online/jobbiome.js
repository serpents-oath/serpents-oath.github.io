// BETA ONLINE JOBS: the halls' land as biomes (Artemis' Grove a new forest with its clearing, Marathon an open plain, the
// healer's garden, the den's trodden floor, Hecate's paved crossroads), out of jobplaces.js so it can be rebuilt from plain
// numbers: cores (Roy 29.10) builds the chunks in a worker (chunkworker.js), which makes this same hook from the same spec
// (terrain.js setBiomeHook journals it). Only terrain.js here: the worker loads nothing of the online game.
import * as T from '../terrain.js';
const TAU = Math.PI * 2;
// S: { G: {x, z, clear}, M: {x, z}, garden: {x, z}, DN: {x, z, pad}, HK: {x, z} } (the halls' spots, jobplaces.js)
export function jobBiomeHook(S) {
  const { G, M, garden, DN, HK } = S;
  return (x, z, h) => {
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
