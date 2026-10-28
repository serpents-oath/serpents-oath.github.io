// BETA ONLINE: the caves' kills of the running cycle, kept on the server for the one who comes in when nobody is inside
// (Roy 28.10: "kills are shared and stay dead for the rest of the cycle even for someone entering later"). The cycle itself,
// what she knows of it and her lock are js/caverest.js; the cave's monsters and its kills are js/interiors.js; players inside
// together tell each other of every death on the cave's channel (online/authority.js). This adds the server's list:
//   rpc cave_kills(p_cave, p_cycle) -> int[]           (server/supabase/migrations/20261102120000_cave_cycles.sql)
//   rpc cave_kills_add(p_cave, p_cycle, p_idx int[])   the deaths her page settled (it ran the monster, or the blow was hers),
//                                                      a batch every REPORT_S
// g.caveNet: known(id, cycle) the list last heard (sync, for the door), fetch(id, cycle) asks now, report(id, cycle, list).
// It asks for a cave's list as she comes within NEAR of its mouth (every ASK_S while she stays), so the door already knows.
// With no connection (a dev start with no account, ?mode=online&play=1) a stand-in in the page (devCaveServer) keeps the same
// rules; nothing reaches a server. If the server does not have the functions yet (the migration not pasted), it stops asking
// for a while and the cave works from what the players tell each other.
import { online } from './client.js';
import { CYCLE_S } from '../caverest.js';

export const CAVENET = { near: 70, askS: 20, reportS: 1.5, backoffS: 300, max: 64 };
const err = (code) => Object.assign(new Error(code), { code });
const okCave = (id) => typeof id === 'string' && id.length >= 1 && id.length <= 64 && /^[A-Za-z0-9_.:-]+$/.test(id);

// the page's stand-in (the migration's rules, on a Map)
export function devCaveServer({ now = () => Date.now() / 1000 } = {}) {
  const rows = new Map(); // 'cave|cycle' -> Set(idx)
  const cur = () => Math.floor(now() / CYCLE_S);
  return {
    isLocal: true, rows,
    async rpc(name, a = {}) {
      if (!okCave(a.p_cave)) throw err('CAVE_INVALID');
      if (!Number.isInteger(a.p_cycle)) throw err('CYCLE_INVALID');
      const k = a.p_cave + '|' + a.p_cycle;
      if (name === 'cave_kills') return [...(rows.get(k) || [])].sort((x, y) => x - y);
      if (name === 'cave_kills_add') {
        const c = cur(); if (a.p_cycle < c - 1 || a.p_cycle > c + 1) throw err('CYCLE_INVALID');
        const L = a.p_idx; if (!Array.isArray(L) || L.length < 1 || L.length > 64 || L.some((i) => !Number.isInteger(i) || i < 0 || i > 399)) throw err('KILLS_INVALID');
        let s = rows.get(k); if (!s) rows.set(k, (s = new Set())); let n = 0; for (const i of L) if (!s.has(i)) { s.add(i); n++; }
        for (const key of rows.keys()) if (+key.split('|')[1] < c - 2) rows.delete(key);
        return n;
      }
      throw err('UNKNOWN');
    },
  };
}

export function installCaveCycle(g, rt) {
  if (g.caveNet) return g.caveNet;
  let dev = null, offT = 0, askT = 0, sendT = 0; // (real time, ms: a slow page's game time must not hold the reports back)
  const cache = new Map(); // 'cave|cycle' -> { list, at }
  const out = new Map();   // 'cave|cycle' -> Set(idx) to tell
  const stats = { asked: 0, told: 0, failed: 0, local: 0 };
  // the server when connected (and it has the functions), else the stand-in
  const server = () => {
    if (rt?.status === 'on' && Date.now() > offT) return online;
    stats.local++; return (dev ||= devCaveServer({ now: () => g.online?.clock?.seconds?.() ?? Date.now() / 1000 }));
  };
  const call = async (name, a) => {
    const S = server();
    try { return await S.rpc(name, a); }
    catch (e) { if (S === online) { stats.failed++; if (!['CAVE_INVALID', 'CYCLE_INVALID', 'KILLS_INVALID'].includes(e?.code)) offT = Date.now() + CAVENET.backoffS * 1000; } throw e; } // (no function there yet, or no way through: not again for a while)
  };
  const api = {
    CAVENET, stats, cache,
    known(id, cycle) { return cache.get(id + '|' + cycle)?.list || []; },
    async fetch(id, cycle) {
      if (!okCave(id) || !Number.isInteger(cycle)) return [];
      stats.asked++;
      const r = await call('cave_kills', { p_cave: id, p_cycle: cycle });
      const list = Array.isArray(r) ? r.filter((i) => Number.isInteger(i) && i >= 0 && i < 400) : [];
      const k = id + '|' + cycle, old = cache.get(k)?.list || [];
      cache.set(k, { list: [...new Set([...old, ...list])], at: Date.now() });
      if (cache.size > 40) cache.delete(cache.keys().next().value);
      return list;
    },
    report(id, cycle, list) {
      if (!okCave(id) || !Number.isInteger(cycle)) return;
      const k = id + '|' + cycle; let s = out.get(k); if (!s) out.set(k, (s = new Set()));
      for (const i of list) if (Number.isInteger(i) && i >= 0 && i < 400) s.add(i);
      const c = cache.get(k); if (c) c.list = [...new Set([...c.list, ...s])]; else cache.set(k, { list: [...s], at: Date.now() });
    },
    // every frame (online/layer.js): what is due goes out; near a cave's mouth, its list is asked for
    frame() {
      const T = Date.now();
      if (T >= sendT && out.size) {
        sendT = T + CAVENET.reportS * 1000;
        for (const [k, s] of [...out]) {
          out.delete(k); const [id, cy] = [k.slice(0, k.lastIndexOf('|')), +k.slice(k.lastIndexOf('|') + 1)], L = [...s];
          for (let i = 0; i < L.length; i += CAVENET.max) call('cave_kills_add', { p_cave: id, p_cycle: cy, p_idx: L.slice(i, i + CAVENET.max) }).then(() => { stats.told++; }).catch(() => {});
        }
      }
      if (T < askT) return; askT = T + 1000;
      const p = g.player?.pos; if (!p || g.world?.realm) return;
      const cy = g.netAuth?.caveEpoch?.(); if (!Number.isInteger(cy)) return;
      for (const c of [...(g.caves || []), ...(g.bossCaves?.list || [])]) {
        if (Math.hypot(c.x - p.x, c.z - p.z) > CAVENET.near) continue;
        const e = cache.get(c.id + '|' + cy); if (e && Date.now() - e.at < CAVENET.askS * 1000) continue;
        cache.set(c.id + '|' + cy, { list: e?.list || [], at: Date.now() }); // (asked: not again until askS)
        api.fetch(c.id, cy).catch(() => {});
      }
    },
  };
  g.caveNet = api;
  return api;
}
