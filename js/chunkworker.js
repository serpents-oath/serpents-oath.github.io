// cores (Roy 29.10: "can we split the work across the CPU cores?"): the chunk worker. It holds the same land as the page
// (terrain.js, made again from the page's journal: initTerrain and every change since, in order) and works out chunks for
// it with the very code the page would run (chunks.js Chunk.compute), sending back plain numbers in transferred buffers.
// The page's side, and when it is not used: chunkpool.js.
import './workerenv.js';
import * as T from './terrain.js';
import { chunkData, ChunkManager } from './chunks.js';
import { jobBiomeHook } from './online/jobbiome.js';
import { FarLand } from './farland.js';

T.journal.off = true; // (its own replays are not news to anyone)
const HOOKS = { jobbiome: jobBiomeHook }; // the biome hooks a journal may name (terrain.js setBiomeHook's spec.mod)
const mgr = { reservations: [], reserved: ChunkManager.prototype.reserved }; // (the sites' yards, as the page's manager has them)
const bufs = (D) => { const b = [D.H, D.W, D.Bm, D.GW, D.GC, D.pos, D.nor, D.mat, D.edge, D.pave, D.mapc].map((a) => a.buffer); for (const e of D.inst) b.push(e.mats.buffer, e.cols.buffer); return b; };
self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.t === 'j') for (const en of m.list) T.replay(en, HOOKS);
    else if (m.t === 'res') mgr.reservations = m.list;
    else if (m.t === 'places') {
      if (T.placeList.length !== m.n) throw new Error(`places differ (${T.placeList.length} here, ${m.n} on the page)`);
      for (const [id, p] of m.list) { const q = T.PLACES[id]; if (q) Object.assign(q, p); else T.PLACES[id] = p; }
    } else if (m.t === 'far') { // the far land (farland.js), sampled in slices so the chunks asked meanwhile still come first
      const F = new FarLand(null), step = () => {
        try { F.compute(30); if (!F.done) return setTimeout(step, 0); self.postMessage({ t: 'far', pos: F.pos, col: F.col }, [F.pos.buffer, F.col.buffer]); }
        catch (err) { self.postMessage({ t: 'error', msg: String(err?.stack || err) }); }
      };
      step();
    } else if (m.t === 'build') {
      const t0 = performance.now(), D = chunkData(m.i, m.j, mgr);
      self.postMessage({ t: 'built', i: m.i, j: m.j, tag: m.tag, D, ms: performance.now() - t0 }, bufs(D));
    }
  } catch (err) { self.postMessage({ t: 'error', msg: String(err?.stack || err) }); }
};
