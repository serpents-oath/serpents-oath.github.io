// cores (Roy 29.10: "the game is too heavy for players' PCs, can we split the work across the CPU cores?"): the chunk
// worker, from the main thread's side. A chunk (chunks.js) used to be worked out whole in the frame it was needed: ~20-40
// ms of terrain sums on a good PC (150 ms on a weak one), a hitch every few seconds on a ride. Now a worker thread
// (chunkworker.js) keeps the same land (terrain.js journal: initTerrain and every change since, replayed in order) and
// works out the chunks just past the draw distance ahead of her: plain numbers, sent back in transferred buffers, which
// the main thread only turns into meshes (Chunk.make, a millisecond or two). The numbers are the very ones a build here
// makes (the same code on the same engine; tests/chunk_worker.mjs compares them), and a result is used only while the
// land, the sites' reserved yards and the places are as they were when it was asked for. Whenever the worker can't do it
// (no Worker, it failed, the journal holds a change it can't replay, ?noworker) the chunk is built here, as before.
//   module build: chunkworker.js as a module worker; the launcher's one-file build (launcher/build/build-content.mjs):
//   its own bundle of chunkworker.js, carried in game.js as a string (SO_CHUNK_WORKER) and started from a Blob
import * as T from './terrain.js';

function spawn() {
  if (typeof Worker !== 'function' || /[?&]noworker\b/.test(location.search)) return null;
  try {
    const src = globalThis.SO_CHUNK_WORKER;
    if (typeof src === 'string') return new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    if (import.meta.url) return new Worker(new URL('./chunkworker.js', import.meta.url), { type: 'module' });
  } catch (e) { console.warn('[chunks] no worker:', e); }
  return null;
}
const placesSig = () => Object.keys(T.PLACES).length;
const MAX_OUT = 3; // chunks asked for at once (the nearest first: a long queue would hold up the near ones behind far ones)

export class ChunkPool {
  constructor(mgr) {
    this.mgr = mgr; this.w = spawn(); this.ok = !!this.w; this.sent = 0; this.resVer = -1; this.pSig = -1;
    this.jobs = new Map(); // key -> { i, j, tag, t (asked at), D (when back) }
    this.out = 0; this.stats = { asked: 0, used: 0, stale: 0, sync: 0, ms: 0 };
    if (!this.w) return;
    this.w.onmessage = (e) => this.msg(e.data);
    this.w.onerror = (e) => { e.preventDefault?.(); this.fail('error: ' + (e.message || e)); };
  }
  fail(why) { if (!this.ok) return; this.ok = false; this.farCb = null; console.warn('[chunks] worker off, building here:', why); try { this.w.terminate(); } catch (e) { /* gone */ } this.jobs.clear(); }
  tag() { return T.journal.list.length + '|' + this.mgr.resVer + '|' + placesSig(); }
  // the worker kept up to date: the journal's new entries, the reserved yards, the places (in this order, before any ask)
  sync() {
    if (!this.ok) return false;
    if (T.journal.bad) { this.fail('the land holds a change the worker cannot replay'); return false; }
    const J = T.journal.list;
    if (this.sent < J.length) { this.w.postMessage({ t: 'j', list: J.slice(this.sent) }); this.sent = J.length; }
    if (this.resVer !== this.mgr.resVer) { this.resVer = this.mgr.resVer; this.w.postMessage({ t: 'res', list: this.mgr.reservations.map(({ x, z, r }) => ({ x, z, r })) }); }
    const ps = placesSig();
    if (this.pSig !== ps) { this.pSig = ps; this.w.postMessage({ t: 'places', list: Object.entries(T.PLACES).filter(([, p]) => p.x != null).map(([id, p]) => [id, { x: p.x, z: p.z, r: p.r, kind: p.kind }]), n: T.placeList.length }); }
    return true;
  }
  // the far land's samples (farland.js), all at once, in the worker; cb gets {pos, col}. False when it can't be asked
  far(cb) { if (!this.ok || !this.sync()) return false; this.farCb = cb; this.w.postMessage({ t: 'far' }); return true; }
  msg(m) {
    if (m.t === 'error') return this.fail(m.msg);
    if (m.t === 'far') { const cb = this.farCb; this.farCb = null; cb?.(m); return; }
    if (m.t !== 'built') return;
    const k = this.mgr.key(m.i, m.j), job = this.jobs.get(k);
    if (!job || job.tag !== m.tag || job.D) return;
    this.out--; job.D = m.D; this.stats.ms += m.ms || 0;
  }
  // a finished chunk's numbers, if they still hold for the land as it is now (else it is asked for again)
  take(i, j) {
    const k = this.mgr.key(i, j), job = this.jobs.get(k);
    if (!job?.D) return null;
    this.jobs.delete(k);
    if (job.tag !== this.tag()) { this.stats.stale++; return null; }
    this.stats.used++; return job.D;
  }
  // ask for a chunk (nearest first; a few at a time); its age in ms once asked (to give up on a slow worker)
  ask(i, j) {
    const k = this.mgr.key(i, j), job = this.jobs.get(k), tag = this.tag();
    if (job && job.tag === tag) return performance.now() - job.t;
    if (job) { if (!job.D) this.out--; this.jobs.delete(k); }
    if (this.out >= MAX_OUT) return -1;
    this.jobs.set(k, { i, j, tag, t: performance.now(), D: null }); this.out++; this.stats.asked++;
    this.w.postMessage({ t: 'build', i, j, tag });
    return 0;
  }
  // forget what is no longer wanted (built here meanwhile, or left behind)
  prune(keep) { for (const [k, job] of this.jobs) if (!keep(job.i, job.j)) { if (!job.D) this.out--; this.jobs.delete(k); } }
}
